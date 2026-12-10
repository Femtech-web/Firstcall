"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { getAddress, isAddress, zeroAddress, type Address, type Hex, type WalletClient } from "viem";
import { HOSTED_ISSUER, classicalAuth, codeHash, inviteDomain, inviteTypes, inviteUrl, treasuryWriteAbi } from "@/lib/campaign";
import { connectWallet, explain, publicClient } from "@/lib/wallet";
import { addrLink, short, txLink, usd8 } from "@/lib/format";

type Ledger = {
  treasury: Address;
  computedAt: string;
  ageMs: number;
  refreshing: boolean;
  state: { active: boolean; issuer: Address; issuerEpoch: number; end: number; owner: Address; home: Address; verifier: Address; paused: boolean; ended: boolean };
  envelopes: { envelope: Address; merchant: Address; merchantName: string | null; maxPerCall: string; usesPerAgent: number; closed: boolean; funded: string; paid: string; balance: string }[];
  sponsored: { tx: string; at: string; merchant: Address; merchantName: string | null; amount: string; beneficiary: Address | null; requestHash: string | null; index: number | null }[];
  activations: { beneficiary: Address }[];
  selfPaid: { tx: string; beneficiary: Address; merchantName: string | null; merchant: Address; amount: string; kind: string }[];
  totals: { sponsoredPurchases: number; sponsoredSpend: string; activatedAgents: number; verifiedSelfPaidPurchases: number; verifiedSelfPaidSpend: string; unverifiedTransfers: number; unusedBudget: string };
};

function Addr({ a, label }: { a: string; label?: string | null }) {
  return (
    <a href={addrLink(a)} className="hash hover:text-amber">
      {label ? <span className="font-sans text-text">{label} </span> : null}
      <span className="text-faint">{short(a)}</span>
    </a>
  );
}

const ago = (ms: number) => (ms < 5000 ? "just now" : ms < 90_000 ? `${Math.round(ms / 1000)} s ago` : `${Math.round(ms / 60_000)} min ago`);

