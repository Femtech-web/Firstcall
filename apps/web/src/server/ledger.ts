import { createPublicClient, getAddress, http, parseAbi, type Address, type Hex } from "viem";
import { AEVUM_EXPLORER, AEVUM_RPC, TUSD8, aevum, tokenAbi, treasuryAbi } from "@firstcall/sdk";
import { decodeSettlement } from "@firstcall/ledger";
import { demoTreasury, merchants } from "./config";
import { labelOfCampaign } from "./labels";

// The console's ledger, read through the Aevum explorer's index for speed and pinned to one block (`atBlock`):
// the explorer's latest indexed block. The authoritative rebuild from raw chain data is
// `pnpm verify <campaign> --to-block <atBlock>` (packages/ledger), which must produce the same numbers.

const API = `${AEVUM_EXPLORER}/api/v2`;
const client = createPublicClient({ chain: aevum, batch: { multicall: true }, transport: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) });
const envelopeAbi = parseAbi([
  "function merchant() view returns (address)",
  "function closed() view returns (bool)",
  "function maxPerCall() view returns (uint128)",
  "function usesPerAgent() view returns (uint32)",
]);
const EIP3009_SELECTORS = new Set(["0xcf092995", "0xe3ee160e"]);
/** About one hour of Aevum blocks (1.5 s each). */
export const BLOCKS_PER_HOUR = 2400;

type Transfer = { from: { hash: string }; to: { hash: string }; total: { value: string }; transaction_hash: string; block_number: number; timestamp: string };

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new Error(`explorer ${res.status} for ${path}`);
  return (await res.json()) as T;
}

/**
 * tUSD8 transfers of an address, newest first, added to `known`. Pages stop at the first transfer already in
 * `known`, so a refresh downloads only what happened since the last one.
 */
async function syncTransfers(address: Address, known: Map<string, Transfer>, filter?: "from" | "to") {
  const base = `/addresses/${address}/token-transfers?type=ERC-20&token=${TUSD8}${filter ? `&filter=${filter}` : ""}`;
  let query = base;
  for (let page = 0; page < 40; page++) {
    // The explorer answers 404 for an address it has not indexed (one that never sent or received anything).
    const r = await api<{ items: Transfer[]; next_page_params: Record<string, string | number> | null }>(query).catch((e: Error) => {
      if (e.message.startsWith("explorer 404")) return { items: [], next_page_params: null };
      throw e;
    });
    let reachedKnown = false;
    for (const t of r.items) {
      const id = `${t.transaction_hash}:${t.from.hash}:${t.to.hash}`;
      if (known.has(id)) reachedKnown = true;
      else known.set(id, t);
    }
    if (reachedKnown || !r.next_page_params) return;
    query = `${base}&${new URLSearchParams(Object.entries(r.next_page_params).map(([k, v]) => [k, String(v)]))}`;
  }
}

/** Runs `fn` over `items` with at most `limit` in flight. */
async function pool<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

// A settlement's calldata never changes: decode each transaction once per server instance.
const rawInputs = new Map<string, Hex>();
const rawInput = async (hash: string) => {
  let v = rawInputs.get(hash);
  if (!v) {
    v = (await api<{ raw_input: Hex }>(`/transactions/${hash}`)).raw_input;
    rawInputs.set(hash, v);
  }
  return v;
};

/** The explorer's latest indexed block: everything up to it is in the explorer's index. */
async function indexedHead(): Promise<bigint> {
  try {
    const r = await api<{ items: { height: number }[] }>("/blocks?type=block");
    if (r.items[0]) return BigInt(r.items[0].height);
  } catch {}
  return client.getBlockNumber();
}

// What the server has already indexed, per campaign: grows with each refresh, never re-downloaded.
type Index = { envelopes: Map<Address, Map<string, Transfer>>; agents: Map<Address, Map<string, Transfer>>; merchants: Map<Address, Address> };
const indexes = new Map<Address, Index>();

