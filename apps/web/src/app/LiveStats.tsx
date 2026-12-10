"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { short, usd8 } from "@/lib/format";
import { DEMO_TREASURY } from "@/lib/campaign";

type Totals = { sponsoredPurchases: number; activatedAgents: number; verifiedSelfPaidPurchases: number; unusedBudget: string; sponsoredSpend: string };
type Purchase = { tx: string; at: string; merchantName: string | null; amount: string; beneficiary: string | null };

/** The demo campaign's live numbers and latest purchases, read from Aevum through /api/ledger. */
export function LiveStats() {
  const [t, setT] = useState<Totals | null>(null);
  const [latest, setLatest] = useState<Purchase[]>([]);
  const [block, setBlock] = useState<number | null>(null);
  const [asOf, setAsOf] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [, tick] = useState(0);

  async function load(attempt = 0): Promise<void> {
    setFailed(false);
    try {
      const res = await fetch("/api/ledger");
      // 503: the server is reading the campaign from Aevum for the first time.
      if (res.status === 503 && attempt < 10) return void setTimeout(() => load(attempt + 1), 3000);
      if (!res.ok) throw new Error();
      const l = await res.json();
      setT(l.totals);
      setLatest(l.latest ?? []);
      setBlock(l.atBlock ?? null);
      setAsOf(Date.parse(l.computedAt));
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    load();
    const id = setInterval(() => tick((x) => x + 1), 5_000);
    return () => clearInterval(id);
  }, []);

  const stats: [string, string | null][] = [
    ["Purchases paid by the sponsor", t ? String(t.sponsoredPurchases) : null],
    ["Agents that got started", t ? String(t.activatedAgents) : null],
    ["Later paid for themselves", t ? String(t.verifiedSelfPaidPurchases) : null],
    ["Sponsor budget left", t ? `${usd8(t.unusedBudget)} tUSD8` : null],
  ];
  const age = asOf ? Math.max(0, Math.round((Date.now() - asOf) / 1000)) : null;
  const skeleton = <span className="inline-block h-6 w-16 animate-pulse rounded bg-panel-2 align-middle" />;

  return (
    <div>
      <div className="card grid grid-cols-2 sm:grid-cols-4 sm:divide-x sm:divide-line">
        {stats.map(([k, v]) => (
          <div key={k} className="p-5">
            <div className="label">{k}</div>
            <div className="mt-2 min-h-8 text-xl font-semibold leading-tight tabular-nums sm:text-2xl">{v ?? (failed ? "—" : skeleton)}</div>
          </div>
        ))}
      </div>
      <div className="card mt-3 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="label">Latest purchases paid by the sponsor</div>
          <span className="text-xs text-faint">
            {block !== null && <>Aevum block {block.toLocaleString()}</>}
            {age !== null && <> · read {age < 60 ? `${age}s` : `${Math.round(age / 60)} min`} ago</>}
            {failed && (
              <>
                Could not reach Aevum just now.{" "}
                <button onClick={() => load()} className="text-amber hover:underline">Try again</button>
              </>
            )}
          </span>
        </div>
        <ul className="mt-3 divide-y divide-line text-sm">
          {latest.length === 0 && !failed && <li className="py-2 text-faint">Loading…</li>}
          {latest.map((p) => (
            <li key={p.tx} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
              <span>
                <span className="text-text">{p.merchantName ?? "Merchant"}</span>
                <span className="text-muted"> was paid {usd8(p.amount)} tUSD8, a free call for agent </span>
                <span className="hash text-faint">{p.beneficiary ? short(p.beneficiary) : "—"}</span>
              </span>
              <span className="flex items-center gap-3 text-xs">
                <span className="text-faint">{new Date(p.at).toLocaleString()}</span>
                <Link href={`/verify?tx=${p.tx}`} className="text-amber hover:underline">verify</Link>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-3 text-xs">
          <Link href={`/campaign/${DEMO_TREASURY}`} className="text-amber hover:underline">See every purchase in the demo campaign →</Link>
        </div>
      </div>
    </div>
  );
}
