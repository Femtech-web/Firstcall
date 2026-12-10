// Owner actions on a campaign from the command line, where the owner's ML-DSA-65 key lives.
// ECDSA only (removing power): pause | revoke | close <merchant> | tighten <merchant> <cap> <uses> | shorten <iso> | return-home
// ECDSA + ML-DSA-65 (granting power): unpause | appoint <issuer> | open <merchant> <cap> <uses> <amount> | fund <merchant> <amount>
//                                     | limits <merchant> <cap> <uses> | extend <iso> | withdraw <to> <amount>
// In a classical-mode campaign (no verifier) the second group needs the ECDSA signature only.
// Usage: pnpm firstcall manage <campaign-name> <action> [args…]    amounts and caps in tUSD8, e.g. 0.02
import { encodeAbiParameters, keccak256, parseAbi, parseUnits, toFunctionSelector, zeroAddress, zeroHash, type Address, type Hex } from "viem";
import { treasuryAbi, txUrl } from "@firstcall/sdk";
import { nowSeconds, publicClient, readJson, walletClient, writeJson } from "../env.ts";
import { pqKey } from "../pq.ts";

const [name, action, ...rest] = process.argv.slice(2);
if (!name || !action) throw new Error("usage: pnpm firstcall manage <campaign-name> <action> [args…]");
const { treasury: T } = readJson<{ treasury: Address }>(`deployments/campaigns/${name}.json`);
const owner = walletClient("sponsor");
const AUTH = "(uint256 deadline, bytes pqPublicKey, bytes pqSignature)";
const SPEC = "(address merchant, uint128 maxPerCall, uint32 usesPerAgent, uint256 amount)";
const abi = parseAbi([
  "function pause()",
  "function revokeIssuer()",
  "function closeEnvelope(address merchant)",
  "function tightenLimits(address merchant, uint128 maxPerCall, uint32 usesPerAgent)",
  "function shortenEnd(uint64 newEnd)",
  "function returnHome()",
  `function unpause(${AUTH} auth)`,
  `function appointIssuer(address newIssuer, ${AUTH} auth)`,
  `function openEnvelope(${SPEC} spec, ${AUTH} auth)`,
  `function fundEnvelope(address merchant, uint256 amount, ${AUTH} auth)`,
  `function setLimits(address merchant, uint128 maxPerCall, uint32 usesPerAgent, ${AUTH} auth)`,
  `function extendEnd(uint64 newEnd, ${AUTH} auth)`,
  `function withdraw(address to, uint256 amount, ${AUTH} auth)`,
]);
const usd = (v: string) => parseUnits(v, 6);
const when = (iso: string) => BigInt(Math.floor(Date.parse(iso) / 1000));
const enc = (types: string[], values: unknown[]) => keccak256(encodeAbiParameters(types.map((type) => ({ type })), values));

async function hybrid(signature: string, params: Hex) {
  const verifier = await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "verifier" });
  const deadline = BigInt((await nowSeconds()) + 900);
  if (verifier === zeroAddress) return { deadline, pqPublicKey: "0x" as Hex, pqSignature: "0x" as Hex };
  const pq = pqKey("sponsor");
  const nonce = await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "hybridNonce" });
  const message = await publicClient.readContract({
    address: T, abi: treasuryAbi, functionName: "hybridMessage", args: [toFunctionSelector(signature), params, nonce, deadline],
  });
  return { deadline, pqPublicKey: pq.publicKey, pqSignature: pq.sign(message) };
}

const a = rest as [string, string, string, string];
let call: { functionName: string; args: unknown[] };
switch (action) {
  case "pause": call = { functionName: "pause", args: [] }; break;
  case "revoke": call = { functionName: "revokeIssuer", args: [] }; break;
  case "close": call = { functionName: "closeEnvelope", args: [a[0]] }; break;
  case "tighten": call = { functionName: "tightenLimits", args: [a[0], usd(a[1]), Number(a[2])] }; break;
  case "shorten": call = { functionName: "shortenEnd", args: [when(a[0])] }; break;
  case "return-home": call = { functionName: "returnHome", args: [] }; break;
  case "unpause":
    call = { functionName: "unpause", args: [await hybrid("unpause((uint256,bytes,bytes))", zeroHash)] };
    break;
  case "appoint":
    call = { functionName: "appointIssuer", args: [a[0], await hybrid("appointIssuer(address,(uint256,bytes,bytes))", enc(["address"], [a[0]]))] };
    break;
  case "open": {
    const spec = { merchant: a[0] as Address, maxPerCall: usd(a[1]), usesPerAgent: Number(a[2]), amount: usd(a[3]) };
    const params = keccak256(encodeAbiParameters([{ type: "tuple", components: [{ type: "address" }, { type: "uint128" }, { type: "uint32" }, { type: "uint256" }] }], [[spec.merchant, spec.maxPerCall, spec.usesPerAgent, spec.amount]]));
    call = { functionName: "openEnvelope", args: [spec, await hybrid("openEnvelope((address,uint128,uint32,uint256),(uint256,bytes,bytes))", params)] };
    break;
  }
  case "fund":
    call = { functionName: "fundEnvelope", args: [a[0], usd(a[1]), await hybrid("fundEnvelope(address,uint256,(uint256,bytes,bytes))", enc(["address", "uint256"], [a[0], usd(a[1])]))] };
    break;
  case "limits":
    call = { functionName: "setLimits", args: [a[0], usd(a[1]), Number(a[2]), await hybrid("setLimits(address,uint128,uint32,(uint256,bytes,bytes))", enc(["address", "uint128", "uint32"], [a[0], usd(a[1]), Number(a[2])]))] };
    break;
  case "extend":
    call = { functionName: "extendEnd", args: [when(a[0]), await hybrid("extendEnd(uint64,(uint256,bytes,bytes))", enc(["uint64"], [when(a[0])]))] };
    break;
  case "withdraw":
    call = { functionName: "withdraw", args: [a[0], usd(a[1]), await hybrid("withdraw(address,uint256,(uint256,bytes,bytes))", enc(["address", "uint256"], [a[0], usd(a[1])]))] };
    break;
  default:
    throw new Error(`unknown action ${action}`);
}

const hash = await owner.writeContract({ address: T, abi, functionName: call.functionName as never, args: call.args as never, type: "legacy", gas: 12_000_000n });
const receipt = await publicClient.waitForTransactionReceipt({ hash });
console.log(action, receipt.status, txUrl(hash), "gas", receipt.gasUsed);
const log = `docs/results/live/${name}-manage.json`;
let prior: unknown[] = [];
try {
  prior = readJson<unknown[]>(log);
} catch {}
writeJson(log, [...prior, { at: new Date().toISOString(), action, args: rest, tx: hash, status: receipt.status, gasUsed: receipt.gasUsed }]);
if (receipt.status !== "success") process.exit(1);
