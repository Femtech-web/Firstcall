// Opcode-level trace of the eth-act ML-DSA-65 verifier bytecode on a LOCAL non-fork Shanghai anvil,
// for the real live sponsor key + a real live verifying signature. Counts MCOPY executions directly.
import { readFileSync } from "node:fs";
import { createPublicClient, createTestClient, http, toBytes, keccak256 } from "viem";

const RPC = "http://127.0.0.1:8701";
const ADDR = "0x00000000000000000000000000000000000000AA";

const impl = "0x" + readFileSync("data/pqimpl.hex", "utf8").trim().replace(/^0x/, "");
const pk = readFileSync("data/live-pq-pk.hex", "utf8").trim();
const sig = readFileSync("data/live-sig-unpause-n1.hex", "utf8").trim();
// message for the hybrid unpause at nonce 1 (recomputed independently in decode-live-hybrid.mjs)
const msg = JSON.parse(readFileSync("data/live-hybrid.json", "utf8")).find((r) => r.functionName === "unpause" && r.nobleVerifies).message;

const strip = (h) => h.replace(/^0x/, "");
// EIP-8355 calldata layout: publicKey || signature || message (empty context)
const calldata = "0x" + strip(pk) + strip(sig) + strip(msg);

const wait = async () => {
  for (let i = 0; i < 60; i++) {
    try { await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]}' }); return; }
    catch { await new Promise((r) => setTimeout(r, 300)); }
  }
  throw new Error("anvil not up");
};

const rpc = async (method, params) => {
  const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(method + ": " + JSON.stringify(j.error));
  return j.result;
};

await wait();
await rpc("anvil_setCode", [ADDR, impl]);
const code = await rpc("eth_getCode", [ADDR, "latest"]);
console.log("etched code bytes:", (code.length - 2) / 2, "keccak:", keccak256(code));

// 1. Plain eth_call: does the verifier return 1 for this valid live signature on Shanghai?
const ret = await rpc("eth_call", [{ to: ADDR, data: calldata, gas: "0x7A1200" /* 8M */ }, "latest"]);
console.log("eth_call return:", ret, "=> verdict:", BigInt(ret || "0x0") === 1n ? "VALID (1)" : "not 1");

// 2. debug_traceCall with the default struct logger; count executed opcodes (esp. MCOPY).
let trace;
try {
  trace = await rpc("debug_traceCall", [{ to: ADDR, data: calldata, gas: "0x7A1200" }, "latest", { disableStack: true, disableMemory: true, disableStorage: true }]);
} catch (e) {
  console.log("debug_traceCall failed:", e.message);
  process.exit(0);
}
const logs = trace.structLogs || [];
const counts = {};
for (const s of logs) counts[s.op] = (counts[s.op] || 0) + 1;
console.log("total opcode steps:", logs.length, "failed:", trace.failed, "gas:", trace.gas);
console.log("MCOPY executions:", counts.MCOPY || 0);
console.log("top opcodes:", Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k}:${v}`).join(" "));
