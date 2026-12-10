import { ledger } from "@/server/ledgerFast";
import { addrLink, short, txLink, usd8 } from "@/lib/format";

export const dynamic = "force-dynamic";

function Addr({ a, label }: { a: string; label?: string | null }) {
  return (
    <a href={addrLink(a)} className="hash hover:text-amber">
      {label ? <span className="font-sans text-text">{label} </span> : null}
      <span className="text-faint">{short(a)}</span>
    </a>
  );
}

export default async function CampaignPage() {
  let l;
  try {
    l = await ledger();
  } catch (e) {
    return (
      <main className="mx-auto max-w-6xl px-4 pt-12 sm:px-6">
        <h1 className="text-2xl font-semibold">Campaign ledger</h1>
        <p className="mt-4 text-bad">Could not read the campaign right now ({(e as Error).message}). Try again shortly.</p>
      </main>
    );
  }
  const s = l.state;
  const t = l.totals;
  const hybrid = s.verifier !== "0x0000000000000000000000000000000000000000";
  const metrics = [
    ["Sponsored purchases", String(t.sponsoredPurchases)],
    ["Sponsored spend", `${usd8(t.sponsoredSpend)} tUSD8`],
    ["Activated agents", String(t.activatedAgents)],
    ["Verified self-paid", `${t.verifiedSelfPaidPurchases} · ${usd8(t.verifiedSelfPaidSpend)} tUSD8`],
    ["Unverified transfers", `${t.unverifiedTransfers} (not counted)`],
    ["Unused budget", `${usd8(t.unusedBudget)} tUSD8`],
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 pt-12 sm:px-6">
      <p className="label">Campaign ledger</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Demo campaign</h1>
      <p className="mt-2 text-sm text-muted">
        Treasury <Addr a={l.treasury} /> · {s.active ? <span className="text-ok">accepting agents</span> : <span className="text-bad">not accepting agents</span>} ·
        ends {new Date(s.end * 1000).toUTCString()}
      </p>

      <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {metrics.map(([k, v]) => (
          <div key={k} className="card p-4">
            <div className="label">{k}</div>
            <div className="mt-1.5 text-lg font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </section>
      <p className="mt-2 text-xs text-faint">
        Read through the Aevum explorer&apos;s index ({new Date(l.computedAt).toUTCString()}). Rebuild it from raw chain data with
        <span className="hash"> pnpm verify demo</span>. Our own test agents and demonstration merchants: not evidence of demand.
      </p>

      <section className="mt-10 grid gap-6 lg:grid-cols-3">
        <div className="card p-5">
          <div className="label">Authority</div>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Owner (operational key)</dt><dd><Addr a={s.owner} /></dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Home (unused funds go here)</dt><dd><Addr a={s.home} /></dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Issuer</dt><dd>{s.issuer === "0x0000000000000000000000000000000000000000" ? "revoked" : <Addr a={s.issuer} />} · epoch {s.issuerEpoch}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Mode</dt><dd>{hybrid ? <span className="text-ok">hybrid ECDSA + ML-DSA-65</span> : "classical"}</dd></div>
            {hybrid && <div className="flex justify-between gap-3"><dt className="text-muted">PQ verifier</dt><dd><Addr a={s.verifier} /></dd></div>}
          </dl>
        </div>
        <div className="card p-5 lg:col-span-2">
          <div className="label">Envelopes: one per merchant, the most it can ever receive</div>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-faint">
              <tr><th className="py-1.5 font-normal">Merchant</th><th className="font-normal">Cap / call</th><th className="font-normal">Calls / agent</th><th className="font-normal">Funded</th><th className="font-normal">Paid</th><th className="font-normal">Left</th></tr>
            </thead>
            <tbody className="tabular-nums">
              {l.envelopes.map((e) => (
                <tr key={e.envelope} className="border-t border-line">
                  <td className="py-2"><Addr a={e.merchant} label={e.merchantName} /></td>
                  <td>{usd8(e.maxPerCall)}</td>
                  <td>{e.usesPerAgent}</td>
                  <td>{usd8(e.funded)}</td>
                  <td>{usd8(e.paid)}</td>
                  <td>{usd8(e.balance)}{e.closed ? " (closed)" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card mt-6 overflow-x-auto p-5">
        <div className="label">Sponsored purchases: decoded from each settlement&apos;s calldata</div>
        <table className="mt-3 w-full min-w-[720px] text-sm">
          <thead className="text-left text-faint">
            <tr><th className="py-1.5 font-normal">Settlement</th><th className="font-normal">Merchant</th><th className="font-normal">Agent (beneficiary)</th><th className="font-normal">Use</th><th className="font-normal">Request hash</th><th className="text-right font-normal">tUSD8</th></tr>
          </thead>
          <tbody className="tabular-nums">
            {[...l.sponsored].reverse().map((p) => (
              <tr key={p.tx} className="border-t border-line">
                <td className="py-2"><a className="hash hover:text-amber" href={txLink(p.tx)}>{short(p.tx)}</a></td>
                <td>{p.merchantName ?? short(p.merchant)}</td>
                <td>{p.beneficiary ? <Addr a={p.beneficiary} /> : "—"}</td>
                <td>{p.index === null ? "—" : p.index + 1}</td>
                <td className="hash text-faint">{p.requestHash ? short(p.requestHash) : "—"}</td>
                <td className="text-right">{usd8(p.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card mt-6 overflow-x-auto p-5">
        <div className="label">Self-paid purchases by activated agents</div>
        {l.selfPaid.length === 0 ? (
          <p className="mt-3 text-sm text-faint">None yet.</p>
        ) : (
          <table className="mt-3 w-full min-w-[640px] text-sm">
            <thead className="text-left text-faint">
              <tr><th className="py-1.5 font-normal">Payment</th><th className="font-normal">Agent</th><th className="font-normal">Merchant</th><th className="font-normal">Kind</th><th className="text-right font-normal">tUSD8</th></tr>
            </thead>
            <tbody className="tabular-nums">
              {l.selfPaid.map((p) => (
                <tr key={p.tx} className="border-t border-line">
                  <td className="py-2"><a className="hash hover:text-amber" href={txLink(p.tx)}>{short(p.tx)}</a></td>
                  <td><Addr a={p.beneficiary} /></td>
                  <td>{p.merchantName ?? short(p.merchant)}</td>
                  <td>{p.kind === "eip3009" ? <span className="text-ok">x402 payment (verified)</span> : <span className="text-muted">plain transfer (not counted)</span>}</td>
                  <td className="text-right">{usd8(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-xs text-faint">
          A self-paid purchase is an x402 payment from an agent&apos;s own wallet to a campaign merchant after the sponsor activated it. It is
          not proof of organic demand: our demo agents were funded by us.
        </p>
      </section>
    </main>
  );
}
