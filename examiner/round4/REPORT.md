> Transcribed verbatim from the round 4 examiner's final report (the harness does not let examiner agents write report files). Its scripts, logs and screenshots are in this folder. Responses to its findings are in [examiner/README.md](../README.md).

# Round 4: an outside developer, from the website to a verified sponsored payment

Examiner: an AI agent (Claude) commissioned by the Firstcall builders, acting as an external developer with no inside knowledge. I used only the public site, the public GitHub README and example, and the npm packages. I did not read the repository's code, keys, `.env` files or invites. Date: 2026-12-10, 22:00–22:32 UTC.

## Verdict

**Pass, with two real difficulties.** Using only the public docs and `npm install @firstcall/sdk viem`, my own script took a brand-new key holding 0 tUSD8 and 0 tQDAY, got an access pass with the public invite code, and bought a paid call. The demo campaign's envelope paid the merchant 0.01 tUSD8. The agent still held 0 and 0 afterwards. The CLI, the site's /verify page and the Aevum explorer all agree on the payer, merchant and amount. The CLI and /verify also agree on the agent. The merchant's signed receipt verified, and a copy with a changed amount was rejected.

- **On a healthy chain**, a fresh agent took **14.2 s** from key to verified receipt, with the HTTP call itself taking 8.2 s. The whole path took about **7 minutes**: read the docs, install, write the script, pay, verify three ways.
- **My first attempt ran into an Aevum stall.** Between about 22:04 and 22:13 UTC the chain head stopped advancing, and the explorer showed the same thing. Two attempts returned HTTP 402 after 35.6 s and 53.1 s.
- **The SDK recovered correctly.** One of those submissions settled about two minutes later. Re-running the same request with the same agent and journal collected it: HTTP 200, `replay: "redelivered"`, no second charge.
- **The failure itself was nearly opaque.** The SDK returned a bare `402 {}` with no reason. The cause was only in a base64 response header.
- **The runnable example would have wasted sponsor money in this situation.** It makes a new agent on every run, so re-running it after a failure pays again and never collects the call that already settled.

Elapsed time from landing on the site to the first verified payment was 27 min 24 s. About 13 minutes of that was the Aevum stall, plus a pause in my own session. The clean run is the better measure of the product.

## Setup steps and timings (UTC)

