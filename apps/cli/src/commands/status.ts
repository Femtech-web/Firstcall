// Usage: pnpm firstcall status [treasury]  (balances of the operator wallets and a campaign's envelopes)
import { formatUnits, type Address } from "viem";
import { TUSD8, tokenAbi, treasuryAbi } from "@firstcall/sdk";
import { addressOf, publicClient, readJson } from "../env.ts";

const treasury = (process.argv[2] ?? readJson<{ treasury: Address }>("deployments/campaigns/demo.json").treasury) as Address;
for (const role of ["sponsor", "sponsor-home", "facilitator", "issuer", "deployer"]) {
  const a = addressOf(role);
  const [n, t] = await Promise.all([
    publicClient.getBalance({ address: a }),
    publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [a] }),
  ]);
  console.log(role.padEnd(13), a, formatUnits(t, 6).padStart(10), "tUSD8", formatUnits(n, 18), "tQDAY");
}
const [state, held] = await Promise.all([
  publicClient.readContract({ address: treasury, abi: treasuryAbi, functionName: "redemptionState" }),
  publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [treasury] }),
]);
console.log("\ncampaign", treasury, { active: state[0], issuer: state[1], epoch: state[2], end: new Date(Number(state[3]) * 1000).toISOString() });
console.log("held in treasury (reserve):", formatUnits(held, 6), "tUSD8");
const envs = await publicClient.readContract({ address: treasury, abi: treasuryAbi, functionName: "envelopes" });
for (const e of envs) {
  const b = await publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [e] });
  console.log("envelope", e, formatUnits(b, 6), "tUSD8");
}
