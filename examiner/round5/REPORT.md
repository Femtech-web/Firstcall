> Transcribed verbatim from the round 5 examiner's final report (the harness does not let examiner agents write report files). Its harness and per-scenario results are in this folder. Responses to its findings, and the retest, are in [examiner/README.md](../README.md).

# Round 5: facilitator nonce and gas-price fallback

Independent examiner. I did not write Firstcall. Scope: the change in `apps/web/src/server/facilitator.ts`, which serializes settlements per instance, counts nonces locally, falls back to the explorer for the nonce, and falls back to the last known gas price or 1.1 gwei. I read `paid.ts`, the SDK's `client.ts` and `reconcile.ts`, and the official `@x402/evm` 2.33.0 facilitator plus viem 2.48.11 `waitForTransactionReceipt`, which settle uses. I did not read `.secrets/`, any `.env` file or `deployments/invites/`. I sent no transactions on Aevum. The only live calls were read-only RPC and explorer queries.

## Verdict

**Conditional pass. Nothing critical, but four medium findings appear in the very conditions the change was written for.** In normal operation, and during an RPC stall on a single instance, the change is safe. Nothing is ever signed twice. A stale nonce makes the send fail before broadcast, and the agent's re-send of the same signed payment then settles exactly once. Settlements inside one instance never collide.

When two server instances share the key during a stall, I reproduced three outcomes against the real `facilitator.ts` and `paid.ts`, run unmodified on an anvil fork of Aevum:

1. **Delivered but never paid (S2).** A cold instance takes its nonce from the explorer, which misses the other instance's pending transaction. It also uses the 1.1 gwei fallback, which is exactly the 10 % bump a node needs to accept a replacement. Its transaction replaces the other instance's pending settlement. viem then hands the replacement's receipt to the replaced settlement. x402 accepts that receipt because it only checks Transfer(from, to, value), and every payment from one envelope to one merchant has the same from, to and value. So the merchant delivers and signs a delivery receipt that names a transaction that never mined, and that agent's authorization is never spent.
2. **Charged with no way to get the service (S6, S7).** The agent pays from its own funds. The settlement goes out, but its result is lost: either the RPC answers the send with an error, or the function is killed at maxDuration. The merchant answers 402 or 504. The transfer then mines. Every retry gets `invalid_exact_evm_nonce_already_used`, because a self-paid retry can only be recovered with a delivery receipt the agent never received. Sponsored payments do recover (cold-cache redelivery worked in every test).
3. **Charged twice for one request (S9, time-compressed).** The explorer fallback counts Aevum Blockscout's stale "pending" entries. Such ghost entries exist live today. Counting one gives a nonce one too high, so the settlement sits behind a nonce gap. The agent, judging expiry by its own wall clock, signs a fresh payment for the same request. Filling the gap then lets the old one execute too. The agent paid 2 × 0.02 tUSD8 and got the service once.

Each fix is small (see Findings). The core design held in every test: one authorization settles at most once, the SDK never signs a second payment while the first is still valid, and sponsored payments are always recoverable.

## How it was tested

