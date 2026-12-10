#!/usr/bin/env node
// Times a Firstcall deployment's pages and read APIs: every target several times, reporting min / median / max
// time to first byte and total, and every failure (a 5xx, a timeout, or "indexing" that never finished).
// Usage: node scripts/validation/perf.mjs [https://firstcall-two.vercel.app] [runs=5] [label]
import { mkdirSync, writeFileSync } from "node:fs";

const SITE = (process.argv[2] ?? "https://firstcall-two.vercel.app").replace(/\/$/, "");
const RUNS = Number(process.argv[3] ?? 5);
const LABEL = process.argv[4] ?? "run";
const judges = "0x8623039dEC21A2D970BAcF0326355d9A2cb99f50";
const targets = [
  ["page /", "/"],
  ["page /try", "/try"],
  ["page /sponsor", "/sponsor"],
  ["page /campaign", "/campaign"],
  ["page /campaign/<demo>", "/campaign/0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB"],
  ["page /verify", "/verify"],
  ["page /developers", "/developers"],
  ["api ledger (demo)", "/api/ledger"],
  ["api ledger (judges)", `/api/ledger?treasury=${judges}`],
  ["api purchases page", "/api/ledger/purchases?limit=20"],
  ["api campaigns", "/api/campaigns"],
  ["api facilitator supported", "/api/facilitator/supported"],
  ["merchant 402 (unpaid)", "/api/m/aevum?address=0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b"],
];

async function once(path) {
  const t0 = performance.now();
  try {
    let res;
    // "indexing" (503) is the designed first answer for a cold campaign: wait and ask again, counting the time.
    for (let i = 0; i < 20; i++) {
      res = await fetch(`${SITE}${path}`, { signal: AbortSignal.timeout(60_000), headers: { "cache-control": "no-cache" } });
      if (res.status !== 503) break;
      await res.arrayBuffer();
      await new Promise((r) => setTimeout(r, 3000));
    }
    const ttfb = performance.now() - t0;
    await res.arrayBuffer();
    const total = performance.now() - t0;
    const ok = res.status < 500 && (res.status !== 404 || path.startsWith("/api/ledger?treasury=0x0"));
    return { status: res.status, ttfb, total, ok, cache: res.headers.get("x-vercel-cache"), serverTiming: res.headers.get("server-timing") };
  } catch (e) {
    return { status: 0, ttfb: performance.now() - t0, total: performance.now() - t0, ok: false, error: e.name };
  }
}

const stat = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return { min: s[0], median: s[Math.floor(s.length / 2)], max: s[s.length - 1] };
};
const ms = (v) => `${(v / 1000).toFixed(2)}s`.padStart(7);

const report = { site: SITE, label: LABEL, at: new Date().toISOString(), runs: RUNS, targets: [] };
console.log(`${SITE}  ${RUNS} runs each  ${report.at}\n`);
console.log(`${"target".padEnd(28)} ${"first".padStart(7)} ${"min".padStart(7)} ${"median".padStart(7)} ${"max".padStart(7)}  fails  statuses`);
for (const [name, path] of targets) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) runs.push(await once(path));
  const good = runs.filter((r) => r.ok);
  const t = good.length ? stat(good.map((r) => r.total)) : { min: NaN, median: NaN, max: NaN };
  const entry = { name, path, first: runs[0], total: t, ttfb: good.length ? stat(good.map((r) => r.ttfb)) : null, failures: runs.length - good.length, statuses: runs.map((r) => r.status), cache: runs.map((r) => r.cache) };
  report.targets.push(entry);
  console.log(`${name.padEnd(28)} ${ms(runs[0].total)} ${ms(t.min)} ${ms(t.median)} ${ms(t.max)}  ${String(entry.failures).padStart(5)}  ${[...new Set(entry.statuses)].join(",")}`);
}
const out = new URL(`../../docs/results/perf/${LABEL}-${report.at.slice(0, 16).replace(/[:T]/g, "-")}.json`, import.meta.url);
mkdirSync(new URL(".", out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
console.log(`\nwritten ${out.pathname.split("/firstcall/")[1]}`);
