// Round-5 scenarios against the REAL facilitator.ts + paid.ts (unmodified) on an anvil fork of Aevum.
// Usage (from apps/web): node --import tsx --import ../../examiner/round5/harness/register.mjs \
//   ../../examiner/round5/harness/scenarios.ts [S0 S1 ...]
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { getAddress, parseUnits, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  MemoryJournal, TUSD8, createFirstcallFetch, signSpendAuthorization, signVoucher, tokenAbi, treasuryAbi, type FirstcallEvent, type PaidResult,
} from "@firstcall/sdk";
import {
  HERE, pub, rpc, say, setupFork, sleep, spawnInstance, startExplorer, startProxy, type Explorer, type Instance, type Keys, type Proxy,
} from "./lib.ts";

const OUT = resolve(HERE, "../results");
const MERCHANT_BASE = "http://merchant.test/api/m/extract";
const GWEI = (n: number) => `0x${BigInt(Math.round(n * 1e9)).toString(16)}` as Hex;

type Ctx = { keys: Keys; treasury: Address; envelope: Address; merchant: Address; facilitator: Address; explorer: Explorer };
let ctx!: Ctx;
let portSeq = 9100;
const live: { inst: Instance[]; proxies: Proxy[] } = { inst: [], proxies: [] };

async function instance(name: string, extraEnv: Record<string, string> = {}) {
  const proxy = await startProxy(portSeq++, name);
  const inst = await spawnInstance(name, portSeq++, proxy.url, ctx.explorer.url, ctx.keys, extraEnv);
  live.inst.push(inst);
  live.proxies.push(proxy);
  return { inst, proxy };
}
async function cleanup() {
  for (const i of live.inst) i.kill();
  for (const p of live.proxies) p.close();
  live.inst = [];
  live.proxies = [];
  ctx.explorer.ctl.lag = 0;
  ctx.explorer.ctl.maxNonce = null;
  await rpc("anvil_setAutomine", [true]);
  await rpc("anvil_dropAllTransactions", []);
}

type Agent = { name: string; address: Address; pay: (q: string) => Promise<Outcome>; route: { base: string }; journal: MemoryJournal; events: FirstcallEvent[]; now: { skew: number } };
type Outcome = { q: string; status: number | string; ok: boolean; replay?: string | null; tx?: string; receiptTx?: string; rejected?: string; stopped?: string; serverTiming?: string | null; body?: string; nonce?: Hex; payer?: Address; ms: number };

async function agent(i: number, mode: "sponsored" | "own"): Promise<Agent> {
  const acct = privateKeyToAccount(ctx.keys.agents[i]);
  const journal = new MemoryJournal();
  const events: FirstcallEvent[] = [];
  const route = { base: "" };
  const now = { skew: 0 };
  const t = Math.floor(Date.now() / 1000);
  const voucher =
    mode === "sponsored"
      ? await signVoucher(privateKeyToAccount(ctx.keys.issuer), {
          treasury: ctx.treasury, beneficiary: acct.address, expiry: t + 86400,
          issuerEpoch: Number(await pub.readContract({ address: ctx.treasury, abi: treasuryAbi, functionName: "issuerEpoch" })),
        })
      : undefined;
  const spendAuthorization =
    mode === "own"
      ? await signSpendAuthorization(privateKeyToAccount(ctx.keys.owner), { agent: acct.address, merchants: [ctx.merchant], maxPerPurchase: 20000n, total: 1_000_000n, expiry: t + 86400 })
      : undefined;
  const pf = createFirstcallFetch({
    fetch: (url: string | URL | Request, init?: RequestInit) => fetch(String(url).replace("http://merchant.test", route.base), init),
    publicClient: pub as never,
    agent: acct,
    voucher,
    spendAuthorization,
    journal,
    onEvent: (e) => events.push(e),
    now: async () => Math.floor(Date.now() / 1000) + now.skew,
  });
  const name = `agent${i}-${mode}`;
  const pay = async (q: string): Promise<Outcome> => {
    const s = Date.now();
    let r: PaidResult;
    try {
      r = await pf(`${MERCHANT_BASE}?q=${q}`);
    } catch (e) {
      const o = { q, status: `threw: ${(e as Error).message.slice(0, 120)}`, ok: false, ms: Date.now() - s };
      say(name, "pay", q, "->", o.status);
      return o;
    }
    const body = await r.response.clone().text();
    const o: Outcome = {
      q, status: r.response.status, ok: r.response.ok && !r.rejected && !!r.payment, replay: r.payment?.replay ?? r.response.headers.get("x-firstcall-replay"),
      tx: r.payment?.transaction, receiptTx: r.payment?.receipt?.transaction, rejected: r.rejected, stopped: r.stopped,
      serverTiming: r.response.headers.get("server-timing"), body: body.slice(0, 160), nonce: r.payment?.nonce, payer: r.payment?.payer, ms: Date.now() - s,
    };
    say(name, "pay", q, "->", o.status, o.replay ?? "", o.tx ?? "", o.rejected ?? "", `${o.ms} ms`, o.serverTiming ?? "");
    return o;
  };
  return { name, address: acct.address, pay, route, journal, events, now };
}

