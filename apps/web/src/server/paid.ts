import { AsyncLocalStorage } from "node:async_hooks";
import { x402ResourceServer } from "@x402/core/server";
import { decodePaymentResponseHeader, decodePaymentSignatureHeader } from "@x402/core/http";
import type { PaymentPayload } from "@x402/core/types";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import {
  createEIP712OfferReceiptIssuer,
  createOfferReceiptExtension,
  declareOfferReceiptExtension,
} from "@x402/extensions/offer-receipt";
import {
  declarePaymentIdentifierExtension,
  extractPaymentIdentifier,
  paymentIdentifierResourceServerExtension,
} from "@x402/extensions/payment-identifier";
import { withX402 } from "@x402/next";
import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient, decodeAbiParameters, getAddress, http, parseAbiItem, type Address, type Hex } from "viem";
import {
  AEVUM_NETWORK, AEVUM_RPC, RECEIPT_HEADER, TUSD8, TUSD8_DOMAIN, aevum, decodeReceiptHeader, encodeReceiptHeader, paymentIdFor,
  redemptionParams, requestHash, responseHash, signDeliveryReceipt, tokenAbi, verifyDeliveryReceipt, type DeliveryReceipt,
} from "@firstcall/sdk";
import { merchantAccount, merchants, type MerchantKey } from "./config";
import { localFacilitatorClient } from "./facilitator";
import { ServiceError } from "./merchants/extract";

const client = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) });
const servers = new Map<MerchantKey, x402ResourceServer>();

// Per-request phase timings, returned as a Server-Timing header so slow phases are visible to clients.
const timings = new AsyncLocalStorage<Record<string, number>>();
const timed = <T>(phase: string, work: () => Promise<T>): Promise<T> => {
  const start = performance.now();
  return work().finally(() => {
    const t = timings.getStore();
    if (t) t[phase] = (t[phase] ?? 0) + (performance.now() - start);
  });
};
const facilitatorClient = {
  verify: (p: PaymentPayload, r: Parameters<typeof localFacilitatorClient.verify>[1]) => timed("verify", () => localFacilitatorClient.verify(p, r)),
  settle: (p: PaymentPayload, r: Parameters<typeof localFacilitatorClient.settle>[1]) => timed("settle", () => localFacilitatorClient.settle(p, r)),
  getSupported: () => timed("supported", () => localFacilitatorClient.getSupported()),
};
const serverTiming = (t: Record<string, number>) =>
  Object.entries(t)
    .map(([k, v]) => `${k};dur=${v.toFixed(0)}`)
    .join(", ");
const authorizationUsed = parseAbiItem("event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce)");

function resourceServer(key: MerchantKey) {
  let s = servers.get(key);
  if (!s) {
    const account = merchantAccount(key);
    s = new x402ResourceServer(facilitatorClient as never)
      .register(AEVUM_NETWORK, new ExactEvmScheme())
      .registerExtension(paymentIdentifierResourceServerExtension)
      .registerExtension(
        createOfferReceiptExtension(
          createEIP712OfferReceiptIssuer(`did:pkh:eip155:44005:${account.address}`, (args) => account.signTypedData(args as never)),
        ),
      );
    servers.set(key, s);
  }
  return s;
}

function routeConfig(key: MerchantKey) {
  const m = merchants[key];
  return {
    accepts: {
      scheme: "exact",
      network: AEVUM_NETWORK,
      payTo: merchantAccount(key).address,
      price: { asset: TUSD8, amount: m.price, extra: { ...TUSD8_DOMAIN } },
      maxTimeoutSeconds: 300,
    },
    description: m.name,
    mimeType: "application/json",
    serviceName: m.name,
    extensions: {
      "payment-identifier": declarePaymentIdentifierExtension(false),
      ...declareOfferReceiptExtension(),
    },
  };
}

type Redemption = { requestHash: Hex; beneficiary: Address };

