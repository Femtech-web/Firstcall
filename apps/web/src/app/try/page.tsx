"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatUnits, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { PersistentJournal, TUSD8, createFirstcallFetch, tokenAbi, treasuryAbi, type Attempt, type FirstcallEvent, type Voucher } from "@firstcall/sdk";
import { runCounterpartyBrief, type BriefResult } from "@firstcall/agent";
import { publicClient as client } from "@/lib/wallet";
import { DEMO_MERCHANTS, DEMO_TREASURY, parseInvite } from "@/lib/campaign";
import { addrLink, short, txLink, usd8 } from "@/lib/format";

type Line = { kind: "step" | "402" | "plan" | "paid" | "warn" | "info"; text: string; tx?: string; ms: number };
type Balances = { tQDAY: bigint; tUSD8: bigint };
type StepKey = "access" | "lookup" | "extract" | "brief";
type Step = { state: "waiting" | "active" | "done" | "failed"; detail?: string; tx?: string; ms?: number };

const STEP_TITLES: Record<StepKey, string> = {
  access: "Access approved by the sponsor",
  lookup: "Counterparty's on-chain record checked",
  extract: "Their document read",
  brief: "Brief ready",
};
const SERVICE_STEP: Record<string, StepKey> = { "Aevum Lookup": "lookup", "Page Extract": "extract" };
const PRICE: Record<string, bigint> = Object.fromEntries(DEMO_MERCHANTS.map((m) => [m.address.toLowerCase(), m.price]));
const initialSteps = (): Record<StepKey, Step> => ({ access: { state: "waiting" }, lookup: { state: "waiting" }, extract: { state: "waiting" }, brief: { state: "waiting" } });

function store<T>(key: string, fallback: T): T {
  try {
    const v = sessionStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, v: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(v));
  } catch {}
}
function download(name: string, text: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function Brief({ text }: { text: string }) {
  const inline = (s: string) =>
    s.split(/(`[^`]+`|\*\*[^*]+\*\*|https?:\/\/[^\s,]+)/).map((p, j) =>
      p.startsWith("`") ? (
        <code key={j} className="hash text-amber/90">{p.slice(1, -1)}</code>
      ) : p.startsWith("**") ? (
        <strong key={j} className="text-text">{p.slice(2, -2)}</strong>
      ) : /^https?:\/\//.test(p) ? (
        <a key={j} href={p} target="_blank" rel="noreferrer" className="break-all underline decoration-line underline-offset-2 hover:text-amber">{p}</a>
      ) : (
        p
      ),
    );
  return (
    <div className="brief text-sm leading-relaxed">
      {text.split("\n").map((l, i) => {
        if (l.startsWith("# ")) return <h1 key={i}>{inline(l.slice(2))}</h1>;
        if (l.startsWith("## ")) return <h2 key={i}>{inline(l.slice(3))}</h2>;
        if (l.startsWith("  - ")) return <li key={i} className="ml-8 list-[circle] text-muted">{inline(l.slice(4))}</li>;
        if (l.startsWith("- ")) return <li key={i} className="ml-4 list-disc text-muted">{inline(l.slice(2))}</li>;
        if (!l.trim()) return null;
        return <p key={i} className="text-muted">{inline(l)}</p>;
      })}
    </div>
  );
}