// ---------- on-chain facts ----------
const bal = (a: Address) => pub.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [a] });
const used = (payer: Address, nonce: Hex) => pub.readContract({ address: TUSD8, abi: tokenAbi, functionName: "authorizationState", args: [payer, nonce] });
const receiptOf = async (h?: string) => {
  if (!h) return null;
  try {
    const r = await pub.getTransactionReceipt({ hash: h as Hex });
    return { status: r.status, block: Number(r.blockNumber) };
  } catch {
    return "no receipt (never mined)";
  }
};
const facNonce = async () => ({
  latest: Number(BigInt(await rpc<Hex>("eth_getTransactionCount", [ctx.facilitator, "latest"]))),
  pending: Number(BigInt(await rpc<Hex>("eth_getTransactionCount", [ctx.facilitator, "pending"]))),
});
const facTxs = async (fromBlock: number) => {
  const head = Number(await pub.getBlockNumber());
  const out: { block: number; nonce: number; hash: string; gasPrice: string; status?: string }[] = [];
  for (let b = fromBlock; b <= head; b++) {
    const blk = await pub.getBlock({ blockNumber: BigInt(b), includeTransactions: true });
    for (const t of blk.transactions)
      if (getAddress(t.from) === ctx.facilitator) {
        const r = await pub.getTransactionReceipt({ hash: t.hash });
        out.push({ block: b, nonce: t.nonce, hash: t.hash, gasPrice: `${Number(t.gasPrice) / 1e9} gwei`, status: r.status });
      }
  }
  return out;
};
const pool = async () => {
  const c = await rpc<any>("txpool_content", []);
  const pick = (part: Record<string, Record<string, any>>) => {
    const mine = Object.entries(part ?? {}).find(([a]) => getAddress(a) === ctx.facilitator)?.[1] ?? {};
    return Object.values(mine).map((t: any) => ({ nonce: Number(BigInt(t.nonce)), hash: t.hash, gasPrice: `${Number(BigInt(t.gasPrice)) / 1e9} gwei` }));
  };
  return { pending: pick(c.pending), queued: pick(c.queued) };
};
async function waitFor(what: string, cond: () => Promise<boolean>, ms = 30_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return true;
    await sleep(250);
  }
  say("timed out waiting for", what);
  return false;
}
const stats = async (i: Instance) => {
  try {
    return ((await (await fetch(`${i.url}/__stats`)).json()) as { serviceRuns: number }).serviceRuns;
  } catch {
    return "instance gone";
  }
};
const journalFacts = async (a: Agent) =>
  Promise.all(
    a.journal.all().map(async (j) => ({ index: j.index, payer: j.envelope, nonce: j.nonce, validBefore: j.validBefore, usedOnChain: await used(j.envelope, j.nonce) })),
  );

