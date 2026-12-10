import { x402Client } from "@x402/core/client";
import { decodePaymentRequiredHeader, decodePaymentResponseHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import type { PaymentPayload, PaymentRequired, PaymentRequirements } from "@x402/core/types";
import { toClientEvmSigner } from "@x402/evm";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { getAddress, type Address, type Hex, type LocalAccount, type PublicClient } from "viem";
import { treasuryAbi } from "./abi.ts";
import { AEVUM_NETWORK, TUSD8 } from "./chain.ts";
import { checkOwnFundsPurchase, type SpendAuthorization, type SpendRefusal } from "./ownFunds.ts";
import { planPayment, type AttemptJournal } from "./reconcile.ts";
import { RECEIPT_HEADER, decodeReceiptHeader, responseHash, verifyDeliveryReceipt, type DeliveryReceipt } from "./receipt.ts";
import { buildSponsoredPayment, readEnvelope } from "./sponsored.ts";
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
  | { type: "paid"; record: PaymentRecord };

/** `rejected`: the merchant answered 200 but its delivery receipt does not match what was paid for. */
export type PaidResult = { response: Response; payment: PaymentRecord | null; stopped?: string; rejected?: string };

export class QuotaExhausted extends Error {}

export type FirstcallFetchOptions = {
  fetch?: typeof fetch;
  publicClient: PublicClient;
  agent: LocalAccount;
  voucher?: Voucher;
  spendAuthorization?: SpendAuthorization;
  journal: AttemptJournal;
  ownFundsSpent?: () => bigint;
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
  const now = o.now ?? (async () => Number((await o.publicClient.getBlock()).timestamp));
  let ownSpent = 0n;

  const own = new x402Client();
  registerExactEvmScheme(own, { signer: toClientEvmSigner(o.agent as never, o.publicClient as never) });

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
    const send = async (payload: PaymentPayload) =>
      doFetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), "PAYMENT-SIGNATURE": encodePaymentSignatureHeader(payload) } });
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
            replay: res.headers.get("x-firstcall-replay"), requestHash: rh, receipt: receiptOf(res),
          };
          if (!res.ok) return { response: res, payment: null };
          const problem = await receiptProblem(record.receipt, merchant, req.amount, rh, await res.clone().text());
          if (problem) return { response: res, payment: record, rejected: problem };
          emit({ type: "paid", record });
          return { response: res, payment: record };
        }
      }
    }

    // 2. Own funds, only inside the owner's authorization. No authorization means no spending.
    const refusal = await checkOwnFundsPurchase({
      authorization: o.spendAuthorization, agent: o.agent.address, merchant, amount, alreadySpent: (o.ownFundsSpent?.() ?? 0n) + ownSpent, nowSeconds: await now(),
    });
    if (refusal) {
      emit({ type: "own-funds-refused", reason: refusal });
      return { response: first, payment: null, stopped: `sponsorship unavailable; own funds refused (${refusal})` };
    }
    const prior = o.journal.forRequest(rh).find((a) => getAddress(a.envelope) === getAddress(o.agent.address));
    let payload: PaymentPayload;
    if (prior && BigInt(prior.validBefore) > BigInt(await now())) {
      payload = prior.payload as PaymentPayload;
    } else {
      payload = await own.createPaymentPayload({ ...required, accepts: [req] });
      const auth = (payload.payload as { authorization: { nonce: Hex; validBefore: string } }).authorization;
      o.journal.record({ requestHash: rh, envelope: o.agent.address, index: -1, nonce: auth.nonce, paymentId: "", validBefore: auth.validBefore, payload });
    }
    const res = await send(payload);
    const auth = (payload.payload as { authorization: { nonce: Hex } }).authorization;
    const record: PaymentRecord = {
      mode: "own-funds", merchant, amount: req.amount, payer: o.agent.address, nonce: auth.nonce, transaction: settledTx(res), requestHash: rh,
      receipt: receiptOf(res),
    };
    if (!res.ok) return { response: res, payment: null };
    ownSpent += amount;
    const problem = await receiptProblem(record.receipt, merchant, req.amount, rh, await res.clone().text());
    if (problem) return { response: res, payment: record, rejected: problem };
    emit({ type: "paid", record });
    return { response: res, payment: record };
  };
}