/** A sponsored (Firstcall) payment carries its redemption in the EIP-3009 signature bytes. */
function sponsoredRedemption(payload: PaymentPayload): Redemption | null {
  const sig = (payload.payload as { signature?: Hex }).signature;
  if (!sig || sig.length <= 132) return null;
  try {
    const [r] = decodeAbiParameters(redemptionParams, sig);
    return { requestHash: r.requestHash, beneficiary: r.beneficiary };
  } catch {
    return null;
  }
}

async function settlementTx(from: Address, nonce: Hex): Promise<Hex | null> {
  const head = await client.getBlockNumber();
  for (let to = head; to > head - 20_000n && to > 0n; to -= 1000n) {
    const logs = await client.getLogs({
      address: TUSD8,
      event: authorizationUsed,
      args: { authorizer: from, nonce },
      fromBlock: to - 999n > 0n ? to - 999n : 0n,
      toBlock: to,
    });
    if (logs.length) return logs[0].transactionHash;
  }
  return null;
}

type Cached = { status: number; body: string; headers: [string, string][]; requestHash: Hex };
const delivered = new Map<string, Cached>();

/**
 * A paid route: the official withX402 flow, plus two Firstcall rules.
 * 1. A sponsored payment must be for this exact request (its signed requestHash); otherwise 400, no charge.
 * 2. A retried payment (same payment-identifier) never settles twice: the stored response is replayed, or,
 *    if this server instance has no copy but the sponsored nonce is already spent to this merchant, the
 *    service is re-run for the same request and returned without a new charge.
 */