- **Fork:** `anvil --fork-url https://rpc-test.qday.info --fork-block-number 5367100 --chain-id 44005 --hardfork shanghai`. Each run creates a real Firstcall campaign on the fork through factory v3 (`0xBd56…7F1C`) with fresh keys. The merchant envelope is an ERC-1271 payer. The live tUSD8 contract is used, with balances moved by impersonating a holder.
- **Instances:** each "server instance" is a separate Node process. It imports the real `apps/web/src/server/paid.ts` and `facilitator.ts` unmodified (`harness/instance.ts`) and serves the real `paidRoute("extract", …)` over HTTP. Agents are the real SDK `createFirstcallFetch`, with `MemoryJournal`, vouchers and spend authorizations.
- **Only substitution:** a module hook (`harness/hooks.mjs`, `harness/sdk-shim.mjs`) points `AEVUM_RPC` and `AEVUM_EXPLORER` at harness endpoints. These are the only two constants the product files take from `@firstcall/sdk`.
- **Fault-injecting RPC proxy per instance** (`harness/lib.ts`):
  - It can hang chosen methods (the product's own 8 s limits then apply), forward a send and then answer `-32602 Missing or invalid parameters`, or take the whole RPC down after a send.
  - It answers `eth_gasPrice` with 1 gwei, as Aevum does.
  - It strips `nonce` from `eth_estimateGas`. I checked read-only that Aevum's estimate ignores the nonce: it returned 21000 for nonces 0, 5, 47 and 64. anvil's estimate does not ignore it. Without this change, anvil blocks the replacement at estimate time, which Aevum would not do. My first runs had that artifact; they are kept in `results/superseded/`.
- **Fake Blockscout:** lists mined nonces only, with optional lag or a forced "ghost" nonce.
- **Restarts:** the Vercel maxDuration kill is emulated by answering 504 and killing the process. I used 8–14 s as a stand-in for 60 s. Confirmation is delayed with `anvil_setAutomine false` and `evm_mine`.
- **Run:** from `apps/web`:
  `node --import tsx --import ../../examiner/round5/harness/register.mjs ../../examiner/round5/harness/scenarios.ts [S0 S1 …]`
  Per-scenario JSON is in `results/`, instance logs in `results/logs/`, orchestrator output in `results/run-*.log`.

**Live read-only facts used:**
- Aevum runs `cdk-erigon/2.0-qday-v2.61.19-validium`. `eth_gasPrice` is 1 gwei and the base fee is 7 wei.
- The production facilitator `0xddeF…1CCf` (from `/api/facilitator/supported`) has sent 47 transactions. Nonce 41 is legacy at **1.1 gwei** (the fallback fired in production) and nonce 42 is legacy at 1.0 gwei 43 s later. Nonces 43–45 are type-2 transactions from another sender on the same key, so more than one process does share it.
- Aevum's Blockscout indexes pending transactions, and it keeps ghosts. Tx `0x57c6…c185` is listed as `pending` at nonce 33 for `0x333E…AC34`. The node does not know that transaction (`eth_getTransactionByHash` returns null), and the account's next nonce is 33. If that were the facilitator, `max(nonce)+1` would give 34.

## Scenario tables

### 1. Stale explorer data

| Case | How | Outcome | Risk |
|---|---|---|---|
| Explorer one transaction behind (mined tx not indexed); cold instance in an RPC stall (S1) | Tested | Sends at an already-used nonce. `nonce too low` comes back before broadcast and the merchant answers 402. The agent re-sends the same signed payment; it fails again while the explorer lags, then settles once when it catches up. 3 requests × 16 s, 1 charge, service delivered once (two runs withheld). | Low (availability only) |
| Explorer misses another instance's **pending** tx; cold instance uses the 1.1 gwei fallback (S2) | Tested | The replacement is accepted. The replaced instance reports **success** with its own, never-mined hash. Merchant +0.02 for 2 deliveries; agent A's authorization is unused. A retry of the same request is replayed from cache, still unpaid. | **Medium** (F1) |
| Same race at the same gas price, 1 gwei (S3) | Tested | `replacement transaction underpriced` before broadcast; that payment gets 402. A's settlement is unaffected. Safe. | Low |
| Explorer lists a ghost pending nonce (too high) (S8) | Tested; ghost seen live | A nonce gap opens. The settlement hangs until something fills nonce N. On anvil a fresh instance's `pending` lookup filled it within 1 s and both mined. On cdk-erigon the pool's `pending` nonce is the highest pooled nonce + 1, queued ones included (erigon source, not verified live), so a fresh lookup may skip the gap rather than fill it. | **Medium** (F3) |

### 2. Simultaneous payments

| Case | How | Outcome | Risk |
|---|---|---|---|
| 4 simultaneous payments in one instance, 2 sponsored and 2 own-funds (S5) | Tested | Serialized; nonces 7–10 in order, all mined, 4 charges, 4 deliveries. | None |
| Two instances; warm A's cached nonce goes stale after B settles (S4) | Tested | A sends a used nonce, gets `nonce too low` before broadcast and answers 402. It resets, and the agent's re-send settles once. | Low |
| Two instances racing for the same nonce while one is pending, with a 1.1 vs 1.0 gwei bump (S2) | Tested | Replacement and false success, as in section 1. | **Medium** (F1) |
| Exactly 10 % bump on Aevum | Reasoned (not testable without live sends) | anvil accepts any higher price. Erigon's txpool rejects a replacement only if the new price is below old × (100 + PriceBump) / 100, with PriceBump 10 by default. 1.1 gwei over 1.0 gwei meets that exactly, so it is accepted. | Medium (part of F1) |
| `/api/facilitator/settle` and the paid routes | Reasoned | They share one `serialized` queue only if they are bundled into the same function. On Vercel, treat them as separate instances. | Low |

### 3. Restart in the middle of a settlement

| Case | How | Outcome | Risk |
|---|---|---|---|
| Killed after broadcast; tx mines; sponsored agent retries on another instance (S7) | Tested | 504, then `collect`, then **redelivered** with a receipt naming the mined tx. 1 charge. | None |
| Same, own-funds agent (S7) | Tested | 504. The tx mined (agent −0.02). Every retry: 402 `invalid_exact_evm_nonce_already_used`. **Paid, never delivered, no recovery path.** | **Medium** (F2) |
| Killed while the tx is still pending; agent retries before it mines (S7b) | Tested | The retry gets 402 with no second broadcast: anvil's estimate sees the pending use. After mining, the next retry is redelivered. 1 charge. On Aevum the estimate ignores the pool, so the retry would broadcast a second tx for the same authorization; one of the two reverts. That wastes gas but cannot double-charge, because the EIP-3009 nonce guards it. | Low |
| Restarted instance comes up cold during a stall | Reasoned from S2 | It takes the explorer nonce at 1.1 gwei, so it can replace the dead instance's pending tx. If it re-settles the same authorization, nothing is lost. If it settles another payment, the dead one's authorization never executes, and the agent got a 504 and re-sends it. Harmful only when the replaced settlement's waiter is still alive, which is F1. | Low |

### 4. RPC outage

| Case | How | Outcome | Risk |
|---|---|---|---|
| `eth_getTransactionCount` and `eth_gasPrice` stalled, cold or reset instance (S1) | Tested | Each settlement spends 8 s (nonce) + up to 10 s (explorer) + 8 s (gas price). Observed 16 s per settle. | Low (availability) |
| `eth_gasPrice` stalled only, 4 simultaneous requests (S10) | Tested | The price is re-read on every send and waits 8 s each time, behind the queue: requests took 8.5, 16.5, 24.5 and 32.6 s. With the routes' `maxDuration = 60`, the 7th or 8th queued request is killed. With nonce lookups added, it happens sooner. Kills after broadcast lead to F2. | Low (feeds F2) |
| Whole RPC down after the send (S7) | Tested | The receipt can't be seen, the instance is killed at maxDuration, and the tx mines anyway. Same results as section 3. | Medium for own-funds (F2) |
| Whole RPC down before the send | Reasoned | Verify fails (getCode or eth_call), so the merchant answers 402 before the service runs. If the RPC drops between verify and settle, `eth_fillTransaction`, `eth_estimateGas` or the send time out before broadcast, giving a 402 with nothing lost. | None |

### 5. Settlement "times out" for the server but confirms later

| Case | How | Outcome | Risk |
|---|---|---|---|
| Node accepts the send but the RPC answers an error (S6) | Tested | x402 reports a definite failure (`transaction: ""`, `invalid_exact_evm_transaction_failed`), not `settlement_pending`. The merchant answers 402 and the transfer mines. Sponsored: `collect`, then redelivered, 1 charge. Own-funds: 402 forever, charged once, never delivered. | **Medium** (F2) |
| Confirmation wait exceeds 180 s | Reasoned | The x402 signer waits 180 s, returns `settlement_pending` and retries once from its in-memory pending store (another ≤180 s). On Vercel, `maxDuration = 60` kills the function long before, so in practice this case is the S7 kill. | as F2 |
| Can it be charged twice? | Tested (S7, S7b, S6) | Not for the same authorization: tUSD8's EIP-3009 nonce, and the SDK re-sends the same signed payment. Two different authorizations for one request do become possible after a nonce gap; see F4 (S9). | see F4 |
| Does the agent get its service? | Tested | Sponsored: yes, on retry. Own-funds: no. | F2 |

### 6. Other

| Item | How | Outcome | Risk |
|---|---|---|---|
| Duplicate charge after a gap (S9, time-compressed) | Tested | The agent was charged twice (−0.04) for one request and served once. | **Medium** (F4) |
| Gas fallback underpricing | Reasoned | Aevum accepts very low prices: the base fee is 7 wei and the facilitator's own history includes 20,000-wei transactions. Underpricing would at worst be rejected at send, giving a 402 with nothing lost. The real hazard is *over*-pricing relative to other instances (F1). | Low |
| `nextNonce` reset on any failed `writeContract` | Reasoned | This includes failures before broadcast, such as an estimate revert on an already-used authorization. Harmless in itself, but each reset forces a lookup, which during a stall goes to the explorer and its ghosts. | Low |
| Error classification | Tested (S6) | Every send error maps to a definite failure, including sends the node may have accepted. That is the root of F2. | part of F2 |
| x402 receipt check | Read and tested (S2) | `validateReceipt` checks Transfer(from, to, value) only. It checks neither the transaction hash nor `AuthorizationUsed(from, nonce)`. | part of F1 |

## Findings

### F1. Medium: a replacement by another instance is reported as this payment's success (delivered, never paid; false delivery receipt)

**Mechanism.** `waitForTransactionReceipt` in viem 2.48.11 follows replacements by default (`checkReplacement: true`). When the original hash disappears and the block contains a transaction with the same `from` and nonce, it resolves with **that** receipt. `waitAndReturnSettleResponse` in @x402/evm checks only `status` and a Transfer(from, to, value) log, then returns `success: true, transaction: <original hash>`.

On Firstcall, all sponsored payments for one merchant come from one envelope at one price, so a replacement that settles another agent's payment passes that check. The replacement happens when two instances share a nonce while one transaction is pending, and the second sends at ≥ 1.10 × the price. The 1.1 gwei fallback against Aevum's 1 gwei is exactly that bump. Production has already sent at both prices (nonces 41 and 42).

**Reproduced (S2):**
- A's tx `0x72c3…6cbc` never mined; `authorizationState(envelope, nonceA)` is false.
- B's tx `0x35b3…d575` mined at 1.1 gwei.
- Both agents got 200 with merchant-signed receipts. Merchant +0.02 and envelope −0.02 for two deliveries.

**Fix (any one closes it; the first two are a few lines each):**
- In `facilitator.ts`, give the signer a `waitForTransactionReceipt` that rejects replacements:
  `const r = await client.waitForTransactionReceipt(a); if (r.transactionHash !== a.hash) throw new Error("replaced"); return r;`
  x402 then returns pending or failed, and the agent re-sends the same signed payment.
- In `paid.ts`, before returning a settled response, require `authorizationState(auth.from, auth.nonce) === true` (one `eth_call`).
- Remove the price divergence: send every settlement at one constant legacy price. Aevum's base fee is 7 wei, so a constant 1 gwei is ample. A same-nonce collision then always fails with "replacement underpriced". This also removes the 8 s `eth_gasPrice` wait on every send.

### F2. Medium: own-funds payment taken but service never delivered, with no recovery path, when the settlement result is lost after broadcast

**Mechanism.**
- `writeContract` errors are all reported as definite failures. The node may have accepted the raw transaction: the background notes an intermittent `Missing or invalid parameters` on sends, and the transport times out at 30 s.
- On Vercel, the 180 s confirmation wait can never finish inside `maxDuration = 60`. The stall fallbacks add up to 26 s per settlement inside a serialized queue, which makes kills after broadcast likelier.
- Sponsored payments recover through the cold-cache redelivery in `paid.ts`.
- A self-paid retry is only honoured with the merchant's prior delivery receipt, which the agent never received. The verify-time simulation then rejects the spent authorization (`invalid_exact_evm_nonce_already_used`). The SDK keeps planning `collect`, so it never pays twice, but the agent never gets the service.

**Reproduced:** S6 (send accepted, error answered) and S7 (whole RPC down after send, instance killed). Own-funds agent −0.02 each time; every retry on both instances got 402.

**Fix:**
- In `facilitator.ts`, sign locally (`account.signTransaction`), compute the hash, then `sendRawTransaction`. On any error after signing, return the hash so the outcome is decided by the receipt (`settlement_pending`) rather than a definite failure.
- Lower the confirmation timeout (for example 40 s) so the function returns before maxDuration.
- Make self-paid retries recoverable without a receipt. Either persist `paymentId → requestHash` in a shared store before settling and redeliver when the authorization is spent to this merchant, or bind own-funds EIP-3009 nonces to the request (nonce = keccak256(requestHash, salt), with the salt sent in an extension) so a cold merchant can check the binding as it does for sponsored payments.

### F3. Medium: the explorer fallback can produce a too-high nonce (Blockscout ghost "pending" entries), and a gap is never detected

**Mechanism.**
- `lookupNonce` takes `max(nonce)+1` over `/addresses/{a}/transactions?filter=from`. That list includes `pending` entries.
- Live, Aevum's Blockscout shows pending ghosts the node has dropped: `0x57c6…c185` at nonce 33 for `0x333E…AC34`, whose next nonce is 33. A dropped facilitator transaction would therefore yield N+1.
- A send at a future nonce is *accepted* (queued), so `nextNonce` never resets. Every later settlement on that instance waits until maxDuration kills it, which is F2 exposure on each one.
- On anvil a fresh instance filled the gap from RPC `pending` (S8). On cdk-erigon, `pending` is the highest pooled nonce + 1 (erigon txpool `NonceFromAddress`, source reading, not verified live), so a fresh lookup may skip the gap.

**Fix:**
- Do not sign with a guessed nonce. If `eth_getTransactionCount(pending)` doesn't answer, fail before signing: a 402, and the agent re-sends the same signed payment.
- If a fallback is kept, ignore explorer items whose `block_number` is null, accepting that the result is then a lower bound (which is what S1 and S2 exercise). After a send, if no receipt arrives within a few blocks and `eth_getTransactionCount(latest)` is below the sent nonce, reset the counter.
- For more than one instance, allocate nonces from one shared atomic counter, or give each instance its own key.

### F4. Medium (low likelihood): two charges for one request when a stuck settlement outlives the agent's wall-clock expiry

**Mechanism.**
- `planPayment`, and the own-funds loop in `client.ts`, treat an unused attempt as dead once `validBefore <= now`, where `now` is the agent's wall clock.
- tUSD8 allows the transfer while `block.timestamp < validBefore`, and the SDK's own comment notes Aevum's block time has been seen minutes behind.
- A settlement stuck behind a gap (F3) can therefore execute after the agent has already signed and settled a fresh authorization for the same request. This applies to own funds, or to a second index of the sponsor's quota.

**Reproduced (S9, time-compressed):**
- The ghost-nonce gap was created and the instance killed; the agent saw 504.
- The agent retried with its clock advanced 310 s, standing in for waiting out the 300 s window on a chain that lags. It signed a fresh authorization, which a fresh instance settled at nonce N. That filled the gap, and the stuck settlement mined at N+1 in the same block.
- Both authorizations show as used. Agent −0.04, merchant +0.04, one delivery.
- In real time this needs the gap to last ~5 minutes (plausible at demo traffic, when nothing else fills it) and the chain clock to lag by more than the few seconds between the agent's check and the gap fill.

**Fix:** decide that an attempt is dead by chain time. Only sign fresh when the latest block's timestamp is ≥ `validBefore`, keeping wall clock for building new windows. Fixing F3 removes the usual way a settlement gets stuck.

### F5. Low: stall fallbacks can push settlements past maxDuration

**Mechanism.** The gas price is re-read with an 8 s limit on every send, and a nonce lookup adds 8 s plus the explorer's 10 s. Settlements are serialized.

**Evidence.** S10: 4 queued requests took 8.5, 16.5, 24.5 and 32.6 s. S1: 16 s per settle.

**Fix:** use a constant gas price (see F1) or a cached price with a TTL and background refresh. Bound queue wait time and answer 503 before signing instead of being killed after.

### F6. Low: an explorer lag turns every settlement during an RPC stall into a 402 until the explorer catches up (S1)

Safe, because nothing is broadcast, but each failure resets the counter, so the next settlement asks the lagging explorer again. Fixed by F3's "fail before signing".

### F7. Info

- `nextNonce` is reset even on failures before broadcast. Harmless.
- viem 2.48 sends `eth_fillTransaction` first on every send; Aevum answers "method does not exist", costing one extra round trip per settlement.
- x402's 180 s confirmation timeout plus one pending retry is longer than the 60 s function limit.

## What I could not test

- **Live transaction-pool behaviour on Aevum.** This covers the exactly-10 % replacement rule, `pending` nonce semantics with queued transactions, and whether a send answered with `-32602` was actually accepted. Testing them needs live sends, which were out of scope. I emulated each with anvil plus the proxy and stated each assumption. Aevum's estimate behaviour was checked live, read-only.
- **Vercel's exact behaviour at `maxDuration`.** I don't know whether the process is frozen or killed, or whether Fluid compute keeps other in-flight work alive. I emulated the worst case: answer 504 and kill the process.
- **Real chain-clock lag.** S9 compresses time by advancing the agent's clock, rather than waiting 5 minutes on a chain whose clock lags.
- **Blockscout's indexing delay for pending transactions on Aevum.** This sets how wide the S2 window really is. Aevum's explorer does index pending transactions, which narrows the window to that delay. It does not close it.
- **The production `next build` bundle.** I did not test whether the paid routes and `/api/facilitator/settle` share one module instance in that bundle.
