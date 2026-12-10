// A sponsored x402 payment on QDay Aevum from an agent that holds nothing, using the published @firstcall/sdk.
// Run: npm install && node index.mjs [invite-link]
//
// The agent's key and its payment journal are kept in ./agent-state.json (a throwaway test key: it never holds
// money). Keeping them is what makes a re-run safe: if a payment did not complete, running again with the same
// journal collects it if it settled late, or re-sends the same signed payment; it never pays twice.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, formatUnits, http } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { AEVUM_RPC, PersistentJournal, TUSD8, aevum, createFirstcallFetch, tokenAbi } from "@firstcall/sdk";

const BASE = process.env.FIRSTCALL_URL ?? "https://firstcall-two.vercel.app";
const STATE = "agent-state.json";
const invite = process.argv[2];
const publicClient = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { timeout: 60_000 }) });

const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : { key: generatePrivateKey(), journal: [], voucher: null };
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 2), { mode: 0o600 });
save();
const agent = privateKeyToAccount(state.key);
const balance = async () => formatUnits(await publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [agent.address] }), 6);
console.log(`agent ${agent.address} holds ${await balance()} tUSD8`);

// An access pass from the campaign's issuer. An invite link carries the sponsor's signed policy; without one, the
// public demo code is used. The pass is reused while it is valid.
if (!state.voucher || state.voucher.expiry * 1000 < Date.now() + 60_000) {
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
  state.voucher = voucher;
  save();
}
console.log(`access pass from campaign ${state.voucher.treasury}, valid until ${new Date(state.voucher.expiry * 1000).toISOString()}`);

const journal = new PersistentJournal(state.journal, (all) => {
  state.journal = all;
  save();
});
const paidFetch = createFirstcallFetch({ publicClient, agent, voucher: state.voucher, journal, onEvent: (e) => e.type === "plan" && console.log(`plan: ${e.plan}`) });
const started = Date.now();
const { response, payment, stopped, notSettled } = await paidFetch(`${BASE}/api/m/aevum?address=0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b`);

if (notSettled) {
  console.log(`the merchant did not complete the payment (${notSettled}).`);
  console.log("Aevum may just be slow. Run `node index.mjs` again: it collects the payment if it settled, or re-sends the same one.");
  process.exit(1);
}
if (!response.ok) throw new Error(`HTTP ${response.status}${stopped ? `: ${stopped}` : ""}`);
const result = await response.json();
console.log(`HTTP ${response.status} in ${((Date.now() - started) / 1000).toFixed(1)} s: ${result.kind}, ${result.activity?.transactions} transactions`);
console.log(`paid ${formatUnits(BigInt(payment.amount), 6)} tUSD8, ${payment.mode === "sponsored" ? "by the sponsor's campaign" : "from the agent's own wallet"}${payment.replay ? " (collected, not paid again)" : ""}`);
console.log(`settlement  ${payment.transaction}`);
console.log(`receipt     signed by ${payment.receipt?.merchant}`);
console.log(`verify      ${BASE}/verify?tx=${payment.transaction}`);
console.log(`agent still holds ${await balance()} tUSD8`);