export function paidRoute(key: MerchantKey, service: (req: NextRequest) => Promise<unknown>) {
  const handler = async (req: NextRequest) => {
    try {
      return NextResponse.json(await timed("service", () => service(req) as Promise<unknown>));
    } catch (e) {
      const status = e instanceof ServiceError ? e.status : 500;
      return NextResponse.json({ error: e instanceof Error ? e.message : "service failed" }, { status });
    }
  };
  // Built on the first request, so building the app needs no merchant keys.
  let instance: ReturnType<typeof withX402> | undefined;
  const paid = (req: NextRequest) => (instance ??= withX402(handler, routeConfig(key), resourceServer(key)))(req);

  const route = async (req: NextRequest): Promise<Response> => {
    const header = req.headers.get("payment-signature");
    if (!header) return paid(req);
    let payload: PaymentPayload;
    try {
      payload = decodePaymentSignatureHeader(header);
    } catch {
      return paid(req);
    }
    const redemption = sponsoredRedemption(payload);
    const body = req.method === "GET" ? undefined : await req.clone().text();
    if (redemption && redemption.requestHash !== requestHash({ method: req.method, url: req.url, body })) {
      return NextResponse.json({ error: "this sponsored payment was signed for a different request" }, { status: 400 });
    }

    const id = extractPaymentIdentifier(payload);
    const auth = (payload.payload as { authorization?: { from: Address; to: Address; nonce: Hex } }).authorization;
    const reqHash = redemption?.requestHash ?? requestHash({ method: req.method, url: req.url, body });
    const cacheKey = `${key}:${id}`;
    if (id) {
      const hit = delivered.get(cacheKey);
      if (hit && hit.requestHash !== reqHash) {
        return NextResponse.json({ error: "payment identifier already used for a different request" }, { status: 409 });
      }
      if (hit) return new NextResponse(hit.body, { status: hit.status, headers: [...hit.headers, ["x-firstcall-replay", "cache"]] });
      if (redemption && auth && id === paymentIdFor(auth.from, auth.nonce) && getAddress(auth.to) === merchantAccount(key).address) {
        const spent = await client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "authorizationState", args: [auth.from, auth.nonce] });
        if (spent) {
          const tx = await settlementTx(auth.from, auth.nonce);
          const res = await handler(req);
          if (res.status !== 200 || !tx) return res;
          const out = await withReceipt(key, res, { tx, payer: auth.from, payload, beneficiary: redemption.beneficiary, reqHash, id });
          out.headers.set("x-firstcall-replay", "redelivered");
          out.headers.set("x-firstcall-settlement", tx);
          return out;
        }
      }
      // A self-paid retry carries no signed request hash; the agent proves which request it paid for with
      // the delivery receipt this merchant signed the first time.
      const presented = req.headers.get(RECEIPT_HEADER);
      if (!redemption && auth && presented && id === paymentIdFor(auth.from, auth.nonce) && getAddress(auth.to) === merchantAccount(key).address) {
        let prior: DeliveryReceipt | null = null;
        try {
          prior = decodeReceiptHeader(presented);
        } catch {
          prior = null;
        }
        if (
          prior &&
          (await verifyDeliveryReceipt(prior)) &&
          getAddress(prior.merchant) === merchantAccount(key).address &&
          prior.paymentId === id &&
          prior.requestHash === reqHash &&
          getAddress(prior.payer) === getAddress(auth.from)
        ) {
          const spent = await client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "authorizationState", args: [auth.from, auth.nonce] });
          if (spent) {
            const res = await handler(req);
            if (res.status !== 200) return res;
            const out = await withReceipt(key, res, { tx: prior.transaction, payer: auth.from, payload, beneficiary: prior.beneficiary, reqHash, id });
            out.headers.set("x-firstcall-replay", "redelivered");
            out.headers.set("x-firstcall-settlement", prior.transaction);
            return out;
          }
        }
      }
    }

    const res = await paid(req);
    if (res.status !== 200) {
      const why = res.headers.get("payment-required");
      console.warn(`paid route ${key}: payment not accepted (HTTP ${res.status})`, why ? why.slice(0, 600) : "");
      return res;
    }
    const settled = res.headers.get("payment-response");
    if (!settled) return res;
    const { transaction, payer } = decodePaymentResponseHeader(settled);
    const out = await withReceipt(key, res, {
      tx: transaction as Hex,
      payer: getAddress((payer ?? auth?.from) as Address),
      payload,
      beneficiary: redemption?.beneficiary ?? getAddress((payer ?? auth?.from) as Address),
      reqHash,
      id: id ?? "",
    });
    if (id) {
      const copy = out.clone();
      delivered.set(cacheKey, { status: copy.status, body: await copy.text(), headers: [...copy.headers.entries()], requestHash: reqHash });
    }
    return out;
  };

  return async (req: NextRequest) => {
    const t: Record<string, number> = {};
    const start = performance.now();
    const res = await timings.run(t, () => route(req));
    t.total = performance.now() - start;
    const headers = new Headers(res.headers);
    headers.set("server-timing", serverTiming(t));
    headers.set("access-control-expose-headers", [headers.get("access-control-expose-headers"), "server-timing"].filter(Boolean).join(", "));
    return new NextResponse(res.body, { status: res.status, headers });
  };
}

/** Re-emits a paid response with a merchant-signed delivery receipt binding request, response and settlement. */
async function withReceipt(
  key: MerchantKey,
  res: Response,
  r: { tx: Hex; payer: Address; payload: PaymentPayload; beneficiary: Address; reqHash: Hex; id: string },
) {
  const text = await res.text();
  const receipt = await timed("receipt", () => signDeliveryReceipt(merchantAccount(key), {
    asset: getAddress(r.payload.accepted.asset),
    amount: r.payload.accepted.amount,
    payer: r.payer,
    beneficiary: r.beneficiary,
    requestHash: r.reqHash,
    responseHash: responseHash(text),
    transaction: r.tx,
    paymentId: r.id,
    deliveredAt: Math.floor(Date.now() / 1000),
  }));
  const headers = new Headers(res.headers);
  headers.set(RECEIPT_HEADER, encodeReceiptHeader(receipt));
  headers.set("access-control-expose-headers", `payment-response, ${RECEIPT_HEADER}, x-firstcall-replay, x-firstcall-settlement`);
  return new NextResponse(text, { status: res.status, headers });
}
