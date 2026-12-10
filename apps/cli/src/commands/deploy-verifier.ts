// Deploys eth-act's ML-DSA-65 opt-v3 bytecode (unmodified, plain CREATE) and the IPQVerifier adapter to Aevum.
// Usage: pnpm firstcall deploy-verifier <path to MlDsaOpt/65/opt.hex>
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { encodeDeployData, keccak256, type Hex } from "viem";
import { txUrl } from "@firstcall/sdk";
import { ROOT, publicClient, readJson, walletClient, writeJson } from "../env.ts";

const runtime = ("0x" + readFileSync(process.argv[2], "utf8").trim().replace(/^0x/, "")) as Hex;
const len = (runtime.length - 2) / 2;
const initcode = (`0x61${len.toString(16).padStart(4, "0")}80600c6000396000f3` + runtime.slice(2)) as Hex;
const deployer = walletClient("deployer");

const h1 = await deployer.sendTransaction({ data: initcode, gas: 9_000_000n, type: "legacy" });
const r1 = await publicClient.waitForTransactionReceipt({ hash: h1 });
const impl = r1.contractAddress!;
const code = await publicClient.getCode({ address: impl });
if (code?.toLowerCase() !== runtime.toLowerCase()) throw new Error("deployed code differs from the file");
console.log(`ML-DSA-65 bytecode ${impl} (${len} bytes, keccak ${keccak256(runtime)}) ${txUrl(h1)}`);

const artifact = JSON.parse(readFileSync(resolve(ROOT, "contracts/evm/out/MlDsa65BytecodeVerifier.sol/MlDsa65BytecodeVerifier.json"), "utf8"));
const GAS_LIMIT = 8_000_000n; // above the proved worst-case schedule (5,199,370) plus calldata and memory terms
const h2 = await deployer.sendTransaction({
  data: encodeDeployData({ abi: artifact.abi, bytecode: artifact.bytecode.object, args: [impl, GAS_LIMIT] }),
  gas: 1_000_000n,
  type: "legacy",
});
const r2 = await publicClient.waitForTransactionReceipt({ hash: h2 });
console.log(`adapter ${r2.contractAddress} ${txUrl(h2)}`);

const d = readJson<Record<string, unknown>>("deployments/aevum.json");
d.pqVerifier = {
  implementation: impl,
  implementationTx: h1,
  implementationKeccak: keccak256(runtime),
  source: "eth-act/ml-dsa-fv tag opt-v3-proved, MlDsaOpt/65/opt.hex (Apache-2.0), unmodified",
  adapter: r2.contractAddress,
  adapterTx: h2,
  adapterGasLimit: GAS_LIMIT.toString(),
};
writeJson("deployments/aevum.json", d);
