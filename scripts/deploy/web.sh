#!/usr/bin/env bash
# Deploys apps/web to Vercel from a clean export of the repo: no .secrets, .env*, node_modules or journals.
# Refuses to deploy if any key from .secrets appears in the export. Usage: scripts/deploy/web.sh [--prod]
set -euo pipefail
ROOT="$(git rev-parse --show-toplevel)"
OUT="$(mktemp -d)/firstcall"
rsync -a --exclude '.secrets' --exclude '.env*' --exclude 'node_modules' --exclude '.firstcall' --exclude '.next' --exclude '.git' \
  --exclude 'contracts/evm/out' --exclude 'contracts/evm/cache' --exclude 'contracts/evm/lib' --exclude 'contracts/evm/broadcast' \
  --exclude 'examiner' --exclude 'deployments/invites' --exclude '.vercel' --exclude '*.tsbuildinfo' "$ROOT/" "$OUT/"
node -e '
  const fs = require("fs"), path = require("path");
  const keys = fs.readFileSync(process.argv[1], "utf8").trim().split("\n").map((l) => JSON.parse(l).privateKey.slice(2).toLowerCase());
  const pq = path.join(path.dirname(process.argv[1]), "pq");
  if (fs.existsSync(pq)) for (const f of fs.readdirSync(pq)) keys.push(JSON.parse(fs.readFileSync(path.join(pq, f), "utf8")).seed.slice(2).toLowerCase());
  let hits = 0;
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else { const s = fs.readFileSync(p, "utf8").toLowerCase(); for (const k of keys) if (s.includes(k)) { console.error("secret found in", p); hits++; } } } };
  walk(process.argv[2]);
  if (hits) process.exit(1);
  console.log("secret scan: clean");
' "$ROOT/.secrets/wallets.jsonl" "$OUT"
mkdir -p "$OUT/.vercel"
cp "$ROOT/.vercel/project.json" "$OUT/.vercel/project.json"
cd "$OUT"
"${VERCEL_BIN:-npx --yes vercel@latest}" deploy --yes "$@"
