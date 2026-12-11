<div align="center">

<img src="docs/media/logo.svg" width="72" height="72" alt="Firstcall logo" />

# Firstcall

**The first call is on us.** Customer acquisition for agent commerce on QDay.

### A sponsor pays for a new AI agent's first purchases from standard x402 merchants on Aevum.
**The sponsor's rules are enforced by the token itself, merchants change nothing, and every purchase can be checked from the chain.**

[Demo video](https://youtu.be/Fh6e1A7ROK0) · [Live app](https://firstcall-two.vercel.app) · [Try it as an agent](https://firstcall-two.vercel.app/try) · [Launch a campaign](https://firstcall-two.vercel.app/sponsor) · [Campaigns](https://firstcall-two.vercel.app/campaign) · [Verify a purchase](https://firstcall-two.vercel.app/verify) · [Developers](https://firstcall-two.vercel.app/developers) · [SDK](https://www.npmjs.com/package/@firstcall/sdk) and [CLI](https://www.npmjs.com/package/@firstcall/cli) on npm

[![CI](https://github.com/Femtech-web/firstcall/actions/workflows/ci.yml/badge.svg)](https://github.com/Femtech-web/firstcall/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-f6b24e)](LICENSE)
[![npm](https://img.shields.io/npm/v/@firstcall/sdk?label=%40firstcall%2Fsdk&color=f6b24e)](https://www.npmjs.com/package/@firstcall/sdk)
[![npm](https://img.shields.io/npm/v/@firstcall/cli?label=%40firstcall%2Fcli&color=f6b24e)](https://www.npmjs.com/package/@firstcall/cli)
![Tests](https://img.shields.io/badge/tests-59%20passing-f6b24e)
![Live check](https://img.shields.io/badge/live%20check-13%2F13-5bd6a1)
![Examinations](https://img.shields.io/badge/independent%20examinations-6%20rounds-5bd6a1)
![Aevum](https://img.shields.io/badge/QDay%20Aevum-x402%20·%20tUSD8%20·%20ML--DSA--65-5bd6a1)

**QDay Aevum Builder Challenge #1** · Aevum testnet (chain 44005) · test tokens only · not audited

</div>

![Firstcall](docs/media/home-desktop.png)

## For judges

- **See it:** [run an agent in your browser](https://firstcall-two.vercel.app/try). It starts with 0 tUSD8 and 0 tQDAY, buys two paid services, and hands you a brief. Judges also get a private link to their own campaign in the submission, so a busy public demo can't use up their budget.
- **Check it:** follow any "verify this purchase" link, or paste a transaction into [Verify](https://firstcall-two.vercel.app/verify), or run `npx @firstcall/cli verify <tx>`.
- **Challenge every claim at once**, from a clone, with Node 20+, no key and nothing to install: `node scripts/check-live.mjs` prints one PASS line per public claim (13 today). The claims cover the contracts, the authority transactions, every sponsored purchase, the accounting and the merchants.
- **The proof matrix** against the seven judging criteria is in [docs/JUDGING.md](docs/JUDGING.md).
- **The final release report**, with what was re-checked on 11 December and what is still open, is in [docs/RELEASE.md](docs/RELEASE.md).

## 1. The first call is on us

Imagine opening a restaurant with great food that nobody has tried yet. You sponsor a few meals for new customers so they can taste it; if it's good, they come back and pay.

Firstcall brings that idea to AI agents and the paid digital services they use. A business, a platform or a blockchain ecosystem sponsors an agent's first purchases, and the service providers still receive real payments. It is **customer acquisition for the agent economy**.

## 2. What problem are we solving?

Picture an AI agent that researches businesses for its owner. To finish the job it has to buy things: financial information, the content of a website, a record of on-chain activity. Each service charges per request. But the agent has no money in its wallet, and its owner isn't yet convinced those services are worth paying for.

Meanwhile, the businesses selling those services need new customers. Ordinary software uses free trials, discounts and promotional credits for this. Services that agents pay per request, through the open [x402](https://github.com/x402-foundation/x402) standard, have no sign-up and no account. So the usual free trial has nowhere to live, and a new agent can't try anything until someone funds its wallet.

Builders are running into this:
- **One operator's trial ([x402 #4254](https://github.com/x402-foundation/x402/issues/4254)).** It offered free calls keyed to wallet signatures. Of 3,248 trial wallets, 78% never returned and 3 went on to pay. That is one operator's figure, not an ecosystem statistic. It shows that free calls handed to anonymous wallets are easy to farm and hard to measure.
- **An open design question ([x402 #4548](https://github.com/x402-foundation/x402/issues/4548)).** It discusses how a third party could sponsor access, and leaves eligibility, fraud and attribution open.

## 3. How does Firstcall work?

*A hypothetical example.* Imagine QDay sets aside $100 to encourage new AI agents to discover services on its network. Through Firstcall, QDay decides:
- which businesses are eligible to be paid;
- the most a single purchase can cost;
- how many purchases each agent can make;
- the most each business can receive;
- when the campaign ends.

An eligible agent then buys services with nothing in its own wallet. The merchant receives the actual payment, in tUSD8 (QDay's test dollar) on QDay's Aevum network, while Firstcall enforces QDay's rules. Afterwards QDay sees how the budget was spent, which agents took part, and which of them later bought with their own money.

> **The agent receives the service for free, the merchant still gets paid, and the sponsor covers the cost within rules it set in advance.**

![Who pays whom: the sponsor funds a Firstcall campaign with a budget and rules; the agent, holding no money, asks it to pay; the campaign checks the rules and pays the merchant the full price; the merchant delivers the service to the agent](docs/media/who-pays.png)

## 4. Why not simply give every agent $5?

| Giving agents money directly | Using Firstcall |
|---|---|
| Agents can spend it anywhere | Only approved services can be purchased |
| Agents can transfer the money away | Payments go directly to eligible merchants |
| Hard to tell what the promotional budget bought | Sponsored purchases can be independently verified |
| Unused money stays with the recipients | Unused campaign funds can be recovered |
| Little sight of what happens next | Later purchases the agents paid for themselves are identified |

**Firstcall doesn't simply distribute money. It distributes access to useful services.**

It doesn't make abuse impossible. A free pass or an agent key doesn't prove a unique person, so deciding who gets a pass stays the sponsor's responsibility. A merchant colluding with fake agents can collect at most its own budget. The exposure is bounded and set in advance; it is not zero.

## 5. What we've already built

Firstcall runs on QDay's Aevum testnet with two small paid services of ours:
- **Aevum Lookup**, 0.01 tUSD8: researches an Aevum address, including what it is, its balances and who it has paid.
- **Page Extract**, 0.02 tUSD8: reads a website and returns its useful content.

An agent starts with **0 tUSD8 and 0 tQDAY**: no money and no gas. It buys both services, receives their actual outputs, and writes a counterparty research brief.
- **Who pays:** the agent pays nothing. The two merchants receive 0.03 tUSD8 from the sponsor's campaign, each with a signed delivery receipt.
- **Where to check:** every payment is a transaction anyone can look up, for example [0x2bcc…1126](https://explorer-test.qday.info/tx/0x2bccccc15792a9740fb22cc3de41be616b2ab7584b9721072d1e7260bbde1126), made by the published SDK from an empty project.
- **What's live:** the [live app](https://firstcall-two.vercel.app) shows the latest purchases, read from Aevum.

**[Try it yourself in your browser →](https://firstcall-two.vercel.app/try)**

![An agent with no money vets a counterparty: access approved, on-chain record checked, document read, brief ready; you paid 0, the sponsor paid 0.03 tUSD8](docs/media/try-desktop.png)

## 6. What happens when the free purchases finish?

Once an agent has used its free purchases, it cannot keep spending the sponsor's money: it stops. It also cannot silently start spending its owner's money. Its owner must first sign a spending limit: a total, a cap per purchase, the allowed merchants and an expiry. After that the agent continues on its own funds, within those limits.

Firstcall tells those later, self-paid purchases apart from sponsored ones, so a sponsor can answer the question that matters: **did our promotional spending lead to further paid activity?**

What it counts is precise: a verified later payment, through x402, by the same agent, to one of the campaign's merchants. That is evidence of follow-on spending, not proof of causation; the agent might have paid anyway. Our live runs show the mechanism working. They do not show customer demand.

## 7. Where does post-quantum security come in?

A company committing a real promotional budget wants it protected from mistakes, from a stolen operational key, and from cryptographic threats still to come. Firstcall's rule is that taking power away is easy and giving it back is harder.

| Easy: the owner's wallet alone | Stronger: wallet **and** a post-quantum key |
|---|---|
| Pause all spending | Restart spending |
| Stop approving agents (every pass dies at once) | Approve agents again |
| Stop paying a merchant | Add money, or give a merchant more |
| End the campaign and refund everything unspent | Withdraw to an address, or change the refund address |

- **The refund address is fixed** when the campaign starts and must differ from the owner's wallet. A thief with the wallet key can only pause the campaign or send the money home.
- **Unused money stays recoverable** even if the stronger check ever stops working.
- **The stronger check is optional, per campaign.** A sponsor creates its key on its own machine (`npx @firstcall/cli pq-key`), commits the key's hash at launch, and switches protection on with one command. From then on those actions need an ECDSA signature *and* an **ML-DSA-65** signature (NIST's post-quantum standard, FIPS 204), both verified on Aevum by formally verified code.
- **The campaign page states the level:** standard, ready, or on.

The treasury's sensitive operations get post-quantum protection; individual payments still use classical signatures. **Firstcall is not quantum-resistant end to end.** Security is built into the product, but security is not the product itself. Details: [docs/PQ.md](docs/PQ.md), the [independent examinations](examiner/README.md), and the [recorded authority transactions](docs/EVIDENCE.md).

## 8. How would Firstcall make money?

Who would sponsor:
- **Blockchain ecosystems** funding the first purchases of new developers' agents.
- **AI platforms** letting their users' agents try paid tools on day one.
- **API marketplaces** helping new merchants find customers.
- **Service providers** paying for their own introductory offers.

**Proposed model.** The contracts take no fee, and unused money always returns to the sponsor. The hosted service (campaign management, analytics, invite distribution and integration support) would charge a small share of what campaigns actually spend, or a subscription.

*Hypothetical:* a 2% share of redeemed spend on a $10,000 campaign would earn $200, charged only on purchases that really happened.

**What exists today** is the product, running on testnet. There are no paying customers and no validated pricing yet.

## 9. Why this matters to QDay

QDay is building payment infrastructure for an economy in which people and AI agents buy services. Infrastructure alone doesn't bring customers. Firstcall removes an adoption barrier: new agents can experience useful paid services on QDay before anyone funds their wallets, and merchants on QDay get paid customers from day one.

| | What it does | Status |
|---|---|---|
| **Aevum** | Settles payments in tUSD8, with x402 | Live (testnet) |
| **Trellis** | Gives agents controlled financial authority | Announced by QDay |
| **Signet** | Connects agents with merchants and payment services | Announced by QDay |
| **Firstcall** | Helps sponsors and merchants acquire new customers | Live on Aevum testnet |

Firstcall is meant to outlast this competition, much as Landfall became an on-ramp for the QIE ecosystem. QDay's ecosystem programmes could fund campaigns that pay real merchants for real service and measure what that produced, instead of airdrops that leave the ecosystem.

## Proven on Aevum

Every row has its transactions in [docs/EVIDENCE.md](docs/EVIDENCE.md), mapped to 22 acceptance criteria.

| Claim | Result on Aevum |
|---|---|
| Agents with nothing can buy | Agents holding 0 tQDAY and 0 tUSD8 bought an address lookup and a page extract, from the CLI, the hosted app and the browser |
| The token enforces the rules | A wrong destination, an over-cap amount, a forged voucher and an exhausted quota were sent **straight to tUSD8**, skipping the facilitator, and were mined as **reverted** |
| Removing power is cheap; granting it is not | Pause and revoke cost about 30k gas with ECDSA alone. Unpause, appoint issuer and withdraw with ECDSA alone were **reverted**; with ECDSA + ML-DSA-65 verified on-chain they succeeded (about 3.83M gas each) |
| Funds never lock | After a campaign ended, a **stranger** sent its unused funds to the sponsor's independent home |
| Retries never pay twice | With the merchant's cache wiped, four paid requests were re-served under their original transactions; no balance moved |
| Own funds need permission | Without the owner's authorization the agent stopped. With it, it made one self-paid purchase, attributed to the same agent |
| Bounded public budget | The demo envelopes were closed and reopened smaller (0.80 + 0.40 tUSD8); 1.49 tUSD8 stays in the treasury and needs ECDSA + ML-DSA-65 to release |
| Reproducible accounting | The console's numbers are pinned to an Aevum block; `pnpm verify demo --to-block <that block>` rebuilds them from raw chain data with no keys, and they match exactly |
| The sponsor's whole lifecycle, in the browser | Launch, invite link, an invited agent buying, pause (agents refused), resume, stop approving agents (refused), approve again, add money, give a merchant more, stop paying a merchant, end and refund: one wallet confirmation each ([record](docs/results/live/web-lifecycle.json)) |
| Post-quantum protection for a web-launched campaign | The ML-DSA-65 key is made on the sponsor's machine with `npx @firstcall/cli pq-key`; only its hash goes into the launch page; `protect` registers the verifier after an on-chain proof of possession; protected actions are refused without the key and succeed with it ([record](docs/results/live/web-pq-campaign.json)) |
| Works outside this repository | `@firstcall/sdk` from npm, in an empty project, took an agent with 0 tUSD8 to a sponsored payment on production; `npx @firstcall/cli verify` checked it ([record](docs/results/live/sdk-fresh-project.json)) |

**Who ran these.** Almost every purchase was made by our own test agents, buying from our two demonstration merchants. The first independent examiner bought both services with a key it generated. An outside reviewer ran a fresh agent in a browser at our request: [lookup](https://explorer-test.qday.info/tx/0x1902a275d96f88dbe144bca95ee65a4c310cba7bf33a383c80b8afd0b61b34e0), [extract](https://explorer-test.qday.info/tx/0xaffcef501bac4e6776ed15e2d4c8f200e6b664e27a2e9d4f3959e59138e7b1d1). **None of this is organic demand**, and no merchant has been independently onboarded yet.

## How it works

The technical view, for engineers. In it, the agent's free pass is a *voucher*, the sponsor's budget for one merchant is a *campaign envelope*, and the *official facilitator* is the standard x402 payment processor.

![How Firstcall works: the sponsor's issuer gives an agent a voucher, the agent pays a standard x402 merchant with the campaign envelope as payer, the official facilitator settles, and tUSD8 asks the envelope through ERC-1271 before moving any money](docs/media/how-it-works.png)

The envelope approves a payment only if every rule holds ([`MerchantEnvelope.sol`](contracts/evm/src/MerchantEnvelope.sol)):

```solidity
function isValidSignature(bytes32 hash, bytes calldata signature) external view returns (bytes4) {
    if (closed) return INVALID;
    Redemption memory r = abi.decode(signature, (Redemption));
    (bool active, address issuer, uint64 issuerEpoch, uint64 end) = ICampaignState(treasury).redemptionState();
    if (!active) return INVALID;
    if (authorizationDigest(r) != hash) return INVALID;           // token, payer, this merchant, amount, window, nonce
    if (r.value == 0 || r.value > maxPerCall) return INVALID;     // price cap
    if (r.index >= usesPerAgent) return INVALID;                  // quota: nonce = keccak(treasury, agent, index)
    if (block.timestamp > r.voucherExpiry) return INVALID;
    if (r.validBefore > r.voucherExpiry || r.validBefore > end) return INVALID;
    // the voucher is from the current issuer, and the agent signed this exact request
    ...
    return MAGIC;
}
```

Because the check runs inside tUSD8's own signature verification, a facilitator that skips its checks, or anyone submitting straight to the token, is refused just the same.


![Firstcall system design: off-chain, the sponsor keeps its ECDSA and ML-DSA-65 keys and uses the console or CLI, the Firstcall service runs the issuer, facilitator and two demo merchants, the agent uses the SDK, and anyone can re-check; on-chain, the campaign treasury funds one envelope per merchant, verifies ML-DSA-65 for power-granting actions, returns unused funds only to the home address, and tUSD8 asks the envelope before paying a merchant](docs/media/system-design.png)

The diagrams are drawn from [`docs/diagrams/diagrams.html`](docs/diagrams/diagrams.html).

- **One envelope per merchant.** Each is a small clone holding that merchant's allocation. Its balance is the most that merchant can ever receive, so a colluding merchant can take at most its own envelope.
- **Quotas live in the token.** The payment nonce is `keccak(treasury, agent, index)` with `index < usesPerAgent`. tUSD8's own nonce registry stops reuse, so no per-agent state is needed.
- **Asymmetric authority.** Pausing, revoking the issuer, closing an envelope and returning funds home need only the owner's ECDSA key. Unpausing, appointing an issuer, funding, opening, extending and withdrawing also need an ML-DSA-65 signature, verified on Aevum by formally verified bytecode. A stolen ECDSA key can stop the campaign but can only move money to the fixed home.
- **No duplicate payments.** The SDK journals every signed payment. After a timeout or crash it collects or re-sends the same payment rather than signing a new one, and merchants re-serve a paid request without charging again.
- **Receipts that bind.** The merchant's EIP-712 delivery receipt binds the merchant, amount, payer, agent, request hash, response hash and settlement transaction. The official x402 receipt binds less ([x402 #3006](https://github.com/x402-foundation/x402/issues/3006)).

## What it uses on QDay

| QDay component | How Firstcall uses it |
|---|---|
| **tUSD8** | The settlement asset. Its EIP-3009 `transferWithAuthorization(…, bytes)` calls ERC-1271 on contract payers; that is where the sponsor's rules run |
| **x402 on Aevum** | Official `@x402/*` 2.33.0 packages for the merchants, the facilitator and the agent's client, unmodified |
| **Post-quantum** | ML-DSA-65 (FIPS 204) on the treasury's power-granting actions, verified on-chain by [eth-act/ml-dsa-fv](https://github.com/eth-act/ml-dsa-fv) bytecode (Lean-proved, unmodified), with proof of possession at registration. See [docs/PQ.md](docs/PQ.md) |
| **Aevum's EVM** | Shanghai-safe contracts (no MCOPY or TSTORE), checked opcode by opcode; payment windows use wall-clock time because Aevum's block time runs about 8 minutes behind |

## For builders

- **Merchants change nothing.** A standard x402 v2 route on `eip155:44005` in tUSD8 accepts sponsored agents as-is: the official facilitator already settles for contract payers. Optionally, check the request hash and sign delivery receipts, as our merchants do ([`paid.ts`](apps/web/src/server/paid.ts)).
- **Agents get a fetch.** `npm install @firstcall/sdk viem`. `createFirstcallFetch` from [`@firstcall/sdk`](https://www.npmjs.com/package/@firstcall/sdk) pays from the sponsor's campaign on HTTP 402, never twice for one request, and from the agent's own funds only under an owner-signed spend authorization.
- **Sponsors** launch and run campaigns in the [web console](https://firstcall-two.vercel.app/sponsor). Actions that need the post-quantum key run on the sponsor's own machine with the published CLI, with no clone needed: `npx @firstcall/cli manage <campaign> protect | fund | unpause | …`. Anyone can run `npx @firstcall/cli verify <tx>`.
- **A runnable example**, [`examples/sponsored-payment`](examples/sponsored-payment), installs the SDK from npm and makes one sponsored payment.

The [docs](https://firstcall-two.vercel.app/docs) cover sponsors, merchants, agents, the CLI, the security model, verification and every contract address; the [developers page](https://firstcall-two.vercel.app/developers) has the merchant route and the agent quickstart.

## Checked and attacked

- **Contracts: 38 Foundry tests.** They cover every redemption rule, the authority lifecycle, exposure with 120 agents, fuzzing, a broken verifier that must never lock funds, and the examiner's fixes.
- **SDK: 18 tests.** They cover retry plans after crashes and timeouts (including a signing decision that waits for Aevum's own clock), receipt mismatches, request binding and the own-funds rules.
- **Web: 3 tests.** They cover the SSRF guard on the page-extract merchant.
- **Two independent examiners**, separate agents that wrote their own tools ([examiner/](examiner/README.md)). Both rated it **PASS (strong)**, with no critical or high findings:
  - Round 1 made about 40 bypass attempts on a fork of the live contracts, including replays of the real ML-DSA-65 signatures, and rebuilt the accounting independently, matching to the unit.
  - Round 2 attacked the services: SSRF, malformed input, concurrent redemption, receipt replay, restarts, compromised keys and Sybil vouchers.
  - It also traced the live ML-DSA-65 verification on a Shanghai node: **0 MCOPY executions**.
- **Four more rounds** examined the product as people meet it: a first-time user, an outside developer, the payment processor under fault injection with two servers, and a nontechnical reader. Round 5's worst case (a service delivered but never paid) is fixed, and its own harness, re-run against the fix, shows it refused while normal payments still settle.
- Every finding is listed with its status (fixed and retested, fixed and awaiting retest, or open) in [examiner/README.md](examiner/README.md).
- **The deployed contracts are the reviewed code.** `make match-bytecode` compares the factory, envelope implementation, both v3 treasuries and the verifier adapter with this tree: byte-identical.
- **Bugs that live testing exposed, each fixed:**
  - payment ids collided across merchants;
  - the own-funds total was forgotten after a restart;
  - Aevum's clock lags wall-clock time.

  All are listed in [EVIDENCE.md](docs/EVIDENCE.md#incidents-found-while-building-and-fixed).
- **No secret in the repository.** Keys live in a git-ignored `.secrets/`. A gitleaks pre-commit hook and a CI scan of the full history enforce it.

## What you still trust

Firstcall bounds what each party can do. It does not remove every trust assumption:
- **Eligibility is the sponsor's policy.** A voucher or agent key does not prove a unique person; Sybil resistance comes from how vouchers are issued. The hosted issuer limits new agents per minute and per hour and stops admitting them once a campaign's on-chain spend in the last hour passes a cap. The envelope balances are the hard ceiling.
- **Merchants are bounded, not trusted.** A merchant colluding with fake agents can turn at most its own envelope into cash.
- **Post-quantum scope.** Only the treasury's power-granting actions are post-quantum protected. Payments, vouchers and tUSD8 itself use ECDSA. Firstcall is **not** quantum-resistant end to end.
- **The token's administrator** can pause or blacklist, as with any FiatToken.
- **Unaudited.** Testnet only.

## Run it from source

```bash
make install         # JS packages (Node 22, pnpm 10); Foundry for the contracts
make test            # 38 contract tests, then every TypeScript package: typecheck + tests
make check-shanghai  # no opcode Aevum lacks in Firstcall's bytecode
make match-bytecode  # the deployed contracts are byte-identical to this tree
make check-live      # every public claim, read live
make verify          # rebuild the demo campaign's accounting from raw chain data, no keys
make agent           # the counterparty-brief agent, with a fresh key that holds nothing
make hooks           # the pre-commit secret scan
```

| Suite | Tests |
|---|---:|
| Contracts: redemption rules, authority lifecycle, exposure, fuzz, examiner fixes | 38 |
| SDK: retries and reconciliation, receipts, vouchers, request binding, own-funds rules | 17 |
| Web: SSRF guard | 3 |

**Operating a campaign** needs funded keys in `.secrets/` (git-ignored; `pnpm firstcall keys <role…>` creates them and prints only addresses). `pnpm firstcall` lists the commands:

| Command | What it does |
|---|---|
| `create-campaign` | Create a campaign through the factory (`--budget --reserve --hours --pq`) |
| `manage` | Every owner action: `pause`, `revoke`, `close`, `return-home` (ECDSA) and `unpause`, `appoint`, `open`, `fund`, `limits`, `extend`, `withdraw` (ECDSA + ML-DSA-65) |
| `invite` | Sign an invite link with the owner's key |
| `status` | Wallet balances, a campaign's state and envelopes |
| `authority-live`, `conversion`, `rerun-check`, `fixcheck`, `g1-settle`, `pq-vectors` | The recorded live scenarios behind [EVIDENCE.md](docs/EVIDENCE.md) |

## Deployment

Aevum testnet (chain 44005). The factory, both treasuries and the adapter are source-verified on the [explorer](https://explorer-test.qday.info); the v3 envelope implementation shows the explorer's similar-contract match. `make match-bytecode` shows the v3 contracts and the adapter are this tree's code, byte for byte.

| Contract | Address |
|---|---|
| `CampaignFactory` (v3) | [`0xBd56F583383582c115bF7859fEaf4004C6eD7F1C`](https://explorer-test.qday.info/address/0xBd56F583383582c115bF7859fEaf4004C6eD7F1C) |
| `MerchantEnvelope` implementation (v3) | [`0xe6b712E9fF3e3c65826f409C9C6e3D1ee5CdBeE1`](https://explorer-test.qday.info/address/0xe6b712E9fF3e3c65826f409C9C6e3D1ee5CdBeE1) |
| `MlDsa65BytecodeVerifier` (adapter) | [`0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415`](https://explorer-test.qday.info/address/0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415) |
| ML-DSA-65 verifier (eth-act, unmodified) | [`0x481f077908e9f3a12b0d86272baf892194f06530`](https://explorer-test.qday.info/address/0x481f077908e9f3a12b0d86272baf892194f06530) |
| Demo campaign (hybrid, factory v2) | [`0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB`](https://explorer-test.qday.info/address/0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB) |
| Judges' campaign (factory v3) | [`0xB7233f3915A9aA759684acCC985939a6EF91aF66`](https://explorer-test.qday.info/address/0xB7233f3915A9aA759684acCC985939a6EF91aF66) |
| tUSD8 | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |

The demo campaign runs on factory v2 (source at commit `ab03221`), which lacks only the round-1 examiner fixes, all of them about closed envelopes. Every other record is in [`deployments/`](deployments/). The web app hosts the issuer, the official facilitator and two demonstration merchants, Page Extract and Aevum Lookup.

## Limits

1. **No outside users or merchants yet.** All purchases come from our test agents, two examiners and one invited reviewer, at our two demonstration merchants.
2. **Quotas are per merchant.** tUSD8 counts nonces per payer and each merchant has its own envelope; the cross-merchant ceiling is the sum.
3. **Reopening an envelope** (a hybrid action) gives agents a fresh quota at that merchant. We did this once on the demo campaign to cut its public budget.
4. **The retry cache is per server instance.** Re-delivery after a cache loss is backed by chain evidence or the merchant's own signed receipt.
5. **Aevum's public RPC sometimes stalls.** On 10 December two calls (`eth_getTransactionCount` and `eth_gasPrice`) timed out for 30–45 s while the rest answered in about a second. The payment processor now uses a fixed gas price, and if the nonce lookup doesn't answer within 8 s it refuses the payment before signing anything; the agent re-sends the same signed payment later and never pays twice.
6. **A self-paid purchase can be lost after it is sent** (examiner round 5, F2, open). If the server stops right after sending an agent's own-funds payment, the payment settles on-chain but the agent gets an error, and a retry cannot fetch the result without the merchant's receipt. Sponsored purchases always recover.

## Roadmap

| When | What |
|---|---|
| Next | An independent merchant on a campaign, and conversion measured per cohort: how many sponsored agents later pay for themselves |
| Next | Eligibility plug-ins for the issuer: agent registries (ERC-8004), proof of a funded owner, platform attestations |
| Then | QDay's native ML-DSA precompile in place of the bytecode verifier, through the treasury's verifier slot (`setVerifier`, with proof of possession) |
| Then | A merchant middleware package that signs delivery receipts, and hosted settlement for campaign merchants |
| Later | Campaigns that pay per verified self-paid purchase, settled from the same ledger |

## Hackathon

- **Challenge:** QDay Aevum Builder Challenge #1. Agentic payments on Aevum.
- **Built during the challenge:** every commit is from 2026-12-10 on. None of the author's earlier code is used.
- **AI-assisted:** written with Claude Code. The examiners were separate agents with no access to the implementation's keys. The design, the scope and every decision on what to deploy and spend were the author's.
- **Libraries:** Solidity 0.8.28 with Foundry, forge-std and OpenZeppelin; TypeScript with viem, the official `@x402/*` packages and `@noble/post-quantum`; Next.js 16 and Tailwind 4. The ML-DSA-65 verifier bytecode is eth-act/ml-dsa-fv (Apache-2.0). Third-party notices are in [NOTICE.md](NOTICE.md).

## Repository

| Path | What |
|---|---|
| `contracts/evm/` | `CampaignFactory`, `CampaignTreasury`, `MerchantEnvelope`, `verifiers/MlDsa65BytecodeVerifier`, and the Foundry tests |
| `packages/sdk/` | `@firstcall/sdk`: vouchers, sponsored payments, request binding, retry reconciliation, own-funds authorization, delivery receipts, `createFirstcallFetch` |
| `packages/agent/` | The counterparty-brief agent; runs in the browser and as a CLI |
| `packages/ledger/` | Accounting rebuilt from raw chain data: `pnpm verify` |
| `packages/cli/` | `@firstcall/cli` on npm: verify purchases, inspect campaigns, invite links, owner actions, post-quantum keys |
| `apps/web/` | Next.js: home, launch, campaign console, try, verify, developers; the issuer, the official facilitator and two merchants |
| `apps/cli/` | `pnpm firstcall`: the operators' CLI for this deployment (keys in `.secrets/`) and the recorded live scenarios |
| `examples/` | A sponsored payment with the published SDK |
| `scripts/` | `check-live.mjs`, `deploy/`, `keys/`, `validation/` (Shanghai opcodes, bytecode match) |
| `deployments/` | Addresses, campaign records and invites |
| `docs/` | [SPEC](docs/SPEC.md), [EVIDENCE](docs/EVIDENCE.md), [JUDGING](docs/JUDGING.md), [PQ](docs/PQ.md), `diagrams/` (the source of the diagrams), and `results/`: every recorded live run |
| `examiner/` | Two independent examinations, with their own tools and reports |

## License

[MIT](LICENSE).