export default function CampaignConsole() {
  const params = useParams<{ treasury: string }>();
  const search = useSearchParams();
  const treasury = isAddress(params.treasury) ? getAddress(params.treasury) : null;
  const [l, setL] = useState<Ledger | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [treasuryBalance, setTreasuryBalance] = useState<bigint | null>(null);
  const [wallet, setWallet] = useState<{ client: WalletClient; account: Address } | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "bad" | "info"; text: string; tx?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const [inviteDays, setInviteDays] = useState("3");
  const [voucherHours, setVoucherHours] = useState("2");

  const load = useCallback(async () => {
    if (!treasury) return;
    try {
      const res = await fetch(`/api/ledger?treasury=${treasury}`, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      setL(body);
      setError(null);
      const { tokenAbi, TUSD8 } = await import("@firstcall/sdk");
      setTreasuryBalance(await publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [treasury] }));
    } catch (e) {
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
  const status = !l ? "Loading" : l.state.ended ? "Ended" : l.state.paused ? "Paused" : l.state.issuer === zeroAddress ? "Issuer revoked" : l.state.active ? "Active" : "Expired";
  const statusColor = status === "Active" ? "bg-ok/15 text-ok" : status === "Loading" ? "bg-panel-2 text-muted" : "bg-bad/15 text-bad";
  const envelopeBalance = l ? l.envelopes.reduce((x, e) => x + BigInt(e.balance), 0n) : 0n;
  const funded = l ? l.envelopes.reduce((x, e) => x + BigInt(e.funded), 0n) + (treasuryBalance ?? 0n) : 0n;
  const spent = l ? BigInt(l.totals.sponsoredSpend) : 0n;
  const used = funded > 0n ? Number((spent * 1000n) / (funded + spent > 0n ? funded : 1n)) / 10 : 0;

  async function run(label: string, confirmText: string, action: (w: { client: WalletClient; account: Address }) => Promise<Hex>) {
    if (!window.confirm(confirmText)) return;
    setBusy(label);
    setNotice({ kind: "info", text: `${label}: confirm in your wallet…` });
    try {
      const w = wallet ?? (await connectWallet());
      setWallet(w);
      const h = await action(w);
      setNotice({ kind: "info", text: `${label}: waiting for Aevum…`, tx: h });
      const r = await publicClient.waitForTransactionReceipt({ hash: h });
      setNotice(r.status === "success" ? { kind: "ok", text: `${label}: done.`, tx: h } : { kind: "bad", text: `${label}: the transaction reverted.`, tx: h });
      await load();
    } catch (e) {
      setNotice({ kind: "bad", text: `${label}: ${explain(e)}` });
    } finally {
      setBusy(null);
    }
  }

  const write = (functionName: "pause" | "revokeIssuer" | "returnHome") => (w: { client: WalletClient; account: Address }) =>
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

  const btn = "rounded-lg border border-line px-3 py-2 text-left text-sm hover:bg-panel-2 disabled:opacity-40";

  return (
    <main className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      {search.get("new") && (
        <div className="mb-6 rounded-lg border border-ok/40 bg-ok/10 p-4 text-sm">
          Your campaign is live on Aevum. Next, create an invite link below and share it with the agent developers you want to reach.
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Campaign</h1>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColor}`}>{status}</span>
        {hybrid && <span className="rounded-full bg-amber-dim px-2.5 py-0.5 text-xs text-amber">ECDSA + ML-DSA-65 protected</span>}
      </div>
      <p className="mt-1 text-sm text-muted">
        <Addr a={treasury} /> {l && <>· ends {new Date(l.state.end * 1000).toUTCString().replace(" GMT", " UTC")}</>}
      </p>
      {error && <p className="mt-4 rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm text-bad">Could not load this campaign: {error}</p>}

      <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Activated agents", l ? String(l.totals.activatedAgents) : "…", "agents whose first purchase you paid for"],
          ["Sponsored purchases", l ? `${l.totals.sponsoredPurchases} · ${usd8(l.totals.sponsoredSpend)} tUSD8` : "…", "paid to merchants on Aevum"],
          ["Self-paid purchases", l ? `${l.totals.verifiedSelfPaidPurchases} · ${usd8(l.totals.verifiedSelfPaidSpend)} tUSD8` : "…", "later bought with their own funds"],
          ["Unused budget", l ? `${usd8(l.totals.unusedBudget)} tUSD8` : "…", treasuryBalance !== null ? `${usd8(treasuryBalance)} unallocated · ${usd8(envelopeBalance)} with merchants` : ""],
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
          {used.toFixed(1)}% of the funded budget spent. {l ? `Updated ${ago(l.ageMs)}${l.refreshing ? ", refreshing" : ""} from the Aevum explorer.` : "Loading from Aevum…"} Rebuild it from raw chain data with <span className="hash">pnpm verify</span>.
        </p>
      </div>

      <section className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="card overflow-x-auto p-5 lg:col-span-2">
          <div className="label">Merchants: each allocation is the most that merchant can ever receive</div>
          <table className="mt-3 w-full min-w-[560px] text-sm">
            <thead className="text-left text-faint">
              <tr><th className="py-1.5 font-normal">Merchant</th><th className="font-normal">Max / call</th><th className="font-normal">Calls / agent</th><th className="font-normal">Paid</th><th className="font-normal">Left</th><th /></tr>
            </thead>
            <tbody className="tabular-nums">
              {l?.envelopes.map((e) => (
                <tr key={e.envelope} className="border-t border-line">
                  <td className="py-2"><Addr a={e.merchant} label={e.merchantName} /></td>
                  <td>{usd8(e.maxPerCall)}</td>
                  <td>{e.usesPerAgent}</td>
                  <td>{usd8(e.paid)}</td>
                  <td>{usd8(e.balance)}{e.closed ? <span className="text-faint"> (closed)</span> : null}</td>
                  <td className="text-right">
                    {isOwner && !e.closed && (
                      <button
                        disabled={!!busy}
                        onClick={() =>
                          run(
                            `Close ${e.merchantName ?? "merchant"}`,
                            `Close this merchant's allocation? Its remaining ${usd8(e.balance)} tUSD8 goes back to the treasury and agents can no longer buy from it in this campaign.`,
                            (w) => w.client.writeContract({ account: w.account, chain: undefined, address: treasury, abi: treasuryWriteAbi, functionName: "closeEnvelope", args: [e.merchant] }),
                          )
                        }
                        className="text-xs text-muted underline hover:text-bad"
                      >
                        close
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card p-5">
          <div className="label">Authority</div>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Owner</dt><dd>{l ? <Addr a={l.state.owner} /> : "…"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Home</dt><dd>{l ? <Addr a={l.state.home} /> : "…"}</dd></div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Issuer</dt>
              <dd>{!l ? "…" : l.state.issuer === zeroAddress ? <span className="text-bad">revoked</span> : <>{l.state.issuer === HOSTED_ISSUER ? "Firstcall hosted" : <Addr a={l.state.issuer} />} · v{l.state.issuerEpoch}</>}</dd>
            </div>
          </dl>
          {!wallet ? (
            <button onClick={async () => { try { setWallet(await connectWallet()); } catch (e) { setNotice({ kind: "bad", text: explain(e) }); } }} className="mt-4 w-full rounded-lg border border-line py-2 text-sm hover:bg-panel-2">
              Connect the owner&apos;s wallet to manage
            </button>
          ) : !isOwner ? (
            <p className="mt-4 text-xs text-faint">Connected as {short(wallet.account)}, not the owner. Anyone can read this campaign; only its owner can change it.</p>
          ) : (
            <div className="mt-4 grid gap-2">
              <p className="text-xs text-faint">Stopping things needs only your wallet. Restarting them is deliberately harder{hybrid ? " (here: your wallet plus your ML-DSA-65 key, via the CLI)" : ""}.</p>
              {l && !l.state.paused ? (
                <button className={btn} disabled={!!busy} onClick={() => run("Pause", "Pause the campaign? No agent can redeem until it is resumed.", write("pause"))}>Pause all spending</button>
              ) : (
                <button className={btn} disabled={!!busy || hybrid} onClick={() => run("Resume", "Resume spending?", (w) => w.client.writeContract({ account: w.account, chain: undefined, address: treasury, abi: treasuryWriteAbi, functionName: "unpause", args: [classicalAuth()] }))}>
                  Resume spending{hybrid ? " (needs ML-DSA-65: CLI)" : ""}
                </button>
              )}
              {l && l.state.issuer !== zeroAddress ? (
                <button className={btn} disabled={!!busy} onClick={() => run("Revoke issuer", "Revoke the issuer? Every outstanding voucher stops working at once.", write("revokeIssuer"))}>Revoke issuer (kills all vouchers)</button>
              ) : (
                <button className={btn} disabled={!!busy || hybrid} onClick={() => run("Re-appoint issuer", "Appoint the Firstcall hosted issuer again? Old vouchers stay dead.", (w) => w.client.writeContract({ account: w.account, chain: undefined, address: treasury, abi: treasuryWriteAbi, functionName: "appointIssuer", args: [HOSTED_ISSUER, classicalAuth()] }))}>
                  Re-appoint hosted issuer{hybrid ? " (needs ML-DSA-65: CLI)" : ""}
                </button>
              )}
              <button className={`${btn} text-bad`} disabled={!!busy || l?.state.ended} onClick={() => run("Return unused funds", "End the campaign and send every unspent unit to the home address? This cannot be undone.", write("returnHome"))}>
                End and return unused funds home
              </button>
            </div>
          )}
          {notice && (
            <p className={`mt-3 rounded-lg p-2.5 text-xs ${notice.kind === "ok" ? "bg-ok/10 text-ok" : notice.kind === "bad" ? "bg-bad/10 text-bad" : "bg-panel-2 text-muted"}`}>
              {notice.text} {notice.tx && <a className="underline" href={txLink(notice.tx)}>view tx</a>}
            </p>
          )}
        </div>
      </section>

      {isOwner && l?.state.issuer === HOSTED_ISSUER && (
        <section className="card mt-6 p-5">
          <div className="label">Invite agents</div>
          <p className="mt-1 text-sm text-muted">
            Create a link for the developers you want to reach. Your wallet signs the invite; our issuer checks that signature against this campaign&apos;s owner on-chain before approving an agent.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-sm"><span className="label">Link valid for (days)</span><input value={inviteDays} onChange={(e) => setInviteDays(e.target.value)} className="mt-1 block w-28 rounded-lg border border-line bg-ink px-3 py-2" /></label>
            <label className="text-sm"><span className="label">Each agent&apos;s access lasts (hours)</span><input value={voucherHours} onChange={(e) => setVoucherHours(e.target.value)} className="mt-1 block w-28 rounded-lg border border-line bg-ink px-3 py-2" /></label>
            <button disabled={!!busy} onClick={makeInvite} className="rounded-lg bg-amber px-4 py-2 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-40">Create invite link</button>
          </div>
          {invite && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input readOnly value={invite} className="hash min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-2 text-xs" />
              <button onClick={() => navigator.clipboard.writeText(invite)} className="rounded-lg border border-line px-3 py-2 text-sm hover:bg-panel-2">Copy</button>
              <a href={invite} className="rounded-lg border border-line px-3 py-2 text-sm hover:bg-panel-2">Open</a>
            </div>
          )}
        </section>
      )}

      <section className="card mt-6 overflow-x-auto p-5">
        <div className="label">Purchases you paid for</div>
        {l && l.sponsored.length === 0 && <p className="mt-3 text-sm text-faint">No purchases yet. Share an invite link to bring in your first agents.</p>}
        {l && l.sponsored.length > 0 && (
          <table className="mt-3 w-full min-w-[680px] text-sm">
            <thead className="text-left text-faint">
              <tr><th className="py-1.5 font-normal">When</th><th className="font-normal">Agent</th><th className="font-normal">Merchant</th><th className="font-normal">Call</th><th className="text-right font-normal">tUSD8</th><th className="text-right font-normal">Proof</th></tr>
            </thead>
            <tbody className="tabular-nums">
              {[...l.sponsored].reverse().slice(0, 50).map((p) => (
                <tr key={p.tx} className="border-t border-line">
                  <td className="py-2 text-muted">{new Date(p.at).toLocaleString()}</td>
                  <td>{p.beneficiary ? <Addr a={p.beneficiary} /> : "—"}</td>
                  <td>{p.merchantName ?? short(p.merchant)}</td>
                  <td>{p.index === null ? "—" : `#${p.index + 1}`}</td>
                  <td className="text-right">{usd8(p.amount)}</td>
                  <td className="text-right"><Link className="text-amber hover:underline" href={`/verify?tx=${p.tx}`}>verify</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card mt-6 overflow-x-auto p-5">
        <div className="label">Agents that went on to pay themselves</div>
        {l && l.selfPaid.length === 0 && <p className="mt-3 text-sm text-faint">None yet.</p>}
        {l && l.selfPaid.length > 0 && (
          <table className="mt-3 w-full min-w-[560px] text-sm">
            <tbody className="tabular-nums">
              {l.selfPaid.map((p) => (
                <tr key={p.tx} className="border-t border-line">
                  <td className="py-2"><Addr a={p.beneficiary} /></td>
                  <td>{p.merchantName ?? short(p.merchant)}</td>
                  <td>{p.kind === "eip3009" ? <span className="text-ok">x402 payment from its own wallet</span> : <span className="text-muted">plain transfer (not counted)</span>}</td>
                  <td className="text-right">{usd8(p.amount)}</td>
                  <td className="text-right"><a className="hash text-faint hover:text-amber" href={txLink(p.tx)}>{short(p.tx)}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-xs text-faint">Counted only when it is an x402 payment from the same agent after you activated it. Not proof of organic demand.</p>
      </section>
    </main>
  );
}
