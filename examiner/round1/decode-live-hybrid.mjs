// Decodes the live demo hybrid transactions, recomputes each signed message independently and checks the
// ML-DSA-65 signatures off-chain with @noble/post-quantum. Writes data/live-hybrid.json (+ hex files for forge).
import { readFileSync, writeFileSync } from "node:fs";
import { decodeFunctionData, encodeAbiParameters, keccak256, parseAbi, toFunctionSelector, toBytes, toHex } from "viem";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

const T = "0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB";
const OWNER = "0x81458016A44d84dC5732e97c18AD21b8FCB3496c";
const ADAPTER = "0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415";
const AUTH = "(uint256 deadline, bytes pqPublicKey, bytes pqSignature)";
const abi = parseAbi([
  `function setVerifier(address newVerifier, bytes possessionSignature, ${AUTH} auth)`,
  `function unpause(${AUTH} auth)`,
  `function appointIssuer(address newIssuer, ${AUTH} auth)`,
  `function fundEnvelope(address merchant, uint256 amount, ${AUTH} auth)`,
  `function withdraw(address to, uint256 amount, ${AUTH} auth)`,
]);
const HYBRID = keccak256(toBytes("FirstcallHybridAction(address treasury,uint256 chainId,bytes4 action,bytes32 params,uint256 nonce,uint256 deadline)"));
const POSS = keccak256(toBytes("FirstcallKeyPossession(uint256 chainId,address owner,bytes32 pqKeyHash,address verifier)"));
const msg = (action, params, nonce, deadline) =>
  keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "address" }, { type: "uint256" }, { type: "bytes4" }, { type: "bytes32" }, { type: "uint256" }, { type: "uint256" }], [HYBRID, T, 44005n, action, params, nonce, deadline]));
const h = (types, vals) => keccak256(encodeAbiParameters(types.map((t) => ({ type: t })), vals));
const sel = (s) => toFunctionSelector(s);

const txs = [
  ["0x76dbe3ceb70cf5e3fbb8be8fe67b73c6c21575429e43aa11058fd65343b0fa6d", 0n],
  ["0x4ff7aa83abbd33fc626dfc965f9bf39757f78eeeb5141287b4da7929782d4722", 1n],
  ["0xfaa2ad12857800b2a4afec6d834ba44ac62f0ac8c20ef315a37715ca759abf74", 1n],
  ["0x03463ca204ff95a4ed719330042232544638402aaa4a0b2a5b99c307cab00a98", 2n],
  ["0x50762c074c82fcedbd37e7e001b7b69d070a3efe40300fd9745b8ee5de3c769a", 2n],
  ["0x2a03410ce2ab8b0f883c6e561167f300733ce8c8398ce5d4c4b823e16b2669bf", 3n],
  ["0x5df33af9012ae3386bd4c390b492a31fbaf13de08ae8324556148cf22051af19", 3n],
];
const out = [];
let pk;
for (const [hash, nonce] of txs) {
  const tx = JSON.parse(readFileSync(`data/tx_${hash}.json`));
  const rc = JSON.parse(readFileSync(`data/rcpt_${hash}.json`));
  const { functionName, args } = decodeFunctionData({ abi, data: tx.input });
  const auth = args[args.length - 1];
  let action, params;
  if (functionName === "setVerifier") { action = sel("setVerifier(address,bytes,(uint256,bytes,bytes))"); params = h(["address"], [args[0]]); }
  if (functionName === "unpause") { action = sel("unpause((uint256,bytes,bytes))"); params = "0x" + "00".repeat(32); }
  if (functionName === "appointIssuer") { action = sel("appointIssuer(address,(uint256,bytes,bytes))"); params = h(["address"], [args[0]]); }
  if (functionName === "fundEnvelope") { action = sel("fundEnvelope(address,uint256,(uint256,bytes,bytes))"); params = h(["address", "uint256"], [args[0], args[1]]); }
  if (functionName === "withdraw") { action = sel("withdraw(address,uint256,(uint256,bytes,bytes))"); params = h(["address", "uint256"], [args[0], args[1]]); }
  pk = auth.pqPublicKey;
  const m = msg(action, params, nonce, auth.deadline);
  const sigLen = (auth.pqSignature.length - 2) / 2;
  const nobleOk = sigLen === 3309 ? ml_dsa65.verify(toBytes(auth.pqSignature), toBytes(m), toBytes(pk)) : false;
  const row = { tx: hash, status: rc.status, gasUsed: BigInt(rc.gasUsed).toString(), block: BigInt(rc.blockNumber).toString(), functionName, args: args.slice(0, -1).map(String), deadline: auth.deadline.toString(), nonce: nonce.toString(), pkKeccak: keccak256(pk), pkBytes: (pk.length - 2) / 2, sigBytes: sigLen, message: m, nobleVerifies: nobleOk };
  if (functionName === "setVerifier") {
    const pm = keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }, { type: "address" }, { type: "bytes32" }, { type: "address" }], [POSS, 44005n, OWNER, keccak256(pk), args[0]]));
    row.possessionMessage = pm;
    row.possessionSigBytes = (args[1].length - 2) / 2;
    row.possessionNobleVerifies = ml_dsa65.verify(toBytes(args[1]), toBytes(pm), toBytes(pk));
  }
  out.push(row);
  if (row.sigBytes === 3309) writeFileSync(`data/live-sig-${functionName}-n${nonce}.hex`, auth.pqSignature);
  writeFileSync(`data/live-deadline-${functionName}-n${nonce}.txt`, auth.deadline.toString());
}
writeFileSync("data/live-pq-pk.hex", pk);
writeFileSync("data/live-hybrid.json", JSON.stringify(out, null, 2));
for (const r of out) console.log(r.functionName.padEnd(14), "nonce", r.nonce, r.status, "gas", r.gasUsed, "sig", r.sigBytes, "noble", r.nobleVerifies, r.possessionNobleVerifies !== undefined ? `PoP noble ${r.possessionNobleVerifies}` : "", "pkKeccak", r.pkKeccak);
