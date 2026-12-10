# DoraHacks submission text

**Name:** Firstcall

**Tagline:** The first call is on us: customer acquisition for agent commerce on QDay.

**Tracks:** Native AI Assistants · Decentralized Payments · Other business payment tools

**Links**
- Live app: https://firstcall-two.vercel.app
- Try it as an agent, on the judges' own campaign: https://firstcall-two.vercel.app/try?c=0xB7233f3915A9aA759684acCC985939a6EF91aF66&code=qday-judges&l=7200&e=1797422400&s=0x7d4c941bec2e7496e88f3e510dbbc2151fb3c3b271a44e490ee3621e609a868925d72e744e2908db5b338edb595c498903ff3e527e9929656c1bbe2b1ee3edea1b
- Repository: https://github.com/Femtech-web/firstcall
- Demo video: <add link>
- Check every claim in one command: `node scripts/check-live.mjs` (Node 20+, nothing to install, no key)
- Proof against the judging criteria: docs/JUDGING.md

## Description

x402 lets AI agents pay per call. It also removes sign-ups, and with them the free trial, the main way an API wins new customers. Operators are rebuilding trials privately (x402 #4254, #4548). One of them reports that 3 of 3,248 trial wallets ever paid. A new agent on QDay also starts with no tUSD8 and no gas.

Firstcall lets a sponsor pay for new agents' first purchases from standard x402 merchants on Aevum, and measure what that bought. The sponsor might be an ecosystem fund, an agent platform or a merchant.

**How it works:**
1. The sponsor launches a campaign in the browser with its own wallet. It chooses:
   - the merchants, each with an allocation;
   - a price cap per call;
   - the calls each agent gets;
   - a reserve and an end date;
   - a home address for unused funds.
2. It shares an invite link it signed. The hosted issuer turns that into a voucher for each new agent, off-chain and free.
3. When the agent meets HTTP 402, it signs a standard x402 `exact` payment whose payer is the campaign's envelope for that merchant.
4. tUSD8 asks the envelope, through ERC-1271, whether the payment is allowed. The envelope says yes only if all of these match:
   - the merchant;
   - the price cap;
   - the voucher;
   - the agent's signature over that exact request;
   - the quota;
   - the expiry.
5. The official x402 facilitator settles. The merchant changes nothing and returns a signed delivery receipt.
6. The console shows activated agents, sponsored spend, and later purchases the same agents paid for themselves, kept apart. The agents pay for themselves only after their owner authorizes it. Anyone can check a single purchase on the Verify page, or rebuild a whole campaign with `pnpm verify`.

**Controls:**
- **Removing power is cheap.** Pause, revoke the issuer, close a merchant, or send unused funds to the independent home address, with the sponsor's ECDSA key alone.
- **Granting power or moving money needs more.** Unpausing, appointing an issuer, funding, opening a merchant and withdrawing also need an ML-DSA-65 signature. It is verified on Aevum by eth-act's formally verified verifier, behind the same interface as QDay's planned precompile.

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
- **The public demo budget was cut on-chain** to 1.2 tUSD8: the envelopes were closed and reopened smaller with a hybrid signature. The rest is held behind ECDSA + ML-DSA-65.
- **`node scripts/check-live.mjs`: 13/13 claims hold, read live.** `make match-bytecode`: the deployed v3 contracts are byte-identical to the source.
- **Tests:**
  - 38 Foundry tests, 17 SDK tests and 3 web tests;
  - the ML-DSA-65 verifier agreed with `@noble/post-quantum` on all 57 vectors.
- **Two independent examinations, both PASS (strong), with no critical or high findings:**
  - Round 1 made about 40 bypass attempts on a fork of the live contracts, matched our accounting to the unit, and reproduced the project from a fresh copy.
  - Round 2 attacked the services (SSRF, malformed input, replay, restarts, compromised keys, Sybil vouchers). It traced the live ML-DSA-65 verification on a Shanghai node: 0 MCOPY executions.
  - Every finding is fixed and retested.

## Limits we state up front

- A voucher or agent key is not a unique person. Sybil resistance is the sponsor's issuance policy, and the envelope balances are the ceiling.
- A colluding merchant can take at most its own envelope.
- Quotas are per merchant.
- Only the treasury is post-quantum protected.
- There are no outside users or merchants yet.
- It is not audited, and runs on testnet only.

## Why it matters for QDay

- Merchants on Aevum get paying customers from day one, at list price, without changing their x402 code.
- New agents transact with zero balance.
- Sponsors, including QDay's own ecosystem programmes, can fund incentives that pay real merchants for real service, instead of airdrops, and measure what they produced.
