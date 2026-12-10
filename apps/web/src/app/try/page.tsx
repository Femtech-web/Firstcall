"use client";

import { useCallback, useEffect, useState } from "react";
import { createPublicClient, formatUnits, http, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  AEVUM_RPC, PersistentJournal, TUSD8, aevum, createFirstcallFetch, tokenAbi, type Attempt, type FirstcallEvent, type Voucher,
} from "@firstcall/sdk";
import { runCounterpartyBrief, type BriefResult } from "@firstcall/agent";
import { addrLink, short, txLink, usd8 } from "@/lib/format";

const client = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) });

type Line = { kind: "step" | "402" | "plan" | "paid" | "warn" | "info"; text: string; tx?: string };
type Balances = { tQDAY: string; tUSD8: string };

function store<T>(key: string, fallback: T): T {
  try {
    const v = sessionStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

function Brief({ text }: { text: string }) {
  const html = text.split("\n").map((l, i) => {
    const inline = (s: string) =>
      s.split(/(`[^`]+`)/).map((p, j) => (p.startsWith("`") ? <code key={j} className="hash text-amber/90">{p.slice(1, -1)}</code> : p));
    if (l.startsWith("# ")) return <h1 key={i}>{inline(l.slice(2))}</h1>;
    if (l.startsWith("## ")) return <h2 key={i}>{inline(l.slice(3))}</h2>;
    if (l.startsWith("  - ")) return <li key={i} className="ml-8 list-[circle] text-muted">{inline(l.slice(4))}</li>;
    if (l.startsWith("- ")) return <li key={i} className="ml-4 list-disc">{inline(l.slice(2))}</li>;
    if (!l.trim()) return null;
    return <p key={i} className="text-muted">{inline(l)}</p>;
  });
  return <div className="brief text-sm leading-relaxed">{html}</div>;
}

export default function TryPage() {
  const [key, setKey] = useState<Hex | null>(null);
  const [counterparty, setCounterparty] = useState("0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b");
  const [docUrl, setDocUrl] = useState("https://wiki.qday.info/");
  const [invite, setInvite] = useState("firstcall-demo");
  const [before, setBefore] = useState<Balances | null>(null);
  const [after, setAfter] = useState<Balances | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [result, setResult] = useState<BriefResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const k = store<Hex | null>("firstcall.agentKey", null) ?? generatePrivateKey();
    sessionStorage.setItem("firstcall.agentKey", JSON.stringify(k));
    setKey(k);
  }, []);

  const agent = key ? privateKeyToAccount(key) : null;

  const balances = useCallback(async (): Promise<Balances | null> => {
    if (!agent) return null;
    const [n, t] = await Promise.all([
      client.getBalance({ address: agent.address }),
      client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [agent.address] }),
    ]);
    return { tQDAY: formatUnits(n, 18), tUSD8: formatUnits(t, 6) };
  }, [agent]);

  useEffect(() => {
    balances().then(setBefore).catch(() => undefined);
  }, [balances]);

  const add = (l: Line) => setLines((xs) => [...xs, l]);

  const onEvent = (e: FirstcallEvent | { type: "step"; text: string }) => {
    if (e.type === "step") add({ kind: "step", text: e.text });
    else if (e.type === "402") add({ kind: "402", text: `HTTP 402: ${usd8(e.amount)} tUSD8 to ${short(e.payTo)}` });
    else if (e.type === "plan") add({ kind: "plan", text: e.plan === "fresh" ? `sign a sponsored payment (use ${(e.index ?? 0) + 1})` : `${e.plan} an earlier payment for this request` });
    else if (e.type === "sponsor-unavailable") add({ kind: "warn", text: `sponsor unavailable: ${e.reason}` });
    else if (e.type === "own-funds-refused") add({ kind: "warn", text: `own funds not used (${e.reason.replace(/_/g, " ")})` });
    else if (e.type === "paid")
      add({ kind: "paid", text: `${e.record.mode === "sponsored" ? "sponsor paid" : "paid from own funds"} ${usd8(e.record.amount)} tUSD8, receipt verified`, tx: e.record.transaction });
  };

  async function run() {
    if (!agent) return;
    setRunning(true);
    setError(null);
    setLines([]);
    setResult(null);
    setAfter(null);
    try {
      const start = await balances();
      setBefore(start);
      add({ kind: "info", text: `agent ${short(agent.address)} holds ${start?.tUSD8} tUSD8 and ${start?.tQDAY} tQDAY` });
      const res = await fetch("/api/issuer/voucher", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ beneficiary: agent.address, invite }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `voucher refused (${res.status})`);
      const voucher = body.voucher as Voucher;
      add({ kind: "info", text: `voucher issued for this agent, valid until ${new Date(voucher.expiry * 1000).toLocaleTimeString()}` });

      const jkey = `firstcall.journal.${agent.address}`;
      const journal = new PersistentJournal(store<Attempt[]>(jkey, []), (all) => sessionStorage.setItem(jkey, JSON.stringify(all)));
      const paidFetch = createFirstcallFetch({ publicClient: client as never, agent, voucher, journal, onEvent });
      const r = await runCounterpartyBrief({ baseUrl: window.location.origin, counterparty, documentUrl: docUrl }, paidFetch, () => undefined, onEvent);
      setResult(r);
      setAfter(await balances());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  }

  function newAgent() {
    const k = generatePrivateKey();
    sessionStorage.setItem("firstcall.agentKey", JSON.stringify(k));
    setKey(k);
    setLines([]);
    setResult(null);
    setAfter(null);
  }

  const icon: Record<Line["kind"], string> = { step: "→", "402": "402", plan: "✎", paid: "✓", warn: "!", info: "·" };

  return (
    <main className="mx-auto max-w-6xl px-4 pt-12 sm:px-6">
      <p className="label">Try it</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Run an agent that holds nothing</h1>
      <p className="mt-3 max-w-2xl text-muted">
        Your browser creates a fresh agent key with no tokens and no gas. It asks the campaign&apos;s issuer for a voucher, then writes a
        counterparty brief by buying two paid services on Aevum: an address lookup and a page extract. The sponsor pays both, on-chain.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-2">
          <div className="label">Agent</div>
          <div className="mt-2 flex items-center justify-between gap-2">
            {agent ? (
              <a href={addrLink(agent.address)} className="hash text-text hover:text-amber">
                {short(agent.address, 8)}
              </a>
            ) : (
              <span className="text-muted">creating…</span>
            )}
            <button onClick={newAgent} disabled={running} className="rounded-md border border-line px-2.5 py-1 text-xs text-muted hover:bg-panel-2 disabled:opacity-40">
              New agent
            </button>
          </div>
          <div className="mt-2 text-sm text-muted">
            Balance: <span className="tabular-nums text-text">{before ? `${before.tUSD8} tUSD8 · ${before.tQDAY} tQDAY` : "…"}</span>
          </div>

          <label className="mt-6 block">
            <span className="label">Counterparty on Aevum</span>
            <input value={counterparty} onChange={(e) => setCounterparty(e.target.value.trim())} className="hash mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 outline-none focus:border-amber" />
          </label>
          <label className="mt-4 block">
            <span className="label">Their document</span>
            <input value={docUrl} onChange={(e) => setDocUrl(e.target.value.trim())} className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-amber" />
          </label>
          <label className="mt-4 block">
            <span className="label">Invite code (the sponsor&apos;s eligibility rule)</span>
            <input value={invite} onChange={(e) => setInvite(e.target.value.trim())} className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-amber" />
          </label>
          <button onClick={run} disabled={running || !agent} className="mt-6 w-full rounded-lg bg-amber py-2.5 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-50">
            {running ? "Agent working…" : "Run the agent"}
          </button>
          <p className="mt-3 text-xs leading-relaxed text-faint">
            Each run spends about 0.03 tUSD8 of the sponsor&apos;s test budget. An agent gets 3 sponsored calls per merchant; after that it
            stops, because no owner has authorized it to spend its own funds.
          </p>
        </section>

        <section className="card p-5 lg:col-span-3">
          <div className="label">What the agent did</div>
          {lines.length === 0 && !error && <p className="mt-3 text-sm text-faint">Nothing yet. Press “Run the agent”.</p>}
          <ol className="mt-3 space-y-1.5 text-sm">
            {lines.map((l, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className={`hash mt-0.5 w-8 shrink-0 text-center ${l.kind === "paid" ? "text-ok" : l.kind === "warn" ? "text-bad" : l.kind === "402" ? "text-amber" : "text-faint"}`}>
                  {icon[l.kind]}
                </span>
                <span className={l.kind === "paid" ? "text-text" : "text-muted"}>
                  {l.text}
                  {l.tx && (
                    <>
                      {" "}
                      <a href={txLink(l.tx)} className="hash text-faint underline decoration-line underline-offset-2 hover:text-amber">
                        {short(l.tx)}
                      </a>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ol>
          {error && <p className="mt-4 rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
          {after && (
            <p className="mt-4 rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm">
              Afterwards the agent still holds <span className="tabular-nums">{after.tUSD8} tUSD8 and {after.tQDAY} tQDAY</span>. The sponsor
              paid the merchants.
            </p>
          )}
        </section>
      </div>

      {result && (
        <section className="card mt-6 p-6">
          <div className="label mb-3">The agent&apos;s brief</div>
          <Brief text={result.brief} />
        </section>
      )}
    </main>
  );
}
