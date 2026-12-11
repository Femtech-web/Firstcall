import Link from "next/link";
import { LiveStats } from "./LiveStats";


const rules = [
  "Which businesses can be paid",
  "The most a single purchase can cost",
  "How many free purchases each agent gets at each business",
  "The most each business can receive",
  "When the campaign ends",
];

const compare: [string, string][] = [
  ["Can be spent anywhere, or sent away", "Buys only the approved services"],
  ["Hard to tell what it bought", "Every purchase can be checked on-chain"],
  ["Unused money is gone", "Unused money comes back to the sponsor"],
  ["No sight of what happens next", "Shows which agents later paid for themselves"],
];

const easy = ["Pause all spending", "Stop approving new agents", "Stop paying a particular business", "End the campaign and get the rest back"];
const strong = ["Restart spending", "Approve agents again", "Add money or give a business more", "Move money anywhere except the refund address, or change that address"];

const terms = [
  ["QDay", "a payments network for people and AI agents; Aevum is its test network"],
  ["tUSD8", "QDay's test dollar, with no real value"],
  ["AI agent", "a program with its own wallet that pays per request"],
];

const customers = [
  ["Ecosystems", "grow the services on their network"],
  ["AI platforms", "let users' agents try paid tools"],
  ["API marketplaces", "bring new merchants first customers"],
  ["Service providers", "run their own introductory offers"],
];

const stack = [
  ["Aevum", "settles payments", "live"],
  ["Trellis", "agent spending authority", "announced"],
  ["Signet", "connects agents and merchants", "announced"],
  ["Firstcall", "brings the first customers", "live on testnet"],
];

const lead = "max-w-2xl text-lg leading-relaxed text-muted";

function Section({ id, kicker, title, children }: { id?: string; kicker: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line py-20 sm:py-28">
      <p className="label">{kicker}</p>
      <h2 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      <div className="mt-10">{children}</div>
    </section>
  );
}

/** Who pays whom: the sponsor's campaign pays the merchant; the agent gets the service and pays nothing. */
function Flow() {
  const box = "rounded-xl border px-4 py-3 text-center";
  return (
    <figure aria-label="The sponsor funds a campaign, the campaign pays the merchant, and the merchant serves the agent">
      <svg viewBox="0 0 900 290" className="hidden w-full md:block" role="img">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill="#9aa1b5" />
          </marker>
        </defs>
        {[
          [20, 40, "Sponsor", "sets the budget and rules"],
          [340, 40, "Firstcall campaign", "enforces the rules, pays"],
          [660, 40, "Merchant", "a paid service"],
          [340, 200, "Agent", "holds no money"],
        ].map(([x, y, t, s]) => (
          <g key={String(t)}>
            <rect x={Number(x)} y={Number(y)} width="220" height="70" rx="12" fill={t === "Firstcall campaign" ? "#f6b24e22" : "#12141b"} stroke={t === "Firstcall campaign" ? "#f6b24e" : "#252a37"} />
            <text x={Number(x) + 110} y={Number(y) + 32} textAnchor="middle" fill="#e9eaf0" fontSize="18" fontWeight="600">{t}</text>
            <text x={Number(x) + 110} y={Number(y) + 54} textAnchor="middle" fill="#9aa1b5" fontSize="14">{s}</text>
          </g>
        ))}
        <line x1="242" y1="75" x2="336" y2="75" stroke="#9aa1b5" strokeWidth="1.5" markerEnd="url(#arrow)" />
        <text x="289" y="64" textAnchor="middle" fill="#9aa1b5" fontSize="13">funds it</text>
        <line x1="562" y1="75" x2="656" y2="75" stroke="#f6b24e" strokeWidth="2" markerEnd="url(#arrow)" />
        <text x="609" y="64" textAnchor="middle" fill="#f6b24e" fontSize="13">full price</text>
        <line x1="450" y1="196" x2="450" y2="114" stroke="#9aa1b5" strokeWidth="1.5" markerEnd="url(#arrow)" />
        <text x="462" y="160" fill="#9aa1b5" fontSize="13">“pay for me”</text>
        <path d="M770 112 L770 235 L566 235" fill="none" stroke="#5bd6a1" strokeWidth="2" markerEnd="url(#arrow)" />
        <text x="680" y="226" textAnchor="middle" fill="#5bd6a1" fontSize="13">the service, free</text>
      </svg>
      <ol className="grid gap-2 text-sm md:hidden">
        <li className={`${box} border-line`}><b>Sponsor</b> sets a budget and rules, and funds the campaign.</li>
        <li className={`${box} border-line`}><b>Agent</b> (holding no money) asks a service for something.</li>
        <li className={`${box} border-amber/60 bg-amber-dim`}><b>Firstcall campaign</b> checks the rules and pays the merchant the full price.</li>
        <li className={`${box} border-ok/40`}><b>Merchant</b> is paid and delivers. The agent paid nothing.</li>
      </ol>
    </figure>
  );
}

