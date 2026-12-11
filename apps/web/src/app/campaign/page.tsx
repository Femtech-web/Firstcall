"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { isAddress, type Address } from "viem";
import { DEMO_TREASURY } from "@/lib/campaign";
import { connectWallet, explain } from "@/lib/wallet";
import { short, usd8 } from "@/lib/format";

type Campaign = { treasury: Address; owner: Address; budget: string; end: number; block: number; tx: string; name: string | null };

export default function Campaigns() {
  const router = useRouter();
  const [items, setItems] = useState<Campaign[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [owner, setOwner] = useState<Address | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);

  const page = useCallback(
    async (after: string | null) => {
      setState("loading");
      try {
        const q = new URLSearchParams({ limit: "20" });
        if (owner) q.set("owner", owner);
        if (after) q.set("cursor", after);
        const res = await fetch(`/api/campaigns?${q}`);
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        setItems((xs) => (after ? [...xs, ...body.items] : body.items));
        setTotal(body.total);
        setCursor(body.nextCursor);
        setState("ready");
      } catch {
        setState("failed");
      }
    },
    [owner],
  );

  useEffect(() => {
    page(null);
  }, [page]);

  const now = Date.now() / 1000;
  return (
    <main className="mx-auto max-w-4xl px-4 pt-10 sm:px-6">
      <p className="label">Campaigns</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Find a campaign</h1>
      <p className="mt-2 text-muted">Every campaign created through Firstcall on Aevum. Anyone can open one and see what its money bought; only its owner can change it.</p>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href={`/campaign/${DEMO_TREASURY}`} className="rounded-lg border border-line px-3 py-2 text-sm hover:bg-panel">Open the demo campaign</Link>
        {owner ? (
          <button onClick={() => setOwner(null)} className="rounded-lg border border-amber/50 bg-amber-dim px-3 py-2 text-sm text-amber">Showing campaigns owned by {short(owner)} · show all</button>
        ) : (
          <button
            onClick={async () => {
              try {
                setOwner((await connectWallet()).account);
              } catch (e) {
                setError(explain(e));
              }
            }}
            className="rounded-lg border border-line px-3 py-2 text-sm hover:bg-panel"
          >
            Show my campaigns
          </button>
        )}
        <Link href="/sponsor" className="rounded-lg bg-amber px-3 py-2 text-sm font-semibold text-ink hover:brightness-110">Launch a campaign</Link>
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (isAddress(address.trim())) router.push(`/campaign/${address.trim()}`);
          else setError("That is not a campaign address (0x… 42 characters).");
        }}
      >
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Open a campaign by its address (0x…)" aria-label="Campaign address" className="hash min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-2 outline-none focus:border-amber" />
        <button className="rounded-lg border border-line px-4 py-2 text-sm hover:bg-panel">Open</button>
      </form>
      {error && <p className="mt-3 text-sm text-bad">{error}</p>}

      <section className="card mt-6 p-5">
        {state === "failed" && (
          <p className="text-sm text-bad">Could not load the list from Aevum. <button onClick={() => page(null)} className="underline">Try again</button></p>
        )}
        {state !== "failed" && total === 0 && <p className="text-sm text-faint">{owner ? "This wallet owns no campaigns yet." : "No campaigns yet."}</p>}
        {items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-faint">
                <tr><th className="py-1.5 font-normal">Campaign</th><th className="font-normal">Owner</th><th className="font-normal">Budget at launch</th><th className="font-normal">Planned end</th><th className="text-right font-normal">Details</th></tr>
              </thead>
              <tbody className="tabular-nums">
                {items.map((c) => (
                  <tr key={c.treasury} className="border-t border-line">
                    <td className="py-2"><Link href={`/campaign/${c.treasury}`} className="hover:text-amber">{c.name ? <span>{c.name}</span> : null}<span className={`hash ${c.name ? "ml-2 text-faint" : ""}`}>{short(c.treasury)}</span></Link>{c.treasury === DEMO_TREASURY && <span className="ml-2 text-xs text-amber">demo</span>}</td>
                    <td className="hash text-faint">{short(c.owner)}</td>
                    <td>{usd8(c.budget)} tUSD8</td>
                    <td className={c.end < now ? "text-faint" : ""}>{c.end < now ? "ended " : ""}{new Date(c.end * 1000).toLocaleDateString()}</td>
                    <td className="text-right"><Link href={`/campaign/${c.treasury}`} className="text-amber hover:underline">View</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex items-center justify-between text-xs text-faint">
          <span>{total ? `Showing ${items.length} of ${total}` : state === "loading" ? "Loading…" : ""}</span>
          {cursor && <button onClick={() => page(cursor)} className="rounded-md border border-line px-3 py-1.5 text-sm text-muted hover:bg-panel-2">Show more</button>}
        </div>
      </section>
    </main>
  );
}
