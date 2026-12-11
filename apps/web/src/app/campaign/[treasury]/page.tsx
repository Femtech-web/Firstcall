"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { getAddress, isAddress, parseUnits, zeroAddress, type Address, type Hex, type WalletClient } from "viem";
import { TUSD8, tokenAbi } from "@firstcall/sdk";
import { DEMO_TREASURY, HOSTED_ISSUER, classicalAuth, codeHash, inviteDomain, inviteTypes, inviteUrl, treasuryWriteAbi } from "@/lib/campaign";
import { connectWallet, explain, publicClient } from "@/lib/wallet";
import { addrLink, short, txLink, usd8 } from "@/lib/format";

type Envelope = { envelope: Address; merchant: Address; merchantName: string | null; maxPerCall: string; usesPerAgent: number; closed: boolean; funded: string; paid: string; balance: string };
type Summary = {
  treasury: Address;
  name: string | null;
  computedAt: string;
  atBlock: number;
  ageMs: number;
  refreshing: boolean;
  treasuryBalance: string;
  state: { active: boolean; issuer: Address; issuerEpoch: number; end: number; owner: Address; home: Address; verifier: Address; paused: boolean; ended: boolean; pqKeyHash: Hex };
  envelopes: Envelope[];
  totals: { sponsoredPurchases: number; sponsoredSpend: string; activatedAgents: number; verifiedSelfPaidPurchases: number; verifiedSelfPaidSpend: string; unusedBudget: string };
};
type Purchase = { tx: string; block: number; at: string; merchant: Address; merchantName: string | null; amount: string; beneficiary: Address | null; index?: number | null; kind?: string };
type Wallet = { client: WalletClient; account: Address };

function Addr({ a, label }: { a: string; label?: string | null }) {
  return (
    <a href={addrLink(a)} className="hash hover:text-amber">
      {label ? <span className="font-sans text-text">{label} </span> : null}
      <span className="text-faint">{short(a)}</span>
    </a>
  );
}

const ago = (ms: number) => (ms < 5000 ? "just now" : ms < 90_000 ? `${Math.round(ms / 1000)} s ago` : `${Math.round(ms / 60_000)} min ago`);
const toUnits = (v: string) => {
  try {
    return parseUnits(v || "0", 6);
  } catch {
    return 0n;
  }
};

