// Owner actions on a campaign, with the keys in .secrets/ (the `sponsor` role and .secrets/pq/sponsor-mldsa65.json).
// The same actions are in the published CLI (@firstcall/cli), which takes keys from the environment instead.
// Usage: pnpm firstcall manage <campaign-name | treasury address> <action> [args…]    amounts and caps in tUSD8
import { getAddress, isAddress, type Address } from "viem";
import { txUrl } from "@firstcall/sdk";
import { ownerAbi, ownerCall } from "@firstcall/cli";
import { publicClient, readJson, walletClient, writeJson } from "../env.ts";
import { pqKey } from "../pq.ts";

const [name, action, ...rest] = process.argv.slice(2);
if (!name || !action) throw new Error("usage: pnpm firstcall manage <campaign-name | treasury> <action> [args…]");
const T = isAddress(name) ? getAddress(name) : readJson<{ treasury: Address }>(`deployments/campaigns/${name}.json`).treasury;
const owner = walletClient("sponsor");

const call = await ownerCall(publicClient as never, T, action, rest, pqKey("sponsor"));
const gasPrice = await publicClient.getGasPrice();
const hash = await owner.writeContract({ address: T, abi: ownerAbi, functionName: call.functionName as never, args: call.args as never, type: "legacy", gas: 12_000_000n, gasPrice });
const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 300_000 });
console.log(action, receipt.status, txUrl(hash), "gas", receipt.gasUsed);
const log = `docs/results/live/${isAddress(name) ? T.slice(0, 10) : name}-manage.json`;
let prior: unknown[] = [];
try {
  prior = readJson<unknown[]>(log);
} catch {}
writeJson(log, [...prior, { at: new Date().toISOString(), action, args: rest, tx: hash, status: receipt.status, gasUsed: receipt.gasUsed }]);
if (receipt.status !== "success") process.exit(1);
