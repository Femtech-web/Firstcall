// Gate G1: one sponsored payment on live Aevum, settled by the official @x402/evm facilitator.
// The agent starts with 0 tQDAY and 0 tUSD8. Usage: pnpm firstcall g1-settle <campaign-name>
import { ExactEvmScheme } from "@x402/evm/exact/facilitator";
import { toFacilitatorEvmSigner } from "@x402/evm";
import type { PaymentRequirements } from "@x402/core/types";
import { formatUnits, type Address } from "viem";
import {
  AEVUM_NETWORK, TUSD8, TUSD8_DOMAIN, buildSponsoredPayment, readEnvelope, requestHash, signVoucher, tokenAbi, treasuryAbi, txUrl,
} from "@firstcall/sdk";
import { account, addressOf, nowSeconds, publicClient, readJson, walletClient, writeJson } from "../env.ts";

const name = process.argv[2] ?? "smoke";
const campaign = readJson<{ treasury: Address }>(`deployments/campaigns/${name}.json`);
const agent = account("agent-1");
const merchant = addressOf("merchant-extract");

const bal = async (a: Address) => ({
  tQDAY: formatUnits(await publicClient.getBalance({ address: a }), 18),
  tUSD8: formatUnits(await publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [a] }), 6),
});

const env = await readEnvelope(publicClient, campaign.treasury, merchant, TUSD8);
if (!env) throw new Error("no envelope for merchant");
const before = { agent: await bal(agent.address), merchant: await bal(merchant), envelope: await bal(env.envelope) };
console.log("before", before);

const epoch = Number(await publicClient.readContract({ address: campaign.treasury, abi: treasuryAbi, functionName: "issuerEpoch" }));
const now = await nowSeconds();
const voucher = await signVoucher(account("issuer"), { treasury: campaign.treasury, beneficiary: agent.address, expiry: now + 86400, issuerEpoch: epoch });

const requirements: PaymentRequirements = {
  scheme: "exact",
  network: AEVUM_NETWORK,
  asset: TUSD8,
  amount: "10000",
  payTo: merchant,
  maxTimeoutSeconds: 300,
  extra: { ...TUSD8_DOMAIN },
};
const rh = requestHash({ method: "GET", url: "https://firstcall.local/g1?url=https://qday.io" });
const p = await buildSponsoredPayment({ requirements, voucher, agent, envelope: env.envelope, index: 0, requestHash: rh, nowSeconds: now });

const fac = walletClient("facilitator");
// viem's generic simulateCalls signature is wider than x402's; the runtime object is the one x402 documents.
const facilitator = new ExactEvmScheme(toFacilitatorEvmSigner({ ...fac, address: fac.account.address } as never));
const verified = await facilitator.verify(p.payload, requirements);
console.log("verify", verified);
if (!verified.isValid) process.exit(1);
const settled = await facilitator.settle(p.payload, requirements);
console.log("settle", settled);
if (!settled.success) process.exit(1);
const receipt = await publicClient.getTransactionReceipt({ hash: settled.transaction as `0x${string}` });
const after = { agent: await bal(agent.address), merchant: await bal(merchant), envelope: await bal(env.envelope) };
console.log("after", after, "gas", receipt.gasUsed, txUrl(settled.transaction));

writeJson(`docs/results/live/g1-${name}.json`, {
  gate: "G1",
  at: new Date().toISOString(),
  facilitator: "@x402/evm 2.33.0 ExactEvmScheme (unmodified)",
  treasury: campaign.treasury,
  envelope: env.envelope,
  beneficiary: agent.address,
  merchant,
  amount: requirements.amount,
  nonce: p.nonce,
  paymentId: p.paymentId,
  requestHash: rh,
  tx: settled.transaction,
  block: receipt.blockNumber,
  gasUsed: receipt.gasUsed,
  before,
  after,
});