function StepRow({ k, s }: { k: StepKey; s: Step }) {
  const dot =
    s.state === "done" ? "bg-ok text-ink" : s.state === "failed" ? "bg-bad text-ink" : s.state === "active" ? "border-2 border-amber" : "border border-line";
  return (
    <li className="flex gap-3 py-3">
      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${dot}`}>
        {s.state === "done" ? "✓" : s.state === "failed" ? "!" : s.state === "active" ? <span className="h-2 w-2 animate-pulse rounded-full bg-amber" /> : null}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className={s.state === "waiting" ? "text-faint" : "text-text"}>{STEP_TITLES[k]}</span>
          {s.ms !== undefined && <span className="hash text-faint">{(s.ms / 1000).toFixed(1)} s</span>}
        </div>
        {s.detail && <div className="mt-0.5 text-sm text-muted">{s.detail}</div>}
        {s.tx && (
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs">
            <a href={`/verify?tx=${s.tx}`} className="text-amber hover:underline">verify this purchase</a>
            <a href={txLink(s.tx)} className="hash text-faint hover:text-amber">{short(s.tx)}</a>
          </div>
        )}
      </div>
    </li>
  );
}

function TryInner() {
  const params = useSearchParams();
  const invite = useMemo(() => parseInvite(new URLSearchParams(params.toString())), [params]);
  const [key, setKey] = useState<Hex | null>(null);
  const [counterparty, setCounterparty] = useState("0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b");
  const [docUrl, setDocUrl] = useState("https://wiki.qday.info/");
  const [code, setCode] = useState("firstcall-demo");
  const [before, setBefore] = useState<Balances | null>(null);
  const [after, setAfter] = useState<Balances | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [steps, setSteps] = useState(initialSteps);
  const [result, setResult] = useState<BriefResult | null>(null);
  const [voucher, setVoucher] = useState<Voucher | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [campaignState, setCampaignState] = useState<string | null>(null);
  const t0 = useRef(0);
  const stepStart = useRef<Partial<Record<StepKey, number>>>({});
  const current = useRef<StepKey>("access");

  useEffect(() => {
    const k = store<Hex | null>("firstcall.agentKey", null) ?? generatePrivateKey();
    save("firstcall.agentKey", k);
    setKey(k);
  }, []);

  const agent = useMemo(() => (key ? privateKeyToAccount(key) : null), [key]);
  const campaign = invite?.treasury ?? DEMO_TREASURY;
  // Time and locale differ between the server render and the browser, so they are read after mount.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  const inviteExpired = invite && now !== null ? invite.expiry * 1000 < now : false;

  useEffect(() => {
    if (!invite) return;
    const abi = treasuryAbi;
    Promise.all([
      client.readContract({ address: invite.treasury, abi, functionName: "ended" }),
      client.readContract({ address: invite.treasury, abi, functionName: "paused" }),
      client.readContract({ address: invite.treasury, abi, functionName: "redemptionState" }),
    ])
      .then(([ended, paused, state]) =>
        setCampaignState(
          ended ? "This campaign has ended: its unused money went back to its sponsor."
          : paused ? "This campaign is paused by its sponsor."
          : !state[0] ? "This campaign is no longer running."
          : state[1] === "0x0000000000000000000000000000000000000000" ? "This campaign is not admitting new agents right now."
          : null,
        ),
      )
      .catch(() => setCampaignState("This link does not point to a Firstcall campaign."));
  }, [invite]);

  const balances = useCallback(async (): Promise<Balances | null> => {
    if (!agent) return null;
    const [n, t] = await Promise.all([
      client.getBalance({ address: agent.address }),
      client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [agent.address] }),
    ]);
    return { tQDAY: n, tUSD8: t };
  }, [agent]);

  useEffect(() => {
    balances().then(setBefore).catch(() => undefined);
  }, [balances]);

  const add = (l: Omit<Line, "ms">) => setLines((xs) => [...xs, { ...l, ms: Date.now() - t0.current }]);
  const mark = (k: StepKey, s: Partial<Step>) => {
    if (s.state === "active") stepStart.current[k] = Date.now();
    const ms = s.state === "done" || s.state === "failed" ? Date.now() - (stepStart.current[k] ?? t0.current) : undefined;
    setSteps((xs) => ({ ...xs, [k]: { ...xs[k], ...s, ...(ms !== undefined ? { ms } : {}) } }));
  };

  const onEvent = (e: FirstcallEvent | { type: "step"; text: string }) => {
    if (e.type === "step") {
      add({ kind: "step", text: e.text });
      const svc = e.text.startsWith("buy ") ? SERVICE_STEP[e.text.slice(4)] : undefined;
      if (svc) {
        current.current = svc;
        mark(svc, { state: "active", detail: "paying the merchant and waiting for delivery…" });
      }
    } else if (e.type === "402") add({ kind: "402", text: `HTTP 402: ${usd8(e.amount)} tUSD8 to ${short(e.payTo)}` });
    else if (e.type === "plan")
      add({ kind: "plan", text: e.plan === "fresh" ? `sign a sponsored payment (use ${(e.index ?? 0) + 1})` : `${e.plan} an earlier payment for this request` });
    else if (e.type === "sponsor-unavailable") add({ kind: "warn", text: `sponsor unavailable: ${e.reason}` });
    else if (e.type === "own-funds-refused") add({ kind: "warn", text: `own funds not used (${e.reason.replace(/_/g, " ")})` });
    else if (e.type === "not-settled") add({ kind: "warn", text: `payment not completed yet: ${e.reason}` });
    else if (e.type === "paid") {
      const who = e.record.mode === "sponsored" ? "sponsor paid" : "you paid";
      if (e.record.replay) {
        add({ kind: "paid", text: `already paid earlier; delivered again with no new charge, receipt verified`, tx: e.record.transaction });
        mark(current.current, { state: "done", detail: "already paid in an earlier run; delivered again, no new charge", tx: e.record.transaction });
      } else {
        add({ kind: "paid", text: `${who} ${usd8(e.record.amount)} tUSD8, merchant receipt verified`, tx: e.record.transaction });
        mark(current.current, { state: "done", detail: `${usd8(e.record.amount)} tUSD8, ${e.record.mode === "sponsored" ? "paid by the sponsor" : "paid by you"}`, tx: e.record.transaction });
      }
    }
  };

  async function run() {
    if (!agent) return;
    setRunning(true);
    setError(null);
    setLines([]);
    setResult(null);
    setAfter(null);
    setSteps(initialSteps());
    t0.current = Date.now();
    current.current = "access";
    try {
      mark("access", { state: "active", detail: "asking the sponsor for a free pass…" });
      const start = await balances();
      setBefore(start);
      add({ kind: "info", text: `agent ${short(agent.address)} holds ${start ? formatUnits(start.tUSD8, 6) : "?"} tUSD8 and ${start ? formatUnits(start.tQDAY, 18) : "?"} tQDAY` });
      const res = await fetch("/api/issuer/voucher", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          invite
            ? { beneficiary: agent.address, invite: invite.code, treasury: invite.treasury, policy: { voucherLifetime: invite.voucherLifetime, expiry: invite.expiry, signature: invite.signature } }
            : { beneficiary: agent.address, invite: code },
        ),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        mark("access", { state: "failed", detail: body.error ?? `refused (HTTP ${res.status})` });
        throw new Error(body.error ?? `The issuer refused (HTTP ${res.status}).`);
      }
      const v = body.voucher as Voucher;
      setVoucher(v);
      mark("access", { state: "done", detail: `free access pass for this agent, valid until ${new Date(v.expiry * 1000).toLocaleTimeString()} (your time)` });
      add({ kind: "info", text: `free pass (voucher) issued, valid until ${new Date(v.expiry * 1000).toLocaleTimeString()} (your time)` });

      const jkey = `firstcall.journal.${agent.address}`;
      const journal = new PersistentJournal(store<Attempt[]>(jkey, []), (all) => save(jkey, all));
      const paidFetch = createFirstcallFetch({ publicClient: client as never, agent, voucher: v, journal, onEvent });
      const r = await runCounterpartyBrief({ baseUrl: window.location.origin, counterparty, documentUrl: docUrl }, paidFetch, () => undefined, onEvent);
      for (const p of r.purchases) {
        const k = SERVICE_STEP[p.service];
        if (k && !p.payment?.transaction)
          mark(k, {
            state: "failed",
            detail: p.notSettled
              ? "the payment did not complete yet (QDay's testnet can be slow). Run again: it collects the payment if it went through, and never pays twice."
              : `not delivered: ${p.stopped ?? `HTTP ${p.status}`}. Nothing was charged for it.`,
          });
      }
      const total = ((Date.now() - t0.current) / 1000).toFixed(1);
      setSteps((xs) => ({ ...xs, brief: { state: r.ok ? "done" : "failed", detail: r.ok ? `below, with sources, limitations and receipts (${total} s in all)` : "incomplete: see the notes below" } }));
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
    save("firstcall.agentKey", k);
    setKey(k);
    setLines([]);
    setResult(null);
    setAfter(null);
    setSteps(initialSteps());
    setError(null);
  }

  const paid = result?.purchases.filter((p) => p.payment?.transaction) ?? [];
  const sponsorPaid = paid.filter((p) => p.payment!.mode === "sponsored" && !p.payment!.replay).reduce((s, p) => s + BigInt(p.payment!.amount), 0n);
  const reDelivered = paid.filter((p) => p.payment!.replay).length;
  const youPaid = before && after ? before.tUSD8 - after.tUSD8 : null;
  const gasPaid = before && after ? before.tQDAY - after.tQDAY : null;

  function exportJson() {
    if (!result) return;
    const doc = { ...result, agent: agent?.address, campaign, voucher, balances: { before, after }, verifyAt: paid.map((p) => `${window.location.origin}/verify?tx=${p.payment!.transaction}`) };
    download(`counterparty-brief-${result.generatedAt.slice(0, 19).replace(/[:T]/g, "-")}.json`, JSON.stringify(doc, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2), "application/json");
  }

  const icon: Record<Line["kind"], string> = { step: "→", "402": "402", plan: "✎", paid: "✓", warn: "!", info: "·" };
  const assessmentStyle = { "no-red-flags": "border-ok/40 bg-ok/10 text-ok", review: "border-amber/40 bg-amber-dim text-amber", incomplete: "border-bad/40 bg-bad/10 text-bad" };

  return (
    <main className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-12">
      <p className="label">Try it as an agent</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Vet a counterparty. The sponsor pays.</h1>
      <p className="mt-3 max-w-2xl text-muted">
        Your browser creates a new agent with no tokens and no gas. It buys two paid services from x402 merchants on Aevum and hands you a
        counterparty brief. A sponsor&apos;s campaign pays the merchants; you pay nothing.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-2">
          <div className="label">The task</div>
          <label className="mt-3 block">
            <span className="text-sm text-muted">Counterparty address on Aevum</span>
            <input value={counterparty} onChange={(e) => setCounterparty(e.target.value.trim())} disabled={running} className="hash mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 outline-none focus:border-amber" />
          </label>
          <label className="mt-4 block">
            <span className="text-sm text-muted">Their public document (web page)</span>
            <input value={docUrl} onChange={(e) => setDocUrl(e.target.value.trim())} disabled={running} className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-amber" />
          </label>

          <div className="mt-5 rounded-lg border border-line bg-ink/60 p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Sponsor</span>
              <a href={`/campaign/${campaign}`} className="hash text-text hover:text-amber">{invite ? short(campaign) : "Firstcall demo campaign"}</a>
            </div>
            {invite ? (
              <p className={`mt-1.5 text-xs ${inviteExpired ? "text-bad" : "text-faint"}`}>
                {inviteExpired
                  ? "This invite link has expired. Ask the sponsor for a new one."
                  : `Invite signed by the campaign's owner${now !== null ? `, valid until ${new Date(invite.expiry * 1000).toLocaleString()}` : ""}.`}
              </p>
            ) : (
              <label className="mt-2 block">
                <span className="text-xs text-faint">Invite code: a sponsor gives one to the agents it wants to reach. This public demo uses its own.</span>
                <input value={code} onChange={(e) => setCode(e.target.value.trim())} disabled={running} className="mt-1 w-full rounded-md border border-line bg-ink px-2.5 py-1.5 text-sm outline-none focus:border-amber" />
              </label>
            )}
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
              <span className="text-muted">Your agent</span>
              <span className="flex items-center gap-2">
                {agent ? <a href={addrLink(agent.address)} className="hash text-text hover:text-amber">{short(agent.address)}</a> : <span className="text-faint">creating…</span>}
                <button onClick={newAgent} disabled={running} aria-label="Create a new agent" className="rounded border border-line px-2 py-0.5 text-xs text-muted hover:bg-panel-2 disabled:opacity-40">new</button>
              </span>
            </div>
            <div className="mt-1 text-xs text-faint">
              Holds {before ? `${formatUnits(before.tUSD8, 6)} tUSD8 and ${formatUnits(before.tQDAY, 18)} tQDAY` : "…"}. The key stays in this browser tab.
            </div>
          </div>

          {campaignState && (
            <p className="mt-4 rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm text-bad">
              {campaignState} <a href="/try" className="underline">Try the public demo campaign instead</a>.
            </p>
          )}
          <button onClick={run} disabled={running || !agent || inviteExpired || Boolean(campaignState)} className="mt-5 w-full rounded-lg bg-amber py-2.5 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-50">
            {running ? "Agent working…" : result ? "Run again" : "Run the agent"}
          </button>
          <p className="mt-3 text-xs leading-relaxed text-faint">
            One run costs the sponsor about 0.03 test dollars. Each agent gets 3 free calls at each of the two services; after that it stops,
            because no owner has allowed it to spend its own money.
          </p>
        </section>

        <section className="lg:col-span-3">
          <div className="card p-5">
            <div className="label">Progress</div>
            <ol className="mt-1 divide-y divide-line" aria-live="polite">
              {(Object.keys(STEP_TITLES) as StepKey[]).map((k) => <StepRow key={k} k={k} s={steps[k]} />)}
            </ol>
            {error && <p className="mt-3 rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
          </div>

          {after && (
            <div className="card mt-4 grid grid-cols-3 divide-x divide-line">
              <div className="p-4">
                <div className="label">You paid</div>
                <div className="mt-1 text-xl font-semibold tabular-nums">{youPaid !== null ? usd8(youPaid < 0n ? 0n : youPaid) : "…"}</div>
                <div className="text-xs text-faint">tUSD8, and {gasPaid !== null && gasPaid > 0n ? formatUnits(gasPaid, 18) : "0"} gas</div>
              </div>
              <div className="p-4">
                <div className="label">Sponsor paid</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-amber">{usd8(sponsorPaid)}</div>
                <div className="text-xs text-faint">{reDelivered ? `tUSD8 now; ${reDelivered} already paid earlier, no new charge` : `tUSD8 to ${paid.length} merchant${paid.length === 1 ? "" : "s"}`}</div>
              </div>
              <div className="p-4">
                <div className="label">Delivered</div>
                <div className="mt-1 text-xl font-semibold tabular-nums">{paid.length}/2</div>
                <div className="text-xs text-faint">services, receipts checked</div>
              </div>
            </div>
          )}

          <details className="card mt-4 p-5">
            <summary className="cursor-pointer text-sm text-muted">Technical log ({lines.length} events)</summary>
            <ol className="mt-3 space-y-1.5 text-sm">
              {lines.map((l, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="hash w-12 shrink-0 text-right text-faint">{(l.ms / 1000).toFixed(1)}s</span>
                  <span className={`hash mt-0.5 w-7 shrink-0 text-center ${l.kind === "paid" ? "text-ok" : l.kind === "warn" ? "text-bad" : l.kind === "402" ? "text-amber" : "text-faint"}`}>{icon[l.kind]}</span>
                  <span className={`min-w-0 break-words ${l.kind === "paid" ? "text-text" : "text-muted"}`}>
                    {l.text}
                    {l.tx && (
                      <>
                        {" "}
                        <a href={txLink(l.tx)} className="hash text-faint underline decoration-line underline-offset-2 hover:text-amber">{short(l.tx)}</a>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </details>
        </section>
      </div>

      {result && (
        <section className="card mt-6 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="label">Your counterparty brief</div>
            <div className="flex flex-wrap gap-2 text-sm">
              <button
                onClick={() =>
                  navigator.clipboard
                    .writeText(result.brief)
                    .then(() => setCopied("Copied"), () => setCopied("Copy failed: select the text below instead"))
                    .finally(() => setTimeout(() => setCopied(null), 2500))
                }
                className="rounded-md border border-line px-3 py-1.5 hover:bg-panel-2"
              >
                {copied ?? "Copy"}
              </button>
              <button onClick={() => download("counterparty-brief.md", result.brief + "\n", "text/markdown")} className="rounded-md border border-line px-3 py-1.5 hover:bg-panel-2">Download .md</button>
              <button onClick={exportJson} className="rounded-md border border-line px-3 py-1.5 hover:bg-panel-2">Download evidence .json</button>
            </div>
          </div>
          <p className={`mt-4 rounded-lg border px-3 py-2 text-sm ${assessmentStyle[result.assessment]}`}>
            {result.assessment === "no-red-flags" ? "No red flags in the two sources checked." : result.assessment === "review" ? "Review before transacting." : "Incomplete: a source could not be bought."}
            {result.notes.length > 0 && <span className="text-muted"> {result.notes.join(" ")}</span>}
          </p>
          <div className="mt-5">
            <Brief text={result.brief} />
          </div>
          <p className="mt-5 border-t border-line pt-4 text-xs text-faint">
            The evidence file holds each merchant&apos;s signed delivery receipt and settlement transaction. Paste a receipt into{" "}
            <a href="/verify" className="text-amber hover:underline">Verify</a> to check it against the chain.
          </p>
        </section>
      )}
    </main>
  );
}

export default function TryPage() {
  return (
    <Suspense>
      <TryInner />
    </Suspense>
  );
}