| Time | Step | Result |
|---|---|---|
| 22:00:25 | Opened https://firstcall-two.vercel.app | The nav has "Docs → Developers". The home page does not show an install line or the invite code |
| 22:00:36 | Read /developers | **Within about 1 minute I knew what to install** (`npm install @firstcall/sdk viem`) **and which invite to use** (`firstcall-demo`, in the quickstart). A person reading normally would need about 2–3 minutes |
| 22:00:47 | Read the GitHub README and `examples/sponsored-payment` | Matches /developers, but the README still says the SDK is not on npm (D5) |
| 22:01:02 | `npm view` both packages | `@firstcall/sdk@0.1.0` and `@firstcall/cli@0.1.0`, published 21:45 UTC today; the SDK depends on `@x402/core` and `@x402/evm` ^2.33.0 |
| 22:01:15 | `npm init -y && npm install --prefer-online @firstcall/sdk viem` in an empty directory | 15 s; installed viem 2.58.11 and @x402/* 2.34.0 |
| 22:01:30 | Checked the type declarations and exports | `dist/*.d.ts` present for every module. The module exports 43 names, and every name the README uses is among them (createFirstcallFetch, MemoryJournal, PersistentJournal, aevum, AEVUM_RPC, TUSD8, tokenAbi, signSpendAuthorization, signDeliveryReceipt, verifyDeliveryReceipt, signVoucher, voucherSigner, requestHash, buildSponsoredPayment, nonceFor, readEnvelope, planPayment). Type check: `PaidResult` and `PaymentRecord` resolve, but the quickstart's `createPublicClient({ chain: aevum })` fails `tsc` against today's viem 2.58.11 and passes with viem 2.48.11 (D4) |
| 22:03:33 | `npx @firstcall/cli help` and `campaign 0x8Aa7…0DfB` | Clear output. The campaign command showed **3 free calls per agent per merchant**, 0.01 or 0.02 tUSD8 caps, 0.33 tUSD8 left at Aevum Lookup and 0.73 at Page Extract, ending 2026-12-17 |
| 22:01:30–22:04:40 | Wrote `agent.mjs` from the docs | Uses a persistent journal and a state file, logs SDK events, checks the receipt, and reads the settlement from the chain |
| 22:04:41 | **Attempt 1** (new agent `0xbAF4…BF42`) | 0 tUSD8 / 0 tQDAY before. Got a pass in 4.2 s. SDK plan `fresh`, index 0. **HTTP 402 after 35.6 s, body `{}`**, `payment: null`, no `stopped` reason |
| 22:05:49 | **Attempt 2** (retry once, same agent and journal) | SDK plan `resend`, so it re-sent the same signed payment. **HTTP 402 after 53.1 s**. The `payment-response` header held `invalid_exact_evm_transaction_failed: The request took too long to respond. URL: https://rpc-test.qday.info/ … eth_sendRawTransaction`; Server-Timing `settle;dur=47938` |
| 22:06–22:13 | Diagnosis | Aevum head stuck at block 5366432 (timestamp 22:04:07) and the explorer agreed. My transaction sat among roughly 50 pending ones. The nonce was still unused at 22:09 |
| (chain time 22:07:33) | The settlement landed | Tx `0x08c902c8…94ed` in block 5366433: the facilitator's EIP-1559 transaction at its nonce 45. The retry's legacy transaction used the same facilitator nonce and the same authorization, so at most one could ever succeed |
| 22:26:35 | **Attempt 3** (same request, same agent and journal) | SDK plan `collect`. **HTTP 200 in 6.4 s**, `replay: "redelivered"`, receipt valid, no new payment, balance still 0/0 |
| 22:27:03 | **Attempt 4: clean run**, new agent `0xE6B7…00d9` | 0/0 before. Pass in 4.0 s. Plan `fresh`. **HTTP 200 in 8.2 s**; Server-Timing verify 818, service 781, settle 4054 ms. Receipt valid; 0/0 after. Total 14.2 s |
| 22:27:31 | `npx @firstcall/cli verify` on both transactions | Both show sponsored purchase, envelope of the demo campaign, merchant, agent, free call #1, and four ✓ checks |
| 22:28–22:29 | /verify page (agent-browser session `r4-verify`) and receipt check | All ✓ for both transactions. The pasted receipt shows 4 ✓; a copy with `amount` changed to 20000 shows ✕ on the signature and on the amount |
| 22:29 | Explorer page and API (session `r4-explorer`) | Success, `transferWithAuthorization` on tUSD8, token transfer from the envelope to the merchant of 0.01 tUSD8, sent by the facilitator `0xddeF…1CCf` |
| 22:30 | `GET /api/ledger?treasury=0x8Aa7…` | Both transactions appear in the sponsor's ledger (36 sponsored purchases, 21 activated agents) |

## Transactions and receipts

| | Clean run | Run caught in the stall (collected later) |
|---|---|---|
| Settlement | [`0x78c40453bcc073939e6d973fb4e9fe3b788ede8612191e310b4fdccfdcd45e44`](https://explorer-test.qday.info/tx/0x78c40453bcc073939e6d973fb4e9fe3b788ede8612191e310b4fdccfdcd45e44) | [`0x08c902c840d2145f2d9655475832715f16bc8f3b19cc1fd6df7cdbb7b54b94ed`](https://explorer-test.qday.info/tx/0x08c902c840d2145f2d9655475832715f16bc8f3b19cc1fd6df7cdbb7b54b94ed) |
| Block, gas | 5366752, 126,235 | 5366433, 126,247 |
| Agent (new key, 0 before, 0 after) | `0xE6B7746ce5D2fed87E93fdCa27cD40C103d400d9` | `0xbAF4ed4feFd59A8E4ABe4c8d84bf356f217FBF42` |
| Payer (envelope) | `0x01B4DB4b5AfFa1Ce276FC49f690ef3864B7A516D`, campaign `0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB` | same |
| Merchant (Aevum Lookup) | `0x4Dd39418B3481248E888137026C3f85E028b931b` | same |
| Amount | 0.01 tUSD8 | 0.01 tUSD8 |
| Nonce, quota slot | `0x82a785f0…f174`, call #1 | `0x05ef9435…227c`, call #1 |
| Request hash | `0x00c0bd33…2ca1` | same URL, so the same hash |
| Receipt | paymentId `fc_177f48b5…5559`, responseHash `0x0dc2ae0e…305b`, deliveredAt 1796941640, signature `0x0a3be46b…ddf1c`, `verifyDeliveryReceipt` = true | paymentId `fc_ea4dffeb…a29d`, responseHash `0x696faaef…2e1e`, deliveredAt 1796941602, signature `0xfbee9018…7361b`, `verifyDeliveryReceipt` = true |

**Do the three verifiers agree?** Yes, on payer, merchant and amount. On the agent, the CLI and /verify agree. The explorer does not name the agent; it appears only inside the raw calldata, which is normal for an explorer.

Full logs: `logs/1-fresh-402.log`, `2-resend-402.log`, `3-collect-200.log`, `4-clean-200.log`, `5-invalid-invite-403.log`. Screenshots: `verify-page-tx2.png` and `explorer-tx2.png`. The header overlapping mid-page in the full-page capture is a side effect of capturing a sticky header, not a page bug.

## Spending and attempts, counted honestly

- **Sponsored payments made (money moved):** 2, so 0.02 tUSD8 of the demo budget.
- **Paid-fetch attempts that reached the payment step:** 4. One `fresh` failed (402). One `resend` of the same authorization failed (402). One `collect` recovered the first payment with no new charge. One `fresh` succeeded.
- **Failures:** 2. Both were the same signed authorization during the Aevum stall. Neither caused a double charge.
- **Access passes:** 2 used by my agents. 1 was issued to a throwaway address while I probed the rate limit and is unused (passes cost nothing).

## Refusals

- **Invalid invite code:** HTTP 403 `{"error":"invite code not recognised"}` in 1.2 s. Clean.
- **Two pass requests within a minute:** the second returned HTTP 429 `{"error":"One voucher per minute per agent and per visitor. Please wait a moment."}`. Clean, but there is no `Retry-After` header.
- **Malformed bodies:** HTTP 400 `{"error":"beneficiary must be an address"}`. Non-JSON input gets the same message.
- **Free-call quota:** not tested, to stay within the 4-attempt budget. Testing it needs 2 more paid calls on one agent. The quota of 3 per agent per merchant is visible from `cli campaign`.
- **Tampered receipt on /verify:** rejected (✕ on the signature and on the amount).

## CLI (`npx @firstcall/cli`)

The `help`, `campaign` and `verify` commands are understandable. They are grouped by who can run them (anyone, post-quantum key, owner), and they state that the owner key comes from the environment. The first `npx` run took 14 s while the package downloaded; later runs took 3–6 s.

Two small rough edges:
- `campaign` lists closed and open envelopes for the same merchant addresses one after another, with no merchant names.
- `campaign <non-campaign address>` prints a raw viem error: `The contract function "redemptionState" returned no data ("0x")`.

## Merchant section on /developers

**Accurate:**
- The snippet's imports exist in the published packages: `withX402` from `@x402/next` 2.34.0, `HTTPFacilitatorClient` and `x402ResourceServer` from `@x402/core/server`, and `ExactEvmScheme` from `@x402/evm/exact/server`.
- `withX402(handler, routeConfig, server)` matches the declared signature.
- I built the snippet's server setup locally against the hosted facilitator's `/supported` endpoint, without deploying anything (`merchant-snippet-check.mjs`). It produced valid `exact` requirements on `eip155:44005` in tUSD8 with `extra: {name: "tUSD8", version: "2"}`.
- The hosted facilitator (official package) settled a contract payer twice in front of me, which supports the claim that "the official facilitator already settles for contract payers".

**Missing:**
- **No working facilitator setup.** The page says "Run the official x402 facilitator with a key that holds a little tQDAY", but gives no package name (`@x402/evm/exact/facilitator`), no code, no Aevum chain or signer configuration, and no tQDAY faucet. The hosted facilitator serves only the two demo merchants. A real outside merchant cannot go live from this page alone (D1).
- `handler` is never defined in the snippet.
- The page doesn't say that the merchant's price must be at or below the campaign's per-call cap.

## Difficulties

| # | Severity | What | Suggested fix |
|---|---|---|---|
| D1 | **major** | A merchant can't go live from /developers: "run the official facilitator" has no package, code, Aevum config or faucet, and the hosted facilitator only relays for the demo merchants | Publish a short facilitator file for Aevum (`@x402/evm/exact/facilitator` with a viem chain for 44005 and a signer), link a tQDAY faucet, or let campaign merchants use the hosted facilitator |
| D2 | **major** | When settlement fails, `paidFetch` returns the merchant's `402 {}` with `payment: null` and no `stopped`, `rejected` or event. The reason (`invalid_exact_evm_transaction_failed … eth_sendRawTransaction` timeout) is only in the base64 `payment-response` header. The docs don't say what to do next | Decode `payment-response` and return it as `stopped` (or a new `settleFailed`), emit an `onEvent`, and document: "retry the same request with the same agent and journal; the SDK will collect or re-send" |
| D3 | **major** (for the example) | The quickstart and runnable example create a new key and a `MemoryJournal` each run and exit on non-200. Tonight the "failed" payment settled two minutes later. Re-running the example would have paid again from the sponsor's budget for a new agent and never collected the delivered call. I only recovered because my script kept the key and a `PersistentJournal` | Make the example persist its agent key and journal to a file (or print them on failure) and say "run again to collect". Keep `MemoryJournal` for in-process demos only |
| D4 | minor | TypeScript: `createPublicClient({ chain: aevum, … })` from the quickstart fails `tsc` (TS2322 on `prepareTransactionRequest`) with the viem that npm installs today (2.58.11). It passes with viem 2.48.11. JavaScript is unaffected | Give `aevum` an explicit `Chain` type so the build doesn't inline viem's internal types, and run CI against the latest viem |
| D5 | minor | The repo README contradicts npm: "Limits 5: The SDK is not on npm yet", the roadmap says "Publish @firstcall/sdk", and "For builders" points to `pnpm firstcall` instead of `npx @firstcall/cli`. The SDK README says the CLI is "in the repository" | Update both READMEs to the published packages |
| D6 | minor | The /developers quickstart doesn't check `res.ok` from the issuer (`const { voucher } = await res.json()`), so after a 429 the agent proceeds with `voucher: undefined`. It also uses viem's default 10 s RPC timeout. The npm README and example check the error and use 60 s | Align the /developers snippet with the example |
| D7 | minor | Neither /developers nor the SDK README states the demo campaign's free calls per agent (3 per merchant) or the prices; I found them via `cli campaign` | Add one line next to the invite code |
| D8 | note | 429 from the issuer has no `Retry-After` header | Add `Retry-After: 60` |
| D9 | note | The CLI shows merchant addresses without names, lists closed envelopes next to open ones, and prints a raw viem error for a non-campaign address | Label merchants and mark closed envelopes as history; add a friendly "not a Firstcall campaign" error |
| D10 | note (external) | Aevum's head stalled for about 9+ minutes (about 22:04–22:13 UTC); public RPC `eth_sendRawTransaction` timed out at about 48 s | Not Firstcall's fault, but a first-time user meets it as a failed payment. Say on the Developers page that a slow chain can make a call fail and that re-running the same request collects it |

## What this does and does not show about adoption

**It shows** that the public path works for a developer without inside knowledge, on the day:
- Packages on the public npm registry with type declarations and correct exports.
- A copy-ready quickstart, a public invite code, a hosted issuer and two live merchants.
- A paid call made by an agent that held nothing, settled in tUSD8 by a campaign envelope.
- Three independent ways to check it that agree.

It also shows that the SDK's no-double-pay journal works in a real failure: the payment landed after the merchant had reported failure, and the SDK collected it instead of paying again.

**It does not show adoption.**
- I am an AI agent commissioned by the Firstcall builders, not an independent company or a real customer. My two purchases are test traffic at the builders' own demonstration merchant, paid from the builders' own demo campaign.
- No outside merchant took part, and the merchant path still has a gap (D1).
- Nothing here measures demand, retention, or whether a sponsored agent later pays for itself.
- Testnet only, not audited.

## Files

- `agent.mjs`: my script, written from the docs. Modes: `new`, `again <address>`, `badinvite`. It keeps its key and journal in `./state.json` in the working directory, not in this folder.
- `merchant-snippet-check.mjs`: builds the /developers merchant snippet's payment requirements locally, with no deployment.
- `poll-nonce.mjs`: polls whether a payment nonce has been used on tUSD8.
- `logs/`: output of the five runs. Agent private keys are not included; I checked.
- `verify-page-tx2.png`, `explorer-tx2.png`: screenshots.
