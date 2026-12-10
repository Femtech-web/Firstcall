# DoraHacks submission text

**Name:** Firstcall

**Tagline:** The first call is on us: customer acquisition for agent commerce on QDay.

**Tracks:** Native AI Assistants · Decentralized Payments · Other business payment tools

**Links**
- Live app: https://firstcall-two.vercel.app (Try it: https://firstcall-two.vercel.app/try)
- Repository: https://github.com/Femtech-web/firstcall
- Demo video: <add link>
- For judges: JUDGE.md in the repository

## Description

x402 lets AI agents pay per call. It also removes sign-ups, and with them the free trial, the main way an API wins new customers. Operators are rebuilding trials privately (x402 #4254, #4548), and a new agent on QDay starts with no tUSD8 and no gas.

Firstcall lets a sponsor pay for a new agent's first purchases from standard x402 merchants on Aevum. The sponsor might be an ecosystem fund, an agent platform or a merchant.

**How it works:**
1. The sponsor creates a campaign with one envelope per merchant.
2. Its issuer gives an eligible agent a voucher, off-chain and at no cost.
3. When the agent meets HTTP 402, it signs a standard x402 `exact` payment whose payer is the campaign's envelope.
4. tUSD8 asks the envelope, through ERC-1271, whether the payment is valid. The envelope says yes only if the merchant, price cap, voucher, the agent's signature on that exact request, quota and expiry all match.
5. The official x402 facilitator settles, and the merchant changes nothing.

Every purchase can be rebuilt from Aevum: activated agents, sponsored spend, and later self-paid purchases by the same agents, made only after their owner authorized them. Payments are bound to requests and backed by merchant-signed delivery receipts. Retries never pay twice.

**Controls:**
- **Removing power is cheap.** Pause, revoke the issuer, or send unused funds to an independent home address, with the sponsor's ECDSA key alone.
- **Granting power or moving money needs more.** Unpausing, appointing an issuer, funding and withdrawing also need an ML-DSA-65 signature. It is verified on Aevum by eth-act's formally verified verifier, behind the same interface as QDay's planned precompile.

## What we verified on Aevum testnet

These are our own test agents and two demonstration merchants. They show that the mechanism works, not that there is demand.

- Agents with zero balance bought real services (an address lookup and a page extract) from the CLI, the hosted app and a browser.
- Wrong destination, over-cap amount, forged voucher and exhausted quota were each sent straight to tUSD8 and reverted.
- ECDSA-only unpause, appointIssuer and withdraw reverted; the same actions with ECDSA + ML-DSA-65 succeeded.
- A stranger returned an ended campaign's unused funds to its home address.
- Four paid requests replayed after a merchant cache reset were served under their original transactions, with no new charge.
- `pnpm verify demo` rebuilds the campaign ledger from chain data and matches the live page.
- Tests: 38 Foundry tests, including fuzzing, and 17 SDK tests. The ML-DSA-65 verifier agreed with expected results and with `@noble/post-quantum` on all 57 upstream vectors.
- An independent examiner (a separate agent with only the spec and the live addresses) found no critical or high issues in about 40 bypass attempts, matched our accounting to the unit, and reproduced the project from a fresh copy. Its one medium finding is fixed in factory v3 and proven live.

## Limits we state up front

- A voucher or agent key is not a unique person; Sybil resistance is the sponsor's issuance policy.
- A colluding merchant can take at most its own envelope.
- Quotas are per merchant.
- Only the treasury is post-quantum protected.
- Not audited; testnet only.

## Why it matters for QDay

- Signet's merchants get paying customers from day one.
- New agents transact with zero balance.
- Sponsors, including QDay's own ecosystem programmes, can fund incentives that pay real merchants for real service and measure what that produced.
