// A sponsored x402 payment on QDay Aevum from an agent that holds nothing, using the published @firstcall/sdk.
// Run: npm install && node index.mjs [invite-link]
import { createPublicClient, formatUnits, http } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { AEVUM_RPC, MemoryJournal, TUSD8, aevum, createFirstcallFetch, tokenAbi } from "@firstcall/sdk";

const BASE = process.env.FIRSTCALL_URL ?? "https://firstcall-two.vercel.app";
const invite = process.argv[2];
const publicClient = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { timeout: 60_000 }) });
const agent = privateKeyToAccount(generatePrivateKey());
const balance = async () => formatUnits(await publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [agent.address] }), 6);

console.log(`agent ${agent.address} holds ${await balance()} tUSD8`);

// An invite link carries the sponsor's signed policy; without one, the public demo code is used.
let body = { beneficiary: agent.address, invite: "firstcall-demo" };
if (invite) {
  const u = new URL(invite);
  body = {
    beneficiary: agent.address,
    invite: u.searchParams.get("code"),
    treasury: u.searchParams.get("c"),
    policy: { voucherLifetime: Number(u.searchParams.get("l")), expiry: Number(u.searchParams.get("e")), signature: u.searchParams.get("s") },
  };
}
const res = await fetch(`${BASE}/api/issuer/voucher`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const { voucher, error } = await res.json();
if (!res.ok) throw new Error(`no access pass: ${error}`);
console.log(`access pass from campaign ${voucher.treasury}, valid until ${new Date(voucher.expiry * 1000).toISOString()}`);

const paidFetch = createFirstcallFetch({ publicClient, agent, voucher, journal: new MemoryJournal() });
const started = Date.now();
const { response, payment, stopped } = await paidFetch(`${BASE}/api/m/aevum?address=0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b`);
if (!response.ok) throw new Error(`HTTP ${response.status}${stopped ? `: ${stopped}` : ""}`);
const result = await response.json();

console.log(`HTTP ${response.status} in ${((Date.now() - started) / 1000).toFixed(1)} s: ${result.kind}, ${result.activity?.transactions} transactions`);
console.log(`paid ${formatUnits(BigInt(payment.amount), 6)} tUSD8, ${payment.mode === "sponsored" ? "by the sponsor's campaign" : "from the agent's own wallet"}`);
console.log(`settlement  ${payment.transaction}`);
console.log(`receipt     signed by ${payment.receipt?.merchant}`);
console.log(`verify      ${BASE}/verify?tx=${payment.transaction}`);
console.log(`agent still holds ${await balance()} tUSD8`);
