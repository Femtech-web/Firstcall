import type { Metadata } from "next";
import Link from "next/link";
import deployments from "../../../../../deployments/aevum.json";
import { DEMO_TREASURY } from "@/lib/campaign";
import { addrLink } from "@/lib/format";

export const metadata: Metadata = { title: "Developers · Firstcall" };

const REPO = process.env.NEXT_PUBLIC_REPO_URL ?? "https://github.com/Femtech-web/firstcall";

function Code({ children }: { children: string }) {
  return <pre className="hash mt-3 overflow-x-auto rounded-lg border border-line bg-ink p-4 text-[12.5px] leading-relaxed text-muted">{children.trim()}</pre>;
}

function Section({ id, label, title, children }: { id: string; label: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line pt-10">
      <p className="label">{label}</p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-4 space-y-3 text-sm leading-relaxed text-muted">{children}</div>
    </section>
  );
}

const merchantCode = `
// app/api/report/route.ts: a standard x402 v2 paid route on Aevum. Nothing Firstcall-specific.
import { withX402 } from "@x402/next";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";

const server = new x402ResourceServer(new HTTPFacilitatorClient({ url: process.env.FACILITATOR_URL! }))
  .register("eip155:44005", new ExactEvmScheme());

export const GET = withX402(handler, {
  accepts: {
    scheme: "exact",
    network: "eip155:44005",
    payTo: "0xYourMerchantAddress",
    price: { asset: "${deployments.token}", amount: "10000", extra: { name: "tUSD8", version: "2" } }, // 0.01 tUSD8
  },
  description: "Your service",
}, server);
`;

const agentCode = `
import { createPublicClient, http } from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { AEVUM_RPC, MemoryJournal, aevum, createFirstcallFetch } from "@firstcall/sdk";

const publicClient = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC) });
const agent = privateKeyToAccount(generatePrivateKey()); // holds nothing: no tUSD8, no gas

// 1. Ask the campaign's issuer for a voucher (an invite code, or the sponsor's signed invite policy).
const res = await fetch("https://firstcall-two.vercel.app/api/issuer/voucher", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ beneficiary: agent.address, invite: "firstcall-demo" }),
});
const { voucher } = await res.json();

// 2. Use paidFetch like fetch. On HTTP 402 it pays from the sponsor's campaign, never twice for one request,
//    and never from the agent's own funds unless its owner signed a spend authorization.
const paidFetch = createFirstcallFetch({ publicClient, agent, voucher, journal: new MemoryJournal() });
const { response, payment } = await paidFetch("https://firstcall-two.vercel.app/api/m/aevum?address=0x…");
console.log(await response.json(), payment?.transaction, payment?.receipt);
`;

const cliCode = `
git clone ${REPO} && cd firstcall && pnpm install
pnpm firstcall keys sponsor sponsor-home              # new keys in .secrets/ (git-ignored); prints addresses to fund

pnpm firstcall create-campaign mine --budget 1.0 --reserve 0.2 --hours 72 --pq   # commits your ML-DSA-65 key hash
pnpm firstcall invite mine --code launch-week --until 2026-12-20T00:00:00Z      # owner-signed invite link
pnpm firstcall status <treasury>                                                # balances and envelopes

# Removing power: the owner's ECDSA key alone, about 30k gas
pnpm firstcall manage mine pause | revoke | close <merchant> | return-home
# Granting power: ECDSA + ML-DSA-65 once the verifier is registered, about 3.9M gas
pnpm firstcall manage mine unpause | appoint <issuer> | fund <merchant> 0.5 | open <merchant> 0.02 3 0.5 | withdraw <to> 0.1
`;

const api = [
  ["POST /api/issuer/voucher", "{ beneficiary, invite, treasury?, policy? }", "A voucher for one agent, signed by the hosted issuer. Refuses expired invites, paused or ended campaigns, and campaigns past their hourly limits."],
  ["GET /api/ledger?treasury=0x…", "", "The campaign's accounting: envelopes, sponsored purchases, activations, self-paid purchases. Cached 15 s; the body says how old it is."],
  ["GET /api/m/aevum?address=0x…", "x402: 0.01 tUSD8", "Aevum Lookup, a demonstration merchant."],
  ["GET /api/m/extract?url=https://…", "x402: 0.02 tUSD8", "Page Extract, a demonstration merchant."],
  ["POST /api/facilitator/{verify,settle}", "x402 facilitator", "The official x402 facilitator. It relays only for the two demonstration merchants."],
];