export default function Home() {
  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6">
      {/* 1. The first call is on us. */}
      <section className="pt-16 pb-20 sm:pt-28 sm:pb-24">
        <p className="label mb-4">Customer acquisition for the agent economy, on QDay</p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
          The first call is <span className="text-amber">on us</span>.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
          A new restaurant sponsors a few meals so people can taste the food and come back as paying customers. Firstcall does the same for AI
          agents: a sponsor pays for an agent&apos;s first purchases, the business is paid in full, and the sponsor&apos;s rules decide where the
          money can go.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/try" className="rounded-lg bg-amber px-5 py-2.5 text-sm font-semibold text-ink hover:brightness-110">Try it as an agent</Link>
          <Link href="/sponsor" className="rounded-lg border border-line px-5 py-2.5 text-sm font-medium hover:bg-panel">Launch a campaign</Link>
        </div>
        <dl className="mt-14 flex flex-col gap-2 text-sm text-faint sm:flex-row sm:flex-wrap sm:gap-x-8">
          {terms.map(([t, d]) => (
            <div key={t}>
              <dt className="inline font-medium text-muted">{t}</dt> <dd className="inline">· {d}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 2. Good services need their first customers. */}
      <Section kicker="The problem" title="Good services need their first customers.">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card p-6">
            <div className="font-medium">An agent with work to do, and no money</div>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              It needs paid services, such as company data or a website summary. Its wallet is empty, and its owner isn&apos;t sure they&apos;re worth it.
            </p>
          </div>
          <div className="card p-6">
            <div className="font-medium">Services that need customers</div>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Pay-per-request services have no sign-up and no account, so the usual free trial has nowhere to live.
            </p>
          </div>
        </div>
        <p className="mt-6 text-sm text-faint">
          One x402 operator gave free calls to 3,248 wallets: 78% never came back and 3 paid (
          <a className="text-amber hover:underline" href="https://github.com/x402-foundation/x402/issues/4254">x402 #4254</a>).
        </p>
      </Section>

      {/* 3. Sponsor access, not wallets. */}
      <Section id="how" kicker="How it works" title="Sponsor access, not wallets.">
        <div className="grid items-center gap-12 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <p className="text-lg leading-relaxed text-muted">A sponsor sets a budget and decides:</p>
            <ul className="mt-5 space-y-3">
              {rules.map((r) => (
                <li key={r} className="flex gap-3"><span className="text-amber">→</span>{r}</li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-3">
            <Flow />
          </div>
        </div>
        <p className="mt-10 text-xl font-medium">The agent gets the service free, the business still gets paid, and the sponsor covers the cost within its rules.</p>

        <h3 className="mt-20 text-2xl font-semibold tracking-tight">Why not give every agent $5?</h3>
        <div className="mt-6 overflow-hidden rounded-xl border border-line">
          <div className="grid grid-cols-2 bg-panel text-sm font-medium">
            <div className="px-4 py-3 text-faint">Handing out money</div>
            <div className="px-4 py-3 text-amber">Firstcall</div>
          </div>
          {compare.map(([a, b]) => (
            <div key={a} className="grid grid-cols-2 border-t border-line text-sm">
              <div className="px-4 py-3 text-muted">{a}</div>
              <div className="px-4 py-3">{b}</div>
            </div>
          ))}
        </div>
        <p className="mt-5 text-lg font-medium">It distributes access to useful services, not money.</p>
      </Section>

      {/* 4. See it happen on Aevum. */}
      <Section kicker="Live on QDay Aevum testnet" title="See it happen on Aevum.">
        <div className="grid gap-10 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <p className={lead}>
              An agent with <span className="text-text">no money and no gas</span> buys two services and writes a report. The sponsor pays both
              businesses, 0.03 tUSD8, with a signed receipt for each.
            </p>
            <ul className="mt-6 space-y-2 text-sm text-muted">
              <li><span className="text-text">Aevum Lookup</span> · researches an address · 0.01 tUSD8</li>
              <li><span className="text-text">Page Extract</span> · reads a website · 0.02 tUSD8</li>
            </ul>
            <Link href="/try" className="mt-8 inline-block rounded-lg bg-amber px-5 py-2.5 text-sm font-semibold text-ink hover:brightness-110">Run it in your browser</Link>
          </div>
          <div className="lg:col-span-3">
            <LiveStats />
            <p className="mt-3 text-xs leading-relaxed text-faint">
              Mostly our own test agents and two demonstration services, plus independent AI examiners: proof it works, not proof of demand.
            </p>
          </div>
        </div>
      </Section>

      {/* 5. From first purchase to paying customer. */}
      <Section kicker="After the free purchases" title="From first purchase to paying customer.">
        <ol className="grid gap-4 md:grid-cols-3">
          {[
            ["The free purchases run out", "The agent stops. It cannot keep spending the sponsor's money."],
            ["The owner decides", "If the services were worth it, the owner signs a spending limit. Without it, the agent never spends its owner's money."],
            ["The sponsor sees it", "Which agents went on to pay the same businesses themselves, kept apart from sponsored purchases."],
          ].map(([t, d], i) => (
            <li key={t} className="card p-6">
              <div className="hash text-amber">{i + 1}</div>
              <div className="mt-3 font-medium">{t}</div>
              <p className="mt-2 text-sm leading-relaxed text-muted">{d}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-sm text-faint">It counts later payments by the same agents; it does not prove they wouldn&apos;t have paid anyway.</p>
      </Section>

      {/* 6. Your campaign. Your rules. */}
      <Section kicker="Control and security" title="Your campaign. Your rules.">
        <p className={lead}>
          The money sits in the campaign&apos;s own account, controlled by the sponsor&apos;s wallet, not with us. Taking power away is one click;
          giving it back is deliberately harder.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <div className="card p-6">
            <div className="font-medium text-ok">One wallet approval</div>
            <ul className="mt-4 space-y-2 text-sm text-muted">{easy.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
          <div className="card border-amber/40 p-6">
            <div className="font-medium text-amber">Wallet plus a post-quantum key, when switched on</div>
            <ul className="mt-4 space-y-2 text-sm text-muted">{strong.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </div>
        <p className="mt-6 max-w-3xl text-sm leading-relaxed text-faint">
          The second key (ML-DSA-65) is checked on QDay. With it on, a stolen wallet key can only stop the campaign or refund it; without it, the
          wallet controls everything. Payments themselves use ordinary signatures. Examined by independent AI agents, not audited.{" "}
          <Link href="/docs/security" className="text-amber hover:underline">Security model →</Link>
        </p>
      </Section>

      {/* 7. Built for the growing agent economy. */}
      <Section kicker="Who it is for" title="Built for the growing agent economy.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {customers.map(([who, what]) => (
            <div key={who} className="card p-5">
              <div className="font-medium">{who}</div>
              <p className="mt-1 text-sm text-muted">{what}</p>
            </div>
          ))}
        </div>
        <div className="mt-12 grid gap-10 lg:grid-cols-2">
          <div>
            <h3 className="font-medium">Why it matters to QDay</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              A payment network doesn&apos;t bring customers by itself. Firstcall lets new agents try paid services on QDay before anyone funds
              their wallets, and gives QDay&apos;s businesses paying customers from day one.
            </p>
            <dl className="mt-4 divide-y divide-line border-y border-line text-sm">
              {stack.map(([name, what, status]) => (
                <div key={name} className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt><span className={`font-medium ${name === "Firstcall" ? "text-amber" : ""}`}>{name}</span> <span className="text-muted">{what}</span></dt>
                  <dd className="shrink-0 text-xs text-faint">{status}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h3 className="font-medium">How Firstcall would earn</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              The contracts take no fee. The hosted service (passes, invites, dashboard, merchant onboarding) would charge a small share of what
              campaigns actually spend: 2% of a $10,000 campaign is $200.
            </p>
            <p className="mt-2 text-xs text-faint">A proposed model: no paying customers yet.</p>
          </div>
        </div>
      </Section>

      {/* 8. Start using Firstcall. */}
      <Section kicker="Get started" title="Start using Firstcall.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Launch a campaign", "Pick the services, set the rules, fund it.", "/sponsor"],
            ["Try the agent", "An agent with no money buys two services.", "/try"],
            ["Install the SDK", "npm install @firstcall/sdk", "/docs/agents"],
            ["Verify a purchase", "Check any payment straight from the chain.", "/verify"],
          ].map(([t, b, href]) => (
            <Link key={t} href={href} className="card block p-5 hover:border-amber/50">
              <div className="font-medium text-amber">{t} →</div>
              <p className="mt-2 text-sm text-muted">{b}</p>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-xs leading-relaxed text-faint">
          Aevum testnet with test tokens; not audited. Every public claim checks from a clone with <span className="hash">node scripts/check-live.mjs</span>.
        </p>
      </Section>
    </main>
  );
}
