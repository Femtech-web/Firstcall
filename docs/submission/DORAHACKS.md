# DoraHacks submission text

**Name:** Firstcall

**Tagline:** The first call is on us: customer acquisition for agent commerce on QDay.

**Tracks:** Native AI Assistants · Decentralized Payments · Other business payment tools

**Links**
- Live app: https://firstcall-two.vercel.app
- Try it as an agent: https://firstcall-two.vercel.app/try
- Docs: https://firstcall-two.vercel.app/docs
- Judges' own campaign (paste into the private notes for judges, not the public description): <the url in deployments/invites/judges.json, which is git-ignored>
- Repository: https://github.com/Femtech-web/firstcall
- npm: https://www.npmjs.com/package/@firstcall/sdk and https://www.npmjs.com/package/@firstcall/cli
- Demo video: https://youtu.be/Fh6e1A7ROK0
- Check every claim in one command: `node scripts/check-live.mjs` (Node 20+, nothing to install, no key)
- Proof against the judging criteria: docs/JUDGING.md

## Description

**The first call is on us.** A new restaurant with great food sponsors a few meals so people can taste it and come back as paying customers. Firstcall brings that idea to AI agents and the paid services they use. It is customer acquisition for the agent economy.

**The problem.** Picture an AI agent that researches businesses for its owner. It needs paid services, such as company data, a website summary or an on-chain record, and each charges per request. But its wallet is empty, and its owner isn't yet sure those services are worth paying for. Meanwhile the businesses selling them need customers. Services that agents pay per request (x402) have no sign-up and no account, so the usual free trial has nowhere to live. In the x402 project, one operator reports that of 3,248 wallets given free trial calls, 78% never came back and 3 paid (x402 #4254). That is one operator's figure, not an ecosystem statistic, but the problem is real and unsolved (see also #4548).

**How Firstcall works (a hypothetical example).** QDay sets aside $100 to help new agents discover services on its network. With Firstcall, QDay decides:
- which businesses can be paid;
- the most one purchase can cost;
- how many purchases each agent gets;
- the most each business can receive;
- when the campaign ends.

An eligible agent then buys services with nothing in its own wallet. The merchant receives the real payment in tUSD8 on Aevum, while Firstcall enforces QDay's rules. **The agent gets the service for free, the merchant still gets paid, and the sponsor covers the cost within rules it set in advance.**

**Why not give every agent $5?**
- Money handed out can be spent anywhere or sent away.
- With Firstcall, only the approved services can be bought, and payments go straight to them.
- Every sponsored purchase can be verified.
- Unused money comes back.
- Later purchases the agents paid for themselves are identified.

Firstcall distributes access to useful services, not money. Abuse isn't impossible: who gets a pass is the sponsor's choice, and a colluding business can collect at most its own budget.

**After the free purchases.** The agent stops; it can never silently spend its owner's money. If the owner signs a spending limit, it continues on its own funds. Firstcall tells those later self-paid purchases apart, so the sponsor can see whether its promotion led to further paid activity. That is evidence of follow-on spending, not proof of causation.

**Protection.** Taking power away is easy: one wallet confirmation pauses spending, stops approving agents or refunds everything unspent to a refund address fixed at launch. Giving power back is harder: restarting, approving agents again, adding money or withdrawing also need an ML-DSA-65 post-quantum signature, verified on Aevum, once a campaign switches that protection on. Payments themselves still use ordinary signatures; Firstcall is not quantum-resistant end to end.

**Business model (proposed).** Ecosystems, AI platforms, API marketplaces and service providers would fund campaigns. The contracts take no fee; a hosted service would charge a small share of what campaigns actually spend, or a subscription. There are no paying customers yet.

**Why QDay.** QDay builds payment rails for people and agents: Aevum settles payments today, and Trellis and Signet are announced. Rails don't bring customers on their own. Firstcall lets new agents try useful paid services on QDay before anyone funds their wallets, and lets QDay's ecosystem programmes pay real merchants for real service instead of airdrops, with every result on-chain.

**What's live.** Our two demonstration services, Aevum Lookup (0.01 tUSD8) and Page Extract (0.02 tUSD8), are bought by an agent that starts with 0 tUSD8 and 0 tQDAY. The agent writes a counterparty brief; the sponsor pays both merchants 0.03 tUSD8, with signed receipts. Anyone can run it in a browser and verify every payment.

## What we verified on Aevum testnet

Almost all of this activity came from our own test agents and our two demonstration merchants. The rest came from two independent examiner agents and one invited reviewer. It shows the mechanism works, not that there is demand.

- **Agents with zero balance bought real services** (an address lookup and a page extract) from the CLI, the hosted app, a browser, and through an owner-signed invite link.
- **The token itself refused:**
  - a wrong destination;
  - an over-cap amount;
  - a forged voucher;
  - an exhausted quota.

  Each was sent straight to tUSD8 and reverted.
- **ECDSA alone was not enough.** Unpause, appointIssuer and withdraw with ECDSA alone reverted; the same actions with ECDSA + ML-DSA-65 succeeded.
- **A stranger** returned an ended campaign's unused funds to its home address.
- **Retries were not charged again.** After a merchant cache reset, four paid requests were replayed and served under their original transactions.
- **The sponsor's whole lifecycle was run in the browser**, one wallet confirmation per step, every step on Aevum:
  - launch and invite;
  - an invited agent buying;
  - pause, with agents refused;
  - resume;
  - stop approving agents, with agents refused;
  - approve again;
  - add money, and give a merchant more;
  - stop paying a merchant;
  - end and refund.

  Post-quantum protection was added to a browser-launched campaign with the published CLI; the key never left the sponsor's machine.
- **It works outside our repository.** `@firstcall/sdk` from npm, in an empty project, took an agent holding nothing to a sponsored payment on production, and `npx @firstcall/cli verify` checked it.
- **Fast and reconcilable.** The home page went from 42 s cold to 0.16 s, and the campaign ledger from 28.6 s to 0.17 s. Every page says which Aevum block its numbers come from, and `pnpm verify --to-block` rebuilds them from raw chain data, matching exactly.
- **The public demo budget was cut on-chain** to 1.2 tUSD8: the envelopes were closed and reopened smaller with a hybrid signature. The rest is held behind ECDSA + ML-DSA-65.
- **`node scripts/check-live.mjs`: 13/13 claims hold, read live.** `make match-bytecode`: the deployed v3 contracts are byte-identical to the source.
- **Tests:**
  - 38 Foundry tests, 18 SDK tests and 3 web tests;
  - the ML-DSA-65 verifier agreed with `@noble/post-quantum` on all 57 vectors.
- **Six independent examinations**, each by a separate AI agent that never wrote Firstcall code (examiner/README.md):
  - Rounds 1 and 2, contracts and services: both PASS (strong), no critical or high findings. Round 1 made about 40 bypass attempts on a fork of the live contracts and matched our accounting to the unit; round 2 attacked the services (SSRF, malformed input, replay, restarts, compromised keys, Sybil vouchers) and traced the live ML-DSA-65 verification on a Shanghai node: 0 MCOPY executions.
  - Rounds 3 and 4, a first-time user and an outside developer on production: no blockers; every difficulty they hit is fixed.
  - Round 5 attacked the payment processor with fault injection and two servers on a fork of Aevum. Its worst case, a service delivered but never paid, is fixed, and re-running its own harness against the fix shows that payment refused before anything is sent while normal and concurrent payments still settle.
  - Round 6, a nontechnical reader: pass; the homepage and README were rewritten from its answers.
  - Every finding is listed with its status: fixed and retested, fixed and awaiting retest, or open.

## Limits we state up front

- A voucher or agent key is not a unique person. Sybil resistance is the sponsor's issuance policy, and the envelope balances are the ceiling.
- A colluding merchant can take at most its own envelope.
- Quotas are per merchant.
- Only the treasury is post-quantum protected.
- A self-paid purchase can be lost if the server stops right after sending it: the merchant is paid on-chain but the agent does not get the service automatically. Sponsored purchases always recover.
- There are no outside users or merchants yet.
- It is not audited, and runs on testnet only.