const results: Record<string, unknown> = {};
const record = (id: string, data: unknown) => {
  results[id] = data;
  writeFileSync(resolve(OUT, `${id}.json`), JSON.stringify(data, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n");
};

// ======================= scenarios =======================
const S: Record<string, () => Promise<void>> = {};

S.S0 = async () => {
  say("S0 baseline: healthy RPC, one instance, one sponsored and one own-funds payment");
  const { inst: A } = await instance("S0-A");
  const a1 = await agent(0, "sponsored");
  const a3 = await agent(2, "own");
  a1.route.base = a3.route.base = A.url;
  const block = Number(await pub.getBlockNumber());
  const m0 = await bal(ctx.merchant);
  const r1 = await a1.pay("s0-sponsored");
  const r3 = await a3.pay("s0-own");
  record("S0", { r1, r3, merchantDelta: (await bal(ctx.merchant)) - m0, facTxs: await facTxs(block + 1), serviceRuns: await stats(A), journal1: await journalFacts(a1), journal3: await journalFacts(a3) });
};


const hangNonceAndGas = (p: Proxy) => {
  p.faults.hang.add("eth_getTransactionCount");
  p.faults.hang.add("eth_gasPrice");
};
const tracked = <T>(p: Promise<T>) => {
  const t = { done: false, value: undefined as T | undefined, p };
  p.then((v) => ((t.done = true), (t.value = v)));
  return t;
};
const proxyNotes = (p: Proxy) => p.log.filter((l) => l.note || ["eth_sendRawTransaction", "eth_getTransactionCount", "eth_gasPrice"].includes(l.method));

S.S1 = async () => {
  say("S1 stale explorer: eth_getTransactionCount + eth_gasPrice stall on a cold instance, explorer one tx behind");
  const { inst: W } = await instance("S1-W");
  const a1 = await agent(0, "sponsored");
  a1.route.base = W.url;
  await a1.pay("s1-warm");
  const { inst: B, proxy: pB } = await instance("S1-B");
  hangNonceAndGas(pB);
  ctx.explorer.ctl.lag = 1;
  const a2 = await agent(1, "sponsored");
  a2.route.base = B.url;
  const block = Number(await pub.getBlockNumber()) + 1;
  const m0 = await bal(ctx.merchant);
  const n0 = await facNonce();
  const r1 = await a2.pay("s1");
  const afterFirst = { facNonce: await facNonce(), pool: await pool(), journal: await journalFacts(a2) };
  const r2 = await a2.pay("s1");
  ctx.explorer.ctl.lag = 0;
  const r3 = await a2.pay("s1");
  record("S1", {
    facNonceBefore: n0, r1, afterFirst, r2, r3, merchantDelta: (await bal(ctx.merchant)) - m0, facTxs: await facTxs(block),
    journal: await journalFacts(a2), serviceRunsB: await stats(B), explorerHits: ctx.explorer.ctl.hits, proxyB: proxyNotes(pB),
  });
};

async function replacementRace(id: string, bGas: "stalled" | "answered") {
  const { inst: A, proxy: pA } = await instance(`${id}-A`);
  const a1 = await agent(0, "sponsored");
  const a2 = await agent(1, "sponsored");
  a1.route.base = A.url;
  await a1.pay(`${id}-warm`);
  const { inst: B, proxy: pB } = await instance(`${id}-B`);
  pB.faults.hang.add("eth_getTransactionCount");
  if (bGas === "stalled") pB.faults.hang.add("eth_gasPrice");
  a2.route.base = B.url;
  const block = Number(await pub.getBlockNumber()) + 1;
  const m0 = await bal(ctx.merchant);
  const e0 = await bal(ctx.envelope);
  await rpc("anvil_setAutomine", [false]);
  const pa = tracked(a1.pay(`${id}-a`));
  await waitFor("A's tx in pool", async () => (await pool()).pending.length > 0);
  const poolAfterA = await pool();
  say("pool after A", JSON.stringify(poolAfterA));
  const pb = tracked(a2.pay(`${id}-b`));
  await waitFor("B's send to finish", async () => pB.log.some((l) => l.method === "eth_sendRawTransaction") || pb.done, 45_000);
  await sleep(500);
  const poolAfterB = await pool();
  say("pool after B", JSON.stringify(poolAfterB));
  await rpc("evm_mine", []);
  await rpc("anvil_setAutomine", [true]);
  const [ra, rb] = await Promise.all([pa.p, pb.p]);
  const a1Journal = await journalFacts(a1);
  const a2Journal = await journalFacts(a2);
  const facts = {
    aTxReceipt: await receiptOf(ra.tx),
    bTxReceipt: await receiptOf(rb.tx),
    merchantDelta: (await bal(ctx.merchant)) - m0,
    envelopeDelta: e0 - (await bal(ctx.envelope)),
    facTxs: await facTxs(block),
    serviceRunsA: await stats(A),
    serviceRunsB: await stats(B),
  };
  say("facts", JSON.stringify(facts, (_, v) => (typeof v === "bigint" ? v.toString() : v)));
  // What the agent does next for the same request: plan says resend (its authorization is unused and valid).
  const retrySame = await a1.pay(`${id}-a`);
  const usedAfterRetry = await journalFacts(a1);
  record(id, { ra, rb, poolAfterA, poolAfterB, facts, a1Journal, a2Journal, retrySameInstance: retrySame, usedAfterRetry, proxyA: proxyNotes(pA), proxyB: proxyNotes(pB) });
}
S.S2 = () => (say("S2 cross-instance: cold B in an RPC stall takes the explorer nonce (pending tx not indexed) and 1.1 gwei"), replacementRace("S2", "stalled"));
S.S3 = () => (say("S3 control: same race but B's eth_gasPrice answers 1 gwei (no price bump)"), replacementRace("S3", "answered"));

S.S4 = async () => {
  say("S4 cross-instance: warm A's cached nonce goes stale after B settles");
  const { inst: A } = await instance("S4-A");
  const { inst: B } = await instance("S4-B");
  const a1 = await agent(0, "sponsored");
  const a2 = await agent(1, "sponsored");
  a1.route.base = A.url;
  a2.route.base = B.url;
  const block = Number(await pub.getBlockNumber()) + 1;
  const m0 = await bal(ctx.merchant);
  const w = await a1.pay("s4-warm");
  const b = await a2.pay("s4-b");
  const r1 = await a1.pay("s4-a");
  const j1 = await journalFacts(a1);
  const r2 = await a1.pay("s4-a");
  record("S4", { w, b, r1, journalAfterFail: j1, r2, journal: await journalFacts(a1), merchantDelta: (await bal(ctx.merchant)) - m0, facTxs: await facTxs(block), serviceRunsA: await stats(A) });
};

S.S5 = async () => {
  say("S5 one instance, four simultaneous payments (2 sponsored, 2 own-funds)");
  const { inst: A } = await instance("S5-A");
  const ags = [await agent(0, "sponsored"), await agent(1, "sponsored"), await agent(2, "own"), await agent(3, "own")];
  for (const a of ags) a.route.base = A.url;
  const block = Number(await pub.getBlockNumber()) + 1;
  const m0 = await bal(ctx.merchant);
  const rs = await Promise.all(ags.map((a, i) => a.pay(`s5-${i}`)));
  record("S5", { rs, merchantDelta: (await bal(ctx.merchant)) - m0, facTxs: await facTxs(block), serviceRuns: await stats(A) });
};

S.S10 = async () => {
  say("S10 eth_gasPrice stalled (nonce fine): four simultaneous payments on one instance");
  const { inst: A, proxy: pA } = await instance("S10-A");
  pA.faults.hang.add("eth_gasPrice");
  const ags = [await agent(0, "sponsored"), await agent(1, "sponsored"), await agent(2, "own"), await agent(3, "own")];
  for (const a of ags) a.route.base = A.url;
  const block = Number(await pub.getBlockNumber()) + 1;
  const rs = await Promise.all(ags.map((a, i) => a.pay(`s10-${i}`)));
  record("S10", { rs, facTxs: await facTxs(block), note: "ms = agent-observed time per request; Vercel maxDuration for these routes is 60 s" });
};

S.S6 = async () => {
  say("S6 eth_sendRawTransaction accepted by the node but answered with an error (-32602)");
  const { inst: A, proxy: pA } = await instance("S6-A");
  const { inst: B } = await instance("S6-B");
  const a1 = await agent(0, "sponsored");
  const a3 = await agent(2, "own");
  a1.route.base = a3.route.base = A.url;
  const block = Number(await pub.getBlockNumber()) + 1;
  const m0 = await bal(ctx.merchant);
  const own0 = await bal(a3.address);
  pA.faults.failAfterForward.set("eth_sendRawTransaction", 1);
  const s1 = await a1.pay("s6-s");
  const s1j = await journalFacts(a1);
  const s2 = await a1.pay("s6-s");
  pA.faults.failAfterForward.set("eth_sendRawTransaction", 1);
  const o1 = await a3.pay("s6-o");
  const o1j = await journalFacts(a3);
  const o2 = await a3.pay("s6-o");
  a3.route.base = B.url;
  const o3 = await a3.pay("s6-o");
  record("S6", {
    sponsored: { first: s1, journalAfterFirst: s1j, retry: s2, plans: a1.events.filter((e) => e.type === "plan") },
    own: { first: o1, journalAfterFirst: o1j, retrySameInstance: o2, retryOtherInstance: o3, plans: a3.events.filter((e) => e.type === "plan"), ownBalanceDelta: (await bal(a3.address)) - own0 },
    merchantDelta: (await bal(ctx.merchant)) - m0, facTxs: await facTxs(block), serviceRunsA: await stats(A), serviceRunsB: await stats(B), proxyA: proxyNotes(pA),
  });
};

S.S7 = async () => {
  say("S7 restart mid-settlement: whole RPC unreachable right after the send, instance killed at maxDuration (12 s stand-in for 60 s)");
  const { inst: B } = await instance("S7-B");
  const a1 = await agent(0, "sponsored");
  const a3 = await agent(2, "own");
  const block = Number(await pub.getBlockNumber()) + 1;
  const m0 = await bal(ctx.merchant);
  const own0 = await bal(a3.address);
  const out: Record<string, unknown> = {};
  for (const [label, ag, q] of [["own", a3, "s7-o"], ["sponsored", a1, "s7-s"]] as const) {
    const { inst: A, proxy: pA } = await instance(`S7-A-${label}`, { R5_MAX_DURATION_MS: "12000" });
    ag.route.base = A.url;
    pA.faults.downAfter = "eth_sendRawTransaction";
    const first = await ag.pay(q);
    const code = await A.exited;
    const j = await journalFacts(ag);
    ag.route.base = B.url;
    const retry = await ag.pay(q);
    const retry2 = await ag.pay(q);
    out[label] = { first, instanceExit: code, journalAfterKill: j, retry, retry2, plans: ag.events.filter((e) => e.type === "plan"), proxyA: proxyNotes(pA) };
  }
  record("S7", { ...out, ownBalanceDelta: (await bal(a3.address)) - own0, merchantDelta: (await bal(ctx.merchant)) - m0, facTxs: await facTxs(block), serviceRunsB: await stats(B) });
};

S.S7b = async () => {
  say("S7b restart while the tx is still pending; the agent retries on another instance before it mines");
  const { inst: A } = await instance("S7b-A", { R5_MAX_DURATION_MS: "8000" });
  const { inst: B } = await instance("S7b-B");
  const a1 = await agent(0, "sponsored");
  a1.route.base = A.url;
  const block = Number(await pub.getBlockNumber()) + 1;
  const m0 = await bal(ctx.merchant);
  await rpc("anvil_setAutomine", [false]);
  const first = await a1.pay("s7b");
  await A.exited;
  const poolAfterKill = await pool();
  a1.route.base = B.url;
  const p2 = tracked(a1.pay("s7b"));
  await waitFor("second tx in pool", async () => (await pool()).pending.length >= 2 || p2.done, 30_000);
  const poolBeforeMine = await pool();
  await rpc("evm_mine", []);
  await rpc("anvil_setAutomine", [true]);
  const second = await p2.p;
  const third = await a1.pay("s7b");
  record("S7b", { first, poolAfterKill, second, poolBeforeMine, third, journal: await journalFacts(a1), merchantDelta: (await bal(ctx.merchant)) - m0, facTxs: await facTxs(block), serviceRunsB: await stats(B), plans: a1.events.filter((e) => e.type === "plan") });
};

S.S8 = async () => {
  say("S8 nonce gap: explorer lists a nonce that never mined (too high by one); does the gap heal?");
  const { inst: A } = await instance("S8-A");
  const a1 = await agent(0, "sponsored");
  const a2 = await agent(1, "sponsored");
  a1.route.base = A.url;
  await a1.pay("s8-warm");
  const block = Number(await pub.getBlockNumber()) + 1;
  const n0 = await facNonce();
  const { inst: C, proxy: pC } = await instance("S8-C");
  pC.faults.hang.add("eth_getTransactionCount");
  ctx.explorer.ctl.maxNonce = n0.latest; // claims nonce N exists -> C derives N+1
  a2.route.base = C.url;
  const pc = tracked(a2.pay("s8-c"));
  await waitFor("C's send", async () => pC.log.some((l) => l.method === "eth_sendRawTransaction"), 30_000);
  await sleep(1500);
  const afterC = { pool: await pool(), facNonce: await facNonce(), cResolved: pc.done };
  say("after C", JSON.stringify(afterC));
  ctx.explorer.ctl.maxNonce = null;
  // A fresh healthy instance looks the nonce up from RPC "pending".
  const { inst: D } = await instance("S8-D");
  const a4 = await agent(3, "own");
  a4.route.base = D.url;
  const pd = tracked(a4.pay("s8-d"));
  await sleep(15_000);
  const afterD = { pool: await pool(), facNonce: await facNonce(), cResolved: pc.done, dResolved: pd.done, d: pd.value };
  say("after D", JSON.stringify(afterD));
  // A further payment on warm A (cached nonce N) shows what a warm instance does.
  const pa = tracked(a1.pay("s8-a"));
  await sleep(15_000);
  const afterA = { pool: await pool(), facNonce: await facNonce(), cResolved: pc.done, dResolved: pd.done, aResolved: pa.done, a: pa.value, c: pc.value, d: pd.value };
  say("after A", JSON.stringify(afterA));
  record("S8", { n0, afterC, afterD, afterA, facTxs: await facTxs(block), serviceRuns: { C: await stats(C), D: await stats(D), A: await stats(A) } });
};


S.S9 = async () => {
  say("S9 duplicate charge: settlement stuck behind a nonce gap outlives the authorization by the agent's clock, then mines");
  const { inst: A } = await instance("S9-A");
  const a1 = await agent(0, "sponsored");
  a1.route.base = A.url;
  await a1.pay("s9-warm");
  const block = Number(await pub.getBlockNumber()) + 1;
  const n0 = await facNonce();
  const own0 = await bal(privateKeyToAccount(ctx.keys.agents[2]).address);
  const m0 = await bal(ctx.merchant);
  // C: cold, eth_getTransactionCount stalled, explorer lists a ghost "pending" tx at nonce N (as Aevum's does).
  const { inst: C, proxy: pC } = await instance("S9-C", { R5_MAX_DURATION_MS: "14000" });
  pC.faults.hang.add("eth_getTransactionCount");
  ctx.explorer.ctl.maxNonce = n0.latest;
  const a3 = await agent(2, "own");
  a3.route.base = C.url;
  const first = await a3.pay("s9");
  await C.exited;
  ctx.explorer.ctl.maxNonce = null;
  const poolAfterC = await pool();
  // The agent comes back after its authorization's validBefore (time-compressed: its clock is moved +310 s).
  a3.now.skew = 310;
  const { inst: D } = await instance("S9-D");
  a3.route.base = D.url;
  const pd = tracked(a3.pay("s9"));
  await sleep(12_000);
  const poolAfterD = await pool();
  const dDone = pd.done;
  // Fill whatever gap is left the way a later settlement would (stand-in: a 0-value self-transfer at nonce N).
  const { createWalletClient, http: httpT } = await import("viem");
  const { aevum } = await import("@firstcall/sdk");
  const fac = createWalletClient({ account: privateKeyToAccount(ctx.keys.facilitator), chain: aevum, transport: httpT("http://127.0.0.1:8545") });
  let filler: string | null = null;
  const nNow = await facNonce();
  if ((await pool()).queued.length) {
    filler = await fac.sendTransaction({ to: ctx.facilitator, value: 0n, nonce: nNow.latest, gasPrice: 1_000_000_000n, type: "legacy", gas: 21000n });
  }
  const second = await pd.p;
  await sleep(2000);
  record("S9", {
    n0, first, poolAfterC, dDoneBeforeFill: dDone, poolAfterD, filler, second, journal: await journalFacts(a3),
    ownBalanceDelta: (await bal(privateKeyToAccount(ctx.keys.agents[2]).address)) - own0, merchantDelta: (await bal(ctx.merchant)) - m0,
    facTxs: await facTxs(block), plans: a3.events.filter((e) => e.type === "plan"), serviceRunsD: await stats(D),
  });
};

// ---------------------------------------------------------
async function main() {
  const want = process.argv.slice(2);
  say("setting up fork campaign");
  const s = await setupFork();
  const explorer = await startExplorer(8599);
  ctx = { ...s, merchant: privateKeyToAccount(s.keys.merchant).address, facilitator: privateKeyToAccount(s.keys.facilitator).address, explorer };
  say("treasury", ctx.treasury, "envelope", ctx.envelope, "merchant", ctx.merchant, "facilitator", ctx.facilitator);
  for (const id of want.length ? want : Object.keys(S)) {
    say(`===== ${id} =====`);
    try {
      await S[id]();
    } catch (e) {
      say(id, "FAILED", e);
      record(`${id}-error`, { error: String((e as Error).stack ?? e) });
    }
    await cleanup();
  }
  explorer.close();
  say("done");
  process.exit(0);
}
main();
