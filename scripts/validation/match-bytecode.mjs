#!/usr/bin/env node
// Checks that the deployed v3 contracts are byte-identical to this source tree's build (immutables masked).
// Usage: (cd contracts/evm && forge build) && node scripts/validation/match-bytecode.mjs
import { readFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const dep = JSON.parse(readFileSync(new URL("deployments/aevum.json", root)));
const campaign = (name) => JSON.parse(readFileSync(new URL(`deployments/campaigns/${name}.json`, root))).treasury;
const targets = [
  ["CampaignFactory", dep.factory.address],
  ["MerchantEnvelope", dep.factory.envelopeImplementation],
  ["CampaignTreasury", campaign("judges-1")],
  ["CampaignTreasury", campaign("fixcheck-v3")],
  ["MlDsa65BytecodeVerifier", dep.pqVerifier.adapter],
];

async function rpc(method, params) {
  const res = await fetch(dep.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  return (await res.json()).result;
}
const code = async (address) => (await rpc("eth_getCode", [address, "latest"])).slice(2);

function mask(hex, refs) {
  const b = Buffer.from(hex, "hex");
  for (const list of Object.values(refs ?? {})) for (const { start, length } of list) b.fill(0, start, start + length);
  return b.toString("hex");
}

let failed = 0;
for (const [name, address] of targets) {
  const art = JSON.parse(readFileSync(new URL(`contracts/evm/out/${name}.sol/${name}.json`, root)));
  const refs = art.deployedBytecode.immutableReferences;
  const same = mask(art.deployedBytecode.object.slice(2), refs) === mask(await code(address), refs);
  if (!same) failed++;
  console.log(`${same ? "MATCH" : "DIFF "}  ${name.padEnd(24)} ${address}`);
}
// The ML-DSA-65 verifier is upstream bytecode (eth-act/ml-dsa-fv, opt-v3-proved), deployed unmodified: compare its hash.
const pqHash = await rpc("web3_sha3", ["0x" + (await code(dep.pqVerifier.implementation))]);
const pqSame = pqHash === dep.pqVerifier.implementationKeccak;
if (!pqSame) failed++;
console.log(`${pqSame ? "MATCH" : "DIFF "}  ${"ML-DSA-65 (upstream)".padEnd(24)} ${dep.pqVerifier.implementation} keccak ${pqHash.slice(0, 12)}…`);
process.exit(failed ? 1 : 0);
