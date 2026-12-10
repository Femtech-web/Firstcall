import { x402Facilitator } from "@x402/core/facilitator";
import { toFacilitatorEvmSigner } from "@x402/evm";
import { ExactEvmScheme } from "@x402/evm/exact/facilitator";
import { createWalletClient, http, publicActions } from "viem";
import { AEVUM_EXPLORER, AEVUM_NETWORK, AEVUM_RPC, aevum } from "@firstcall/sdk";
import { facilitatorAccount } from "./config";

// The official facilitator, unmodified, registered for Aevum. One instance per server process.
let instance: x402Facilitator | undefined;

export function facilitator(): x402Facilitator {
  if (!instance) {
    const account = facilitatorAccount();
    // Aevum makes a block about every 1.5 s; viem's default 4 s receipt polling added seconds to every settlement.
    const client = createWalletClient({
      account,
      chain: aevum,
      pollingInterval: 500,
      transport: http(AEVUM_RPC, { retryCount: 0, timeout: 30_000 }),
    }).extend(publicActions);
    // Settlements are serialized, so this instance counts its own nonces: it looks the nonce up once, then
    // increments, and looks again after any failed send. Aevum's eth_getTransactionCount and eth_gasPrice
    // sometimes stall for 30 s or more while the rest of the RPC answers in about a second; when they do, the
    // nonce comes from the explorer (the last one this key sent, plus one) and the last known gas price is reused.
    // A stale nonce makes the send fail and the next settlement look it up again; nothing is signed twice.
    let nextNonce: number | undefined;
    let gasPrice: bigint | undefined;
    const within = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("rpc timeout")), ms))]);
    const lookupNonce = async () => {
      try {
        return await within(client.getTransactionCount({ address: account.address, blockTag: "pending" }), 8_000);
      } catch {
        const res = await fetch(`${AEVUM_EXPLORER}/api/v2/addresses/${account.address}/transactions?filter=from`, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
        const { items } = (await res.json()) as { items: { nonce: number }[] };
        return items.length ? Math.max(...items.map((t) => t.nonce)) + 1 : 0;
      }
    };
    const price = async () => {
      try {
        gasPrice = await within(client.getGasPrice(), 8_000);
      } catch {
        gasPrice ??= 1_100_000_000n;
      }
      return gasPrice;
    };
    const writeContract = async (args: Parameters<typeof client.writeContract>[0]) => {
      nextNonce ??= await lookupNonce();
      try {
        const hash = await client.writeContract({ ...args, nonce: nextNonce, gasPrice: await price(), type: "legacy" } as never);
        nextNonce++;
        return hash;
      } catch (e) {
        nextNonce = undefined;
        const err = e as { walk?: (fn: (x: unknown) => boolean) => unknown; shortMessage?: string };
        const rpc = err.walk?.((x) => Boolean((x as { body?: unknown }).body)) as { body?: { method?: string } } | undefined;
        console.warn("settlement send failed", rpc?.body?.method ?? "", err.shortMessage ?? "");
        throw e;
      }
    };
    // viem's generic simulateCalls signature is wider than x402's; the runtime object is the one x402 documents.
    const signer = toFacilitatorEvmSigner({ ...client, writeContract, address: account.address } as never);
    instance = new x402Facilitator().register(AEVUM_NETWORK, new ExactEvmScheme(signer));
  }
  return instance;
}

// Settlements from one key must not race for the same account nonce.
let queue: Promise<unknown> = Promise.resolve();
export function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

/**
 * The same official facilitator, called in-process by this deployment's own merchants (no HTTP hop to a
 * second serverless function). Outside merchants use the public /api/facilitator endpoints.
 */
export const localFacilitatorClient = {
  verify: (payload: Parameters<x402Facilitator["verify"]>[0], requirements: Parameters<x402Facilitator["verify"]>[1]) =>
    facilitator().verify(payload, requirements),
  settle: async (payload: Parameters<x402Facilitator["settle"]>[0], requirements: Parameters<x402Facilitator["settle"]>[1]) => {
    const started = Date.now();
    const result = await serialized(() => facilitator().settle(payload, requirements));
    if (!result.success) console.warn("settle failed", result.errorReason, (result.errorMessage ?? "").slice(0, 300), `${Date.now() - started} ms`);
    return result;
  },
  getSupported: async () => facilitator().getSupported(),
};
