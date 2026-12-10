// Independent FIPS 204 ExpandA byte-consumption check for the live sponsor ML-DSA-65 public key.
// Written from scratch for round 2; does NOT import the project's packages/ops/src/pq-vectors.ts.
// SHAKE128 comes from @noble/hashes (an independent XOF implementation).
import { readFileSync } from "node:fs";
import { shake128 } from "/Users/mac/work/web3/qday/firstcall/node_modules/.pnpm/@noble+hashes@1.8.2/node_modules/@noble/hashes/sha3.js";

const Q = 8380417; // ML-DSA modulus
const K = 6, L = 5; // ML-DSA-65: A is k x l = 6 x 5
const RATE = 168;   // SHAKE128 rate in bytes

const pkHex = readFileSync(new URL("../round1/data/live-pq-pk.hex", import.meta.url), "utf8").trim().replace(/^0x/, "");
const pk = Buffer.from(pkHex, "hex");
if (pk.length !== 1952) throw new Error(`pk length ${pk.length}, expected 1952`);
const rho = pk.subarray(0, 32); // FIPS 204: pk = rho (32) || t1 (packed)

// CoeffFromThreeBytes (FIPS 204 Alg 14): b0 + 256*b1 + 65536*(b2 & 0x7f); valid iff < q.
function bytesToCollect256(seed) {
  // Squeeze in 168-byte blocks and run RejNTTPoly; count bytes consumed to reach 256 coefficients.
  // We request a generous stream; the acceptance loop stops as soon as 256 are collected.
  const stream = shake128(seed, { dkLen: RATE * 12 }); // up to 12 blocks, far beyond any real need
  let accepted = 0;
  let i = 0;
  while (accepted < 256) {
    if (i + 3 > stream.length) throw new Error("stream exhausted (>12 blocks) — would be impossible for a real key");
    const b0 = stream[i], b1 = stream[i + 1], b2 = stream[i + 2];
    const d = b0 + 256 * b1 + 65536 * (b2 & 0x7f);
    i += 3;
    if (d < Q) accepted++;
  }
  return i; // bytes consumed from the XOF stream
}

let max = 0, maxAt = null;
const rows = [];
for (let r = 0; r < K; r++) {
  for (let s = 0; s < L; s++) {
    // FIPS 204 Alg 32 ExpandA: seed = rho || IntegerToBytes(s,1) || IntegerToBytes(r,1)
    const seed = Buffer.concat([rho, Buffer.from([s]), Buffer.from([r])]);
    const bytes = bytesToCollect256(seed);
    const blocks = Math.ceil(bytes / RATE);
    rows.push({ r, s, bytes, blocks, sixthBlock: bytes > 5 * RATE });
    if (bytes > max) { max = bytes; maxAt = { r, s }; }
  }
}

const anySixth = rows.some((x) => x.sixthBlock);
console.log(JSON.stringify({
  pkKeccakInput: "0x" + pkHex.slice(0, 16) + "...",
  rhoHex: "0x" + Buffer.from(rho).toString("hex"),
  instances: rows.length,
  maxBytes: max,
  maxBlocks: Math.ceil(max / RATE),
  maxAt,
  fiveBlockBound: 5 * RATE,
  anyInstanceNeedsSixthBlock: anySixth,
  perInstance: rows,
}, null, 2));
