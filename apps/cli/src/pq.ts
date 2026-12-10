import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { bytesToHex, type Hex } from "viem";
import { pqFromSeed } from "@firstcall/cli";
import { ROOT } from "./env.ts";

const dir = resolve(ROOT, ".secrets/pq");

/** The sponsor owner's ML-DSA-65 key (FIPS 204), derived from a 32-byte seed kept in .secrets/pq. */
export function pqKey(name = "sponsor") {
  const file = resolve(dir, `${name}-mldsa65.json`);
  if (!existsSync(file)) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeFileSync(file, JSON.stringify({ seed: bytesToHex(randomBytes(32)) }) + "\n", { mode: 0o600 });
  }
  const { seed } = JSON.parse(readFileSync(file, "utf8")) as { seed: Hex };
  return pqFromSeed(seed);
}