/** One paged, filterable purchase history, read a page at a time from /api/ledger/purchases. */
function History({ treasury, kind, merchants, reloadKey }: { treasury: Address; kind: "sponsored" | "self-paid"; merchants: Envelope[]; reloadKey: number }) {
  const [items, setItems] = useState<Purchase[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [merchant, setMerchant] = useState("");
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const sponsored = kind === "sponsored";

  const fetchPage = useCallback(
    async (after: string | null) => {
      setState("loading");
      const q = new URLSearchParams({ treasury, kind, order, limit: "20" });
      if (search.trim()) q.set("agent", search.trim());
      if (merchant) q.set("merchant", merchant);
      if (after) q.set("cursor", after);
      for (let attempt = 0; attempt < 10; attempt++) {
        try {
          const res = await fetch(`/api/ledger/purchases?${q}`);
          if (res.status === 503) {
            await new Promise((r) => setTimeout(r, 3000));
            continue;
          }
          const body = await res.json();
          if (!res.ok) throw new Error(body.error);
          setItems((xs) => (after ? [...xs, ...body.items] : body.items));
          setTotal(body.total);
          setCursor(body.nextCursor);
          setState("ready");
          return;
        } catch {
          break;
        }
      }
      setState("failed");
    },
    [treasury, kind, order, search, merchant],
  );

  useEffect(() => {
    const id = setTimeout(() => fetchPage(null), search ? 300 : 0);
    return () => clearTimeout(id);
  }, [fetchPage, search, reloadKey]);

  return (
    <div>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by agent address or transaction" aria-label={sponsored ? "Search purchases paid by the sponsor" : "Search purchases agents paid themselves"} className="hash min-w-0 basis-full rounded-lg border border-line bg-ink px-3 py-1.5 outline-none focus:border-amber sm:flex-1 sm:basis-auto" />
        <select value={merchant} onChange={(e) => setMerchant(e.target.value)} aria-label="Filter by merchant" className="rounded-lg border border-line bg-ink px-2 py-1.5">
          <option value="">All merchants</option>
          {[...new Map(merchants.map((m) => [m.merchant, m])).values()].map((m) => (
            <option key={m.merchant} value={m.merchant.toLowerCase()}>{m.merchantName ?? short(m.merchant)}</option>
          ))}
        </select>
        <select value={order} onChange={(e) => setOrder(e.target.value as "desc" | "asc")} aria-label="Sort order" className="rounded-lg border border-line bg-ink px-2 py-1.5">
          <option value="desc">Newest first</option>
          <option value="asc">Oldest first</option>
        </select>
      </div>
      {state === "failed" && (
        <p className="mt-3 text-sm text-bad">
          Could not load this list. <button onClick={() => fetchPage(null)} className="underline">Try again</button>
        </p>
      )}
      {state !== "failed" && total === 0 && (
        <p className="mt-3 text-sm text-faint">{search || merchant ? "Nothing matches." : sponsored ? "No purchases yet. Share an invite link to bring in your first agents." : "None yet."}</p>
      )}
      {items.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-faint">
              <tr>
                <th className="py-1.5 font-normal">When (your time)</th>
                <th className="font-normal">Agent</th>
                <th className="font-normal">Merchant</th>
                <th className="font-normal">{sponsored ? "Free call" : "Paid how"}</th>
                <th className="text-right font-normal">tUSD8</th>
                <th className="text-right font-normal">Check it</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {items.map((p) => (
                <tr key={p.tx} className="border-t border-line">
                  <td className="py-2 text-muted">{new Date(p.at).toLocaleString()}</td>
                  <td>{p.beneficiary ? <Addr a={p.beneficiary} /> : "—"}</td>
                  <td>{p.merchantName ?? short(p.merchant)}</td>
                  <td>
                    {sponsored ? (p.index == null ? "—" : `#${p.index + 1}`) : p.kind === "eip3009" ? <span className="text-ok">x402, own wallet</span> : <span className="text-muted">plain transfer (not counted)</span>}
                  </td>
                  <td className="text-right">{usd8(p.amount)}</td>
                  <td className="text-right">
                    <Link className="text-amber hover:underline" href={`/verify?tx=${p.tx}`}>verify</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between text-xs text-faint">
        <span>{total !== null && total > 0 ? `Showing ${items.length} of ${total}${search || merchant ? " matching" : ""}` : state === "loading" ? "Loading…" : ""}</span>
        {cursor && (
          <button disabled={state === "loading"} onClick={() => fetchPage(cursor)} className="rounded-md border border-line px-3 py-1.5 text-sm text-muted hover:bg-panel-2 disabled:opacity-40">
            {state === "loading" ? "Loading…" : "Show more"}
          </button>
        )}
      </div>
    </div>
  );
}

function Cli({ command }: { command: string }) {
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <code className="hash min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-md border border-line bg-ink px-2 py-1.5 text-[11px] text-muted">{command}</code>
      <button onClick={() => navigator.clipboard?.writeText(command)} className="rounded-md border border-line px-2 py-1 text-xs text-muted hover:bg-panel-2">Copy</button>
    </div>
  );
}

export default function CampaignConsole() {
  const params = useParams<{ treasury: string }>();
  const search = useSearchParams();
  const treasury = isAddress(params.treasury) ? getAddress(params.treasury) : null;
  const [l, setL] = useState<Summary | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "indexing" | "ready" | "failed">("loading");
  const [notCampaign, setNotCampaign] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  // A wallet disconnected or switched in the header is no longer the one this page signs with.
  const { address: connected } = useAccount();
  useEffect(() => {
    if (wallet && connected !== wallet.account) setWallet(null);
  }, [connected, wallet]);
  const [notice, setNotice] = useState<{ kind: "ok" | "bad" | "info"; text: string; tx?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const [inviteDays, setInviteDays] = useState("3");
  const [voucherHours, setVoucherHours] = useState("2");
  const [deposit, setDeposit] = useState("");
  const [assignTo, setAssignTo] = useState("");
  const [assignAmount, setAssignAmount] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    if (!treasury) return;
    try {
      const res = await fetch(`/api/ledger?treasury=${treasury}`, { cache: "no-store" });
      const body = await res.json();
      if (res.status === 503) {
        setLoadState("indexing");
        setTimeout(load, 3000);
        return;
      }
      if (res.status === 404) {
        setNotCampaign(true);
        setLoadState("failed");
        return;
      }
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      setL(body);
      setLoadState("ready");
      setError(null);
    } catch (e) {
      setLoadState((s) => (s === "ready" ? s : "failed"));
      setError((e as Error).message);
    }
  }, [treasury]);

  useEffect(() => {
    load();
    const id = setInterval(load, 20_000);
    return () => clearInterval(id);
  }, [load]);

  if (!treasury) return <main className="mx-auto max-w-6xl px-4 pt-12 sm:px-6"><p className="text-bad">That is not a valid campaign address.</p></main>;

  const isOwner = Boolean(wallet && l && getAddress(wallet.account) === getAddress(l.state.owner));
  const hybrid = Boolean(l && l.state.verifier !== zeroAddress);
  const status = notCampaign ? "Not a campaign" : !l ? "Loading" : l.state.ended ? "Ended" : l.state.paused ? "Paused" : l.state.issuer === zeroAddress ? "Not admitting new agents" : l.state.active ? "Active" : "Expired";
  const statusColor = status === "Active" ? "bg-ok/15 text-ok" : status === "Loading" ? "bg-panel-2 text-muted" : "bg-bad/15 text-bad";
  const unassigned = l ? BigInt(l.treasuryBalance) : 0n;
  const withMerchants = l ? l.envelopes.reduce((x, e) => x + BigInt(e.balance), 0n) : 0n;
  const spent = l ? BigInt(l.totals.sponsoredSpend) : 0n;
  const everFunded = spent + unassigned + withMerchants;
  const used = everFunded > 0n ? Number((spent * 1000n) / everFunded) / 10 : 0;
  const openEnvelopes = l?.envelopes.filter((e) => !e.closed) ?? [];
  const pqReady = Boolean(l && l.state.pqKeyHash !== `0x${"0".repeat(64)}`);
  const protection = hybrid
    ? { label: "Post-quantum protection: on", style: "bg-amber-dim text-amber", text: "Adding money, restarting, approving agents again and withdrawing need the owner's wallet and its ML-DSA-65 (post-quantum) key, both checked on Aevum. Stopping things needs only the wallet." }
    : pqReady
      ? { label: "Post-quantum protection: ready, not on", style: "bg-panel-2 text-muted", text: "A post-quantum key was committed at launch but is not switched on yet. Until it is, the owner's wallet alone controls every action. Switching it on takes one command, shown to the owner below." }
      : { label: "Standard protection", style: "bg-panel-2 text-muted", text: "The owner's wallet alone controls every action, including withdrawals to any address, so keep it safe. Ending the campaign always refunds the fixed refund address. Post-quantum protection can only be chosen at launch." };
  const cli = (action: string) => `FIRSTCALL_OWNER_KEY=… FIRSTCALL_PQ_SEED_FILE=owner.pq npx @firstcall/cli manage ${treasury} ${action}`;

  async function run(label: string, confirmText: string | null, action: (w: Wallet) => Promise<Hex>) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(label);
    setNotice({ kind: "info", text: `${label}: confirm in your wallet…` });
    let sent: Hex | undefined;
    try {
      const w = wallet ?? (await connectWallet());
      setWallet(w);
      sent = await action(w);
      setNotice({ kind: "info", text: `${label}: waiting for Aevum to confirm…`, tx: sent });
      const r = await publicClient.waitForTransactionReceipt({ hash: sent, timeout: 180_000 });
      setNotice(r.status === "success" ? { kind: "ok", text: `${label}: done.`, tx: sent } : { kind: "bad", text: `${label}: the transaction was refused on-chain.`, tx: sent });
      await load();
      setReloadKey((k) => k + 1);
    } catch (e) {
      // Sent but not yet confirmed: it may still go through, so a blind retry could repeat it.
      setNotice(
        sent
          ? { kind: "info", text: `${label}: sent, but Aevum has not confirmed it yet. It may still go through; check the explorer before trying again.`, tx: sent }
          : { kind: "bad", text: `${label}: ${explain(e)}` },
      );
    } finally {
      setBusy(null);
    }
  }

  const write = (functionName: "pause" | "revokeIssuer" | "returnHome") => (w: Wallet) =>
    w.client.writeContract({ account: w.account, chain: undefined, address: treasury, abi: treasuryWriteAbi, functionName });

  async function makeInvite() {
    setBusy("invite");
    setNotice(null);
    try {
      const w = wallet ?? (await connectWallet());
      setWallet(w);
      const code = Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12);
      const expiry = Math.floor(Date.now() / 1000) + Number(inviteDays) * 86400;
      const voucherLifetime = Math.round(Number(voucherHours) * 3600);
      const signature = await w.client.signTypedData({
        account: w.account,
        domain: inviteDomain(treasury!),
        types: inviteTypes,
        primaryType: "InvitePolicy",
        message: { treasury: treasury!, code: codeHash(code), voucherLifetime, expiry: BigInt(expiry) },
      });
      setInvite(inviteUrl(window.location.origin, { treasury: treasury!, code, voucherLifetime, expiry, signature }));
    } catch (e) {
      setNotice({ kind: "bad", text: `Invite link: ${explain(e)}` });
    } finally {
      setBusy(null);
    }
  }

  const btn = "w-full rounded-lg border border-line px-3 py-2 text-left text-sm hover:bg-panel-2 disabled:opacity-40";
  const help = "mt-0.5 block text-xs text-faint";

  return (
    <main className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      {search.get("new") && (
        <div className="mb-6 rounded-lg border border-ok/40 bg-ok/10 p-4 text-sm">
          Your campaign is live on Aevum. Next, create an invite link below and share it with the agent developers you want to reach.
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{l?.name || (treasury.toLowerCase() === DEMO_TREASURY.toLowerCase() ? "Demo campaign" : "Campaign")}</h1>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColor}`}>{status}</span>
        {l && <span className={`rounded-full px-2.5 py-0.5 text-xs ${protection.style}`}>{protection.label}</span>}
      </div>
      <p className="mt-1 text-sm text-muted">
        <Addr a={treasury} /> {l && <>· {l.state.ended ? "ended; unused money returned to the refund address" : `ends ${new Date(l.state.end * 1000).toUTCString().replace(" GMT", " UTC")}`}</>}
      </p>
      {l && <p className="mt-1 max-w-3xl text-xs text-faint">{protection.text}</p>}
      {loadState === "indexing" && (
        <p className="mt-4 rounded-lg border border-line bg-panel p-3 text-sm text-muted">Reading this campaign from Aevum for the first time. This takes a few seconds…</p>
      )}
      {loadState === "failed" && (
        <p className="mt-4 rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm text-bad">
          {notCampaign ? (
            <>This address is not a Firstcall campaign. <Link href="/campaign" className="underline">Find a campaign</Link></>
          ) : (
            <>Could not load this campaign. {error} <button onClick={load} className="underline">Try again</button></>
          )}
        </p>
      )}

      <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["New agents", l ? String(l.totals.activatedAgents) : "…", "agents whose first purchase you paid for"],
          ["Purchases you paid for", l ? `${l.totals.sponsoredPurchases} · ${usd8(l.totals.sponsoredSpend)} tUSD8` : "…", "paid to merchants on Aevum"],
          ["Bought again themselves", l ? `${l.totals.verifiedSelfPaidPurchases} · ${usd8(l.totals.verifiedSelfPaidSpend)} tUSD8` : "…", "later purchases paid from the agents' own wallets"],
          ["Still available", l ? `${usd8(l.totals.unusedBudget)} tUSD8` : "…", l ? `${usd8(unassigned)} not yet assigned · ${usd8(withMerchants)} assigned to merchants` : ""],
        ].map(([k, v, sub]) => (
          <div key={k} className="card p-4">
            <div className="label">{k}</div>
            <div className="mt-1.5 text-lg font-semibold tabular-nums">{v}</div>
            <div className="mt-0.5 text-xs text-faint">{sub}</div>
          </div>
        ))}
      </section>
      <div className="mt-3">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel-2">
          <div className="h-full bg-amber" style={{ width: `${Math.min(100, used)}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-faint">
          {used.toFixed(1)}% of the money put in has been spent.{" "}
          {l ? `As of Aevum block ${l.atBlock.toLocaleString()}, read ${ago(l.ageMs)}${l.refreshing ? " (refreshing)" : ""}.` : "Loading from Aevum…"} Anyone can rebuild these numbers from the chain:{" "}
          <span className="hash">pnpm verify --to-block {l?.atBlock ?? "N"}</span>.
        </p>
      </div>

      <section className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="card min-w-0 p-5 lg:col-span-2">
          <div className="label">Merchants you pay for</div>
          <p className="mt-1 text-xs text-faint">Each merchant has its own allowance: the most it can ever receive from this campaign. Agents get a fixed number of free calls at each.</p>
          <div className="overflow-x-auto">
            <table className="mt-3 w-full min-w-[560px] text-sm">
              <thead className="text-left text-faint">
                <tr><th className="py-1.5 font-normal">Merchant</th><th className="font-normal">Price limit per call</th><th className="font-normal">Free calls per agent</th><th className="font-normal">Paid so far</th><th className="font-normal">Left</th><th /></tr>
              </thead>
              <tbody className="tabular-nums">
                {l?.envelopes.map((e) => (
                  <tr key={e.envelope} className={`border-t border-line ${e.closed ? "text-faint" : ""}`}>
                    <td className="py-2"><Addr a={e.merchant} label={e.merchantName} /></td>
                    <td>{usd8(e.maxPerCall)}</td>
                    <td>{e.usesPerAgent}</td>
                    <td>{usd8(e.paid)}</td>
                    <td>{usd8(e.balance)}{e.closed ? " (earlier budget, closed)" : null}</td>
                    <td className="text-right">
                      {isOwner && !e.closed && (
                        <button
                          disabled={!!busy}
                          onClick={() =>
                            run(
                              `Stop paying ${e.merchantName ?? "this merchant"}`,
                              `Stop paying ${e.merchantName ?? "this merchant"}? Its remaining ${usd8(e.balance)} tUSD8 goes back to the campaign's unassigned funds, and agents can no longer use free calls there. Reopening it later needs ${hybrid ? "your post-quantum key" : "a new allowance"}.`,
                              (w) => w.client.writeContract({ account: w.account, chain: undefined, address: treasury, abi: treasuryWriteAbi, functionName: "closeEnvelope", args: [e.merchant] }),
                            )
                          }
                          className="text-xs text-muted underline hover:text-bad"
                        >
                          stop paying
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card min-w-0 p-5">
          <div className="label">Who controls this campaign</div>
          <dl className="mt-3 space-y-2.5 text-sm">
            <div><div className="flex justify-between gap-3"><dt className="text-muted">Owner</dt><dd>{l ? <Addr a={l.state.owner} /> : "…"}</dd></div><span className={help}>The only wallet that can change the campaign.</span></div>
            <div><div className="flex justify-between gap-3"><dt className="text-muted">Refund address</dt><dd>{l ? <Addr a={l.state.home} /> : "…"}</dd></div><span className={help}>Ending the campaign always refunds here. It is fixed and differs from the owner.</span></div>
            <div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Who approves agents</dt>
                <dd>{!l ? "…" : l.state.issuer === zeroAddress ? <span className="text-bad">nobody (stopped)</span> : l.state.issuer === HOSTED_ISSUER ? "Firstcall, by invite" : <Addr a={l.state.issuer} />}</dd>
              </div>
              <span className={help}>Gives each invited agent its access pass. It can never spend the money itself.</span>
            </div>
          </dl>
          {!wallet ? (
            <>
              <button onClick={async () => { try { setWallet(await connectWallet()); } catch (e) { setNotice({ kind: "bad", text: explain(e) }); } }} className="mt-4 w-full rounded-lg border border-line py-2 text-sm hover:bg-panel-2">
                Connect the owner&apos;s wallet to manage
              </button>
              <p className="mt-2 text-xs text-faint">
                The owner can pause or resume spending, stop or restart approving agents, add money, give a merchant more, stop paying a merchant,
                create invite links, and end the campaign with a refund.
              </p>
            </>
          ) : !isOwner ? (
            <p className="mt-4 text-xs text-faint">Connected as {short(wallet.account)}, which is not the owner. Anyone can read this campaign; only its owner can change it.</p>
          ) : (
            <div className="mt-4 grid gap-2">
              <p className="text-xs text-faint">
                Stopping things takes one wallet confirmation.{" "}
                {hybrid ? "Restarting them or adding money also needs your post-quantum key, which stays on your machine: run the command shown." : "Restarting them is a separate, deliberate step."}
              </p>
              {l && !l.state.paused ? (
                <button className={btn} disabled={!!busy || l.state.ended} onClick={() => run("Pause", "Pause all spending? No agent can use a free call until you resume.", write("pause"))}>
                  Pause all spending<span className={help}>Immediate. Every payment stops until you resume.</span>
                </button>
              ) : hybrid ? (
                <div className="text-sm">Resume spending<span className={help}>Needs your post-quantum key:</span><Cli command={cli("unpause")} /></div>
              ) : (
                <button className={btn} disabled={!!busy} onClick={() => run("Resume", null, (w) => w.client.writeContract({ account: w.account, chain: undefined, address: treasury, abi: treasuryWriteAbi, functionName: "unpause", args: [classicalAuth()] }))}>
                  Resume spending
                </button>
              )}
              {l && l.state.issuer !== zeroAddress ? (
                <button className={btn} disabled={!!busy || l.state.ended} onClick={() => run("Stop approving agents", "Stop approving agents? Every access pass already given out stops working at once.", write("revokeIssuer"))}>
                  Stop approving new agents<span className={help}>Every access pass already given out stops working.</span>
                </button>
              ) : hybrid ? (
                <div className="text-sm">Approve agents again<span className={help}>Needs your post-quantum key. Old passes stay dead:</span><Cli command={cli(`appoint ${HOSTED_ISSUER}`)} /></div>
              ) : (
                <button className={btn} disabled={!!busy} onClick={() => run("Approve agents again", null, (w) => w.client.writeContract({ account: w.account, chain: undefined, address: treasury, abi: treasuryWriteAbi, functionName: "appointIssuer", args: [HOSTED_ISSUER, classicalAuth()] }))}>
                  Approve agents again<span className={help}>Old access passes stay dead.</span>
                </button>
              )}
              {!hybrid && l && l.state.pqKeyHash !== `0x${"0".repeat(64)}` && !l.state.ended && (
                <div className="text-sm">
                  Switch post-quantum protection on
                  <span className={help}>You committed a post-quantum key at launch. Run this where that key is kept (it signs, nothing leaves your machine):</span>
                  <Cli command={`FIRSTCALL_OWNER_KEY=… FIRSTCALL_PQ_SEED_FILE=owner.pq npx @firstcall/cli manage ${treasury} protect`} />
                </div>
              )}
              <button className={`${btn} text-bad`} disabled={!!busy || l?.state.ended} onClick={() => run("End and refund", "End the campaign and send every unspent tUSD8 to the refund address? This cannot be undone.", write("returnHome"))}>
                End campaign and refund<span className={help}>Sends everything unspent to the refund address. Final.</span>
              </button>
            </div>
          )}
          {notice && (
            <p role="status" className={`mt-3 rounded-lg p-2.5 text-xs ${notice.kind === "ok" ? "bg-ok/10 text-ok" : notice.kind === "bad" ? "bg-bad/10 text-bad" : "bg-panel-2 text-muted"}`}>
              {notice.text} {notice.tx && <a className="underline" href={txLink(notice.tx)}>view on the explorer</a>}
            </p>
          )}
        </div>
      </section>

      {isOwner && l && !l.state.ended && (
        <section className="card mt-6 grid gap-6 p-5 md:grid-cols-2">
          <div>
            <div className="label">Add money</div>
            <p className="mt-1 text-xs text-faint">Send tUSD8 from your wallet to the campaign. It arrives as unassigned money until you give it to a merchant.</p>
            <div className="mt-3 flex gap-2">
              <input value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="0.50" inputMode="decimal" aria-label="Amount to add in tUSD8" className="w-32 rounded-lg border border-line bg-ink px-3 py-2 text-sm" />
              <button
                disabled={!!busy || toUnits(deposit) <= 0n}
                onClick={() => run("Add money", null, (w) => w.client.writeContract({ account: w.account, chain: undefined, address: TUSD8, abi: tokenAbi, functionName: "transfer", args: [treasury, toUnits(deposit)] }))}
                className="rounded-lg border border-line px-3 py-2 text-sm hover:bg-panel-2 disabled:opacity-40"
              >
                Add tUSD8
              </button>
            </div>
          </div>
          <div>
            <div className="label">Give a merchant more</div>
            <p className="mt-1 text-xs text-faint">Moves unassigned money ({usd8(unassigned)} tUSD8 now) into a merchant&apos;s allowance.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <select value={assignTo} onChange={(e) => setAssignTo(e.target.value)} aria-label="Merchant" className="rounded-lg border border-line bg-ink px-2 py-2 text-sm">
                <option value="">Merchant…</option>
                {openEnvelopes.map((e) => <option key={e.merchant} value={e.merchant}>{e.merchantName ?? short(e.merchant)}</option>)}
              </select>
              <input value={assignAmount} onChange={(e) => setAssignAmount(e.target.value)} placeholder="0.20" inputMode="decimal" aria-label="Amount to assign in tUSD8" className="w-28 rounded-lg border border-line bg-ink px-3 py-2 text-sm" />
              {!hybrid && (
                <button
                  disabled={!!busy || !assignTo || toUnits(assignAmount) <= 0n || toUnits(assignAmount) > unassigned}
                  onClick={() => run("Give merchant more", null, (w) => w.client.writeContract({ account: w.account, chain: undefined, address: treasury, abi: treasuryWriteAbi, functionName: "fundEnvelope", args: [assignTo as Address, toUnits(assignAmount), classicalAuth()] }))}
                  className="rounded-lg border border-line px-3 py-2 text-sm hover:bg-panel-2 disabled:opacity-40"
                >
                  Assign
                </button>
              )}
            </div>
            {hybrid && assignTo && toUnits(assignAmount) > 0n && <Cli command={cli(`fund ${assignTo} ${assignAmount}`)} />}
            {toUnits(assignAmount) > unassigned && <p className="mt-1 text-xs text-bad">More than the unassigned money. Add tUSD8 first.</p>}
          </div>
        </section>
      )}

      {isOwner && l?.state.issuer === HOSTED_ISSUER && !l.state.ended && (
        <section className="card mt-6 p-5">
          <div className="label">Invite agents</div>
          <p className="mt-1 text-sm text-muted">
            Create a link for the developers you want to reach. Your wallet signs it; Firstcall gives an access pass only to agents that arrive with a link signed by this campaign&apos;s owner.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-sm"><span className="label">Link valid for (days)</span><input value={inviteDays} onChange={(e) => setInviteDays(e.target.value)} inputMode="numeric" className="mt-1 block w-28 rounded-lg border border-line bg-ink px-3 py-2" /></label>
            <label className="text-sm"><span className="label">Each agent&apos;s pass lasts (hours)</span><input value={voucherHours} onChange={(e) => setVoucherHours(e.target.value)} inputMode="decimal" className="mt-1 block w-28 rounded-lg border border-line bg-ink px-3 py-2" /></label>
            <button disabled={!!busy || !(Number(inviteDays) > 0) || !(Number(voucherHours) > 0)} onClick={makeInvite} className="rounded-lg bg-amber px-4 py-2 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-40">Create invite link</button>
          </div>
          {invite && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input readOnly value={invite} aria-label="Invite link" className="hash min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-2 text-xs" />
              <button onClick={() => navigator.clipboard.writeText(invite)} className="rounded-lg border border-line px-3 py-2 text-sm hover:bg-panel-2">Copy</button>
              <a href={invite} className="rounded-lg border border-line px-3 py-2 text-sm hover:bg-panel-2">Open</a>
            </div>
          )}
          <p className="mt-3 text-xs text-faint">Anyone with the link can claim a pass until it expires, so share it with the people you mean to reach. The hosted service also limits new agents per hour.</p>
        </section>
      )}

      <section className="card mt-6 p-5">
        <div className="label">Purchases you paid for</div>
        {l && <History treasury={treasury} kind="sponsored" merchants={l.envelopes} reloadKey={reloadKey} />}
      </section>

      <section className="card mt-6 p-5">
        <div className="label">Agents that went on to pay for themselves</div>
        <p className="mt-1 text-xs text-faint">Counted only when the same agent later paid one of your merchants through x402 from its own wallet. This is not proof of organic demand.</p>
        {l && <History treasury={treasury} kind="self-paid" merchants={l.envelopes} reloadKey={reloadKey} />}
      </section>
    </main>
  );
}
