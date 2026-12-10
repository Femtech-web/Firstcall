import Link from "next/link";
import authority from "../../../../docs/results/live/demo-authority.json";
import { short, txLink } from "@/lib/format";
import { LiveStats } from "./LiveStats";

const value = [
  {
    title: "Fund access",
    body: "Put tUSD8 into a campaign and choose which x402 merchants it pays. New agents get their first calls without holding tokens or gas.",
  },
  {
    title: "Control spending",
    body: "Price cap per call, calls per agent, an end date and a balance per merchant. The contract enforces them inside the token's own signature check.",
  },
  {
    title: "Measure results",
    body: "Every sponsored purchase, every activated agent and every later purchase the agent paid for itself, rebuilt from Aevum and checkable by anyone.",
  },
];

const sponsors = [
  ["Ecosystem funds", "Turn a grant budget into first purchases at the services you want to grow, instead of airdrops that leave the ecosystem."],
  ["Agent platforms", "Give every new user's agent working paid tools on day one, without handing out spendable tokens."],
  ["API merchants", "Offer a free trial to keyless x402 customers, paid from your own campaign, with no change to your payment code."],
];

const compare = [
  ["", "Send tokens to each agent", "Free tier with API keys", "Firstcall campaign"],
  ["Where the money can go", "Anywhere; it is the agent's", "Only that merchant", "Only the merchants you chose"],
  ["Work for the merchant", "None", "Sign-up, keys and quotas", "None: standard x402"],
  ["Cost before any purchase", "One transfer per agent", "Building the free tier", "One campaign transaction; vouchers are free"],
  ["Most you can lose", "Everything sent", "The merchant's serving cost", "Each merchant's envelope balance"],
  ["Unused funds", "Stay with the agents", "Not applicable", "Return to your fixed home address"],
  ["What you can measure", "Transfers out", "The merchant's own logs", "Purchases, activations, later self-paid purchases"],
];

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

export default function Home() {
  const rows = authority.rows.filter((r) => r.tx);

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="pt-14 pb-12 sm:pt-24">
        <p className="label mb-4">Customer acquisition for agent commerce on QDay</p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
          The first call is <span className="text-amber">on us</span>.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
          Sponsor the first purchases new AI agents make from pay-per-call x402 services on Aevum. You choose the merchants, the price
          cap, the calls per agent and the end date; the contract enforces them. Agents start with nothing, merchants change nothing,
          and you see exactly what your budget bought.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/sponsor" className="rounded-lg bg-amber px-5 py-2.5 text-sm font-semibold text-ink hover:brightness-110">
            Launch a campaign
          </Link>
          <Link href="/try" className="rounded-lg border border-line px-5 py-2.5 text-sm font-medium hover:bg-panel">
            Try it as an agent
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {value.map((v) => (
          <div key={v.title} className="card p-5">
            <div className="font-medium text-amber">{v.title}</div>
            <p className="mt-2 text-sm leading-relaxed text-muted">{v.body}</p>
          </div>
        ))}
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold tracking-tight">Who sponsors</h2>
        <dl className="mt-5 divide-y divide-line border-y border-line">
          {sponsors.map(([k, v]) => (
            <div key={k} className="grid gap-1 py-3 text-sm sm:grid-cols-4 sm:gap-4">
              <dt className="font-medium">{k}</dt>
              <dd className="text-muted sm:col-span-3">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-16">
        <h2 className="mb-5 text-2xl font-semibold tracking-tight">Running now on Aevum testnet</h2>
        <LiveStats />
        <p className="mt-3 text-xs leading-relaxed text-faint">
          These are mostly our own test agents buying from our two demonstration merchants, plus a few outside testers: evidence that the
          mechanism works, not evidence of demand. Any purchase can be checked on the <Link href="/verify" className="text-amber hover:underline">Verify</Link> page.
        </p>
      </section>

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

      <section id="compare" className="mt-20 scroll-mt-24">
        <h2 className="text-2xl font-semibold tracking-tight">Compared with the usual ways to get agents started</h2>
        <div className="mt-6 overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-panel text-faint">
              <tr>{compare[0].map((h, i) => <th key={i} className={`px-4 py-3 font-medium ${i === 3 ? "text-amber" : ""}`}>{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {compare.slice(1).map((r) => (
                <tr key={r[0]}>
                  {r.map((c, i) => <td key={i} className={`px-4 py-3 align-top ${i === 0 ? "font-medium" : i === 3 ? "text-text" : "text-muted"}`}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-faint">Measured on Aevum: creating a campaign with two merchants costs about 3.2M gas; each sponsored purchase about 110–143k gas, paid by the merchant&apos;s facilitator.</p>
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
