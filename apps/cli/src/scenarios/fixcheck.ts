// Live proof of the v3 fixes for the examiner's findings (factory v3):
// funding a closed envelope is refused; a stranger's returnHome sweeps closed envelopes (even stray tokens);
// the envelope implementation cannot be initialized. Usage: pnpm firstcall fixcheck <campaign>
import { encodeFunctionData, parseAbi, zeroAddress, type Address, type Hex } from "viem";
import { TUSD8, tokenAbi, treasuryAbi, txUrl } from "@firstcall/sdk";
import { addressOf, publicClient, readJson, walletClient, writeJson } from "../env.ts";

const name = process.argv[2] ?? "fixcheck-v3";
const c = readJson<{ treasury: Address }>(`deployments/campaigns/${name}.json`);
const T = c.treasury;
const deployments = readJson<{ factory: { envelopeImplementation: Address } }>("deployments/aevum.json");
const owner = walletClient("sponsor");
const stranger = walletClient("deployer");
const AUTH = "(uint256 deadline, bytes pqPublicKey, bytes pqSignature)";
const abi = parseAbi([
  "function closeEnvelope(address merchant)",
  `function fundEnvelope(address merchant, uint256 amount, ${AUTH} auth)`,
  "function returnHome()",
  "function initialize(address token, address merchant, uint128 maxPerCall, uint32 usesPerAgent)",
]);
const rows: { step: string; expect: string; ok: boolean; tx: Hex; status: string }[] = [];
async function send(step: string, expect: "success" | "reverted", from: ReturnType<typeof walletClient>, to: Address, data: Hex) {
  const hash = await from.sendTransaction({ to, data, gas: 400_000n, type: "legacy" });
  const r = await publicClient.waitForTransactionReceipt({ hash });
  rows.push({ step, expect, ok: r.status === expect, tx: hash, status: r.status });
  console.log(`${r.status === expect ? "PASS" : "FAIL"}  ${step}: ${r.status} ${txUrl(hash)}`);
}
const bal = (a: Address) => publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [a] });
const extract = addressOf("merchant-extract");
const env = await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "envelopeOf", args: [extract] });
const home = await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "home" });
const homeBefore = await bal(home);

await send("closeEnvelope with the owner's ECDSA key", "success", owner, T, encodeFunctionData({ abi, functionName: "closeEnvelope", args: [extract] }));
const deadline = BigInt(Math.floor(Date.now() / 1000) + 900);
await send(
  "fundEnvelope into the closed envelope → refused (EnvelopeIsClosed)",
  "reverted",
  owner,
  T,
  encodeFunctionData({ abi, functionName: "fundEnvelope", args: [extract, 1000n, { deadline, pqPublicKey: "0x", pqSignature: "0x" }] }),
);
await send("stray 0.001 tUSD8 sent straight to the closed envelope", "success", owner, TUSD8, encodeFunctionData({ abi: tokenAbi, functionName: "transfer", args: [env, 1000n] }));
await send(
  "initialize the envelope implementation → refused (locked)",
  "reverted",
  stranger,
  deployments.factory.envelopeImplementation,
  encodeFunctionData({ abi, functionName: "initialize", args: [TUSD8, stranger.account.address, 1n, 1] }),
);

const [end, grace] = await Promise.all([
  publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "end" }),
  publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "grace" }),
]);
const campaignHeld = async () => (await bal(T)) + (await Promise.all((await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "envelopes" })).map(bal))).reduce((x, y) => x + y, 0n);
const held = await campaignHeld();
console.log(`waiting for chain time to pass end + grace (${end + grace}); campaign holds ${held}`);
for (;;) {
  const t = (await publicClient.getBlock()).timestamp;
  if (t >= end + grace) break;
  await new Promise((r) => setTimeout(r, 15_000));
}
await send("returnHome by a stranger after end + grace, sweeping the closed envelope too", "success", stranger, T, encodeFunctionData({ abi, functionName: "returnHome" }));
const swept = (await bal(env)) === 0n && (await campaignHeld()) === 0n && (await bal(home)) - homeBefore === held;
rows.push({ step: "closed envelope swept; home received everything", expect: "true", ok: swept, tx: zeroAddress as Hex, status: String(swept) });
console.log(`${swept ? "PASS" : "FAIL"}  closed envelope swept; home received ${(await bal(home)) - homeBefore} (expected ${held})`);
writeJson(`docs/results/live/${name}.json`, { at: new Date().toISOString(), treasury: T, closedEnvelope: env, home, rows });
console.log(rows.every((r) => r.ok) ? "all steps behaved as specified" : "SOME STEPS DID NOT BEHAVE AS SPECIFIED");
