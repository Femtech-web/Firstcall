// Runs the counterparty-brief agent against a Firstcall deployment.
// Usage: tsx src/cli.ts --base http://localhost:3000 --invite <code> --address 0x… --url https://…
//        [--key-role agent-1 | --fresh] [--spend-auth path.json] [--out docs/results/live/name.json]
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, http, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { extractReceiptFromResponse } from "@x402/extensions/offer-receipt";
import { AEVUM_RPC, PersistentJournal, aevum, createFirstcallFetch, type SpendAuthorization, type Voucher } from "@firstcall/sdk";
import { runCounterpartyBrief } from "./brief.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const argv = process.argv.slice(2);
const opt = (k: string) => {
  const i = argv.indexOf(k);
  return i >= 0 ? argv[i + 1] : undefined;
};
const base = opt("--base") ?? "http://localhost:3000";

function keyFor(role: string): Hex {
  const line = readFileSync(resolve(ROOT, ".secrets/wallets.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l))
    .find((w) => w.role === role);
  if (!line) throw new Error(`no wallet ${role}`);
  return line.privateKey;
}

const agent = privateKeyToAccount(argv.includes("--fresh") ? generatePrivateKey() : keyFor(opt("--key-role") ?? "agent-1"));
const publicClient = createPublicClient({ chain: aevum, batch: { multicall: true }, transport: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) });

let voucher: Voucher | undefined;
if (opt("--invite")) {
  const res = await fetch(`${base}/api/issuer/voucher`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ beneficiary: agent.address, invite: opt("--invite") }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`voucher refused: ${body.error}`);
  voucher = body.voucher;
}
const spendAuthorization: SpendAuthorization | undefined = opt("--spend-auth")
  ? JSON.parse(readFileSync(resolve(ROOT, opt("--spend-auth")!), "utf8"))
  : undefined;

// Attempts survive restarts, so a re-run reconciles earlier payments instead of signing new ones.
const journalFile = resolve(ROOT, `.firstcall/journal-${agent.address}.json`);
const journal = new PersistentJournal(existsSync(journalFile) ? JSON.parse(readFileSync(journalFile, "utf8")) : [], (all) => {
  mkdirSync(dirname(journalFile), { recursive: true });
  writeFileSync(journalFile, JSON.stringify(all, null, 2));
});

const balance = async () => ({
  tQDAY: (await publicClient.getBalance({ address: agent.address })).toString(),
});
const before = await balance();
const events: unknown[] = [];
const t0 = Date.now();
const paidFetch = createFirstcallFetch({
  publicClient: publicClient as never,
  agent,
  voucher,
  spendAuthorization,
  journal,
  onEvent: (e) => {
    events.push({ ...e, ms: Date.now() - t0 });
    console.log("·", Date.now() - t0, "ms", JSON.stringify(e));
  },
});

const result = await runCounterpartyBrief(
  { baseUrl: base, counterparty: opt("--address") ?? agent.address, documentUrl: opt("--url") ?? "https://qday.io/" },
  paidFetch,
  (res) => extractReceiptFromResponse(res as never),
  (e) => {
    events.push({ ...e, ms: Date.now() - t0 });
    console.log("·", Date.now() - t0, "ms", JSON.stringify(e));
  },
);
console.log("\n" + result.brief);

const out = opt("--out");
if (out) {
  mkdirSync(dirname(resolve(ROOT, out)), { recursive: true });
  writeFileSync(
    resolve(ROOT, out),
    JSON.stringify({ at: new Date().toISOString(), base, agent: agent.address, startingBalance: before, voucher, spendAuthorization, events, ...result }, null, 2) + "\n",
  );
  console.log(`\nwritten ${out}`);
}
