// Live scenario: an activated agent uses up its sponsored quota, is refused own-funds spending until its owner
// authorizes it, then makes a verified self-paid purchase. Usage: pnpm firstcall conversion [campaign]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseUnits, type Address } from "viem";
import {
  PersistentJournal, TUSD8, createFirstcallFetch, signSpendAuthorization, signVoucher, tokenAbi, treasuryAbi, txUrl,
  type FirstcallEvent, type PaidResult,
} from "@firstcall/sdk";
import { ROOT, account, addressOf, nowSeconds, publicClient, readJson, walletClient, writeJson } from "../env.ts";

const name = process.argv[2] ?? "demo";
const base = process.env.FIRSTCALL_BASE ?? "http://localhost:3000";
const campaign = readJson<{ treasury: Address }>(`deployments/campaigns/${name}.json`);
const agentRole = process.argv[3] ?? "agent-1";
const agent = account(agentRole);
const owner = account("agent-owner");
const lookupMerchant = addressOf("merchant-aevum");
const extractMerchant = addressOf("merchant-extract");

const journalFile = resolve(ROOT, `.firstcall/journal-${agent.address}.json`);
const journal = new PersistentJournal(existsSync(journalFile) ? JSON.parse(readFileSync(journalFile, "utf8")) : [], (all) => {
  mkdirSync(dirname(journalFile), { recursive: true });
  writeFileSync(journalFile, JSON.stringify(all, null, 2));
});

const epoch = Number(await publicClient.readContract({ address: campaign.treasury, abi: treasuryAbi, functionName: "issuerEpoch" }));
const voucher = await signVoucher(account("issuer"), { treasury: campaign.treasury, beneficiary: agent.address, expiry: (await nowSeconds()) + 7200, issuerEpoch: epoch });

const events: FirstcallEvent[] = [];
const steps: { step: string; expect: string; ok: boolean; status: number; stopped?: string; payment: unknown }[] = [];
const balance = async (a: Address) => publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [a] });
const lookup = (addr: string) => `${base}/api/m/aevum?address=${addr}`;

async function step(label: string, expect: "sponsored" | "own-funds" | "refused" | "collected", f: () => Promise<PaidResult>, earlierTx?: string) {
  const r = await f();
  if (r.response.ok) await r.response.text();
  const mode = r.payment?.mode;
  const ok =
    expect === "refused"
      ? !r.payment && Boolean(r.stopped)
      : expect === "collected"
        ? r.response.ok && Boolean(r.payment?.replay) && r.payment?.transaction === earlierTx
        : r.response.ok && mode === expect;
  steps.push({ step: label, expect, ok, status: r.response.status, stopped: r.stopped, payment: r.payment });
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: HTTP ${r.response.status}${mode ? `, ${mode}` : ""}${r.payment?.transaction ? ` ${txUrl(r.payment.transaction)}` : ""}${r.stopped ? ` (${r.stopped})` : ""}`);
}

const sponsoredOnly = createFirstcallFetch({ publicClient: publicClient as never, agent, voucher, journal, onEvent: (e) => events.push(e) });
const counterparties = ["0x53777764Bf15A7b4091307a5Cfb1DeB05029b7A0", "0x6776d108cBA38c9DD627e14ec030A8bD5051097e", "0x1C60A1a3a20a93F6BA6eB5489773Cb69E155E574"];
const startBalance = await balance(agent.address);

const first = lookup("0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b");
await step("lookup #1 (sponsored, index 0): the agent's activation", "sponsored", () => sponsoredOnly(first));
const firstTx = (steps.at(-1)?.payment as { transaction?: string } | null)?.transaction;
await step("lookup #2 (sponsored, index 1)", "sponsored", () => sponsoredOnly(lookup(counterparties[0])));
await step("lookup #3 (sponsored, index 2)", "sponsored", () => sponsoredOnly(lookup(counterparties[1])));
await step("lookup #4: sponsored quota used up, no owner authorization → no spending", "refused", () => sponsoredOnly(lookup(counterparties[2])));

// The owner decides to keep the agent going: funds its wallet with a small budget and signs a spend authorization.
const sponsor = walletClient("sponsor");
const ownerWallet = walletClient("agent-owner");
const funding: string[] = [];
if ((await balance(agent.address)) < parseUnits("0.01", 6) && (await balance(owner.address)) < parseUnits("0.02", 6)) {
  funding.push(await sponsor.writeContract({ address: TUSD8, abi: tokenAbi, functionName: "transfer", args: [owner.address, parseUnits("0.05", 6)], type: "legacy" }));
  await publicClient.waitForTransactionReceipt({ hash: funding.at(-1) as `0x${string}` });
  funding.push(await sponsor.sendTransaction({ to: owner.address, value: parseUnits("0.01", 18), type: "legacy" }));
  await publicClient.waitForTransactionReceipt({ hash: funding.at(-1) as `0x${string}` });
}
let fund: string | null = null;
if ((await balance(agent.address)) < parseUnits("0.01", 6)) {
  fund = await ownerWallet.writeContract({ address: TUSD8, abi: tokenAbi, functionName: "transfer", args: [agent.address, parseUnits("0.02", 6)], type: "legacy" });
  await publicClient.waitForTransactionReceipt({ hash: fund as `0x${string}` });
  console.log(`owner funded the agent with 0.02 tUSD8: ${txUrl(fund)}`);
}

const authorization = await signSpendAuthorization(owner, {
  agent: agent.address, merchants: [lookupMerchant], maxPerPurchase: parseUnits("0.01", 6), total: parseUnits("0.01", 6), expiry: (await nowSeconds()) + 86400,
});
const withOwnFunds = createFirstcallFetch({ publicClient: publicClient as never, agent, voucher, spendAuthorization: authorization, journal, onEvent: (e) => events.push(e) });
const ownOnly = createFirstcallFetch({ publicClient: publicClient as never, agent, spendAuthorization: authorization, journal, onEvent: (e) => events.push(e) });

await step("lookup #4 again: authorized → self-paid from the agent's own wallet", "own-funds", () => withOwnFunds(lookup(counterparties[2])));
await step("extract with own funds: merchant not in the authorization → refused", "refused", () => ownOnly(`${base}/api/m/extract?url=${encodeURIComponent("https://wiki.qday.info/")}`));
await step("repeat of lookup #1 → the earlier result is collected, nothing new paid", "collected", () => withOwnFunds(first), firstTx);
await step("lookup #5 with own funds: over the authorized total → refused", "refused", () => withOwnFunds(lookup("0x94ef5dB164e7BBf4149e298c5588C035Ea8E9C05")));

const endBalance = await balance(agent.address);
const purchases = steps
  .filter((s) => s.payment)
  .map((s) => ({ service: "Aevum Lookup", url: s.step, status: s.status, payment: s.payment, attempts: 1 }));
writeJson(`docs/results/live/${name}-conversion-${agentRole}${process.env.RUN ? `-${process.env.RUN}` : ""}.json`, {
  at: new Date().toISOString(),
  agent: agent.address,
  owner: owner.address,
  merchants: { lookup: lookupMerchant, extract: extractMerchant },
  note: "Demonstration with our own agent and owner wallets; the owner's tUSD8 came from the sponsor wallet for this test. Not evidence of demand.",
  funding,
  ownerFundingTx: fund,
  spendAuthorization: authorization,
  agentBalance: { start: startBalance, end: endBalance },
  steps,
  purchases,
  events,
});
console.log(steps.every((s) => s.ok) ? "\nall steps behaved as specified" : "\nSOME STEPS DID NOT BEHAVE AS SPECIFIED");
