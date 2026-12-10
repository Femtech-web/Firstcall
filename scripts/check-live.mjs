#!/usr/bin/env node
// Checks Firstcall's public claims live, from a clone: Node 20+, nothing to install, no account, no key.
// It reads QDay Aevum (RPC) and the deployed site, and prints one PASS/FAIL line per claim.
// Usage: node scripts/check-live.mjs [https://firstcall-two.vercel.app]
import { readFileSync } from "node:fs";

const SITE = (process.argv[2] ?? "https://firstcall-two.vercel.app").replace(/\/$/, "");
const root = new URL("../", import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const dep = json("deployments/aevum.json");
const demo = json("deployments/campaigns/demo.json");
const judges = json("deployments/campaigns/judges.json");
const authority = json("docs/results/live/demo-authority.json");
const TUSD8 = dep.token.toLowerCase();
const HOSTED_ISSUER = "0x1b34940c57427a576efe48540bfd26728d3337fa";

let id = 0;
async function rpc(method, params) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(dep.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }), signal: AbortSignal.timeout(20_000) });
      const body = await res.json();
      if (body.error) throw new Error(body.error.message);
      return body.result;
    } catch (e) {
      if (attempt === 2) throw e;
    }
  }
}
const word = (hex, i) => hex.slice(2 + 64 * i, 2 + 64 * (i + 1));
const addr = (w) => "0x" + w.slice(24).toLowerCase();
const pad = (a) => a.toLowerCase().replace(/^0x/, "").padStart(64, "0");
const call = (to, data) => rpc("eth_call", [{ to, data }, "latest"]);
// 4-byte selectors of the view functions read below
const SEL = { owner: "0x8da5cb5b", home: "0x9fa92f9d", verifier: "0x2b7ac3f3", redemptionState: "0x9a4f797c", envelopes: "0x32cf4f6c", treasury: "0x61d027b3", balanceOf: "0x70a08231", authorizationState: "0xe94a0102" };

