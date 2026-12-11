# Final release report, 11 December 2026

Firstcall for QDay Aevum Builder Challenge #1. This report records what was checked for the final release, when, and what is still open. Every item says whether it was run today or rests on earlier evidence.

| Item | State |
|---|---|
| Commit deployed | `c6afdec` on https://firstcall-two.vercel.app |
| Packages | `@firstcall/sdk@0.1.1`, `@firstcall/cli@0.1.1` on npm |
| One-command claim check | `node scripts/check-live.mjs`: **13/13 claims hold**, run against the deployed commit at 07:10 UTC |

## 1. Round 5 regression: the two-server failure

Round 5's own harness, unmodified, was re-run by the builders against the fixed payment processor on an anvil fork of Aevum ([examiner/round5-retest/](../examiner/round5-retest/README.md)). This is a retest by the builders, not a second independent examination.

- **S2, the original failure** (one server replaces another's pending settlement, so a service is delivered but never paid): the first payment mines and is delivered; the second is **refused before broadcast** (402), and its re-send settles afterwards. Nothing is delivered unpaid.
- **Legitimate payments still succeed**: S0 (normal), S3 (same-price race), S4 (stale cache) and S5 (four at once) settle every payment, with the same results as before.
- **S8** (a ghost nonce in the explorer) no longer opens a nonce gap. **S1** (nonce lookup stalls) is refused before signing every time, so nothing is charged.
- **S10** (gas-price read stalled, four payments at once): all settle in under 1 s each; before the fix they took up to 32.6 s.
- **S9** (a stuck settlement outliving the agent's clock, then a double charge) can no longer be set up: the processor refuses before signing instead of opening the nonce gap S9 needs, so the harness waits for a timeout that never comes. Details in [the retest README](../examiner/round5-retest/README.md).

## 2. The two remaining medium findings

- **F4, wall-clock versus Aevum block-time expiry: fixed in SDK 0.1.1.** The SDK signs a fresh payment for a request only once Aevum's latest block is past the earlier payment's expiry; until then it re-sends the earlier one. Unit-tested (`resends, never signs fresh, while Aevum's clock lags behind the expiry`); 18/18 SDK tests pass. The SDK fix has no harness retest: S9 can no longer create the stuck settlement it depends on.
- **F2, self-paid redelivery: open, documented.** If the server stops right after sending an agent's own-funds payment, the payment settles on-chain but the agent gets an error, and a retry cannot fetch the result without the merchant's receipt. Supported recovery: none automatic; the payment is visible on-chain and with `npx @firstcall/cli verify`. Sponsored purchases always recover (retested: S6, S7, S7b). A fix needs request-bound self-paid nonces or a shared store; it was not attempted before the deadline. Stated in the README's limits, the docs' [Limits and FAQ](https://firstcall-two.vercel.app/docs/limits) and the submission.

## 3. Browser review (today, dev build, 1440 px)

- Homepage: same eight sections and order, roughly half the text, one lead and one visual per section; checked full-page.
- `/docs`: ten pages, sidebar, previous/next; checked.
- Launch page: optional campaign name; the × on added merchants removes them (the two demo merchants have none); RainbowKit's dialog opens from both Connect buttons. Two bugs found and fixed: rapid "add merchant" clicks were lost, and duplicate validation messages used duplicate React keys.
- **Not done:** a campaign launched and signed through RainbowKit with a real wallet, and a phone-width pass of the new homepage. The previous homepage passed both (examiner round 3).

## 4. Fresh install from npm (today)

An empty project, `npm install @firstcall/sdk@0.1.1 viem`, the docs quickstart, production: an agent holding **0 tUSD8 and 0 tQDAY** bought Aevum Lookup, paid by the demo campaign, and still held 0 and 0 afterwards. `npx @firstcall/cli@0.1.1 verify` confirmed four checks from the chain. Transaction [`0x110c…5b62`](https://explorer-test.qday.info/tx/0x110ca20c90f3a6184253263764f5994b9c2c8cd1fbb529f4b83f8b6e45f45b62); record: [sdk-0.1.1-fresh-project.json](results/live/sdk-0.1.1-fresh-project.json).

## 5. Production verification

| Check | Run | Result |
|---|---|---|
| One-command claim checker | Today, deployed commit | 13/13 |
| Sponsored purchase | Today, npm SDK 0.1.1 | 200, paid by the envelope, verified |
| Refusals (wrong destination, over cap, forged voucher, exhausted quota, ECDSA-only power grants) | 13 recorded transactions, re-read today by `check-live` | Every one ended as claimed |
| Ledger: every sponsored purchase is a real settlement with its nonce spent | Today, by `check-live` | Every one, read page by page |
| Sponsor lifecycle in the browser | 10 December | [web-lifecycle.json](results/live/web-lifecycle.json) |
| Authorized self-paid purchase | Earlier | [demo-conversion-agent1.json](results/live/demo-conversion-agent1.json) |
| Ledger rebuilt from raw chain data, exact match | Earlier, at block 5363199 | [EVIDENCE.md](EVIDENCE.md) |
| Verify page | Checked by examiner rounds 3 and 4; the same chain checks ran today through the CLI | — |

## 6. Performance (production)

Today at 06:52 UTC, five requests per target ([final-2026-12-11-06-52.json](results/perf/final-2026-12-11-06-52.json)):

| Target | Cold (first request) | Warm (median) |
|---|---|---|
| Pages: `/`, `/try`, `/sponsor`, `/campaign`, `/verify` | 0.25–0.96 s | 0.15–0.16 s |
| A campaign page | 1.07 s | 0.30 s |
| Ledger API, demo campaign | 8.13 s | 0.17 s |
| Campaign list API | 1.60 s | 0.16 s |
| A merchant's unpaid 402 | 0.38 s | 0.25 s |

- **Settlement latency** (today's fresh-install payment): 3.8 s to settle on Aevum, 5.8 s on the server in total (verify 0.76 s, the service 0.90 s), 8.4 s for the agent end to end including the voucher request.
- **External Aevum delays, not ours**: the 8.1 s cold ledger read waits on Aevum's explorer indexing the campaign; on 10 December Aevum's public RPC stalled `eth_getTransactionCount` and `eth_gasPrice` for 30–45 s while other calls answered in about 1 s. The processor now uses a fixed gas price and refuses before signing if the nonce read takes over 8 s.
- Before the performance work: homepage 42 s cold, ledger 28.6 s ([EVIDENCE.md](EVIDENCE.md)).

## 7. Examiner findings

Every finding from the six rounds is classified in [examiner/README.md](../examiner/README.md) as fixed and retested, fixed and awaiting retest, or open. Today's changes: round 5 F1/F3/F5 moved to fixed and retested (builders' re-run of the examiner's harness, stated as such); F4 is fixed and unit-tested (S9 cannot set up its precondition any more); F2 is open.

## 8. Consistency

- The deployed site serves the pushed commit's pages (`/docs` live) and passes `check-live`.
- npm: SDK and CLI 0.1.1 installed and run from the registry today.
- Contract addresses: `deployments/aevum.json` is the source; the README, [docs reference](https://firstcall-two.vercel.app/docs/reference) and `check-live` use the same addresses; `make match-bytecode` showed the deployed contracts byte-identical to the source (not re-run today; no contract changed).
- Diagrams: `docs/media/*.png`, drawn from `docs/diagrams/diagrams.html`; the same images are on the docs pages.
- Test counts: 38 Foundry, 18 SDK, 3 web, the same in the README, JUDGING and the submission.

## 9. Judges' campaign

- The invite exists only in `deployments/invites/judges.json`, which git ignores and the deploy excludes. It was never committed, and it is not in the bundle or the packages.
- Campaign `0x8623…9f50`: active, not paused, ends 16 December 20:46 UTC. The invite works until 15 December 20:49 UTC, which covers Demo Day (15 December 06:00 UTC).
- Funding: 0.50 tUSD8 unspent (Page Extract 0.25, Aevum Lookup 0.15, 0.10 held back), no purchases yet. That covers 12 full `/try` runs, each buying one of both services. The owner can add more from the campaign page.

## 10. Submission package

- [docs/submission/DORAHACKS.md](submission/DORAHACKS.md): links, description, verified results and limits.
- Demo film: problem first, the solution live, why QDay benefits, and that developers can install it today.
- Logo: `docs/media/logo.png` (1024 × 1024).
