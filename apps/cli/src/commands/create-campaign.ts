// Creates a campaign on Aevum from the sponsor wallet.
// Usage: pnpm firstcall create-campaign <name> [--budget 0.30] [--hours 72] [--verifier 0x…]
import { parseEventLogs, parseUnits, zeroAddress, zeroHash, type Address } from "viem";
import { factoryAbi, tokenAbi, TUSD8, txUrl } from "@firstcall/sdk";
import { addressOf, nowSeconds, publicClient, readJson, walletClient, writeJson } from "../env.ts";
import { pqKey } from "../pq.ts";

const args = process.argv.slice(2);
const name = args[0] ?? "smoke";
const opt = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const budget = parseUnits(opt("--budget", "0.30"), 6);
const hours = Number(opt("--hours", "72"));
const minutes = Number(opt("--minutes", "0"));
const grace = BigInt(opt("--grace", "3600"));
const homeRole = opt("--home", "sponsor-home");
const reserve = parseUnits(opt("--reserve", "0"), 6); // kept in the treasury for later (hybrid) funding
const pq = args.includes("--pq") ? pqKey("sponsor") : null;

const deployments = readJson<{ factory: { address: Address } }>("deployments/aevum.json");
const sponsor = walletClient("sponsor");
const extract = addressOf("merchant-extract");
const lookup = addressOf("merchant-aevum");

// Created in classical mode (no verifier yet). With --pq the owner's ML-DSA-65 key hash is committed now,
// so the campaign can later be upgraded to hybrid through setVerifier with a proof of possession.
// Envelopes split what is not held in reserve: 5/8 Page Extract, 3/8 Aevum Lookup.
const spendable = budget - reserve;
const specs = [
  { merchant: extract, maxPerCall: parseUnits("0.02", 6), usesPerAgent: 3, amount: (spendable * 5n) / 8n },
  { merchant: lookup, maxPerCall: parseUnits("0.01", 6), usesPerAgent: 3, amount: (spendable * 3n) / 8n },
];
const end = BigInt((await nowSeconds()) + (minutes > 0 ? minutes * 60 : hours * 3600));

const allowance = await publicClient.readContract({
  address: TUSD8, abi: tokenAbi, functionName: "allowance", args: [sponsor.account.address, deployments.factory.address],
});
if (allowance < budget) {
  const h = await sponsor.writeContract({ address: TUSD8, abi: tokenAbi, functionName: "approve", args: [deployments.factory.address, budget], type: "legacy" });
  await publicClient.waitForTransactionReceipt({ hash: h });
  console.log("approve", txUrl(h));
}

const hash = await sponsor.writeContract({
  address: deployments.factory.address,
  abi: factoryAbi,
  functionName: "createCampaign",
  args: [
    { pqKeyHash: pq?.keyHash ?? zeroHash, verifier: zeroAddress, home: addressOf(homeRole), issuer: addressOf("issuer"), end, grace, budget },
    specs,
    "0x",
    "0x",
  ],
  type: "legacy",
});
const receipt = await publicClient.waitForTransactionReceipt({ hash });
if (receipt.status !== "success") throw new Error(`createCampaign reverted: ${txUrl(hash)}`);
const [created] = parseEventLogs({ abi: factoryAbi, logs: receipt.logs, eventName: "CampaignCreated" });
const treasury = created.args.treasury;
console.log("campaign", treasury, txUrl(hash), "gas", receipt.gasUsed);

writeJson(`deployments/campaigns/${name}.json`, {
  name,
  mode: "classical",
  factory: deployments.factory.address,
  pqKeyHash: pq?.keyHash ?? null,
  treasury,
  tx: hash,
  block: receipt.blockNumber,
  gasUsed: receipt.gasUsed,
  owner: sponsor.account.address,
  home: addressOf(homeRole),
  issuer: addressOf("issuer"),
  end,
  budget,
  envelopes: specs.map((s) => ({ merchant: s.merchant, maxPerCall: s.maxPerCall, usesPerAgent: s.usesPerAgent, amount: s.amount })),
});
