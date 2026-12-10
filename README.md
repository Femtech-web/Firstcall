# Firstcall

**The first call is on us.** Customer acquisition for agent commerce on QDay.

A sponsor pays for a new AI agent's first purchases from standard x402 merchants on Aevum. The sponsor's rules are enforced on-chain, merchants change nothing, and the sponsor can rebuild from chain data exactly what its money bought.

- **Live app:** <https://firstcall-two.vercel.app>. [Try it](https://firstcall-two.vercel.app/try): your browser creates an agent with zero balance and it buys two paid services. [Campaign ledger](https://firstcall-two.vercel.app/campaign).
- **For judges:** [JUDGE.md](JUDGE.md) is a three-minute path.
- **Evidence:** [docs/EVIDENCE.md](docs/EVIDENCE.md) maps every acceptance criterion to tests, contracts and transactions.
- **Specification:** [docs/SPEC.md](docs/SPEC.md). **Post-quantum:** [docs/PQ.md](docs/PQ.md). **Independent examination:** [examiner/REPORT.md](examiner/REPORT.md).

![Firstcall home](docs/media/home-desktop.png)

Built for the QDay Aevum Builder Challenge #1. Aevum testnet (chain 44005), tUSD8 test tokens only. Not audited.

## The problem

x402 removes sign-ups: an agent pays per call. That also removes the free trial, the main way an API acquires customers. Operators are rebuilding trials privately ([x402 #4254](https://github.com/x402-foundation/x402/issues/4254)):

- **Charge first, rebate later.** The buyer can't check the rebate is real.
- **Signature-keyed trials.** Sybil-prone; one operator reports 78% of trial wallets never returned and 3 of 3,248 ever paid.
- **Sponsor-pays with a hot signing key.** Eligibility and fraud controls are left to each implementation ([#4548](https://github.com/x402-foundation/x402/issues/4548)).

A new agent on QDay also starts with no tUSD8 and no gas, and a new merchant starts with no customers.

## What Firstcall does

1. **A sponsor creates a campaign.** It could be an ecosystem fund, an agent platform or a merchant's marketing budget. It chooses the merchants, a price cap per call, calls per agent per merchant, an end time, and a **home** address for unused funds that is independent of its operational key.
2. **The issuer signs a voucher** for an eligible agent, off-chain and at no cost. In this demo the eligibility rule is an invite code.
3. **The agent pays a standard x402 merchant.** The agent holds nothing. The SDK builds a normal `exact` payment whose payer is the campaign's **envelope** for that merchant. tUSD8 asks the envelope, through ERC-1271, whether the payment is valid. The envelope says yes only if every rule holds:
   - the destination is its merchant;
   - the amount is within the cap;
   - the voucher comes from the current issuer;
   - the agent signed this exact request;
   - the nonce is within the agent's quota;
   - the payment is within the voucher's expiry and the campaign's end.
4. **The merchant is paid** through the official facilitator and returns the result with a signed delivery receipt.
5. **The sponsor sees what it bought:** sponsored purchases, activated agents, and later **self-paid** purchases by those agents, rebuilt from Aevum by `pnpm verify`.
6. **When the sponsorship runs out**, the agent stops, unless its owner signed a spend authorization. Then it pays from its own wallet, within that authorization. There is no silent spending.

```
sponsor ──fund──▶ CampaignTreasury ──▶ MerchantEnvelope (one per merchant, ERC-1271 payer)
                         ▲                       │  tUSD8.transferWithAuthorization(from = envelope, …, bytes)
     ECDSA: pause, revoke, return home           ▼
     ECDSA + ML-DSA-65: unpause, appoint,     merchant ◀── official x402 facilitator ◀── merchant API (withX402)
       fund, withdraw, set home/verifier                                                     ▲
                                              agent (0 balance) ── voucher + signed request ─┘
```

## What this proves on Aevum

All of this was run live with our own wallets. It's evidence the mechanism works, **not** of demand.

- **Unfunded agents buy real services.** Agents holding 0 tQDAY and 0 tUSD8 bought an address lookup and a page extract, via the CLI, the hosted app and the browser. See [EVIDENCE.md](docs/EVIDENCE.md), AC-1.
- **The rules hold without the facilitator.** Wrong destination, over-cap amount, forged voucher and exhausted quota were each sent straight to tUSD8, skipping any facilitator, and **mined as reverted**.
- **Authority is asymmetric.** Pausing and revoking cost about 30k gas with ECDSA alone. Unpausing, appointing an issuer and withdrawing with ECDSA alone were **mined as reverted**; with ECDSA + ML-DSA-65 they succeeded (about 3.83M gas each).
- **Funds never lock.** After the end plus grace, a stranger returned a campaign's unused funds to its independent home address.
- **Retries never pay twice.** With the merchant's cache wiped, four paid requests were re-served under their original transactions, and no balance moved.
- **Own funds need permission.** Without the owner's authorization the agent stopped. With it, it made one self-paid purchase, attributed to the same agent.
- **The accounting is reproducible.** `pnpm verify demo` (raw chain data, no keys) and the campaign page report the same numbers.
- **An independent examiner tested it.** A separate agent, given only the spec, the addresses and the live service, wrote its own tools and verdict: **PASS (strong)**.
  - It made about 40 bypass attempts on a fork of the live contracts, including replays of the real ML-DSA-65 signatures, and none succeeded.
  - Its own accounting matched ours to the unit.
  - The verifier is byte-identical to upstream.
  - It reproduced everything from a fresh copy.
  - Its one medium finding is fixed in factory v3 and proven live.

  See [examiner/REPORT.md](examiner/REPORT.md) and [EVIDENCE.md](docs/EVIDENCE.md).

## Why sponsors would use it, and why QDay benefits

- **Merchants** get paid list price for trial calls, with no rebate treasury and no trial database. Their exposure is capped by their envelope.
- **Sponsors** keep no hot spending key. A stolen issuer key can only buy services from campaign merchants at capped prices. A stolen owner key can only pause, revoke or send funds to the independent home. Results are measured, including self-paid purchases afterwards.
- **QDay** gets real tUSD8 transactions to merchants, agents that start transacting with zero balance, and a tool to launch Signet's merchant ecosystem with measurable incentives instead of farmable airdrops.
- **Revenue model:**
  - The contracts take no fee.
  - The hosted console would charge on **redeemed** spend (not deposits), or a flat subscription per campaign.
  - Unused budget always returns to the sponsor.
  - Performance pricing per verified self-paid purchase is a later option.

## Compared with existing options

| Option | What it does well | What Firstcall adds |
|---|---|---|
| Cloud credits, free tiers, coupons | Mature, familiar | Works across independent merchants on a public rail; anyone can reproduce the results |
| Merchant signature trials | Free to run | The merchant is paid; a third party can fund it; quotas enforced by the token |
| Charge then rebate | Real settlement | The agent needs no funds; no rebate treasury |
| Sponsor hot wallet signing each request | Simple | No hot spending key; a stolen issuer key can't pay non-merchants |
| Smart-account spending policies (session keys, spend permissions; QDay's Trellis) | Strong owner-to-own-agent delegation | Strangers' agents with no per-agent setup; standard x402 merchants; quotas on the ERC-1271 path, where stateful policies can't update |
| Gas sponsorship (paymasters) | Removes gas | Pays the service price itself |

## Security model and limits

The full threat model is in [SPEC.md §7](docs/SPEC.md).

- **Eligibility is the sponsor's policy.** A voucher or agent key does not prove a unique person, and Sybil resistance comes from how vouchers are issued.
- **Merchant collusion.** A merchant colluding with fake agents can turn up to its own envelope into cash. Envelope size and tranches bound it.
- **Per-merchant quotas.** tUSD8 counts nonces per payer and each merchant has its own envelope, so an agent's quota is per merchant. The cross-merchant ceiling is the sum.
- **Post-quantum scope.** Only the treasury's sensitive actions are post-quantum protected. Payments, vouchers and tUSD8 itself use ECDSA. Firstcall is **not** quantum-resistant end to end. See [PQ.md](docs/PQ.md).
- **Platform trust.** tUSD8's admin can pause or blacklist, as with any FiatToken.
- **Demo merchants.** Our two merchants (Page Extract, Aevum Lookup) are demonstration services we operate. They are real services, but no merchant has been independently onboarded.
- **Retry layer.** The merchants' retry cache lives in memory per server instance. Redelivery after a cache loss is backed by chain evidence or the merchant's signed receipt.
- **Reopened envelopes.** Reopening a merchant's envelope (a hybrid action) gives agents a fresh quota at that merchant.

## Run it yourself

Requirements: Node 22, pnpm 10, Foundry.

```bash
make install                                     # JS packages + forge-std/OpenZeppelin
cd contracts && forge build && forge test        # 38 tests: redemption rules, authority, exposure, fuzz
cd .. && pnpm test                               # 17 SDK tests: retry plans, receipts, vouchers, own-funds rules
scripts/ops/check-shanghai.sh                    # no Cancun opcodes in Firstcall bytecode
pnpm verify demo                                 # rebuild the demo campaign's accounting from Aevum, no keys
```

To run the agent against the live deployment with a new key that holds nothing:

```bash
cd packages/agent
npx tsx src/cli.ts --base https://firstcall-two.vercel.app --invite firstcall-demo --fresh \
  --address 0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b --url https://www.x402.org/
```

`--out <path>` writes a run record; the path is relative to the repository root.

Operator scripts (they need funded keys in `.secrets/`) live in `packages/ops/src`:

| Script | What it does |
|---|---|
| `create-campaign.ts` | Create a campaign |
| `deploy-verifier.ts` | Deploy the ML-DSA-65 verifier |
| `authority-live.ts` | Live authority and enforcement scenario |
| `conversion.ts` | Sponsored → refused → authorized self-paid |
| `rerun-check.ts` | Retry check (AC-13) |
| `return-home.ts` | Return a campaign's funds home |
| `pq-vectors.ts` | Verifier gate V |

## Repository

| Path | Contents |
|---|---|
| `contracts/` | Foundry: `CampaignFactory`, `CampaignTreasury`, `MerchantEnvelope`, `verifiers/MlDsa65BytecodeVerifier`, tests. The source is v3; the live demo campaign runs on v2 (commit `ab03221`), which lacks only the examiner fixes |
| `packages/sdk` | Sponsored payments, vouchers, request binding, retry reconciliation, own-funds authorization, delivery receipts, `createFirstcallFetch` |
| `packages/agent` | Deterministic counterparty-brief agent (CLI; also runs in the browser) |
| `packages/ledger` | Accounting rebuilt from chain data; `pnpm verify` |
| `packages/ops` | Live operation scripts and recorded scenarios |
| `apps/web` | Next.js: console, Try it, ledger, official x402 facilitator, two merchant APIs, voucher issuer |
| `deployments/` | Addresses and campaign records |
| `docs/` | Spec, evidence, PQ notes, recorded results, media |
| `examiner/` | The independent examiner's own tools and report |

## Provenance

- Everything in this repository was built during the challenge window. None of the authors' earlier code (for example pq-verify) is used.
- Third-party components and their licenses are in [NOTICE.md](NOTICE.md). The main ones: x402 packages (Apache-2.0), viem (MIT), `@noble/post-quantum` (MIT), OpenZeppelin (MIT), and eth-act `ml-dsa-fv` (Apache-2.0, unmodified bytecode).
- Patterns follow the Aevum Starter Kit (MIT, PQA Labs).

MIT licensed. See [LICENSE](LICENSE).
