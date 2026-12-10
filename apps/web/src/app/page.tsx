import Link from "next/link";
import { LiveStats } from "./LiveStats";

const REPO = process.env.NEXT_PUBLIC_REPO_URL ?? "https://github.com/Femtech-web/Firstcall";

const rules = [
  "Which businesses can be paid",
  "The most a single purchase can cost",
  "How many free purchases each agent gets at each business",
  "The most each business can receive",
  "When the campaign ends",
];

const compare: [string, string][] = [
  ["Agents can spend it anywhere", "Only the approved services can be bought"],
  ["Agents can send the money away", "Payments go straight to the approved businesses"],
  ["Hard to tell what the budget bought", "Every sponsored purchase can be checked independently"],
  ["Unused money stays with the recipients", "Unused money comes back to the sponsor"],
  ["Little sight of what happens next", "Later purchases agents paid for themselves are identified"],
];

const easy = ["Pause all spending", "Stop approving new agents", "Stop paying a particular business", "End the campaign and get the rest back"];
const strong = ["Restart spending", "Approve agents again", "Add money or give a business more", "Move money anywhere except the refund address, or change that address"];

const terms = [
  ["QDay", "A blockchain network built for payments between people and AI agents. Firstcall runs on Aevum, its test network, where all money is practice money."],
  ["tUSD8", "QDay's test dollar. 1 tUSD8 stands for $1 but has no real value. Network fees (\"gas\") are paid in tQDAY; Firstcall's agents need neither."],
  ["AI agent", "A program with its own digital wallet that can pay for services by itself, usually a few cents per request."],
];

const customers = [
  ["Blockchain ecosystems", "fund the first purchases new agents make at the services they want to grow."],
  ["AI platforms", "let their users' agents try paid tools from day one."],
  ["API marketplaces", "help new merchants find their first customers."],
  ["Service providers", "pay for their own introductory offers."],
];

const stack = [
  ["Aevum", "Settles payments in tUSD8.", "live today"],
  ["Trellis", "Gives agents controlled spending authority.", "announced by QDay"],
  ["Signet", "Connects agents with merchants and payment services.", "announced by QDay"],
  ["Firstcall", "Helps sponsors and merchants win new customers.", "live on testnet"],
];

