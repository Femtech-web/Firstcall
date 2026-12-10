import Link from "next/link";
import authority from "../../../../docs/results/live/demo-authority.json";
import { short, txLink } from "@/lib/format";
import { LiveStats } from "./LiveStats";

const REPO = process.env.NEXT_PUBLIC_REPO_URL ?? "https://github.com/Femtech-web/firstcall";

const journey = [
  {
    title: "A sponsor sets a budget",
    body: "An ecosystem fund, an agent platform or a merchant puts tUSD8 into a campaign. It picks the merchants, a price limit, how many free calls each agent gets, and an end date.",
  },
  {
    title: "A new agent gets a pass",
    body: "The agent holds no tokens and no gas. Through the sponsor's invite link it gets a free access pass. Issuing one costs nothing.",
  },
  {
    title: "The merchant is paid in stablecoin",
    body: "The agent calls a normal pay-per-call (x402) service. The campaign pays the merchant its full price in tUSD8, on Aevum. The merchant changes nothing.",
  },
  {
    title: "The sponsor sees what it bought",
    body: "Every paid call, every new agent, and every agent that later pays for itself, rebuilt from the chain. Unused money goes back to the sponsor.",
  },
];

const control = [
  ["Money goes only where you said", "Each merchant has its own budget. The token itself refuses any payment to anyone else, over the price limit, or past an agent's free calls."],
  ["Stopping is instant", "Pause all spending, stop approving agents, or stop paying a merchant with one wallet confirmation."],
  ["Unused money comes back", "End the campaign whenever you like; everything unspent goes to your refund address. After the end date anyone can trigger it, so nothing is ever stuck."],
  ["A stolen key can't drain it", "Your refund address is fixed and differs from your wallet. A thief with your wallet key can only pause the campaign or refund you."],
];

const qday = [
  ["Real tUSD8 payments to Aevum merchants", "Sponsored calls settle on Aevum at full price, so merchants earn from day one instead of giving trials away."],
  ["Agents that start with nothing", "A new agent transacts on Aevum before it has bought a token or found gas."],
  ["Incentives you can measure", "Grant money becomes paid service at the merchants QDay wants to grow, with every result on-chain, instead of airdrops that leave."],
];

const challenge = [
  ["Run one command", "node scripts/check-live.mjs reads Aevum and this site and checks every public claim. No key, nothing to install.", `${REPO}#for-judges`],
  ["Check any payment", "The Verify page decodes a settlement straight from Aevum in your browser.", "/verify"],
  ["Rebuild the books", "pnpm verify rebuilds a campaign's accounting from raw chain data, pinned to the block the console shows.", `${REPO}#run-it-from-source`],
  ["Read the attacks", "Two independent examiners tried to break it. Both reports, every finding and every fix are public.", `${REPO}/tree/main/examiner`],
];

const compare = [
  ["", "Send tokens to each agent", "Free tier with API keys", "Firstcall campaign"],
  ["Where the money can go", "Anywhere; it is the agent's", "Only that merchant", "Only the merchants you chose"],
  ["Work for the merchant", "None", "Sign-up, keys and quotas", "None: standard x402"],
  ["Cost before any purchase", "One transfer per agent", "Building the free tier", "One campaign transaction; passes are free"],
  ["Most you can lose", "Everything sent", "The merchant's serving cost", "Each merchant's budget"],
  ["Unused money", "Stays with the agents", "Not applicable", "Returns to your refund address"],
  ["What you can measure", "Transfers out", "The merchant's own logs", "Paid calls, new agents, later self-paid purchases"],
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
          AI agents pay for services per call, so there is no sign-up and no free trial, and a new agent can&apos;t try anything until it holds
          tokens. Firstcall lets a sponsor pay for new agents&apos; first calls at the merchants it chooses, with spending rules the token itself
          enforces, and shows exactly what that money bought.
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

      <section>
        <h2 className="text-2xl font-semibold tracking-tight">How an agent with nothing becomes a customer</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {journey.map((s, i) => (
            <div key={s.title} className="card p-5">
              <div className="hash text-amber">0{i + 1}</div>
              <div className="mt-2 font-medium">{s.title}</div>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16">
        <h2 className="mb-5 text-2xl font-semibold tracking-tight">Running now on Aevum testnet</h2>
        <LiveStats />
        <p className="mt-3 text-xs leading-relaxed text-faint">
          These are mostly our own test agents buying from our two demonstration merchants, plus two independent examiners and one invited
          reviewer: evidence that it works, not evidence of demand. Any purchase can be checked on the{" "}
          <Link href="/verify" className="text-amber hover:underline">Verify</Link> page.
        </p>
      </section>

      <section className="mt-16 grid gap-10 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">The sponsor stays in control</h2>
          <dl className="mt-5 divide-y divide-line border-y border-line">
            {control.map(([k, v]) => (
              <div key={k} className="py-3 text-sm">
                <dt className="font-medium">{k}</dt>
                <dd className="mt-1 text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Why it matters for QDay</h2>
          <dl className="mt-5 divide-y divide-line border-y border-line">
            {qday.map(([k, v]) => (
              <div key={k} className="py-3 text-sm">
                <dt className="font-medium">{k}</dt>
                <dd className="mt-1 text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mt-20 grid gap-10 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">What post-quantum protects</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            The money. Taking power away needs only the owner&apos;s normal wallet key, so a sponsor can always stop a campaign. Adding money,
            restarting a paused campaign, approving agents again or withdrawing also needs an ML-DSA-65 signature (a post-quantum algorithm
            standardised as FIPS 204), checked on Aevum by formally verified code. Payments themselves use ordinary signatures; Firstcall is
            not quantum-resistant end to end.
          </p>
          <p className="mt-3 text-sm text-muted">Recorded on Aevum, each with its transaction:</p>
        </div>
        <ul className="space-y-2 self-end text-sm">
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
      </section>

      <section className="mt-20">
        <h2 className="text-2xl font-semibold tracking-tight">Don&apos;t take our word for it</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {challenge.map(([title, body, href]) => (
            <a key={title} href={href} className="card block p-5 hover:border-amber/50">
              <div className="font-medium text-amber">{title}</div>
              <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
            </a>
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
        <p className="mt-2 text-xs text-faint">Measured on Aevum: creating a campaign with two merchants costs about 3.2M gas; each sponsored purchase about 110–143k gas, paid by the merchant&apos;s payment processor.</p>
      </section>

      <section className="mt-20 card p-6">
        <h2 className="text-lg font-semibold">What Firstcall does not claim</h2>
        <ul className="mt-3 grid gap-2 text-sm text-muted sm:grid-cols-2">
          <li>An access pass or an agent key does not prove a unique person. Who gets a pass is the sponsor&apos;s policy.</li>
          <li>A merchant colluding with fake agents can turn at most its own budget into cash.</li>
          <li>Free calls are counted per merchant, so an agent&apos;s total is the sum across merchants.</li>
          <li>No outside merchants or users yet. Testnet only, not audited.</li>
        </ul>
      </section>
    </main>
  );
}
