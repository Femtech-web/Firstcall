#!/usr/bin/env node
// firstcall: verify Firstcall purchases and manage your campaigns on QDay Aevum from a terminal.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, formatUnits, getAddress, http, isAddress, isHex, zeroAddress, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { AEVUM_RPC, TUSD8, aevum, tokenAbi, treasuryAbi, txUrl } from "@firstcall/sdk";
import { ACTIONS, inspectPurchase, ownerCall, ownerAbi, pqFromSeed, signInvite } from "./lib.ts";

const SITE = process.env.FIRSTCALL_URL ?? "https://firstcall-two.vercel.app";
const client = createPublicClient({ chain: aevum, batch: { multicall: true }, transport: http(process.env.AEVUM_RPC ?? AEVUM_RPC, { timeout: 60_000, retryCount: 2 }) });
const [command, ...rest] = process.argv.slice(2);
const opt = (flag: string) => (rest.includes(flag) ? rest[rest.indexOf(flag) + 1] : undefined);
const t = (v: bigint) => `${formatUnits(v, 6)} tUSD8`;
// The demonstration merchants run by the hosted Firstcall service; other merchants are shown by address.
const NAMES: Record<string, string> = {
  "0xa3eed1e615f13715223f8ec83405ab7d5b51a2bb": "Page Extract (0xa3EE…a2Bb)",
  "0x4dd39418b3481248e888137026c3f85e028b931b": "Aevum Lookup (0x4Dd3…931b)",
};

const HELP = `firstcall: verify Firstcall purchases and manage your campaigns on QDay Aevum (testnet)

Anyone, no key:
  firstcall verify <tx>                  check a purchase from the chain: who paid, which merchant, which agent
  firstcall campaign <treasury>          a campaign's state, owner, refund address and merchants

Post-quantum key, created and kept on this machine:
  firstcall pq-key --out <file>          new ML-DSA-65 seed in <file> (mode 600); prints only its public key hash,
                                          which you paste into the launch page before launching

Campaign owner (FIRSTCALL_OWNER_KEY=0x… in the environment; never passed as an argument):
  firstcall invite <treasury> [--days 7] [--hours 2] [--code <code>]
                                          print an invite link for agents, signed by the owner
  firstcall manage <treasury> <action> [args…]
      removing power, owner key only:     ${ACTIONS.removing.join(" | ")}
      granting power:                     ${ACTIONS.granting.join(" | ")}
      "protect" switches post-quantum protection on for a campaign launched with your key hash. After that,
      granting power also needs the owner's ML-DSA-65 seed:
      FIRSTCALL_PQ_SEED=0x… or FIRSTCALL_PQ_SEED_FILE=<path>. Amounts and caps are in tUSD8, e.g. 0.02.

Docs: ${SITE}/developers`;

function ownerKey() {
  const k = process.env.FIRSTCALL_OWNER_KEY;
  if (!k || !isHex(k) || k.length !== 66) throw new Error("set FIRSTCALL_OWNER_KEY to the campaign owner's private key (0x + 64 hex)");
  return privateKeyToAccount(k as Hex);
}
function pqSeed(): Hex | undefined {
  if (process.env.FIRSTCALL_PQ_SEED) return process.env.FIRSTCALL_PQ_SEED as Hex;
  const file = process.env.FIRSTCALL_PQ_SEED_FILE;
  if (!file) return undefined;
  const raw = readFileSync(file, "utf8").trim();
  return (raw.startsWith("{") ? JSON.parse(raw).seed : raw) as Hex;
}
function treasuryArg() {
  if (!rest[0] || !isAddress(rest[0])) throw new Error("give the campaign's treasury address (0x…), as shown on its console page");
  return getAddress(rest[0]);
}

