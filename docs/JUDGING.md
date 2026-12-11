# Firstcall against the judging criteria

For each criterion in the QDay Aevum Builder Challenge #1 guide: what Firstcall offers, where the proof is, how to check it yourself, and what is still missing. Every check needs only a browser, or a clone with Node 20+.

**Fastest check of everything:** `node scripts/check-live.mjs` reads Aevum and the live site and prints one PASS line per public claim (13 today).

## Innovation (20): novel, non-trivial use of autonomous agents and agentic payments

| What | Proof | Check it |
|---|---|---|
| A **third party pays for a stranger's agent**, through standard x402, without per-agent setup and without a hot spending key. Sponsored access is an open question in x402 ([#4548](https://github.com/x402-foundation/x402/issues/4548)); trials are being rebuilt privately ([#4254](https://github.com/x402-foundation/x402/issues/4254)) | [README: What Firstcall does](../README.md#what-firstcall-does) | [Try it](https://firstcall-two.vercel.app/try): an agent with 0 tUSD8 and 0 tQDAY buys two services |
| **The rules run inside the token's signature check.** The campaign envelope is the ERC-1271 payer on tUSD8's EIP-3009 path. Merchants and facilitators need no changes, and skipping the facilitator doesn't skip the rules | [`MerchantEnvelope.isValidSignature`](../contracts/evm/src/MerchantEnvelope.sol); refusals sent straight to tUSD8 (EVIDENCE AC-4 to AC-7) | `check-live`: "every recorded authority transaction ended as claimed" |
| **Quotas without state.** A per-agent quota is a nonce range, `keccak(treasury, agent, index)`. tUSD8's own nonce registry stops reuse, which is necessary because ERC-1271 checks are `view` and can't record anything | [SPEC §4.2](SPEC.md) | [Verify](https://firstcall-two.vercel.app/verify) shows each purchase's quota slot |
| **Conversion is measured, not assumed.** The campaign tracks the purchases its agents later paid for themselves, apart from sponsored ones and never called organic | [Console](https://firstcall-two.vercel.app/campaign), `pnpm verify demo` | The "agents that went on to pay themselves" table |

## Technical execution (15): smart accounts, scoped sessions, budgets, expiry, retries, idempotency, async failures

| What | Proof | Check it |
|---|---|---|
| **Scoped spending.** Per merchant: an allocation, a price cap and calls per agent. Per voucher: an agent, an expiry and an issuer epoch. Per campaign: an end date and pause | 38 Foundry tests; [EVIDENCE](EVIDENCE.md) AC-4 to AC-12 | `make test` |
| **Idempotent retries.** The SDK journals each signed payment and, after a timeout or crash, collects or re-sends it instead of signing a new one. Merchants re-serve a paid request without a second charge, even after losing their cache | [`reconcile.ts`](../packages/sdk/src/reconcile.ts), 18 SDK tests; live re-run of 4 paid requests with balances unchanged ([rerun record](results/live/demo-rerun-agent-4.json)) | `make test`; EVIDENCE AC-13 |
| **Async failures handled.** Aevum's block time lags wall-clock time by about 8 minutes, so payment windows use wall-clock time. Settlement RPC timeouts, and payment ids that collided across merchants, were found live and fixed | [EVIDENCE: incidents](EVIDENCE.md#incidents-found-while-building-and-fixed) | — |
| **Shanghai-correct.** No MCOPY or TSTORE in Firstcall's bytecode. The ML-DSA-65 verifier's one MCOPY path is unreachable for the sponsor's key, which an examiner confirmed with an opcode trace (0 MCOPY executions) | [PQ.md](PQ.md), [examiner round 2](../examiner/round2/REPORT.md) | `make check-shanghai`; `check-live` scans the deployed code |
| **Deployed = reviewed.** The factory, envelope implementation, both v3 treasuries and the adapter are byte-identical to the source tree | [`match-bytecode.mjs`](../scripts/validation/match-bytecode.mjs) | `make match-bytecode` |
| **Accounting at a checkpoint.** The console's ledger is indexed incrementally and pinned to an Aevum block. A raw-chain rebuild at the same block gives identical numbers | [EVIDENCE: accounting at one block](EVIDENCE.md#accounting-at-one-block) | `pnpm verify demo --to-block <block shown on the console>` |
| **Resilient to the chain's bad moments.** When Aevum's RPC stalled, the payment processor took the nonce from the explorer and reused the last gas price, and still settled. The console reports a transaction that may still confirm instead of calling it failed | [EVIDENCE: incident](EVIDENCE.md#the-sponsors-whole-lifecycle-in-the-browser) | — |

## Utility (15): does it solve a real problem for real users?

| What | Proof | Check it |
|---|---|---|
| **For merchants:** a free trial for keyless x402 customers, paid at list price, with exposure capped by the envelope | [Developers: merchants](https://firstcall-two.vercel.app/developers#merchants) | An unpaid call returns a standard 402 (`check-live`) |
| **For sponsors:** the whole lifecycle in the browser, each step a real transaction on Aevum. Launch, invite agents, watch purchases, pause and resume, stop and restart agent approvals, add money, give a merchant more, stop paying a merchant, end and refund. Post-quantum protection is added with the published CLI, where the key stays on the sponsor's machine | [web-lifecycle.json](results/live/web-lifecycle.json), [web-pq-campaign.json](results/live/web-pq-campaign.json) | The judges' campaign was launched this way |
| **For developers, outside this repository:** `@firstcall/sdk` and `@firstcall/cli` are on npm. From an empty project, the SDK took an agent holding nothing to a sponsored payment on production | [sdk-fresh-project.json](results/live/sdk-fresh-project.json), [examples/sponsored-payment](../examples/sponsored-payment) | `npm install @firstcall/sdk viem`, then run the example |
| **For agents:** working paid tools on day one, then a clean handover to the owner's own budget, never silent spending | [conversion record](results/live/demo-conversion-agent-4-1.json) | EVIDENCE AC-14, AC-15 |
| **Compared with the alternatives:** sending tokens to agents, merchant free tiers, charge-then-rebate, and sponsor hot keys | [Home: comparison table](https://firstcall-two.vercel.app/#compare), [README](../README.md#the-problem) | — |

**Gap:** no outside merchant or user yet. Every purchase is from our agents, two examiners and one invited reviewer.

## Safety (15): least privilege, injection protection, receipts, revocation

| What | Proof | Check it |
|---|---|---|
| **Removing power is cheap; granting it is not.** ECDSA alone can pause, revoke, close and return funds home. Unpause, appoint, fund, open, withdraw, extend, set home and set verifier also need ML-DSA-65, verified on Aevum | [authority record](results/live/demo-authority.json): 13 transactions, 7 refused as designed | `check-live` |
| **A stolen key is bounded.** Owner ECDSA can only move money to the fixed home, which must differ from the owner. The issuer can only buy capped services from campaign merchants, and is revoked for 30k gas. The facilitator can only refuse. A merchant can take at most its envelope | [examiner round 2, area 7](../examiner/round2/REPORT.md) | — |
| **Receipts.** Merchants sign EIP-712 delivery receipts binding the request, response, amount, payer, agent and settlement transaction. The SDK rejects any response whose receipt doesn't match | [`receipt.ts`](../packages/sdk/src/receipt.ts) | Paste a receipt into [Verify](https://firstcall-two.vercel.app/verify) |
| **Injection and SSRF.** The page-extract merchant refuses private, mapped and NAT64 addresses, resolves and checks in the same lookup, re-checks every redirect, and caps size while streaming | [`extract.ts`](../apps/web/src/server/merchants/extract.ts), [tests](../apps/web/test/extract.test.ts) | `pnpm --filter @firstcall/web test` |
| **Sybil-bounded demo.** The public budget was cut to 1.2 tUSD8, with the rest behind the hybrid signature. The issuer reads the campaign's last-hour spend from Aevum. Judges have their own campaign | [demo-manage record](results/live/demo-manage.json) | `check-live`: "public exposure is bounded" |
| **Two independent examinations**, both PASS (strong), with every finding fixed and retested | [examiner/](../examiner/README.md) | — |

## User experience (15)

| What | Proof | Check it |
|---|---|---|
| **Task-first agent page.** The user asks for a counterparty brief and sees progress by task (access approved, record checked, document read, brief ready), each with its time and a link to verify the purchase. Who paid what is shown up front. The technical log is folded away | [Try it](https://firstcall-two.vercel.app/try) | Run it once |
| **A deliverable, not a log.** The brief has an assessment, sources, limitations and evidence, and exports to Markdown, or to JSON with the merchants' receipts | Same page | "Download evidence .json" |
| **Sponsor flow in the browser**, with wallet authorization and no server-held keys. The console shows unallocated budget and merchant balances separately, and data freshness | [Launch](https://firstcall-two.vercel.app/sponsor), [console](https://firstcall-two.vercel.app/campaign) | — |
| **Fast, and honest about freshness.** The home page went from 42 s cold to 0.16 s median, and the campaign ledger from 28.6 s to 0.17 s. Each page says which Aevum block its numbers come from and how old they are. A campaign being read for the first time shows "indexing" instead of hanging | [EVIDENCE: performance](EVIDENCE.md#performance) | Open the home page and a campaign |
| **Plain language for sponsors.** Budget, price limit, free calls, refund address, "who approves agents". The technical terms (ERC-1271, nonces, envelopes) live on the developers page | Launch page, campaign page | — |
| **History that scales.** Purchases are paged with a stable cursor, and can be searched by agent or transaction, filtered by merchant and sorted. The totals cover every purchase, not just the current page. A campaigns list can be filtered to "my campaigns" | [campaign page](https://firstcall-two.vercel.app/campaign) | Use "Show more" and search on the demo campaign |
| **Phones:** no horizontal scroll at 375 px on any page | — | — |

## Documentation (10)

- [README](../README.md): the problem, what it does, proof, how it works, limits.
- [SPEC](SPEC.md): requirements, threat model and revisions.
- [EVIDENCE](EVIDENCE.md): 22 acceptance criteria, each with tests and transactions.
- [PQ](PQ.md): the verifier's provenance, the MCOPY analysis and the scope of the PQ claim.
- [Developers page](https://firstcall-two.vercel.app/developers): the merchant route, the agent quickstart, the CLI and the API.
- [`@firstcall/sdk`](https://www.npmjs.com/package/@firstcall/sdk) and [`@firstcall/cli`](https://www.npmjs.com/package/@firstcall/cli) on npm, each with its own README, and a runnable example.
- [examiner/](../examiner/README.md): both reports, and each finding with its fix and retest.

## Demo (10): on-chain activity, agent execution, failure handling

| What | Proof |
|---|---|
| On-chain activity | The live ledger: sponsored purchases, activated agents, self-paid purchases. Every one is decoded and checked by `check-live` |
| Agent execution | A zero-balance agent in the browser, or `make agent` from a terminal |
| Failure handling | Shown on purpose: an exhausted quota makes the agent stop rather than spend its own funds; ECDSA-only hybrid actions revert; a forged voucher is refused by the token; a retry after a lost response is collected without paying twice |

## What we do not claim

- No traction. The activity is ours, plus two examiners and one invited reviewer.
- An agent key is not a person. Eligibility is the sponsor's policy.
- Quotas are per merchant.
- Only the treasury is post-quantum protected, so Firstcall is not quantum-resistant end to end.
- Testnet, not audited.
