// Round 4 examiner: an outside developer's own sponsored-payment agent, written from the public docs.
// Usage:
//   node agent.mjs new  [lookupAddress]   fresh key -> access pass -> one paid call
//   node agent.mjs again <lookupAddress>  same agent + pass, a different request (counts toward the quota)
//   node agent.mjs badinvite              ask the issuer for a pass with an invalid invite code
// State (agent key, voucher, journal) lives in ./state.json next to the working directory, never in the repo.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createPublicClient, formatUnits, http, parseEventLogs, erc20Abi } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  AEVUM_RPC, PersistentJournal, TUSD8, aevum, createFirstcallFetch, tokenAbi, verifyDeliveryReceipt, txUrl,
} from "@firstcall/sdk";

const BASE = process.env.FIRSTCALL_URL ?? "https://firstcall-two.vercel.app";
const STATE = process.env.STATE_FILE ?? "./state.json";
const [mode = "new", arg] = process.argv.slice(2);
const t0 = Date.now();
const log = (...a) => console.log(`[+${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

const publicClient = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { timeout: 60_000 }) });

async function askIssuer(beneficiary, invite) {
  const s = Date.now();
  const res = await fetch(`${BASE}/api/issuer/voucher`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ beneficiary, invite }),
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = { raw: text }; }
  log(`issuer: HTTP ${res.status} in ${((Date.now() - s) / 1000).toFixed(1)} s`, JSON.stringify(body));
  return { res, body };
}

if (mode === "badinvite") {
  const probe = privateKeyToAccount(generatePrivateKey());
  await askIssuer(probe.address, "not-a-real-invite-code");
  process.exit(0);
}

let state = existsSync(STATE) && mode !== "new" ? JSON.parse(readFileSync(STATE, "utf8")) : null;
if (!state) state = { key: generatePrivateKey(), journal: [], voucher: null };
const agent = privateKeyToAccount(state.key);
const persist = () => writeFileSync(STATE, JSON.stringify(state, null, 2));
persist();

const balances = async () => {
  const [usd, gas] = await Promise.all([
    publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [agent.address] }),
    publicClient.getBalance({ address: agent.address }),
  ]);
  return `${formatUnits(usd, 6)} tUSD8, ${formatUnits(gas, 18)} tQDAY`;
};

log(`agent ${agent.address} (${mode === "new" ? "brand-new key" : "existing key"})`);
log(`balance before: ${await balances()}`);

if (!state.voucher) {
  const { res, body } = await askIssuer(agent.address, "firstcall-demo");
  if (!res.ok) { log(`no access pass, stopping`); process.exit(2); }
  state.voucher = body.voucher;
  persist();
}
log(`voucher: campaign ${state.voucher.treasury}, beneficiary ${state.voucher.beneficiary}, expires ${new Date(state.voucher.expiry * 1000).toISOString()}, issuer epoch ${state.voucher.issuerEpoch}`);

const journal = new PersistentJournal(state.journal, (all) => { state.journal = all; persist(); });
const paidFetch = createFirstcallFetch({
  publicClient, agent, voucher: state.voucher, journal,
  onEvent: (e) => log(`event ${e.type}`, JSON.stringify(e, (_, v) => (typeof v === "bigint" ? v.toString() : v)).slice(0, 300)),
});

const lookup = arg ?? "0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b";
const url = `${BASE}/api/m/aevum?address=${lookup}`;
const started = Date.now();
let out;
try {
  out = await paidFetch(url);
} catch (e) {
  log(`paidFetch threw after ${((Date.now() - started) / 1000).toFixed(1)} s: ${e?.message ?? e}`);
  process.exit(3);
}
const { response, payment, stopped, rejected } = out;
const bodyText = await response.text();
log(`HTTP ${response.status} after ${((Date.now() - started) / 1000).toFixed(1)} s${stopped ? `; stopped: ${stopped}` : ""}${rejected ? `; rejected: ${rejected}` : ""}`);
log(`body: ${bodyText.slice(0, 600)}`);
if (!response.ok) {
  for (const [k, v] of response.headers) if (/payment|x402|error|server-timing|retry/i.test(k)) {
    let shown = v;
    try { shown = Buffer.from(v, "base64").toString("utf8"); if (!shown.startsWith("{")) shown = v; } catch {}
    log(`header ${k}: ${shown.slice(0, 800)}`);
  }
}
if (!payment) { log(`balance after: ${await balances()}`); process.exit(response.ok ? 0 : 4); }

log(`payment: ${JSON.stringify(payment, null, 1)}`);
if (payment.receipt) log(`receipt signature valid for merchant ${payment.receipt.merchant}: ${await verifyDeliveryReceipt(payment.receipt)}`);

// Read the settlement myself: who sent tUSD8 to whom.
const rc = await publicClient.waitForTransactionReceipt({ hash: payment.transaction, timeout: 120_000 });
const transfers = parseEventLogs({ abi: erc20Abi, logs: rc.logs, eventName: "Transfer" }).filter((l) => l.address.toLowerCase() === TUSD8.toLowerCase());
log(`chain: tx ${rc.status} in block ${rc.blockNumber}, gas ${rc.gasUsed}, submitted by ${rc.from}`);
for (const t of transfers) log(`chain: tUSD8 Transfer ${t.args.from} -> ${t.args.to} ${formatUnits(t.args.value, 6)}`);
log(`explorer: ${txUrl(payment.transaction)}`);
log(`verify:   ${BASE}/verify?tx=${payment.transaction}`);
log(`balance after: ${await balances()}`);