export type Ledger = Awaited<ReturnType<typeof compute>>;
export type SponsoredPurchase = Ledger["sponsored"][number];
export type SelfPaidPurchase = Ledger["selfPaid"][number];

const FRESH_MS = 15_000;
const entries = new Map<Address, { at: number; value?: Ledger; pending?: Promise<Ledger> }>();

function refresh(treasury: Address) {
  const e = entries.get(treasury) ?? { at: 0 };
  entries.set(treasury, e);
  e.pending ??= compute(treasury)
    .then((v) => {
      e.value = v;
      e.at = Date.now();
      return v;
    })
    .finally(() => (e.pending = undefined));
  return { entry: e, pending: e.pending };
}

/**
 * The campaign ledger with explicit freshness: returns the cached value immediately when it is younger than
 * 15 s; when older, returns it at once and refreshes in the background (`refreshing: true`).
 */
export async function ledger(treasury: Address = demoTreasury()): Promise<Ledger & { ageMs: number; refreshing: boolean }> {
  const e = entries.get(treasury);
  if (e?.value && Date.now() - e.at < FRESH_MS) return { ...e.value, ageMs: Date.now() - e.at, refreshing: false };
  if (e?.value) {
    void refresh(treasury).pending.catch(() => undefined);
    return { ...e.value, ageMs: Date.now() - e.at, refreshing: true };
  }
  const v = await refresh(treasury).pending;
  return { ...v, ageMs: 0, refreshing: false };
}

/**
 * Like `ledger`, but gives up waiting after `waitMs` on a campaign this instance has never indexed. Indexing
 * continues; `pending` lets the caller keep it alive after responding.
 */
export async function ledgerWithin(treasury: Address, waitMs: number) {
  const e = entries.get(treasury);
  if (e?.value) return { value: await ledger(treasury), pending: e.pending };
  const { pending } = refresh(treasury);
  const value = await Promise.race([pending.then((v) => ({ ...v, ageMs: 0, refreshing: false })), new Promise<null>((r) => setTimeout(() => r(null), waitMs))]);
  return { value, pending };
}