async function main() {
  switch (command) {
    case "verify": {
      if (!rest[0] || !/^0x[0-9a-fA-F]{64}$/.test(rest[0])) throw new Error("give a settlement transaction hash (0x + 64 hex)");
      const p = await inspectPurchase(client as never, rest[0] as Hex);
      console.log(p.kind === "sponsored" ? "Sponsored purchase" : "Purchase paid from the agent's own wallet");
      console.log(`  amount      ${t(p.value)}`);
      console.log(`  paid to     ${p.to}`);
      console.log(`  paid by     ${p.from}${p.kind === "sponsored" ? ` (envelope of campaign ${p.treasury})` : ""}`);
      if (p.kind === "sponsored") console.log(`  for agent   ${p.beneficiary}, free call #${p.call}\n  request     ${p.requestHash}`);
      for (const [label, ok] of p.checks) console.log(`  ${ok ? "✓" : "✗"} ${label}`);
      console.log(`  ${txUrl(rest[0])}`);
      return p.checks.every(([, ok]) => ok);
    }
    case "campaign": {
      const T = treasuryArg();
      const owner0 = await client.readContract({ address: T, abi: treasuryAbi, functionName: "owner" }).catch(() => null);
      if (!owner0) throw new Error(`${T} is not a Firstcall campaign (no campaign contract at that address on Aevum)`);
      const [state, owner, home, verifier, paused, ended, envelopes, held] = await Promise.all([
        client.readContract({ address: T, abi: treasuryAbi, functionName: "redemptionState" }),
        client.readContract({ address: T, abi: treasuryAbi, functionName: "owner" }),
        client.readContract({ address: T, abi: treasuryAbi, functionName: "home" }),
        client.readContract({ address: T, abi: treasuryAbi, functionName: "verifier" }),
        client.readContract({ address: T, abi: treasuryAbi, functionName: "paused" }),
        client.readContract({ address: T, abi: treasuryAbi, functionName: "ended" }),
        client.readContract({ address: T, abi: treasuryAbi, functionName: "envelopes" }),
        client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [T] }),
      ]);
      const status = ended ? "ended" : paused ? "paused" : state[1] === zeroAddress ? "not admitting new agents" : state[0] ? "active" : "expired";
      console.log(`Campaign ${T}: ${status}${verifier !== zeroAddress ? ", post-quantum protected" : ""}`);
      console.log(`  owner            ${owner}\n  refund address   ${home}\n  approves agents  ${state[1] === zeroAddress ? "nobody" : state[1]}\n  ends             ${new Date(Number(state[3]) * 1000).toISOString()}`);
      console.log(`  not assigned     ${t(held)}`);
      const { envelopeAbi } = await import("@firstcall/sdk");
      const rows: { closed: boolean; line: string }[] = [];
      for (const e of envelopes) {
        const [merchant, closed, maxPerCall, uses, balance] = await Promise.all([
          client.readContract({ address: e, abi: envelopeAbi, functionName: "merchant" }),
          client.readContract({ address: e, abi: envelopeAbi, functionName: "closed" }),
          client.readContract({ address: e, abi: envelopeAbi, functionName: "maxPerCall" }),
          client.readContract({ address: e, abi: envelopeAbi, functionName: "usesPerAgent" }),
          client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [e] }),
        ]);
        rows.push({ closed, line: `${NAMES[merchant.toLowerCase()] ?? merchant}: ${t(balance)} left, up to ${t(maxPerCall)} per call, ${uses} free calls per agent` });
      }
      for (const r of rows.filter((x) => !x.closed)) console.log(`  merchant  ${r.line}`);
      for (const r of rows.filter((x) => x.closed)) console.log(`  closed    ${r.line} (history)`);
      console.log(`  console          ${SITE}/campaign/${T}`);
      return true;
    }
    case "pq-key": {
      const file = opt("--out");
      if (!file) throw new Error("give a file to keep the seed in: firstcall pq-key --out owner.pq");
      if (existsSync(file)) throw new Error(`${file} exists; not overwriting a key`);
      const seed = `0x${randomBytes(32).toString("hex")}` as Hex;
      writeFileSync(file, JSON.stringify({ seed }) + "\n", { mode: 0o600 });
      console.log(`ML-DSA-65 seed written to ${file} (keep it safe and offline; it cannot be recovered).`);
      console.log(`public key hash, to paste into the launch page: ${pqFromSeed(seed).keyHash}`);
      return true;
    }
    case "invite": {
      const T = treasuryArg();
      const owner = ownerKey();
      const code = opt("--code") ?? Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12);
      const expiry = Math.floor(Date.now() / 1000) + Number(opt("--days") ?? 7) * 86_400;
      const url = await signInvite(owner, T, { code, voucherLifetime: Math.round(Number(opt("--hours") ?? 2) * 3600), expiry, base: SITE });
      console.log(url);
      return true;
    }
    case "manage": {
      const T = treasuryArg();
      const [action, ...args] = rest.slice(1);
      const owner = ownerKey();
      const seed = pqSeed();
      const call = await ownerCall(client as never, T, action, args, seed ? pqFromSeed(seed) : undefined);
      const wallet = createWalletClient({ account: owner, chain: aevum, transport: http(process.env.AEVUM_RPC ?? AEVUM_RPC, { timeout: 60_000 }) });
      const hash = await wallet.writeContract({ address: T, abi: ownerAbi, functionName: call.functionName as never, args: call.args as never, type: "legacy", gas: 12_000_000n, gasPrice: await client.getGasPrice() });
      console.log(`${action}: sent ${txUrl(hash)}`);
      const r = await client.waitForTransactionReceipt({ hash, timeout: 300_000 });
      console.log(`${action}: ${r.status === "success" ? "done" : "refused on-chain"} (gas ${r.gasUsed})`);
      return r.status === "success";
    }
    default:
      console.log(HELP);
      return !command || command === "help" || command === "--help";
  }
}

main().then(
  (ok) => process.exit(ok ? 0 : 1),
  (e) => {
    console.error(`firstcall: ${(e as Error).message.split("\n")[0]}`);
    process.exit(1);
  },
);