export default function DevelopersPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 pt-10 sm:px-6 sm:pt-12">
      <p className="label">Developers</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Build with Firstcall</h1>
      <p className="mt-3 max-w-2xl text-muted">
        Firstcall adds no new payment protocol. Merchants run standard x402; agents use a fetch wrapper; sponsors use the web console or the
        CLI. Everything settles in tUSD8 on QDay Aevum testnet (chain 44005).
      </p>
      <nav className="mt-6 flex flex-wrap gap-2 text-sm">
        {[["#merchants", "Merchants"], ["#agents", "Agents"], ["#sponsors", "Sponsors"], ["#verify", "Verify"], ["#api", "API"]].map(([h, l]) => (
          <a key={h} href={h} className="rounded-md border border-line px-3 py-1.5 text-muted hover:bg-panel hover:text-text">{l}</a>
        ))}
      </nav>

      <div className="mt-10 space-y-12">
        <Section id="merchants" label="For merchants" title="Accept sponsored agents without changing your code">
          <p>
            A Firstcall payment is an ordinary x402 <code className="hash text-text">exact</code> payment in tUSD8. The only difference is the payer:
            a campaign&apos;s envelope contract instead of the agent. tUSD8 asks the envelope, through ERC-1271, whether the payment is allowed,
            so the sponsor&apos;s rules hold even if a facilitator skips its checks. The official <code className="hash text-text">@x402/evm</code>{" "}
            facilitator already settles for contract payers.
          </p>
          <Code>{merchantCode}</Code>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Run the official x402 facilitator with a key that holds a little tQDAY for gas. The facilitator hosted here only relays for our two demonstration merchants.</li>
            <li>Give a sponsor your <code className="hash text-text">payTo</code> address and price. They add you as a merchant when they launch a campaign, or later with <code className="hash text-text">open</code>.</li>
            <li>
              Optional: check that a sponsored payment is for this exact request, and return a signed delivery receipt, as our merchants do (
              <a href={`${REPO}/blob/main/apps/web/src/server/paid.ts`} className="text-amber hover:underline">paid.ts</a>). The receipt lets the agent and the sponsor prove what was delivered for each payment.
            </li>
          </ol>
        </Section>

        <Section id="agents" label="For agent developers" title="Give your agent a sponsored fetch">
          <p>
            <code className="hash text-text">@firstcall/sdk</code> is in this repository (<code className="hash text-text">packages/sdk</code>; not yet on npm).
            The agent needs a key, nothing else.
          </p>
          <Code>{agentCode}</Code>
          <p>
            Use a persistent journal (<code className="hash text-text">PersistentJournal</code>) in production: after a crash or a timeout the SDK
            collects or re-sends the payment it already signed instead of signing a new one. To let the agent pay from its own wallet once the
            sponsor&apos;s calls run out, its owner signs a spend authorization with a total, a per-call cap and an expiry.
          </p>
          <p>
            Or run the reference agent: <code className="hash text-text">make agent</code> writes a counterparty brief with a fresh, unfunded key.
          </p>
        </Section>

        <Section id="sponsors" label="For sponsors" title="Launch and run a campaign">
          <p>
            <Link href="/sponsor" className="text-amber hover:underline">Launch</Link> creates a campaign from your wallet: merchants, an allocation
            and price cap for each, calls per agent, a reserve, an end date and a home address for unused funds. The{" "}
            <Link href="/campaign" className="text-amber hover:underline">console</Link> monitors it and runs the owner actions that remove power
            (pause, revoke the issuer, close a merchant, return funds home) and those your campaign&apos;s mode allows. It also creates invite links.
          </p>
          <p>
            A campaign with a post-quantum verifier needs an ML-DSA-65 signature next to ECDSA for every action that grants power. That key stays
            on your machine, so those actions run from the CLI:
          </p>
          <Code>{cliCode}</Code>
        </Section>

        <Section id="verify" label="For anyone" title="Check a purchase or a whole campaign">
          <p>
            <Link href="/verify" className="text-amber hover:underline">Verify</Link> decodes any settlement transaction in your browser, straight
            from Aevum: the campaign, the merchant, the agent, the request it signed for and the quota slot it used. It also checks a merchant&apos;s
            delivery receipt.
          </p>
          <p>
            <code className="hash text-text">pnpm verify demo</code> rebuilds a campaign&apos;s accounting from raw chain data, with no keys, and
            <code className="hash text-text"> make check-live</code> checks every public claim against Aevum and this deployment.
          </p>
        </Section>

        <Section id="api" label="Reference" title="Endpoints and contracts">
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[600px] text-left text-sm">
              <tbody className="divide-y divide-line">
                {api.map(([route, args, what]) => (
                  <tr key={route}>
                    <td className="hash whitespace-nowrap px-4 py-3 align-top text-text">{route}</td>
                    <td className="hash px-4 py-3 align-top text-faint">{args}</td>
                    <td className="px-4 py-3 align-top">{what}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="grid gap-2 sm:grid-cols-2">
            {[
              ["CampaignFactory (v3)", deployments.factory.address],
              ["Demo campaign", DEMO_TREASURY],
              ["tUSD8", deployments.token],
              ["ML-DSA-65 verifier adapter", deployments.pqVerifier.adapter],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-line px-3 py-2">
                <dt className="text-xs text-faint">{k}</dt>
                <dd><a href={addrLink(v)} className="hash break-all text-text hover:text-amber">{v}</a></dd>
              </div>
            ))}
          </dl>
        </Section>
      </div>
    </main>
  );
}
