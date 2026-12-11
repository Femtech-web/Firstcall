import type { Address, Hex, PublicClient } from "viem";
import { tokenAbi } from "./abi.ts";
import { nonceFor } from "./sponsored.ts";

/** One signed sponsored payment the agent has sent (or tried to send) for a request. */
export type Attempt = {
  requestHash: Hex;
  envelope: Address;
  index: number;
  nonce: Hex;
  paymentId: string;
  validBefore: string;
  payload: unknown;
  /** The merchant's signed delivery receipt, kept so the agent can collect the same result again later. */
  receipt?: unknown;
};

export interface AttemptJournal {
  forRequest(requestHash: Hex): Attempt[];
  record(a: Attempt): void;
  all(): Attempt[];
  attachReceipt?(nonce: Hex, receipt: unknown): void;
}

/** Journal persisted by the caller (file, localStorage): load() at start, save(all) after each record. */
export class PersistentJournal implements AttemptJournal {
  private attempts: Attempt[];
  constructor(
    initial: Attempt[],
    private save: (all: Attempt[]) => void,
  ) {
    this.attempts = [...initial];
  }
  forRequest(requestHash: Hex) {
    return this.attempts.filter((a) => a.requestHash === requestHash);
  }
  record(a: Attempt) {
    this.attempts.push(a);
    this.save(this.attempts);
  }
  attachReceipt(nonce: Hex, receipt: unknown) {
    for (const a of this.attempts) if (a.nonce === nonce) a.receipt = receipt;
    this.save(this.attempts);
  }
  all() {
    return [...this.attempts];
  }
}

export class MemoryJournal implements AttemptJournal {
  private attempts: Attempt[] = [];
  forRequest(requestHash: Hex) {
    return this.attempts.filter((a) => a.requestHash === requestHash);
  }
  record(a: Attempt) {
    this.attempts.push(a);
  }
  all() {
    return [...this.attempts];
  }
}

/**
 * True once Aevum's own clock has passed validBefore, so the authorization can never execute. tUSD8 checks
 * block.timestamp, which has been seen minutes behind wall-clock time; block timestamps never go back.
 */
export async function expiredOnChain(client: PublicClient, validBefore: string) {
  return BigInt(validBefore) <= (await client.getBlock({ blockTag: "latest" })).timestamp;
}

export type Plan =
  | { kind: "collect"; attempt: Attempt } // an earlier attempt for this request settled: fetch the result with its payment id
  | { kind: "resend"; attempt: Attempt } // an earlier attempt may still settle: send the same payload again
  | { kind: "fresh"; index: number } // nothing outstanding: sign a new authorization at this index
  | { kind: "exhausted" };

/**
 * Decides how to pay for a request without ever paying twice (SPEC §5.1).
 * A request's earlier attempt is either settled (collect), still settleable (resend), or expired unused by
 * both the caller's clock and Aevum's; only then may a fresh authorization be signed, at the first index whose nonce is unused on-chain.
 */
export async function planPayment(args: {
  client: PublicClient;
  token: Address;
  treasury: Address;
  envelope: Address;
  beneficiary: Address;
  usesPerAgent: number;
  requestHash: Hex;
  journal: AttemptJournal;
  nowSeconds: number;
}): Promise<Plan> {
  const used = (nonce: Hex) =>
    args.client.readContract({ address: args.token, abi: tokenAbi, functionName: "authorizationState", args: [args.envelope, nonce] });

  for (const attempt of args.journal.forRequest(args.requestHash)) {
    if (attempt.envelope !== args.envelope) continue;
    if (await used(attempt.nonce)) return { kind: "collect", attempt };
    if (BigInt(attempt.validBefore) > BigInt(args.nowSeconds) || !(await expiredOnChain(args.client, attempt.validBefore))) {
      return { kind: "resend", attempt };
    }
  }
  const reserved = new Set(
    args.journal
      .forRequest(args.requestHash)
      .filter((a) => a.envelope === args.envelope)
      .map((a) => a.index),
  );
  for (let index = 0; index < args.usesPerAgent; index++) {
    if (reserved.has(index)) continue;
    if (!(await used(nonceFor(args.treasury, args.beneficiary, index)))) return { kind: "fresh", index };
  }
  return { kind: "exhausted" };
}
