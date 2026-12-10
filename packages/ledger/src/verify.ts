// pnpm verify [campaign-name | treasury address] [--to-block N] [--from-block N]: rebuilds a campaign's accounting
// from Aevum alone (no keys), at block N if given, and checks every recorded live run against it: settlement txs,
// payer, merchant, amount, beneficiary and receipts. The console shows the block its own numbers are pinned to.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, formatUnits, getAddress, http, isAddress } from "viem";

import { AEVUM_RPC, aevum, verifyDeliveryReceipt, type DeliveryReceipt } from "@firstcall/sdk";
import { buildLedger } from "./ledger.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const argv = process.argv.slice(2);
const opt = (flag: string) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
const name = argv[0] && !argv[0].startsWith("--") ? argv[0] : "demo";
// The earliest Firstcall campaign was created after this block; pass --from-block for a tighter range.
const FIRST_FACTORY_BLOCK = "5350000";
const campaign = isAddress(name)
  ? { treasury: name, block: opt("--from-block") ?? FIRST_FACTORY_BLOCK }
  : JSON.parse(readFileSync(resolve(ROOT, `deployments/campaigns/${name}.json`), "utf8"));
const toBlock = opt("--to-block") ? BigInt(opt("--to-block")!) : undefined;
const client = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { retryCount: 2, timeout: 30_000 }) });

let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
};
const t = (v: bigint) => `${formatUnits(v, 6)} tUSD8`;

const ledger = await buildLedger(client as never, getAddress(campaign.treasury), BigInt(campaign.block), toBlock);
console.log(`campaign ${name} ${ledger.treasury} blocks ${ledger.fromBlock}–${ledger.toBlock}\n`);
for (const e of ledger.envelopes) {
  check(e.paid <= e.funded, `envelope ${e.envelope}: paid ${t(e.paid)} ≤ funded ${t(e.funded)} (merchant ${e.merchant})`);
}
for (const s of ledger.sponsored) {
  check(s.evidence === "decoded-calldata" && s.beneficiary !== null, `sponsored ${s.tx}: ${t(s.amount)} → ${s.merchant}, beneficiary ${s.beneficiary}, index ${s.index}`);
}

const runsDir = resolve(ROOT, "docs/results/live");
const runs = existsSync(runsDir) && !isAddress(name) && toBlock === undefined ? readdirSync(runsDir).filter((f) => f.startsWith(`${name}-`) && f.endsWith(".json")) : [];
for (const file of runs) {
  const run = JSON.parse(readFileSync(resolve(runsDir, file), "utf8"));
  for (const p of run.purchases ?? []) {
    if (!p.payment?.transaction) continue;
    const tx = p.payment.transaction as `0x${string}`;
    if (p.payment.mode === "sponsored") {
      const row = ledger.sponsored.find((s) => s.tx === tx);
      check(
        Boolean(row && row.beneficiary === getAddress(run.agent) && row.requestHash === p.payment.requestHash && row.amount === BigInt(p.payment.amount)),
        `${file}: ${p.service} sponsored tx ${tx} matches chain (beneficiary, request, amount)`,
      );
    } else {
      const row = ledger.selfPaid.find((s) => s.tx === tx);
      check(Boolean(row && row.kind === "eip3009" && row.beneficiary === getAddress(run.agent)), `${file}: ${p.service} self-paid tx ${tx} is an EIP-3009 payment from the activated agent`);
    }
    const receipt = p.payment.receipt as DeliveryReceipt | undefined;
    check(
      Boolean(
        receipt &&
          (await verifyDeliveryReceipt(receipt)) &&
          receipt.transaction === tx &&
          getAddress(receipt.merchant) === getAddress(p.payment.merchant) &&
          receipt.amount === p.payment.amount &&
          receipt.requestHash === p.payment.requestHash &&
          getAddress(receipt.payer) === getAddress(p.payment.payer),
      ),
      `${file}: ${p.service} delivery receipt signed by the merchant binds tx, amount, payer and request`,
    );
  }
}

const T = ledger.totals;
console.log(`
sponsored purchases        ${T.sponsoredPurchases}
sponsored spend            ${t(T.sponsoredSpend)}
activated agents           ${T.activatedAgents}
verified self-paid         ${T.verifiedSelfPaidPurchases} purchases, ${t(T.verifiedSelfPaidSpend)}, ${T.agentsWithSelfPaidPurchase} agents
unverified transfers       ${T.unverifiedTransfers} (shown, not counted)
unused budget              ${t(T.unusedBudget)}
returned home              ${t(T.returnedHome)}
`);
console.log(failures ? `${failures} check(s) FAILED` : "all checks passed");
process.exit(failures ? 1 : 0);
