// Generates operator keys into .secrets/wallets.jsonl (git-ignored) and prints only the addresses to fund.
// Usage: pnpm firstcall keys <role…>   e.g. sponsor sponsor-home issuer facilitator merchant-extract merchant-aevum
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const file = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.secrets/wallets.jsonl");
const roles = process.argv.slice(2);
if (roles.length === 0) throw new Error("usage: pnpm firstcall keys <role…>");
const taken = new Set(existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l).role) : []);
mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
for (const role of roles) {
  if (taken.has(role)) {
    console.log(`${role.padEnd(18)} exists, kept`);
    continue;
  }
  const privateKey = generatePrivateKey();
  const { address } = privateKeyToAccount(privateKey);
  appendFileSync(file, JSON.stringify({ role, address, privateKey }) + "\n", { mode: 0o600 });
  console.log(`${role.padEnd(18)} ${address}`);
}
console.log("\nKeys are in .secrets/wallets.jsonl (git-ignored). Fund the addresses; never share the file.");
