// AC-11: returnHome sends every unspent unit to the campaign's fixed home address.
// Usage: pnpm firstcall return-home <campaign> <caller-role>   (a non-owner caller only works after end + grace)
import { encodeFunctionData, formatUnits, parseAbi, type Address } from "viem";
import { TUSD8, tokenAbi, treasuryAbi, txUrl } from "@firstcall/sdk";
import { publicClient, readJson, walletClient, writeJson } from "../env.ts";

const [name, role] = process.argv.slice(2);
const c = readJson<{ treasury: Address }>(`deployments/campaigns/${name}.json`);
const caller = walletClient(role);
const [owner, home, end, grace, envelopes] = await Promise.all([
  publicClient.readContract({ address: c.treasury, abi: treasuryAbi, functionName: "owner" }),
  publicClient.readContract({ address: c.treasury, abi: treasuryAbi, functionName: "home" }),
  publicClient.readContract({ address: c.treasury, abi: treasuryAbi, functionName: "end" }),
  publicClient.readContract({ address: c.treasury, abi: treasuryAbi, functionName: "grace" }),
  publicClient.readContract({ address: c.treasury, abi: treasuryAbi, functionName: "envelopes" }),
]);
const bal = (a: Address) => publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [a] });
const held = async () => (await Promise.all([c.treasury, ...envelopes].map(bal))).reduce((x, y) => x + y, 0n);
const before = { campaign: await held(), home: await bal(home), caller: await bal(caller.account.address) };
const block = await publicClient.getBlock();
console.log(`caller ${caller.account.address} (${caller.account.address === owner ? "owner" : "not the owner"}); chain time ${block.timestamp}, end+grace ${end + grace}`);

const hash = await caller.sendTransaction({
  to: c.treasury,
  data: encodeFunctionData({ abi: parseAbi(["function returnHome()"]), functionName: "returnHome" }),
  gas: 400_000n,
  type: "legacy",
});
const r = await publicClient.waitForTransactionReceipt({ hash });
const after = { campaign: await held(), home: await bal(home), caller: await bal(caller.account.address) };
const ok = r.status === "success" && after.campaign === 0n && after.home - before.home === before.campaign && after.caller === before.caller;
console.log(`${ok ? "PASS" : "FAIL"}  returnHome by ${role}: ${r.status}, ${formatUnits(before.campaign, 6)} tUSD8 → home ${home} ${txUrl(hash)} gas ${r.gasUsed}`);
writeJson(`docs/results/live/${name}-return-home.json`, {
  at: new Date().toISOString(),
  treasury: c.treasury,
  caller: caller.account.address,
  callerIsOwner: caller.account.address === owner,
  home,
  homeEqualsOwner: home === owner,
  chainTime: block.timestamp,
  endPlusGrace: end + grace,
  tx: hash,
  status: r.status,
  gasUsed: r.gasUsed,
  before,
  after,
  ok,
});
