import Link from "next/link";
import authority from "../../../../docs/results/live/demo-authority.json";
import { ledger, type Ledger } from "@/server/ledgerFast";
import { short, txLink, usd8 } from "@/lib/format";

export const dynamic = "force-dynamic";

async function safeLedger(): Promise<Ledger | null> {
  try {
    return await ledger();
  } catch {
    return null;
  }
}

const steps = [
  {
    title: "A sponsor funds a campaign",
    body: "An ecosystem fund, an agent platform or a merchant puts tUSD8 into a campaign and chooses the merchants, a price cap per call, how many calls each agent gets, and when it ends.",
  },
  {
    title: "A new agent gets a voucher",
    body: "The agent has no tokens and no gas. It gets a signed voucher from the sponsor's issuer. Issuing one costs nothing on-chain.",
  },
  {
    title: "It buys from a standard x402 merchant",
    body: "The campaign contract is the payer. tUSD8 asks it, through ERC-1271, whether the payment is allowed, and it says yes only within the sponsor's rules. The merchant changes nothing.",
  },
  {
    title: "The sponsor sees what it bought",
    body: "Every sponsored purchase, activated agent and later self-paid purchase can be rebuilt from Aevum and the merchants' signed receipts.",
  },
];

const rules = [
  ["Who can be paid", "Only the envelope's merchant. Any other destination is refused by the token itself."],
  ["How much", "At most the price cap per call for that merchant."],
  ["How often", "A fixed number of calls per agent per merchant, counted by tUSD8's own nonce registry."],
  ["Who may redeem", "Only the agent named in a voucher from the current issuer, signing the exact request."],
  ["Until when", "The voucher's expiry and the campaign's end."],
  ["Exposure", "Each merchant's envelope balance is the most that merchant can ever receive."],
];

export default async function Home() {
  const l = await safeLedger();
  const t = l?.totals;
  const stats = [
    ["Sponsored purchases", t ? String(t.sponsoredPurchases) : "—"],
    ["Activated agents", t ? String(t.activatedAgents) : "—"],
    ["Verified self-paid purchases", t ? String(t.verifiedSelfPaidPurchases) : "—"],
    ["Unused budget", t ? `${usd8(t.unusedBudget)} tUSD8` : "—"],
  ];
  const rows = authority.rows.filter((r) => r.tx);

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="pt-16 pb-12 sm:pt-24">
        <p className="label mb-4">Customer acquisition for agent commerce on QDay</p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
          The first call is <span className="text-amber">on us</span>.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
          Pay-per-call APIs lose the free trial. Firstcall brings it back for AI agents: a sponsor pays for a new agent&apos;s first
          purchases from standard x402 merchants on Aevum. The rules are enforced on-chain, merchants change nothing, and every result
          can be checked.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/try" className="rounded-lg bg-amber px-5 py-2.5 text-sm font-semibold text-ink hover:brightness-110">
            Run an agent with zero balance
          </Link>
          <Link href="/campaign" className="rounded-lg border border-line px-5 py-2.5 text-sm font-medium hover:bg-panel">
            Open the campaign ledger
          </Link>
        </div>
      </section>

      <section className="card grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
        {stats.map(([k, v]) => (
          <div key={k} className="p-5">
            <div className="label">{k}</div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </section>
      <p className="mt-2 text-xs text-faint">
        Live from Aevum, demo campaign. These are our own test agents buying from our two demonstration merchants: evidence that the
        mechanism works, not of demand.
      </p>

      <section className="mt-20">
        <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <div key={s.title} className="card p-5">
              <div className="hash text-amber">0{i + 1}</div>
              <div className="mt-2 font-medium">{s.title}</div>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-20 grid gap-10 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">The sponsor&apos;s rules, enforced on-chain</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Checked inside tUSD8&apos;s own signature check, so a facilitator that skips verification is still refused.
          </p>
          <dl className="mt-6 divide-y divide-line border-y border-line">
            {rules.map(([k, v]) => (
              <div key={k} className="grid grid-cols-3 gap-4 py-3 text-sm">
                <dt className="font-medium">{k}</dt>
                <dd className="col-span-2 text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Removing power is cheap. Granting it is not.</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Pausing, revoking the issuer or sending funds back to the fixed home address needs only the owner&apos;s ECDSA key. Unpausing,
            appointing an issuer, funding or withdrawing also needs an ML-DSA-65 signature, verified on Aevum by a formally verified
            verifier. Live transactions:
          </p>
          <ul className="mt-5 space-y-2 text-sm">
            {rows.map((r) => (
              <li key={r.tx} className="flex items-start justify-between gap-4 border-b border-line pb-2">
                <span className={r.status === "success" ? "text-text" : "text-muted"}>
                  <span className={r.status === "success" ? "text-ok" : "text-bad"}>{r.status === "success" ? "✓" : "✕"}</span> {r.step}
                </span>
                <a className="hash shrink-0 text-faint hover:text-amber" href={txLink(r.tx!)}>
                  {short(r.tx!)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mt-20 card p-6">
        <h2 className="text-lg font-semibold">What Firstcall does not claim</h2>
        <ul className="mt-3 grid gap-2 text-sm text-muted sm:grid-cols-2">
          <li>A voucher or an agent key does not prove a unique person. Sybil resistance is the sponsor&apos;s eligibility policy.</li>
          <li>A merchant colluding with fake agents can turn up to its own envelope into cash. Envelope size bounds that.</li>
          <li>Per-agent quotas are per merchant: tUSD8 counts nonces per payer, and each merchant has its own envelope.</li>
          <li>Only the treasury&apos;s sensitive actions are post-quantum protected. Payments themselves use ECDSA.</li>
        </ul>
      </section>
    </main>
  );
}
