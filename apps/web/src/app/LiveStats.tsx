"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usd8 } from "@/lib/format";
import { DEMO_TREASURY } from "@/lib/campaign";

type Totals = { sponsoredPurchases: number; activatedAgents: number; verifiedSelfPaidPurchases: number; unusedBudget: string; sponsoredSpend: string };

export function LiveStats() {
  const [t, setT] = useState<Totals | null>(null);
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
    ["Sponsored purchases", t ? String(t.sponsoredPurchases) : null],
    ["Agents activated", t ? String(t.activatedAgents) : null],
    ["Paid for themselves later", t ? String(t.verifiedSelfPaidPurchases) : null],
    ["Budget not yet spent", t ? `${usd8(t.unusedBudget)} tUSD8` : null],
  ];
  const age = asOf ? Math.max(0, Math.round((Date.now() - asOf) / 1000)) : null;

  return (
    <div>
      <div className="card grid grid-cols-2 sm:grid-cols-4 sm:divide-x sm:divide-line">
        {stats.map(([k, v]) => (
          <div key={k} className="p-5">
            <div className="label">{k}</div>
            <div className="mt-2 h-8 text-2xl font-semibold tabular-nums">
              {v ?? (failed ? "—" : <span className="inline-block h-6 w-16 animate-pulse rounded bg-panel-2 align-middle" />)}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-faint">
        <span>
          Demo campaign, read from Aevum
          {age !== null && <> · as of {age < 60 ? `${age}s` : `${Math.round(age / 60)} min`} ago</>}
          {failed && (
            <>
              {" "}· could not load.{" "}
              <button onClick={() => load()} className="text-amber hover:underline">Retry</button>
            </>
          )}
        </span>
        <Link href={`/campaign/${DEMO_TREASURY}`} className="text-amber hover:underline">Open the demo campaign →</Link>
      </div>
    </div>
  );
}
