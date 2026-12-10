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
// app/api/report/route.ts: a standard x402 v2 paid route on Aevum, with the official facilitator in-process.
// npm install @x402/next @x402/core @x402/evm viem @firstcall/sdk
import { withX402 } from "@x402/next";
import { x402ResourceServer } from "@x402/core/server";
import { x402Facilitator } from "@x402/core/facilitator";
import { ExactEvmScheme as ServerScheme } from "@x402/evm/exact/server";
import { ExactEvmScheme as FacilitatorScheme } from "@x402/evm/exact/facilitator";
import { toFacilitatorEvmSigner } from "@x402/evm";
import { createWalletClient, http, publicActions } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { AEVUM_RPC, TUSD8, aevum } from "@firstcall/sdk";

// The facilitator submits each settlement and pays its gas: give its key a little tQDAY (QDay faucet).
const account = privateKeyToAccount(process.env.FACILITATOR_PRIVATE_KEY);
const wallet = createWalletClient({ account, chain: aevum, transport: http(AEVUM_RPC, { timeout: 60_000 }) }).extend(publicActions);
const facilitator = new x402Facilitator().register("eip155:44005", new FacilitatorScheme(toFacilitatorEvmSigner({ ...wallet, address: account.address })));

const server = new x402ResourceServer({
  verify: (payload, requirements) => facilitator.verify(payload, requirements),
  settle: (payload, requirements) => facilitator.settle(payload, requirements),
  getSupported: async () => facilitator.getSupported(),
}).register("eip155:44005", new ServerScheme());

const handler = async (req) => Response.json({ report: "…your service's result…" });

export const GET = withX402(handler, {
  accepts: {
    scheme: "exact",
    network: "eip155:44005",
    payTo: "0xYourMerchantAddress",
    price: { asset: TUSD8, amount: "10000", extra: { name: "tUSD8", version: "2" } }, // 0.01 tUSD8
  },
  description: "Your service",
}, server);
`;

const agentCode = `
import { createPublicClient, http } from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { AEVUM_RPC, PersistentJournal, aevum, createFirstcallFetch } from "@firstcall/sdk";

const publicClient = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { timeout: 60_000 }) });
const agent = privateKeyToAccount(generatePrivateKey()); // holds nothing: no tUSD8, no gas. Keep the key if you retry.

// 1. Ask the campaign's issuer for an access pass (an invite code, or the sponsor's signed invite link).
const res = await fetch("https://firstcall-two.vercel.app/api/issuer/voucher", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ beneficiary: agent.address, invite: "firstcall-demo" }),
});
const { voucher, error } = await res.json();
if (!res.ok) throw new Error(error); // e.g. one pass per minute per visitor

// 2. Use paidFetch like fetch. On HTTP 402 it pays from the sponsor's campaign, never twice for one request,
//    and never from the agent's own funds unless its owner signed a spending limit.
const journal = new PersistentJournal(savedAttempts, (all) => saveAttempts(all)); // a file, a database row, localStorage
const paidFetch = createFirstcallFetch({ publicClient, agent, voucher, journal });
const { response, payment, notSettled } = await paidFetch("https://firstcall-two.vercel.app/api/m/aevum?address=0x…");
if (notSettled) console.log("not completed yet:", notSettled, "- call again with the same agent and journal");
else console.log(await response.json(), payment?.transaction, payment?.receipt);
`;

const cliCode = `
npx @firstcall/cli campaign <treasury>                 # state, owner, refund address, merchants (no key)
npx @firstcall/cli verify <tx>                         # check any purchase from the chain (no key)

# As the owner. The key is read from the environment, never from the command line or a file we choose.
export FIRSTCALL_OWNER_KEY=0x…
npx @firstcall/cli invite <treasury> --days 7          # a signed invite link to share with agent developers
npx @firstcall/cli manage <treasury> pause | revoke | close <merchant> | return-home

# Post-quantum protection: create the key on your machine, paste its hash into the launch page, then switch it on.
npx @firstcall/cli pq-key --out owner.pq               # prints the public key hash; the seed stays in owner.pq
export FIRSTCALL_PQ_SEED_FILE=owner.pq
npx @firstcall/cli manage <treasury> protect
npx @firstcall/cli manage <treasury> unpause | appoint <issuer> | fund <merchant> 0.5 | withdraw <to> 0.1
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
            <li>
              Give the facilitator&apos;s key a little tQDAY for gas from the{" "}
              <a href="https://faucet.qday.info/en" className="text-amber hover:underline">QDay faucet</a>. The facilitator hosted on this site only relays for
              our two demonstration merchants, so run your own as above.
            </li>
            <li>Keep your price at or below the campaign&apos;s price limit for your service; a sponsored payment above it is refused by the token.</li>
            <li>Give a sponsor your <code className="hash text-text">payTo</code> address and price. They add you as a merchant when they launch a campaign, or later with <code className="hash text-text">open</code>.</li>
            <li>
              Optional: check that a sponsored payment is for this exact request, and return a signed delivery receipt, as our merchants do (
              <a href={`${REPO}/blob/main/apps/web/src/server/paid.ts`} className="text-amber hover:underline">paid.ts</a>). The receipt lets the agent and the sponsor prove what was delivered for each payment.
            </li>
          </ol>
        </Section>

        <Section id="agents" label="For agent developers" title="Give your agent a sponsored fetch">
          <p>
            Install <code className="hash text-text">npm install @firstcall/sdk viem</code>. The agent needs a key, nothing else. The public demo campaign&apos;s invite code is <code className="hash text-text">firstcall-demo</code>: each agent gets
            3 free calls at each of its two services (Aevum Lookup, 0.01 tUSD8; Page Extract, 0.02 tUSD8). A runnable copy of this
            is in <a href={`${REPO}/tree/main/examples/sponsored-payment`} className="text-amber hover:underline">examples/sponsored-payment</a>.
          </p>
          <Code>{agentCode}</Code>
          <p>
            Use a persistent journal (<code className="hash text-text">PersistentJournal</code>) in production: after a crash or a timeout the SDK
            collects or re-sends the payment it already signed instead of signing a new one. To let the agent pay from its own wallet once the
            sponsor&apos;s calls run out, its owner signs a spend authorization with a total, a per-call cap and an expiry.
          </p>
          <p>
            QDay&apos;s testnet is sometimes slow, and a payment can come back <code className="hash text-text">notSettled</code> even though it lands a minute
            later. Call again for the same request with the same agent and journal: the SDK collects it if it settled, or re-sends the same signed
            payment. It never signs a second one, which is why the journal should survive restarts.
          </p>
          <p>
            Or run the reference agent: <code className="hash text-text">make agent</code> writes a counterparty brief with a fresh, unfunded key.
          </p>
        </Section>

        <Section id="sponsors" label="For sponsors" title="Launch and run a campaign">
          <p>
            <Link href="/sponsor" className="text-amber hover:underline">Launch</Link> creates a campaign from your wallet. You choose the merchants,
            a budget, price limit and number of free calls for each, money held back, an end date and a refund address. The{" "}
            <Link href="/campaign" className="text-amber hover:underline">campaign page</Link> shows what it bought and runs every owner action your wallet can sign:
            invite links, adding money, giving a merchant more, pausing and resuming, stopping and restarting agent approvals, closing a merchant,
            and ending with a refund.
          </p>
          <p>
            For post-quantum protection, a second key (ML-DSA-65) must also sign every action that adds money or restores power. It is created and
            kept on your machine, so those actions run from the published CLI, <code className="hash text-text">@firstcall/cli</code>, which needs no
            clone of this repository:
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