function Section({ id, kicker, title, children }: { id?: string; kicker: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line py-16 sm:py-20">
      <p className="label">{kicker}</p>
      <h2 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      <div className="mt-8">{children}</div>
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
      <section className="pt-14 pb-16 sm:pt-24 sm:pb-20">
        <p className="label mb-4">Customer acquisition for the agent economy, on QDay</p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
          The first call is <span className="text-amber">on us</span>.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
          A new restaurant with great food sponsors a few meals, so people can taste it and come back as paying customers. Firstcall does
          the same for AI agents and the paid services they use on QDay: an agent with an invite gets a free pass, the sponsor pays for its first
          purchases, the business is paid in full in tUSD8 (QDay&apos;s dollar stablecoin), and the sponsor&apos;s rules decide exactly where the
          money can go.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/try" className="rounded-lg bg-amber px-5 py-2.5 text-sm font-semibold text-ink hover:brightness-110">Try it as an agent</Link>
          <Link href="/sponsor" className="rounded-lg border border-line px-5 py-2.5 text-sm font-medium hover:bg-panel">Launch a campaign</Link>
          <Link href="/developers" className="rounded-lg border border-line px-5 py-2.5 text-sm font-medium hover:bg-panel">For developers</Link>
        </div>
        <dl className="mt-12 grid gap-4 border-t border-line pt-6 text-sm sm:grid-cols-3">
          {terms.map(([t, d]) => (
            <div key={t}>
              <dt className="font-medium">{t}</dt>
              <dd className="mt-1 leading-relaxed text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 2. Good services need their first customers. */}
      <Section kicker="The problem" title="Good services need their first customers.">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="card p-6">
            <div className="font-medium">An agent with work to do, and no money</div>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Picture an AI agent that researches businesses for its owner. To do the job it has to buy things: company data, a summary of a
              website, a record of on-chain activity. Each service charges per request. But the agent&apos;s wallet is empty, and its owner
              isn&apos;t yet sure those services are worth paying for.
            </p>
          </div>
          <div className="card p-6">
            <div className="font-medium">Businesses that need customers</div>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Meanwhile the services that agent needs are looking for customers. Online, free trials, discounts and promotional credits solve
              this. But pay-per-request services for agents have no sign-up and no account, so the usual free trial has nowhere to live.
            </p>
          </div>
        </div>
        <div className="mt-6 rounded-xl border border-line p-5 text-sm leading-relaxed text-muted">
          <span className="text-text">What builders report.</span> Free trials handed to anonymous agent wallets are easy to abuse and rarely
          turn into customers. In x402, the open standard for agents paying per request, one operator gave free calls to 3,248 wallets: 78% never
          came back and only 3 ever paid (<a className="text-amber hover:underline" href="https://github.com/x402-foundation/x402/issues/4254">x402 #4254</a>).
          Builders are also asking how a third party could safely pay for someone else&apos;s access (<a className="text-amber hover:underline" href="https://github.com/x402-foundation/x402/issues/4548">#4548</a>).
          That is one operator&apos;s figure and an open question, not an industry statistic, but the problem is real and unsolved.
        </div>
      </Section>

      {/* 3. Sponsor access, not wallets. */}
      <Section id="how" kicker="How it works" title="Sponsor access, not wallets.">
        <div className="grid gap-10 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <p className="text-sm leading-relaxed text-muted">
              <span className="rounded bg-panel-2 px-1.5 py-0.5 text-xs text-faint">Hypothetical</span> Imagine QDay sets aside $100 to help new
              AI agents discover services on its network. With Firstcall it decides:
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {rules.map((r) => (
                <li key={r} className="flex gap-2"><span className="text-amber">→</span>{r}</li>
              ))}
            </ul>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              An eligible agent, one that arrives with QDay&apos;s invite link and gets a free access pass, then buys services with nothing in its own wallet. Afterwards QDay sees how the budget was spent, which agents
              took part, and which of them later paid for themselves.
            </p>
          </div>
          <div className="lg:col-span-3">
            <Flow />
            <p className="mt-5 rounded-xl border border-amber/40 bg-amber-dim p-4 text-sm font-medium leading-relaxed">
              The agent gets the service for free, the merchant still gets paid, and the sponsor covers the cost within rules it set in advance.
            </p>
          </div>
        </div>

        <h3 className="mt-16 text-2xl font-semibold tracking-tight">Why not simply give every agent $5?</h3>
        <div className="mt-6 overflow-hidden rounded-xl border border-line">
          <div className="grid grid-cols-2 bg-panel text-sm font-medium">
            <div className="px-4 py-3 text-faint">Giving agents money directly</div>
            <div className="px-4 py-3 text-amber">Using Firstcall</div>
          </div>
          {compare.map(([a, b]) => (
            <div key={a} className="grid grid-cols-2 border-t border-line text-sm">
              <div className="px-4 py-3 text-muted">{a}</div>
              <div className="px-4 py-3">{b}</div>
            </div>
          ))}
        </div>
        <p className="mt-5 text-lg font-medium">Firstcall doesn&apos;t simply distribute money. It distributes access to useful services.</p>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          It doesn&apos;t make abuse impossible. Deciding who gets a free pass stays the sponsor&apos;s responsibility, and a business that colludes
          with fake agents can collect at most its own budget, so the most anything can cost is fixed in advance.
        </p>
      </Section>

      {/* 4. See it happen on Aevum. */}
      <Section kicker="Live on QDay Aevum testnet" title="See it happen on Aevum.">
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <p className="text-sm leading-relaxed text-muted">We run two small paid services to show the whole thing working:</p>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="card p-4"><dt className="font-medium">Aevum Lookup <span className="text-faint">· 0.01 tUSD8</span></dt><dd className="mt-1 text-muted">Researches an address on Aevum: what it is, its balances, who it has paid.</dd></div>
              <div className="card p-4"><dt className="font-medium">Page Extract <span className="text-faint">· 0.02 tUSD8</span></dt><dd className="mt-1 text-muted">Reads a website and returns its useful content.</dd></div>
            </dl>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              Our test agent starts with <b className="text-text">no money and no gas</b> (0 tUSD8, 0 tQDAY), buys both, and writes a short
              report on whether a counterparty looks safe to deal with. It pays nothing; the two businesses receive 0.03 tUSD8 from the sponsor, with a signed receipt
              for each delivery.
            </p>
            <Link href="/try" className="mt-5 inline-block rounded-lg bg-amber px-5 py-2.5 text-sm font-semibold text-ink hover:brightness-110">Run it yourself, in your browser</Link>
          </div>
          <div className="lg:col-span-3">
            <LiveStats />
          </div>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-faint">
          tUSD8 is QDay&apos;s test dollar stablecoin. These purchases come mostly from our own test agents buying from our two demonstration
          services, plus independent AI-agent examiners and one invited reviewer: proof that it works, not proof of demand.
        </p>
      </Section>

      {/* 5. From first purchase to paying customer. */}
      <Section kicker="After the free purchases" title="From first purchase to paying customer.">
        <ol className="grid gap-4 md:grid-cols-3">
          <li className="card p-5"><div className="hash text-amber">1</div><div className="mt-2 font-medium">The free purchases run out</div><p className="mt-2 text-sm text-muted">The agent cannot keep spending the sponsor&apos;s money. It stops.</p></li>
          <li className="card p-5"><div className="hash text-amber">2</div><div className="mt-2 font-medium">The owner decides</div><p className="mt-2 text-sm text-muted">If the services were worth it, the owner signs a spending limit and the agent continues with its own money. Without that signature it can never silently spend its owner&apos;s funds.</p></li>
          <li className="card p-5"><div className="hash text-amber">3</div><div className="mt-2 font-medium">The sponsor sees it</div><p className="mt-2 text-sm text-muted">Firstcall shows which agents later paid the same businesses themselves, kept apart from the sponsored purchases.</p></li>
        </ol>
        <p className="mt-6 text-lg font-medium">Did our promotional spending lead to further paid activity?</p>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          That is the question Firstcall lets a sponsor answer with evidence. It counts verified later payments by the same agents; it does
          not prove they would not have paid anyway, and our demonstration shows the mechanism works, not that customers want it.
        </p>
      </Section>

      {/* 6. Your campaign. Your rules. */}
      <Section kicker="Control and security" title="Your campaign. Your rules.">
        <div className="grid gap-6 text-sm leading-relaxed text-muted md:grid-cols-2">
          <p>
            <span className="text-text">Who holds the money?</span> Not Firstcall. The budget sits in the campaign&apos;s own account on QDay,
            controlled by the sponsor&apos;s wallet. Firstcall&apos;s service only hands out free passes, a pass can only buy from the businesses
            the sponsor approved within its limits, and the sponsor can switch the service off at once.
          </p>
          <p>
            <span className="text-text">Think of a shared business account</span> where one key can freeze it, but moving money needs two.
            Taking power away is easy; giving it back is deliberately harder. Ending the campaign always refunds the sponsor&apos;s refund
            address, which is fixed at launch.
          </p>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="card p-5">
            <div className="font-medium text-ok">Easy: one approval in the sponsor&apos;s wallet</div>
            <ul className="mt-3 space-y-1.5 text-sm text-muted">{easy.map((x) => <li key={x}>· {x}</li>)}</ul>
          </div>
          <div className="card border-amber/40 p-5">
            <div className="font-medium text-amber">With post-quantum protection on: the wallet plus a second key</div>
            <ul className="mt-3 space-y-1.5 text-sm text-muted">{strong.map((x) => <li key={x}>· {x}</li>)}</ul>
          </div>
        </div>
        <div className="mt-6 grid gap-6 text-sm leading-relaxed text-muted md:grid-cols-2">
          <p>
            The second key is optional, chosen at launch and switched on per campaign. It is post-quantum: a newer kind of signature (ML-DSA-65,
            a US federal standard) designed to stay safe even against future quantum computers, checked on QDay by formally verified code.
            With it on, a stolen wallet key can only pause the campaign or send the money to the refund address. Without it, the wallet alone
            controls everything, so keep that wallet safe.
          </p>
          <p>
            It protects the campaign&apos;s money and powers. The individual payments still use ordinary signatures, so Firstcall is not
            quantum-resistant end to end. Unused money stays recoverable even if the post-quantum check ever stopped working. Firstcall has been
            examined by independent AI agents that tried to break it; it has not had a professional audit.
          </p>
        </div>
        <p className="mt-6 font-medium">Security is built into the product, but security is not the product itself.</p>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <a className="text-amber hover:underline" href={`${REPO}#how-it-works`}>The architecture</a>
          <a className="text-amber hover:underline" href={`${REPO}/tree/main/examiner`}>The AI-agent examinations</a>
          <a className="text-amber hover:underline" href={`${REPO}/blob/main/docs/EVIDENCE.md`}>Every transaction, recorded</a>
        </div>
      </Section>

      {/* 7. Built for the growing agent economy. */}
      <Section kicker="Who it is for" title="Built for the growing agent economy.">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <ul className="space-y-3 text-sm">
              {customers.map(([who, what]) => (
                <li key={who}><span className="font-medium">{who}</span> <span className="text-muted">{what}</span></li>
              ))}
            </ul>
            <div className="card mt-6 p-5 text-sm leading-relaxed text-muted">
              <div className="font-medium text-text">How Firstcall would earn</div>
              <p className="mt-2">
                The on-chain part takes no fee, and unused money always goes back to the sponsor. Firstcall would charge for the hosted service a
                sponsor would otherwise have to build and run: handing out passes, invite links, the campaign dashboard and analytics, and
                connecting merchants. The price would be a small share of what campaigns actually spend, or a subscription.
              </p>
              <p className="mt-2"><span className="text-text">Hypothetical:</span> 2% of a $10,000 campaign is $200, charged only on purchases that really happened.</p>
              <p className="mt-2 text-xs">A proposed model: no paying customers and no tested pricing yet.</p>
            </div>
          </div>
          <div>
            <p className="text-sm leading-relaxed text-muted">
              QDay is building a payment network for a world where people and AI agents buy services from each other. A payment network
              doesn&apos;t bring customers by itself. Firstcall lets new agents try useful paid services on QDay before anyone funds their wallets,
              and gives businesses on QDay paying customers from day one.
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
        </div>
      </Section>

      {/* 8. Start using Firstcall. */}
      <Section kicker="Get started" title="Start using Firstcall.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Launch a campaign", "Pick the services, set the rules, fund it from your wallet.", "/sponsor"],
            ["Try the agent", "Watch an agent with no money buy two services in your browser.", "/try"],
            ["Install the SDK", "npm install @firstcall/sdk gives your agent a sponsored fetch.", "/developers"],
            ["Verify our evidence", "Check any purchase yourself, or every claim with one command.", "/verify"],
          ].map(([t, b, href]) => (
            <Link key={t} href={href} className="card block p-5 hover:border-amber/50">
              <div className="font-medium text-amber">{t} →</div>
              <p className="mt-2 text-sm text-muted">{b}</p>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-xs leading-relaxed text-faint">
          QDay Aevum Builder Challenge #1. Aevum testnet with test tokens; not audited. One command checks every public claim from a clone:{" "}
          <span className="hash">node scripts/check-live.mjs</span>.
        </p>
      </Section>
    </main>
  );
}
