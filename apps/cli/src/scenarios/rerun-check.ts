// AC-13: replays every paid request of a recorded conversion run with the same agent and journal, and checks
// that each is served under the same settlement transaction and that no balance moved.
// Usage: pnpm firstcall rerun-check <run-file under docs/results/live> <agent-role>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Address } from "viem";
import { PersistentJournal, TUSD8, createFirstcallFetch, requestHash, signVoucher, tokenAbi, treasuryAbi, type SpendAuthorization } from "@firstcall/sdk";
import { ROOT, account, nowSeconds, publicClient, readJson, writeJson } from "../env.ts";

const file = process.argv[2];
const agent = account(process.argv[3] ?? "agent-4");
const base = process.env.FIRSTCALL_BASE ?? "http://localhost:3000";
const run = readJson<{ steps: { step: string; payment: { transaction?: string; mode: string; requestHash?: string } | null }[]; spendAuthorization: SpendAuthorization; events: { type: string; url?: string }[] }>(
  `docs/results/live/${file}`,
);
const campaign = readJson<{ treasury: Address }>("deployments/campaigns/demo.json");
const journalFile = resolve(ROOT, `.firstcall/journal-${agent.address}.json`);
const journal = new PersistentJournal(existsSync(journalFile) ? JSON.parse(readFileSync(journalFile, "utf8")) : [], (all) => writeFileSync(journalFile, JSON.stringify(all, null, 2)));
const epoch = Number(await publicClient.readContract({ address: campaign.treasury, abi: treasuryAbi, functionName: "issuerEpoch" }));
const voucher = await signVoucher(account("issuer"), { treasury: campaign.treasury, beneficiary: agent.address, expiry: (await nowSeconds()) + 3600, issuerEpoch: epoch });
const paid = createFirstcallFetch({ publicClient: publicClient as never, agent, voucher, spendAuthorization: run.spendAuthorization, journal });

const envelopes = await publicClient.readContract({ address: campaign.treasury, abi: treasuryAbi, functionName: "envelopes" });
const balances = async () =>
  Promise.all([agent.address, ...envelopes].map((a) => publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [a] })));
const before = await balances();

// The paid requests of the run, in order, with the transaction each settled under.
const urls = run.events.filter((e) => e.type === "402").map((e) => e.url!);
const paidSteps = run.steps.filter((s) => s.payment?.transaction);
// The agent kept the receipts it was given in run 1 (they are in the run record).
for (const s of paidSteps) journal.attachReceipt((s.payment as unknown as { nonce: `0x${string}` }).nonce, (s.payment as unknown as { receipt: unknown }).receipt);
const seen = new Map<string, string>();
const results: { url: string; ok: boolean; tx?: string; expected?: string }[] = [];
const paidHashes = new Set(paidSteps.map((s) => s.payment!.requestHash));
for (const url of [...new Set(urls)].filter((u) => paidHashes.has(requestHash({ method: "GET", url: u })))) {
  const r = await paid(url);
  if (!r.response.ok) {
    results.push({ url, ok: false });
    console.log(`FAIL  ${url} → HTTP ${r.response.status}: a paid request was not delivered again`);
    continue;
  }
  await r.response.text();
  const tx = r.payment?.transaction;
  const expected = paidSteps.map((s) => s.payment!.transaction!).find((t) => t === tx);
  results.push({ url, ok: Boolean(tx && expected), tx, expected });
  if (tx) seen.set(url, tx);
  console.log(`${tx && expected ? "PASS" : "FAIL"}  ${url} → served under ${tx} (${r.payment?.replay ?? "no replay marker"})`);
}
const after = await balances();
const unchanged = before.every((b, i) => b === after[i]);
console.log(`${unchanged ? "PASS" : "FAIL"}  agent and envelope tUSD8 balances unchanged by the rerun`);
writeJson(`docs/results/live/demo-rerun-${process.argv[3] ?? "agent-4"}.json`, { at: new Date().toISOString(), source: file, results, balancesBefore: before, balancesAfter: after, unchanged });
process.exit(results.every((r) => r.ok) && unchanged ? 0 : 1);
