import { x402Client } from "@x402/core/client";
import { decodePaymentRequiredHeader, decodePaymentResponseHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import type { PaymentPayload, PaymentRequired, PaymentRequirements } from "@x402/core/types";
import { toClientEvmSigner } from "@x402/evm";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { getAddress, type Address, type Hex, type LocalAccount, type PublicClient } from "viem";
import { tokenAbi, treasuryAbi } from "./abi.ts";
import { AEVUM_NETWORK, TUSD8 } from "./chain.ts";
import { checkOwnFundsPurchase, type SpendAuthorization, type SpendRefusal } from "./ownFunds.ts";
import { expiredOnChain, planPayment, type AttemptJournal } from "./reconcile.ts";
import { RECEIPT_HEADER, decodeReceiptHeader, encodeReceiptHeader, responseHash, verifyDeliveryReceipt, type DeliveryReceipt } from "./receipt.ts";
import { buildSponsoredPayment, paymentIdFor, readEnvelope } from "./sponsored.ts";
import { requestHash, type Voucher } from "./voucher.ts";

export type PaymentRecord = {
  mode: "sponsored" | "own-funds";
  merchant: Address;
  amount: string;
  payer: Address;
  nonce: Hex;
  paymentId?: string;
  transaction?: string;
  replay?: string | null;
  requestHash: Hex;
  receipt?: DeliveryReceipt;
  /** The merchant's Server-Timing header: verify, service, settle, receipt and total durations (ms). */
  serverTiming?: string | null;
};

const receiptOf = (res: Response): DeliveryReceipt | undefined => {
  const h = res.headers.get(RECEIPT_HEADER);
  if (!h) return undefined;
  try {
    return decodeReceiptHeader(h);
  } catch {
    return undefined;
  }
};

/**
 * A delivered response is accepted only if the merchant's signed receipt is for this merchant, this
 * amount, this request and this exact body. Returns the reason it is not, or null.
 */
async function receiptProblem(r: DeliveryReceipt | undefined, merchant: Address, amount: string, rh: Hex, body: string) {
  if (!r) return "merchant returned no delivery receipt";
  if (!(await verifyDeliveryReceipt(r))) return "receipt signature invalid";
  if (getAddress(r.merchant) !== merchant) return "receipt is from a different merchant";
  if (r.amount !== amount) return "receipt amount differs from the price paid";
  if (r.requestHash !== rh) return "receipt is for a different request";
  if (r.responseHash !== responseHash(body)) return "receipt does not match the response body";
  return null;
}

export type FirstcallEvent =
  | { type: "402"; url: string; amount: string; payTo: Address }
  | { type: "plan"; plan: string; index?: number }
  | { type: "sponsor-unavailable"; reason: string }
  | { type: "own-funds-refused"; reason: SpendRefusal }
  | { type: "paid"; record: PaymentRecord }
  | { type: "not-settled"; reason: string };

/**
 * `rejected`: the merchant answered 200 but its delivery receipt does not match what was paid for.
 * `notSettled`: the merchant did not complete a payment the agent sent (its reason, e.g. a chain timeout). The signed
 * payment is in the journal, and it may still settle: calling again for the same request with the same journal
 * collects it if it did, or re-sends the same payment. It never signs a second one.
 */
export type PaidResult = { response: Response; payment: PaymentRecord | null; stopped?: string; rejected?: string; notSettled?: string };

export class QuotaExhausted extends Error {}

/** The merchant's reason for not completing a payment, from its x402 PAYMENT-RESPONSE header when it gives one. */
function notSettledReason(res: Response): string {
  const h = res.headers.get("payment-response");
  if (h) {
    try {
      const r = decodePaymentResponseHeader(h) as { errorReason?: string; errorMessage?: string };
      const reason = [r.errorReason, r.errorMessage].filter(Boolean).join(": ");
      if (reason) return reason.slice(0, 300);
    } catch {
      /* fall through */
    }
  }
  return `HTTP ${res.status}`;
}

export type FirstcallFetchOptions = {
  fetch?: typeof fetch;
  publicClient: PublicClient;
  agent: LocalAccount;
  voucher?: Voucher;
  spendAuthorization?: SpendAuthorization;
  journal: AttemptJournal;
  onEvent?: (e: FirstcallEvent) => void;
  now?: () => Promise<number>;
};

/**
 * fetch for agents: on HTTP 402 it pays from the sponsor's campaign while the voucher allows, never twice
 * for the same request, and from the agent's own wallet only inside an owner-signed spend authorization.
 */
export function createFirstcallFetch(o: FirstcallFetchOptions) {
  const doFetch = o.fetch ?? fetch;
  const emit = (e: FirstcallEvent) => o.onEvent?.(e);
  // Wall-clock time: facilitators judge validAfter/validBefore by their own clocks, and Aevum's latest block
  // timestamp has been observed minutes behind real time. tUSD8 only needs block.timestamp < validBefore.
  const now = o.now ?? (async () => Math.floor(Date.now() / 1000));

  // Own-funds spending so far: journal entries paid from the agent's wallet whose nonce tUSD8 shows as
  // used. Survives restarts with the journal; if the journal is lost, the wallet balance is the ceiling.
  const ownFundsSettled = async () => {
    let spent = 0n;
    for (const a of o.journal.all()) {
      if (getAddress(a.envelope) !== getAddress(o.agent.address)) continue;
      const used = await o.publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "authorizationState", args: [o.agent.address, a.nonce] });
      if (used) spent += BigInt((a.payload as { payload: { authorization: { value: string } } }).payload.authorization.value);
    }
    return spent;
  };

  // The official client's own spend controls mirror the owner's authorization: nothing allowed without one.
  const own = new x402Client();
  registerExactEvmScheme(own, { signer: toClientEvmSigner(o.agent as never, o.publicClient as never) });
  own.setSpendControls({
    allowedAssets: o.spendAuthorization
      ? [{ network: AEVUM_NETWORK, asset: TUSD8, maxAmountPerPayment: o.spendAuthorization.maxPerPurchase }]
      : [],
  });

  return async function paidFetch(url: string, init: RequestInit = {}): Promise<PaidResult> {
    const first = await doFetch(url, init);
    if (first.status !== 402) return { response: first, payment: null };

    const header = first.headers.get("payment-required");
    const required: PaymentRequired = header ? decodePaymentRequiredHeader(header) : await first.clone().json();
    const req = required.accepts.find(
      (a) => a.scheme === "exact" && a.network === AEVUM_NETWORK && getAddress(a.asset) === TUSD8,
    ) as PaymentRequirements | undefined;
    if (!req) return { response: first, payment: null, stopped: "merchant does not accept tUSD8 on Aevum" };
    const merchant = getAddress(req.payTo);
    const amount = BigInt(req.amount);
    emit({ type: "402", url, amount: req.amount, payTo: merchant });

    const method = (init.method ?? "GET").toUpperCase();
    const body = typeof init.body === "string" ? init.body : undefined;
    const rh = requestHash({ method, url, body });
    const send = async (payload: PaymentPayload, receipt?: DeliveryReceipt) =>
      doFetch(url, {
        ...init,
        headers: {
          ...(init.headers as Record<string, string>),
          "PAYMENT-SIGNATURE": encodePaymentSignatureHeader(payload),
          ...(receipt ? { [RECEIPT_HEADER]: encodeReceiptHeader(receipt) } : {}),
        },
      });
    const settledTx = (res: Response) => {
      const h = res.headers.get("payment-response");
      if (h) {
        try {
          return decodePaymentResponseHeader(h).transaction;
        } catch {
          /* fall through */
        }
      }
      return res.headers.get("x-firstcall-settlement") ?? undefined;
    };

    // 1. Sponsored, while the campaign has this merchant, budget, and quota left for this agent.
    if (o.voucher) {
      const v = o.voucher;
      const [env, state] = await Promise.all([
        readEnvelope(o.publicClient, v.treasury, merchant, TUSD8),
        o.publicClient.readContract({ address: v.treasury, abi: treasuryAbi, functionName: "redemptionState" }),
      ]);
      const t = await now();
      const reason = !env
        ? "merchant not in this campaign"
        : env.closed
          ? "envelope closed"
          : !state[0]
            ? "campaign paused, ended, or issuer revoked"
            : Number(state[2]) !== v.issuerEpoch
              ? "voucher issued under a revoked issuer"
              : t >= v.expiry
                ? "voucher expired"
                : amount > env.maxPerCall
                  ? "price above the campaign's cap"
                  : env.balance < amount
                    ? "merchant's envelope is empty"
                    : null;
      if (reason || !env) {
        emit({ type: "sponsor-unavailable", reason: reason ?? "no envelope" });
      } else {
        const plan = await planPayment({
          client: o.publicClient,
          token: TUSD8,
          treasury: v.treasury,
          envelope: env.envelope,
          beneficiary: v.beneficiary,
          usesPerAgent: env.usesPerAgent,
          requestHash: rh,
          journal: o.journal,
          nowSeconds: t,
        });
        emit({ type: "plan", plan: plan.kind, index: plan.kind === "fresh" ? plan.index : undefined });
        if (plan.kind === "exhausted") {
          emit({ type: "sponsor-unavailable", reason: "sponsored quota for this merchant used up" });
        } else {
          let payload: PaymentPayload;
          let nonce: Hex;
          let paymentId: string;
          if (plan.kind === "fresh") {
            const extensions = (required as { extensions?: Record<string, unknown> }).extensions;
            const p = await buildSponsoredPayment({
              requirements: req, extensions, voucher: v, agent: o.agent, envelope: env.envelope, index: plan.index, requestHash: rh, nowSeconds: t,
            });
            o.journal.record({
              requestHash: rh, envelope: env.envelope, index: plan.index, nonce: p.nonce, paymentId: p.paymentId, validBefore: p.validBefore.toString(), payload: p.payload,
            });
            payload = p.payload;
            nonce = p.nonce;
            paymentId = p.paymentId;
          } else {
            payload = plan.attempt.payload as PaymentPayload;
            nonce = plan.attempt.nonce;
            paymentId = plan.attempt.paymentId;
          }
          const res = await send(payload);
          const record: PaymentRecord = {
            mode: "sponsored", merchant, amount: req.amount, payer: env.envelope, nonce, paymentId, transaction: settledTx(res),
            replay: res.headers.get("x-firstcall-replay"), requestHash: rh, receipt: receiptOf(res), serverTiming: res.headers.get("server-timing"),
          };
          if (!res.ok) {
            const reason = notSettledReason(res);
            emit({ type: "not-settled", reason });
            return { response: res, payment: null, notSettled: reason };
          }
          const problem = await receiptProblem(record.receipt, merchant, req.amount, rh, await res.clone().text());
          if (problem) return { response: res, payment: record, rejected: problem };
          emit({ type: "paid", record });
          return { response: res, payment: record };
        }
      }
    }

    // 2. Own funds. An earlier own-funds payment for this same request is collected or resent first (it is
    //    not new spending); otherwise only inside the owner's authorization. No authorization, no spending.
    const t2 = await now();
    let payload: PaymentPayload | undefined;
    let priorReceipt: unknown;
    for (const a of o.journal.forRequest(rh)) {
      if (getAddress(a.envelope) !== getAddress(o.agent.address)) continue;
      const used = await o.publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "authorizationState", args: [o.agent.address, a.nonce] });
      if (used || BigInt(a.validBefore) > BigInt(t2) || !(await expiredOnChain(o.publicClient, a.validBefore))) {
        payload = a.payload as PaymentPayload;
        priorReceipt = a.receipt;
        emit({ type: "plan", plan: used ? "collect" : "resend" });
        break;
      }
    }
    if (!payload) {
      const refusal = await checkOwnFundsPurchase({
        authorization: o.spendAuthorization, agent: o.agent.address, merchant, amount, alreadySpent: await ownFundsSettled(), nowSeconds: t2,
      });
      if (refusal) {
        emit({ type: "own-funds-refused", reason: refusal });
        return { response: first, payment: null, stopped: `sponsorship unavailable; own funds refused (${refusal})` };
      }
      payload = await own.createPaymentPayload({ ...required, accepts: [req] });
      const auth = (payload.payload as { authorization: { nonce: Hex; validBefore: string } }).authorization;
      const paymentId = paymentIdFor(o.agent.address, auth.nonce);
      const ext = (payload.extensions ?? {}) as Record<string, { info?: { id?: string } }>;
      if (ext["payment-identifier"]?.info) ext["payment-identifier"].info.id = paymentId;
      payload.extensions = ext;
      o.journal.record({ requestHash: rh, envelope: o.agent.address, index: -1, nonce: auth.nonce, paymentId, validBefore: auth.validBefore, payload });
    }
    const res = await send(payload, priorReceipt as DeliveryReceipt | undefined);
    const auth = (payload.payload as { authorization: { nonce: Hex } }).authorization;
    const record: PaymentRecord = {
      mode: "own-funds", merchant, amount: req.amount, payer: o.agent.address, nonce: auth.nonce, transaction: settledTx(res), requestHash: rh,
      replay: res.headers.get("x-firstcall-replay"), receipt: receiptOf(res), serverTiming: res.headers.get("server-timing"),
    };
    if (!res.ok) {
      const reason = notSettledReason(res);
      emit({ type: "not-settled", reason });
      return { response: res, payment: null, notSettled: reason };
    }
    const problem = await receiptProblem(record.receipt, merchant, req.amount, rh, await res.clone().text());
    if (problem) return { response: res, payment: record, rejected: problem };
    o.journal.attachReceipt?.(auth.nonce, record.receipt);
    emit({ type: "paid", record });
    return { response: res, payment: record };
  };
}