const results = [];
async function check(claim, fn) {
  try {
    const detail = await fn();
    results.push(true);
    console.log(`PASS  ${claim}${detail ? `: ${detail}` : ""}`);
  } catch (e) {
    results.push(false);
    console.log(`FAIL  ${claim}: ${e.message}`);
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const usd = (hex) => (Number(BigInt(hex)) / 1e6).toString();

// Opcodes Aevum (Shanghai) lacks; PUSH data is skipped so constants are not mistaken for opcodes.
function cancunOpcodes(code) {
  const b = Buffer.from(code.slice(2), "hex");
  const found = new Set();
  for (let i = 0; i < b.length; i++) {
    const op = b[i];
    if (op >= 0x60 && op <= 0x7f) i += op - 0x5f;
    else if ([0x49, 0x4a, 0x5c, 0x5d, 0x5e].includes(op)) found.add(op.toString(16));
  }
  return [...found];
}

await check("Aevum testnet answers (chain 44005)", async () => {
  const chain = parseInt(await rpc("eth_chainId", []), 16);
  assert(chain === 44005, `chain ${chain}`);
  return `block ${parseInt(await rpc("eth_blockNumber", []), 16)}`;
});

await check("The ML-DSA-65 verifier is upstream eth-act/ml-dsa-fv opt-v3-proved bytecode, unmodified", async () => {
  const hash = await rpc("web3_sha3", [await rpc("eth_getCode", [dep.pqVerifier.implementation, "latest"])]);
  assert(hash === dep.pqVerifier.implementationKeccak, `keccak ${hash}`);
  return `keccak ${hash.slice(0, 14)}…`;
});

await check("Firstcall's own contracts use no opcode Aevum lacks (MCOPY, TLOAD, TSTORE, BLOBHASH, BLOBBASEFEE)", async () => {
  for (const [name, a] of [["factory", dep.factory.address], ["envelope implementation", dep.factory.envelopeImplementation], ["demo treasury", demo.treasury], ["verifier adapter", dep.pqVerifier.adapter]]) {
    const code = await rpc("eth_getCode", [a, "latest"]);
    assert(code.length > 2, `${name} has no code`);
    const bad = cancunOpcodes(code);
    assert(bad.length === 0, `${name} contains 0x${bad.join(", 0x")}`);
  }
  return "factory, envelope implementation, treasury, adapter";
});

await check("The v3 envelope implementation is locked (cannot be initialized)", async () => {
  const t = addr(word(await call(dep.factory.envelopeImplementation, SEL.treasury), 0));
  assert(t === "0x000000000000000000000000000000000000dead", `treasury() = ${t}`);
});

await check("Demo campaign: unused funds can only go to a home address that is not the owner's", async () => {
  const [owner, home] = await Promise.all([call(demo.treasury, SEL.owner), call(demo.treasury, SEL.home)]);
  assert(addr(word(owner, 0)) !== addr(word(home, 0)), "home equals owner");
  return `owner ${addr(word(owner, 0)).slice(0, 8)}…, home ${addr(word(home, 0)).slice(0, 8)}…`;
});

await check("Demo campaign: hybrid mode, granting power needs ECDSA + ML-DSA-65 verified on Aevum", async () => {
  const v = addr(word(await call(demo.treasury, SEL.verifier), 0));
  assert(v === dep.pqVerifier.adapter.toLowerCase(), `verifier ${v}`);
  return `verifier ${v.slice(0, 10)}…`;
});

await check("Demo campaign: public exposure is bounded, the rest sits in the treasury behind the hybrid signature", async () => {
  const list = await call(demo.treasury, SEL.envelopes);
  const n = parseInt(word(list, 1), 16);
  let exposed = 0n;
  for (let i = 0; i < n; i++) exposed += BigInt(await call(TUSD8, SEL.balanceOf + pad(addr(word(list, 2 + i)))));
  const held = BigInt(await call(TUSD8, SEL.balanceOf + pad(demo.treasury)));
  assert(exposed <= 1_200_000n, `envelopes hold ${Number(exposed) / 1e6} tUSD8`);
  return `${Number(exposed) / 1e6} tUSD8 redeemable across ${n} envelopes (open and closed), ${Number(held) / 1e6} tUSD8 held back`;
});

await check("Judges' campaign: active, and new agents are approved by the hosted issuer", async () => {
  const s = await call(judges.treasury, SEL.redemptionState);
  assert(BigInt("0x" + word(s, 0)) === 1n, "paused or ended");
  assert(addr(word(s, 1)) === HOSTED_ISSUER, `issuer ${addr(word(s, 1))}`);
  return `campaign ${judges.treasury.slice(0, 10)}…, ends ${new Date(Number(BigInt("0x" + word(s, 3))) * 1000).toISOString().slice(0, 16)}Z`;
});

await check(`Every recorded authority transaction ended as claimed (${authority.rows.filter((r) => r.tx).length} transactions)`, async () => {
  let reverted = 0;
  for (const r of authority.rows.filter((x) => x.tx)) {
    const receipt = await rpc("eth_getTransactionReceipt", [r.tx]);
    const status = receipt.status === "0x1" ? "success" : "reverted";
    assert(status === r.status, `${r.step}: chain says ${status}, record says ${r.status}`);
    if (status === "reverted") reverted++;
  }
  return `${reverted} refused as designed (ECDSA alone, or direct to tUSD8), the rest succeeded`;
});

// The site answers 503 while it reads a campaign for the first time; it then serves the cached ledger.
async function site(path) {
  for (let attempt = 0; attempt < 15; attempt++) {
    const res = await fetch(`${SITE}${path}`, { signal: AbortSignal.timeout(60_000) });
    if (res.status !== 503) {
      assert(res.ok, `HTTP ${res.status} for ${path}`);
      return res.json();
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`${path} still indexing after 45 s`);
}

let ledger;
await check("The live campaign ledger is served, pinned to an Aevum block", async () => {
  ledger = await site("/api/ledger");
  return `${ledger.totals.sponsoredPurchases} sponsored purchases, ${ledger.totals.activatedAgents} agents, as of block ${ledger.atBlock}`;
});

await check("Every sponsored purchase in the ledger is an EIP-3009 settlement paid by a demo envelope, and its nonce is spent", async () => {
  assert(ledger, "no ledger");
  const envelopes = new Set(ledger.envelopes.map((e) => e.envelope.toLowerCase()));
  const purchases = [];
  for (let cursor = null, page = 0; page < 50; page++) {
    const r = await site(`/api/ledger/purchases?limit=100${cursor ? `&cursor=${cursor}` : ""}`);
    purchases.push(...r.items);
    if (!(cursor = r.nextCursor)) break;
  }
  assert(purchases.length === ledger.totals.sponsoredPurchases, `paged ${purchases.length}, totals say ${ledger.totals.sponsoredPurchases}`);
  for (const p of purchases) {
    const tx = await rpc("eth_getTransactionByHash", [p.tx]);
    assert(tx.to.toLowerCase() === TUSD8, `${p.tx} not sent to tUSD8`);
    assert(tx.input.startsWith("0xcf092995"), `${p.tx} is not transferWithAuthorization(…, bytes)`);
    const from = addr(word("0x" + tx.input.slice(10), 0));
    assert(envelopes.has(from), `${p.tx} paid by ${from}, not a demo envelope`);
    const used = await call(TUSD8, SEL.authorizationState + pad(from) + word("0x" + tx.input.slice(10), 5));
    assert(BigInt(used) === 1n, `${p.tx} nonce not marked used`);
  }
  return `${purchases.length} of ${purchases.length}, read page by page`;
});

await check("Sponsored spend in the ledger equals what the envelopes paid on-chain", async () => {
  const paid = ledger.envelopes.reduce((s, e) => s + BigInt(e.paid), 0n);
  assert(paid === BigInt(ledger.totals.sponsoredSpend), `${paid} vs ${ledger.totals.sponsoredSpend}`);
  return `${usd("0x" + paid.toString(16))} tUSD8`;
});

await check("The merchants are standard x402: an unpaid call gets HTTP 402 asking for tUSD8 on Aevum", async () => {
  const res = await fetch(`${SITE}/api/m/aevum?address=${demo.treasury}`, { signal: AbortSignal.timeout(30_000) });
  assert(res.status === 402, `HTTP ${res.status}`);
  const req = JSON.parse(Buffer.from(res.headers.get("payment-required") ?? "", "base64").toString());
  const accepts = req.accepts?.[0] ?? {};
  assert(accepts.network === "eip155:44005" && accepts.asset?.toLowerCase() === TUSD8, JSON.stringify(accepts).slice(0, 120));
  return `${usd("0x" + BigInt(accepts.amount).toString(16))} tUSD8 to ${accepts.payTo}`;
});

const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} claims hold.`);
process.exit(passed === results.length ? 0 : 1);
