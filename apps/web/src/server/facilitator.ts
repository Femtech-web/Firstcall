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
    const client = createWalletClient({ account, chain: aevum, transport: http(AEVUM_RPC, { retryCount: 0, timeout: 30_000 }) }).extend(publicActions);
    // viem's generic simulateCalls signature is wider than x402's; the runtime object is the one x402 documents.
    const signer = toFacilitatorEvmSigner({ ...client, address: account.address } as never);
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
