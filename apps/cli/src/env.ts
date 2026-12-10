import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, publicActions, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { aevum, AEVUM_RPC } from "@firstcall/sdk";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

type Wallet = { role: string; address: Address; privateKey: Hex };
const wallets: Wallet[] = readFileSync(resolve(ROOT, ".secrets/wallets.jsonl"), "utf8")
  .trim()
  .split("\n")
  .map((l) => JSON.parse(l));

export function account(role: string) {
  const w = wallets.find((x) => x.role === role);
  if (!w) throw new Error(`no wallet for role ${role}`);
  return privateKeyToAccount(w.privateKey);
}

export const addressOf = (role: string) => account(role).address;

export const publicClient = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { retryCount: 0, timeout: 30_000 }) });

export const walletClient = (role: string) =>
  createWalletClient({ account: account(role), chain: aevum, transport: http(AEVUM_RPC, { retryCount: 0, timeout: 30_000 }) }).extend(publicActions);

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(resolve(ROOT, path), "utf8"));
}

export function writeJson(path: string, data: unknown) {
  const full = resolve(ROOT, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, JSON.stringify(data, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n");
}

// Wall-clock based, never behind the chain: facilitators check payment windows against their own clocks.
export const nowSeconds = async () => Math.max(Math.floor(Date.now() / 1000), Number((await publicClient.getBlock()).timestamp));
