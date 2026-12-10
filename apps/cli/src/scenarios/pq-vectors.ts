// Verifier gate V: tests eth-act's ML-DSA-65 opt-v3 bytecode (unmodified) on a Shanghai EVM.
// 1. Deploys it with a plain CREATE on a local `anvil --hardfork shanghai` (RPC from argv, default :8546).
// 2. Runs every upstream EIP-8355 vector: bytecode result must equal the expected result AND
//    @noble/post-quantum's independent FIPS 204 verify.
// 3. Computes, per key, the exact SHAKE128 bytes ExpandA's RejNTTPoly needs. The bytecode executes MCOPY
//    (absent on Shanghai) only on its sixth-squeeze path, i.e. when an instance needs more than 840 bytes
//    (5 blocks of 168). ExpandA reads only rho = pk[0:32], so this is a property of the key alone.
// 4. Signs 20 messages with the sponsor's key: all must verify; tampered ones must not.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { createPublicClient, createWalletClient, http, hexToBytes, bytesToHex, concat, toHex, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import { pqKey } from "../pq.ts";
import { writeJson } from "../env.ts";

const RPC = process.argv[3] ?? "http://127.0.0.1:8546";
const BYTECODE_FILE = process.argv[2];
const runtime = ("0x" + readFileSync(BYTECODE_FILE, "utf8").trim().replace(/^0x/, "")) as Hex;
const Q = 8380417;
const K = 6;
const L = 5;

/** Bytes of SHAKE128 output RejNTTPoly consumes for A[r][s] (FIPS 204 Algorithms 30 and 32). */
function rejNttBytes(rho: Uint8Array, r: number, s: number): number {
  const stream = createHash("shake128", { outputLength: 1008 }).update(Buffer.concat([rho, Buffer.from([s, r])])).digest();
  let j = 0;
  let used = 0;
  while (j < 256) {
    if (used + 3 > stream.length) return Infinity; // beyond the 1008-byte bound: verifier rejects
    const z = stream[used] | (stream[used + 1] << 8) | ((stream[used + 2] & 0x7f) << 16);
    used += 3;
    if (z < Q) j++;
  }
  return used;
}

export function expandABytes(pk: Uint8Array) {
  const rho = pk.slice(0, 32);
  let max = 0;
  for (let r = 0; r < K; r++) for (let s = 0; s < L; s++) max = Math.max(max, rejNttBytes(rho, r, s));
  return { maxBytes: max, maxBlocks: Math.ceil(max / 168), reachesSixthSqueeze: max > 840 };
}

const anvilKey = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"; // anvil's public dev key, local chain only
const pub = createPublicClient({ chain: foundry, transport: http(RPC) });
const wallet = createWalletClient({ account: privateKeyToAccount(anvilKey), chain: foundry, transport: http(RPC) });

// Plain CREATE: PUSH2 len, DUP1, PUSH1 0x0c, PUSH1 0, CODECOPY, PUSH1 0, RETURN, then the runtime.
const len = (runtime.length - 2) / 2;
const initcode = (`0x61${len.toString(16).padStart(4, "0")}80600c6000396000f3` + runtime.slice(2)) as Hex;
const deployTx = await wallet.sendTransaction({ data: initcode, gas: 12_000_000n });
const deployed = await pub.waitForTransactionReceipt({ hash: deployTx });
const verifier = deployed.contractAddress!;
const onchain = await pub.getCode({ address: verifier });
console.log(`deployed ${len} bytes at ${verifier} (code matches file: ${onchain?.toLowerCase() === runtime.toLowerCase()}), gas ${deployed.gasUsed}`);

async function evmVerify(calldata: Hex): Promise<{ result: 0 | 1 | "revert"; gas?: bigint }> {
  try {
    const r = await pub.call({ to: verifier, data: calldata, gas: 16_000_000n });
    const gas = await pub.estimateGas({ to: verifier, data: calldata }).catch(() => undefined);
    return { result: BigInt(r.data ?? "0x0") === 1n ? 1 : 0, gas };
  } catch {
    return { result: "revert" };
  }
}

// --- upstream vectors
const vectorFile = BYTECODE_FILE.replace(/MlDsaOpt\/65\/opt\.hex$/, "vectors/mldsa65/calldata.txt");
const lines = readFileSync(vectorFile, "utf8").trim().split("\n");
const vectorResults = [];
let agree = 0;
for (const line of lines) {
  const [cd, expected, ...note] = line.split(/\s+/);
  const bytes = cd === "-" ? new Uint8Array() : hexToBytes(("0x" + cd.replace(/^0x/, "")) as Hex);
  const pk = bytes.slice(0, 1952);
  const sig = bytes.slice(1952, 1952 + 3309);
  const msg = bytes.slice(1952 + 3309);
  const evm = await evmVerify(bytesToHex(bytes));
  let noble: 0 | 1 = 0;
  try {
    noble = bytes.length >= 1952 + 3309 && ml_dsa65.verify(sig, msg, pk) ? 1 : 0;
  } catch {
    noble = 0;
  }
  const exp = Number(expected) as 0 | 1;
  const key = pk.length === 1952 ? expandABytes(pk) : null;
  const ok = evm.result === exp && noble === exp;
  if (ok) agree++;
  vectorResults.push({ note: note.join(" "), expected: exp, bytecode: evm.result, noble, agree: ok, gas: evm.gas, expandA: key });
}
console.log(`upstream vectors: ${agree}/${lines.length} agree (bytecode = expected = noble)`);
const reaching = vectorResults.filter((v) => v.expandA?.reachesSixthSqueeze);
console.log(`vector keys needing a sixth SHAKE128 block in ExpandA: ${reaching.length}`);

// --- the sponsor's key
const key = pqKey("sponsor");
const pk = hexToBytes(key.publicKey);
const ours = expandABytes(pk);
console.log(`sponsor key ExpandA: max ${ours.maxBytes} bytes (${ours.maxBlocks} blocks) → sixth squeeze reachable: ${ours.reachesSixthSqueeze}`);
let good = 0;
let tamperedRejected = 0;
const gases: bigint[] = [];
for (let i = 0; i < 20; i++) {
  const msg = toHex(createHash("sha256").update(`firstcall hybrid action ${i}`).digest());
  const sig = key.sign(msg);
  const ok = await evmVerify(concat([key.publicKey, sig, msg]));
  if (ok.result === 1) good++;
  if (ok.gas) gases.push(ok.gas);
  const bad = hexToBytes(sig);
  bad[(i * 97) % bad.length] ^= 1;
  if ((await evmVerify(concat([key.publicKey, bytesToHex(bad), msg]))).result !== 1) tamperedRejected++;
}
console.log(`sponsor key: ${good}/20 signatures verified, ${tamperedRejected}/20 tampered signatures rejected`);

writeJson("docs/results/pq/vectors.json", {
  at: new Date().toISOString(),
  evm: "anvil --hardfork shanghai (local)",
  verifier: { source: "eth-act/ml-dsa-fv tag opt-v3-proved, MlDsaOpt/65/opt.hex, unmodified", bytes: len, deployGas: deployed.gasUsed },
  vectors: { total: lines.length, agree, results: vectorResults },
  sponsorKey: { keyHash: key.keyHash, expandA: ours, signaturesVerified: good, tamperedRejected, gas: gases },
});
process.exit(agree === lines.length && good === 20 && tamperedRejected === 20 && !ours.reachesSixthSqueeze ? 0 : 1);