async function compute(treasury: Address) {
  const atBlock = await indexedHead();
  // Reads are pinned to atBlock so the balances and the transfer history describe the same moment.
  const at = { blockNumber: atBlock };
  const [envelopes, state, owner, home, verifier, paused, ended, treasuryBalance, pqKeyHash] = await Promise.all([
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "envelopes", ...at }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "redemptionState", ...at }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "owner", ...at }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "home", ...at }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "verifier", ...at }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "paused", ...at }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "ended", ...at }),
    client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [treasury], ...at }),
    client.readContract({ address: treasury, abi: treasuryAbi, functionName: "pqKeyHash", ...at }),
  ]);
  const label = await labelOfCampaign(treasury).catch(() => null);
  const names = new Map<string, string>(Object.entries(label?.merchants ?? {}).map(([a, n]) => [getAddress(a), n]));
  for (const k of Object.keys(merchants) as (keyof typeof merchants)[]) {
    const key = process.env[merchants[k].envKey];
    if (key) {
      const { privateKeyToAccount } = await import("viem/accounts");
      names.set(privateKeyToAccount(key as Hex).address, merchants[k].name);
    }
  }
  const index = indexes.get(treasury) ?? { envelopes: new Map(), agents: new Map(), merchants: new Map() };
  indexes.set(treasury, index);
  const upTo = (t: Transfer) => BigInt(t.block_number) <= atBlock;

  const perEnvelope = await pool([...envelopes], 4, async (envelope) => {
    const [merchant, closed, maxPerCall, usesPerAgent, balance] = await Promise.all([
      index.merchants.get(envelope) ?? client.readContract({ address: envelope, abi: envelopeAbi, functionName: "merchant" }),
      client.readContract({ address: envelope, abi: envelopeAbi, functionName: "closed", ...at }),
      client.readContract({ address: envelope, abi: envelopeAbi, functionName: "maxPerCall", ...at }),
      client.readContract({ address: envelope, abi: envelopeAbi, functionName: "usesPerAgent", ...at }),
      client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [envelope], ...at }),
    ]);
    index.merchants.set(envelope, merchant);
    const known = index.envelopes.get(envelope) ?? new Map<string, Transfer>();
    index.envelopes.set(envelope, known);
    await syncTransfers(envelope, known);
    const all = [...known.values()].filter(upTo);
    const payments = all.filter((t) => getAddress(t.from.hash) === envelope && getAddress(t.to.hash) === getAddress(merchant));
    await pool(payments, 6, (t) => rawInput(t.transaction_hash));
    let funded = 0n;
    for (const t of all) if (getAddress(t.to.hash) === envelope) funded += BigInt(t.total.value);
    const sponsored = [];
    for (const t of payments) {
      const d = decodeSettlement(await rawInput(t.transaction_hash));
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
    const paid = payments.reduce((s, t) => s + BigInt(t.total.value), 0n);
    return {
      sponsored,
      row: {
        envelope,
        merchant: getAddress(merchant),
        merchantName: names.get(getAddress(merchant)) ?? null,
        maxPerCall: maxPerCall.toString(),
        usesPerAgent,
        closed,
        funded: funded.toString(),
        paid: paid.toString(),
        balance: balance.toString(),
      },
    };
  });
  const envRows = perEnvelope.map((x) => x.row);
  const sponsored = perEnvelope.flatMap((x) => x.sponsored);
  sponsored.sort((a, b) => a.block - b.block || a.tx.localeCompare(b.tx));

  const activations = new Map<Address, { beneficiary: Address; firstTx: string; firstBlock: number }>();
  for (const s of sponsored) if (s.beneficiary && !activations.has(s.beneficiary)) activations.set(s.beneficiary, { beneficiary: s.beneficiary, firstTx: s.tx, firstBlock: s.block });

  const merchantSet = new Set(envRows.map((e) => e.merchant));
  const selfPaidLists = await pool([...activations.values()], 6, async (a) => {
    const known = index.agents.get(a.beneficiary) ?? new Map<string, Transfer>();
    index.agents.set(a.beneficiary, known);
    await syncTransfers(a.beneficiary, known, "from");
    const rows = [];
    for (const t of known.values()) {
      const to = getAddress(t.to.hash);
      if (!merchantSet.has(to) || t.block_number < a.firstBlock || !upTo(t)) continue;
      const raw = await rawInput(t.transaction_hash);
      rows.push({
        tx: t.transaction_hash,
        block: t.block_number,
        at: t.timestamp,
        beneficiary: a.beneficiary,
        merchant: to,
        merchantName: names.get(to) ?? null,
        amount: t.total.value,
        kind: EIP3009_SELECTORS.has(raw.slice(0, 10)) ? "eip3009" : "plain-transfer",
      });
    }
    return rows;
  });
  const selfPaid = selfPaidLists.flat().sort((a, b) => a.block - b.block || a.tx.localeCompare(b.tx));
  const verified = selfPaid.filter((p) => p.kind === "eip3009");
  const sum = (xs: { amount: string }[]) => xs.reduce((x, s) => x + BigInt(s.amount), 0n).toString();

  return {
    treasury,
    name: label?.name ?? null,
    computedAt: new Date().toISOString(),
    atBlock: Number(atBlock),
    state: { active: state[0], issuer: state[1], issuerEpoch: Number(state[2]), end: Number(state[3]), owner, home, verifier, paused, ended, pqKeyHash },
    treasuryBalance: treasuryBalance.toString(),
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

/** The ledger without its full histories: what pages need to render a campaign. */
export function summary(l: Ledger & { ageMs: number; refreshing: boolean }) {
  const { sponsored, selfPaid, activations, ...rest } = l;
  return { ...rest, latest: sponsored.slice(-5).reverse() };
}
