import { x402Facilitator } from "@x402/core/facilitator";
import { toFacilitatorEvmSigner } from "@x402/evm";
import { ExactEvmScheme } from "@x402/evm/exact/facilitator";
import { createWalletClient, http, publicActions } from "viem";
import { AEVUM_NETWORK, AEVUM_RPC, aevum } from "@firstcall/sdk";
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
    // Settlements are serialized, so this instance can count its own nonces: it asks the chain once, then
    // increments, and asks again after any failed send. Aevum's eth_getTransactionCount is sometimes the slowest call.
    let nextNonce: number | undefined;
    const writeContract = async (args: Parameters<typeof client.writeContract>[0]) => {
      nextNonce ??= await client.getTransactionCount({ address: account.address, blockTag: "pending" });
      try {
        const hash = await client.writeContract({ ...args, nonce: nextNonce } as never);
        nextNonce++;
        return hash;
      } catch (e) {
        nextNonce = undefined;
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
  settle: (payload: Parameters<x402Facilitator["settle"]>[0], requirements: Parameters<x402Facilitator["settle"]>[1]) =>
    serialized(() => facilitator().settle(payload, requirements)),
  getSupported: async () => facilitator().getSupported(),
};
