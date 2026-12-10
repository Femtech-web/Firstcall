import { createPublicClient, getAddress, http, parseAbi, type Address, type Hex } from "viem";
import { AEVUM_EXPLORER, AEVUM_RPC, TUSD8, aevum, tokenAbi, treasuryAbi } from "@firstcall/sdk";
import { decodeSettlement } from "@firstcall/ledger";
import { demoTreasury, merchants } from "./config";

// The console's ledger, read through the Aevum explorer's index for speed. The authoritative rebuild from raw
// chain data is `pnpm verify <campaign>` (packages/ledger), which must produce the same numbers.

const API = `${AEVUM_EXPLORER}/api/v2`;
const client = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) });
const envelopeAbi = parseAbi([
  "function merchant() view returns (address)",
  "function closed() view returns (bool)",
  "function maxPerCall() view returns (uint128)",
  "function usesPerAgent() view returns (uint32)",
]);
const EIP3009_SELECTORS = new Set(["0xcf092995", "0xe3ee160e"]);

type Transfer = { from: { hash: string }; to: { hash: string }; total: { value: string }; transaction_hash: string; block_number: number; timestamp: string };

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new Error(`explorer ${res.status} for ${path}`);
  return (await res.json()) as T;
}

async function transfers(address: Address, filter?: "from" | "to"): Promise<Transfer[]> {
  const out: Transfer[] = [];
  let query = `/addresses/${address}/token-transfers?type=ERC-20&token=${TUSD8}${filter ? `&filter=${filter}` : ""}`;
  for (let page = 0; page < 10; page++) {
    // The explorer answers 404 for an address it has not indexed (one that never sent or received anything).
    const r = await api<{ items: Transfer[]; next_page_params: Record<string, string | number> | null }>(query).catch((e: Error) => {
      if (e.message.startsWith("explorer 404")) return { items: [], next_page_params: null };
      throw e;
    });
    out.push(...r.items);
    if (!r.next_page_params) break;
    const params = new URLSearchParams(Object.entries(r.next_page_params).map(([k, v]) => [k, String(v)]));
    query = `/addresses/${address}/token-transfers?type=ERC-20&token=${TUSD8}${filter ? `&filter=${filter}` : ""}&${params}`;
  }
  return out;
}

export type Ledger = Awaited<ReturnType<typeof compute>>;
let cached: { at: number; value: Ledger } | null = null;

export async function ledger(): Promise<Ledger> {
  if (cached && Date.now() - cached.at < 30_000) return cached.value;
  const value = await compute(demoTreasury());
  cached = { at: Date.now(), value };
  return value;
}

async function compute(treasury: Address) {
  const [envelopes, state, owner, home, verifier, paused, ended, treasuryBalance] = await Promise.all([
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "envelopes" }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "redemptionState" }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "owner" }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "home" }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "verifier" }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "paused" }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "ended" }),
    client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [treasury] }),
  ]);
  const names = new Map<string, string>();
  for (const k of Object.keys(merchants) as (keyof typeof merchants)[]) {
    const key = process.env[merchants[k].envKey];
    if (key) {
      const { privateKeyToAccount } = await import("viem/accounts");
      names.set(privateKeyToAccount(key as Hex).address, merchants[k].name);
    }
  }

  const envRows = [];
  const sponsored = [];
  for (const envelope of envelopes) {
    const [merchant, closed, maxPerCall, usesPerAgent, balance] = await Promise.all([
      client.readContract({ address: envelope, abi: envelopeAbi, functionName: "merchant" }),
      client.readContract({ address: envelope, abi: envelopeAbi, functionName: "closed" }),
      client.readContract({ address: envelope, abi: envelopeAbi, functionName: "maxPerCall" }),
      client.readContract({ address: envelope, abi: envelopeAbi, functionName: "usesPerAgent" }),
      client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [envelope] }),
    ]);
    const all = await transfers(envelope);
    let funded = 0n;
    let paid = 0n;
    for (const t of all) {
      const from = getAddress(t.from.hash);
      const to = getAddress(t.to.hash);
      if (to === envelope) funded += BigInt(t.total.value);
      if (from === envelope && to === getAddress(merchant)) {
        paid += BigInt(t.total.value);
        const tx = await api<{ raw_input: Hex }>(`/transactions/${t.transaction_hash}`);
        const d = decodeSettlement(tx.raw_input);
        sponsored.push({
          tx: t.transaction_hash,
          block: t.block_number,
          at: t.timestamp,
          merchant: getAddress(merchant),
          merchantName: names.get(getAddress(merchant)) ?? null,
          amount: t.total.value,
          beneficiary: d?.beneficiary ?? null,
          requestHash: d?.requestHash ?? null,
          index: d ? Number(d.index) : null,
        });
      }
    }
    envRows.push({
      envelope,
      merchant: getAddress(merchant),
      merchantName: names.get(getAddress(merchant)) ?? null,
      maxPerCall: maxPerCall.toString(),
      usesPerAgent,
      closed,
      funded: funded.toString(),
      paid: paid.toString(),
      balance: balance.toString(),
    });
  }
  sponsored.sort((a, b) => a.block - b.block);

  const activations = new Map<Address, { beneficiary: Address; firstTx: string; firstBlock: number }>();
  for (const s of sponsored) if (s.beneficiary && !activations.has(s.beneficiary)) activations.set(s.beneficiary, { beneficiary: s.beneficiary, firstTx: s.tx, firstBlock: s.block });

  const merchantSet = new Set(envRows.map((e) => e.merchant));
  const selfPaid = [];
  for (const a of activations.values()) {
    for (const t of await transfers(a.beneficiary, "from")) {
      const to = getAddress(t.to.hash);
      if (!merchantSet.has(to) || t.block_number < a.firstBlock) continue;
      const tx = await api<{ raw_input: Hex }>(`/transactions/${t.transaction_hash}`);
      selfPaid.push({
        tx: t.transaction_hash,
        at: t.timestamp,
        beneficiary: a.beneficiary,
        merchant: to,
        merchantName: names.get(to) ?? null,
        amount: t.total.value,
        kind: EIP3009_SELECTORS.has(tx.raw_input.slice(0, 10)) ? "eip3009" : "plain-transfer",
      });
    }
  }
  const verified = selfPaid.filter((p) => p.kind === "eip3009");
  const sum = (xs: { amount: string }[]) => xs.reduce((x, s) => x + BigInt(s.amount), 0n).toString();

  return {
    treasury,
    computedAt: new Date().toISOString(),
    state: { active: state[0], issuer: state[1], issuerEpoch: Number(state[2]), end: Number(state[3]), owner, home, verifier, paused, ended },
    envelopes: envRows,
    sponsored,
    activations: [...activations.values()],
    selfPaid,
    totals: {
      sponsoredPurchases: sponsored.length,
      sponsoredSpend: sum(sponsored),
      activatedAgents: activations.size,
      verifiedSelfPaidPurchases: verified.length,
      verifiedSelfPaidSpend: sum(verified),
      agentsWithSelfPaidPurchase: new Set(verified.map((v) => v.beneficiary)).size,
      unverifiedTransfers: selfPaid.length - verified.length,
      unusedBudget: (treasuryBalance + envRows.reduce((x, e) => x + BigInt(e.balance), 0n)).toString(),
    },
  };
}
