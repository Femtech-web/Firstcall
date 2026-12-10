# Firstcall: specification

Status: v1, 2026-12-10. This document is the requirement set the independent examiner tests against.

## 1. What Firstcall is

Firstcall is a customer acquisition layer for agent commerce on QDay. A sponsor (an ecosystem fund, an agent platform or a merchant's marketing budget) funds a campaign. A new agent with no tokens can buy real services from standard x402 merchants on Aevum. The sponsor's conditions are enforced on-chain, the merchant is paid in tUSD8 through the official x402 `exact` scheme, and the sponsor can reproduce the campaign's results from chain evidence and merchant receipts.

It is not a spending-limit wallet. Spending wallets (Trellis, smart-account session keys) let an owner delegate their own funds to their own agent. Firstcall lets a third party pay for agents it does not know in advance, without per-agent setup, and measures what that spending produced.

What Firstcall does not claim:
- Testnet runs are demonstrations by our own agents, not evidence of commercial demand.
- An agent key or a voucher is not proof of a unique person.
- Firstcall is not quantum-resistant end to end.

## 2. Roles

| Role | Holds | Can do |
|---|---|---|
| Sponsor owner | ECDSA key + ML-DSA-65 key | Create campaigns; everything in section 4.3 |
| Issuer | ECDSA key (hot) | Sign vouchers for eligible agents |
| Merchant | An address that receives tUSD8; an x402 server built from official packages | Sell a service; sign receipts |
| Facilitator | An ECDSA key with gas | Run the official `@x402/evm` facilitator unmodified |
| Agent | An ECDSA key; optionally an owner-authorized own-funds wallet | Redeem vouchers; pay with own funds only under an owner's spend authorization |
| Anyone | — | Run `verify`, rebuild the accounting, trigger end-of-campaign return of funds |

## 3. End-to-end workflow (the central proof)

1. The sponsor creates a campaign: budget, merchants, price cap per call, uses per agent per merchant, voucher lifetime, end time, home address for unused funds.
2. The sponsor funds one envelope per merchant from the campaign treasury.
3. The issuer gives an eligible agent a voucher (off-chain; no transaction).
4. The agent, holding 0 tQDAY and 0 tUSD8, calls a paid API and receives HTTP 402.
5. The Firstcall SDK builds a standard x402 `exact` payment whose payer is the merchant's envelope and signs it with the agent's key.
6. The merchant's x402 server sends it to the facilitator. The facilitator verifies it, then tUSD8 calls the envelope's `isValidSignature` and moves the tUSD8 to the merchant.
7. The merchant returns the result with a signed receipt.
8. When the sponsored quota runs out, the agent may pay with its own wallet only if its owner signed a spend authorization covering that merchant, amount and total.
9. Anyone can rebuild the campaign's accounting from chain data and receipts.

## 4. On-chain design

### 4.1 Contracts

- `CampaignFactory`: deploys a `CampaignTreasury` and its `MerchantEnvelope` clones (EIP-1167) and emits the events indexers use.
- `CampaignTreasury`: holds undistributed budget and the campaign's authority state.
- `MerchantEnvelope`: one per (campaign, merchant). Holds that merchant's allocation and is the x402 payer through ERC-1271.
- `IPQVerifier` slot: `verify(pk, message, signature) → bool` for ML-DSA-65, with the same input shape as QDay's planned precompile.

Compiler target: `evm_version = "shanghai"`, checked by a Shanghai opcode scan on every build.

### 4.2 What a sponsored payment binds

The envelope recomputes tUSD8's own EIP-712 `TransferWithAuthorization` digest and refuses unless it equals the hash tUSD8 is checking. That binds:

| Element | How |
|---|---|
| Token | tUSD8's `DOMAIN_SEPARATOR` inside the recomputed digest |
| Payer | `from = address(this)` (the envelope) |
| Destination | `to == merchant` of this envelope |
| Amount | `value <= maxPerCall` |
| Campaign | Voucher typed data includes the treasury address; the envelope reads it from the treasury |
| Beneficiary | `nonce = keccak256(treasury, beneficiary, index)`, plus the beneficiary's signature |
| Request | The beneficiary signs `keccak256(digest, requestHash)`; `requestHash` covers method, resource URL and request body |
| Quota | `index < usesPerAgent`; tUSD8 refuses a reused nonce |
| Expiry | `validBefore <= min(voucher.expiry, campaign.end)` and `block.timestamp < campaign.end` |
| Issuer | Voucher signed by the current issuer for the current issuer epoch; issuer not revoked |
| State | Campaign not paused; envelope not closed |

The full redemption (voucher, signatures, beneficiary, request hash) is ABI-encoded into the `bytes signature` argument, so every settlement transaction carries its own evidence in calldata.

### 4.3 Authority lifecycle

Rule: removing power is cheap; granting power or moving money elsewhere needs the strongest authorization.

| Action | Effect | Authorization |
|---|---|---|
| `pause` | All redemptions refused | ECDSA owner |
| `revokeIssuer` | Issuer cleared; every outstanding voucher dead | ECDSA owner |
| `closeEnvelope` | Envelope stops paying; funds return to the treasury | ECDSA owner |
| `returnHome` | All treasury funds go to the home address fixed at creation | ECDSA owner at any time; anyone after `end + grace` |
| `unpause` | Redemptions resume | Hybrid (ECDSA + ML-DSA-65) |
| `appointIssuer` | New issuer, new epoch | Hybrid |
| `fundEnvelope` / `openEnvelope` | Treasury money to an envelope; new merchant | Hybrid |
| `setLimits` / `extend` | Raise caps, uses, or end time | Hybrid |
| `withdraw(to)` | Move treasury funds anywhere else | Hybrid |
| `setHome`, `setVerifier`, `rotateOwnerKeys` | Change the authority itself | Hybrid; a new PQ key needs an on-chain proof of possession |

Founder lessons this applies:
- Revoking authority never strands money. `returnHome` needs no PQ signature, no issuer and no operator.
- Recovery does not add a trusted party. Unused funds can only go to the home address fixed at creation, which must differ from the operational key. (The contract enforces home ≠ owner; it cannot know that home really belongs to the funder.)
- The degraded state is cheap: pausing, revoking and returning home are ordinary ECDSA calls.
- Hybrid actions carry a per-action nonce and deadline, and are signed over the treasury address and chain ID.

If the PQ verifier fails for any reason, funds are never locked: `returnHome` still works.

## 5. Off-chain components

| Component | Contents | Constraint |
|---|---|---|
| Facilitator | `@x402/evm` `ExactEvmScheme` + `@x402/core` facilitator for `eip155:44005` | Official packages, unmodified |
| Merchant A, "Page Extract" | URL → clean Markdown, title, outline, word count | Real work; official x402 server middleware + `payment-identifier` + `offer-receipt` |
| Merchant B, "Aevum Lookup" | Address → Aevum profile from the public explorer (code or EOA, first seen, tx count, tUSD8 balance, recent counterparties) | Same |
| SDK (`@firstcall/sdk`) | Sponsored payment builder; reconciliation; authorized own-funds fallback | No silent spending |
| Issuer service | Signs vouchers under the sponsor's eligibility rule (invite code in v1) | Published issuer key in the demo challenge |
| Agent | Deterministic agent that writes a counterparty brief: buys a page extract and an address lookup, then writes the brief | Real task; handles 402, retries, quotas, budgets |
| Console | Sponsor: create, fund, issue, pause, revoke, return home, hybrid actions. Agent page. Campaign ledger. | Judge-accessible |
| Ledger / `verify` | Rebuilds accounting from chain logs, calldata and receipts | Runs with no keys |

### 5.1 Retry and duplicate-payment rule

Before signing a fresh authorization for a request, the SDK must:
1. Use a payment identifier derived from the on-chain nonce (`fc_<nonce>`), so the merchant deduplicates retries.
2. Check `tUSD8.authorizationState(envelope, nonce)`. If that nonce is used, the payment settled: re-request with the same payment identifier to collect the cached result and receipt. Do not advance the index.
3. Advance to `index + 1` only if the previous nonce is unused and its `validBefore` has passed. That is the only point at which no copy of it can still settle.

Merchants return the cached response for a known payment identifier, and never execute twice.

### 5.2 Own-funds fallback rule

The SDK pays from the agent's own wallet only under an owner-signed EIP-712 `SpendAuthorization`:
- agent
- merchants
- max per purchase
- total budget
- expiry

The SDK refuses if any limit would be exceeded. With no authorization it stops and reports "sponsored quota exhausted". The own-funds wallet holds only the authorized budget, so its balance is a hard on-chain ceiling. On-chain owner policies are Trellis's job; Firstcall does not duplicate them.

## 6. Accounting taxonomy

| Category | Definition | Evidence |
|---|---|---|
| Sponsored activation | A beneficiary's first sponsored settlement in a campaign | tUSD8 transfer from an envelope; decoded calldata (beneficiary, request hash); merchant receipt |
| Sponsored spend | Sum of envelope → merchant transfers | tUSD8 `Transfer` logs |
| Verified self-paid purchase | After activation, an x402 payment from the beneficiary's own-funds wallet to a campaign merchant | The tx; a merchant receipt naming the tx and resource; the owner's spend authorization linking the wallet to the beneficiary |
| Unverified transfer | Any other transfer between the same parties | Shown, never counted |
| Organic conversion | Not claimed by Firstcall | Needs independent funding provenance and a non-colluding merchant. Out of scope. |
| Unused budget | Treasury + envelope balances; amount returned home | Balances and `returnHome` logs |

Every metric the console shows must come out of `verify` with the same value.

## 7. Threat model and assumptions

| Threat | Worst case | Containment |
|---|---|---|
| Sybil reward farming | Services consumed, never cash | Uses per agent per merchant × price cap × vouchers issued; the issuance policy is the real defense |
| Merchant collusion with sybils | Cash up to that merchant's envelope balance | Envelope sizing and tranches; ledger flags (spend concentrated on few beneficiaries, no self-paid purchases) |
| Compromised issuer key | Vouchers minted for any beneficiary | Envelope balances; `revokeIssuer` (cheap) then `appointIssuer` (hybrid); short voucher lifetime |
| Compromised owner ECDSA key | Pause, revoke, or return funds home | Cannot withdraw elsewhere, fund, appoint or raise limits without ML-DSA |
| Compromised owner ML-DSA key | Nothing on its own | Needs ECDSA too |
| Malicious facilitator | Can refuse service | Cannot bypass: tUSD8 calls the envelope directly (tested) |
| Authorization front-run by a third party | Merchant still paid | The request may need a retry under section 5.1 |
| Duplicate requests | None | Payment identifier + nonce reconciliation |
| tUSD8 admin | Pause or blacklist | Platform assumption, disclosed |
| Faked self-paid purchases | Colluding merchant washes its own money | Labelled "verified self-paid", never "organic" |
| Cross-merchant per-agent cap | Not enforceable: tUSD8 tracks nonces per payer | Ceiling = sum of per-merchant quotas; disclosed |

## 8. Post-quantum plan

- Scope: hybrid ECDSA + ML-DSA-65 protects the actions marked Hybrid in section 4.3. Routine redemptions stay ECDSA (about 110–127k gas measured on a fork).
- Verifier gate V, time-boxed:
  - V-a, preferred: ZKNox ETHDILITHIUM NIST ML-DSA-65 (MIT). We replace its single `mcopy` call with a word-copy loop and compile for Shanghai. Shanghai-compatible by construction.
  - V-b, fallback: eth-act `ml-dsa-fv` opt-v3 (Apache-2.0, Lean-proved). It contains MCOPY only on the sixth-squeeze path of RejNTTPoly (its docs). Used only with a published proof that the path is unreachable for our key: FIPS 204 verification calls RejNTTPoly only inside ExpandA(ρ), which depends only on the public key; we compute exactly whether our ρ ever needs a sixth block.
  - V-c, last resort: classical only, with the verifier slot ready, disclosed.
- Acceptance for V-a or V-b:
  - Independent NIST ACVP ML-DSA-65 sigVer vectors pass on a Shanghai fork.
  - `@noble/post-quantum` signatures verify.
  - Tampered and wrong-message cases fail.
  - At least one live Aevum hybrid action succeeds, and one ECDSA-only attempt at the same action reverts.
- Migration: `setVerifier` (hybrid) points the slot at QDay's ML-DSA-65 precompile when Phase 2 ships.

## 9. Alternatives Firstcall is measured against

| Alternative | What it does well | What Firstcall adds |
|---|---|---|
| Conventional trial credits (cloud credits, API free tiers, coupon codes) | Mature, familiar, platform-enforced | Works across independent merchants on a public rail; no account per merchant; publicly reproducible results |
| Merchant-funded signature trials | No money moves | Merchant gets paid; a third party funds; quotas enforced by the token, not the merchant's database |
| Charge first, rebate later | Real settlement | Agent needs no funds; the buyer can verify the offer before paying; no rebate treasury |
| Hot-wallet sponsorship (sponsor key signs each request) | Simple | No hot spending key; a stolen issuer key cannot pay non-merchants |
| Smart-account spending policies (session keys, spend permissions, roles) | Strong owner-to-agent delegation | No per-agent setup for unknown agents; standard x402 merchants; per-agent quotas on the 1271 path, where stateful policies cannot update state |
| Gas sponsorship (paymasters) | Removes gas | Pays the price of the service itself |

## 10. Acceptance criteria

| ID | Criterion | Pass condition |
|---|---|---|
| AC-1 | Unfunded agent buys | An agent wallet with 0 tQDAY and 0 tUSD8 gets a real result from Merchant A on live Aevum; tUSD8 moves envelope → merchant |
| AC-2 | Official mechanism | Settled by unmodified `@x402/evm` 2.33.0; merchant uses official server packages only |
| AC-3 | Second merchant | Same agent and campaign buys from Merchant B |
| AC-4 | Unapproved destination refused | Facilitator verify fails, and a direct on-chain submission reverts |
| AC-5 | Over-cap amount refused | Verify fails |
| AC-6 | Quota enforced | Use `usesPerAgent` is refused for that merchant |
| AC-7 | Forged voucher / wrong signer refused | Verify fails for a non-issuer voucher and for a non-beneficiary signature |
| AC-8 | Revocation | After `revokeIssuer`, old vouchers fail; `revokeIssuer` costs < 100k gas |
| AC-9 | Replacement needs hybrid | `appointIssuer` with ECDSA only reverts; with ECDSA + ML-DSA-65 it succeeds (or V-c is disclosed) |
| AC-10 | Pause / unpause asymmetry | `pause` works with ECDSA; `unpause` with ECDSA only reverts |
| AC-11 | Funds never locked | `returnHome` returns all unused funds with ECDSA only, and permissionlessly after `end + grace` |
| AC-12 | Merchant exposure | A merchant's receipts never exceed its envelope funding |
| AC-13 | No duplicate payment on retry | A simulated timeout and retry yields one settlement and one service execution |
| AC-14 | No silent own-funds spending | Without a spend authorization the SDK refuses; with one, it never exceeds per-purchase or total limits |
| AC-15 | Self-paid purchase attributed | A verified self-paid purchase is linked to its beneficiary and separated from sponsored spend |
| AC-16 | Receipts | Every live purchase has a merchant-signed receipt naming resource, payer and tx |
| AC-17 | Reproducible accounting | `verify` reproduces every console metric from chain data + receipts with no keys |
| AC-18 | Shanghai safety | Opcode scan passes for every deployed contract; live bytecode matches the build |
| AC-19 | Verified source | Contracts source-verified on the Aevum explorer, or the documented fallback (commit + bytecode match) |
| AC-20 | Fresh setup | A fresh clone reproduces build, tests and the fork workflow from the README |
| AC-21 | Independent examination | Examiner report: requirements checked, bypass attempts, accounting rebuilt, fresh-setup run |
| AC-22 | Honest claims | No traction, personhood, organic-conversion or end-to-end PQ claims anywhere |

## 11. Proof matrix

| Claim | Evidence | Where | Checked by |
|---|---|---|---|
| Unfunded agent purchase | Agent balances before/after; settlement tx; receipt | Live | `verify`, examiner |
| Official x402 path | Package lock pins; facilitator logs; tx input = `transferWithAuthorization(…,bytes)` | Live + repo | Examiner |
| Binding (token, destination, amount, campaign, beneficiary, request, nonce, expiry) | Unit + fuzz tests; negative txs | Fork + live | Forge tests, examiner |
| Merchant exposure cap | Invariant tests; live envelope balances | Fork + live | Forge invariants, `verify` |
| Authority asymmetry | ECDSA-only reverts vs hybrid successes | Live | Examiner |
| No lock-up | `returnHome` tx | Live | Examiner |
| Retry safety | Scripted timeout/retry run; one settlement | Live | SDK tests, examiner |
| Self-paid attribution | Spend authorization + tx + receipt | Live | `verify` |
| PQ verifier | ACVP vectors on the fork; live hybrid tx | Fork + live | Forge tests, examiner |
| Accounting | Console = `verify` output | Live | Examiner (independent rebuild) |
| Shanghai safety, verified source | Opcode scan; explorer links | Live | `verify` |

## 12. Scope

Must: sections 3–6, AC-1 to AC-22, two merchants, the deterministic agent, console, `verify`, examiner report, README, threat model, docs/JUDGING.md, video.

Should: verifier V-a; source verification on the explorer; the sponsored-access disclosure fields from x402 issue #4548 in the client.

Won't (v1): an LLM agent, a third merchant, rich analytics, ERC-4337, ERC-8004, on-chain fees, refunds, fiat.

Cut order if late: LLM → third merchant → analytics polish → explorer verification (fall back to bytecode match). Never cut: AC-1, AC-2, AC-4, AC-11, AC-13, AC-14, AC-17, AC-21.

## 13. Schedule (UTC) and gates

| By | Gate |
|---|---|
| 13:50 | G0: wallets funded |
| 15:30 | G1: first live sponsored settlement on Aevum through the official facilitator (minimal campaign) |
| 17:30 | G2: live HTTP workflow: unfunded agent → two merchants → results + receipts → quota out → authorized self-paid purchase |
| 18:30 | G3: verifier gate V decided; live hybrid action or disclosed V-c |
| 19:00 | Independent examiner starts (fresh agent, this spec + addresses only) |
| 22:30 | G4: live negative scenarios done; console live; examiner findings fixed |
| 03:30 | Docs, docs/JUDGING.md, video done |
| 06:00 | Submitted (2-hour buffer before 08:00) |

## 14. Provenance and licenses

- Built during the build window: all Firstcall contracts, SDK, services, console, agent, ledger, tests.
- Third-party:
  - `@x402/*` (Apache-2.0)
  - viem (MIT)
  - `@noble/post-quantum` (MIT)
  - OpenZeppelin (MIT), if used
  - ZKNox ETHDILITHIUM (MIT; our Shanghai patch listed line by line) or eth-act `ml-dsa-fv` (Apache-2.0, unmodified bytecode)
  - Aevum Starter Kit patterns (MIT, PQA Labs)
- None of the authors' earlier pq-verify code is used. All of this goes in NOTICE.md.

## 15. Revisions during the build (v1.1, 2026-12-10)

Recorded here so the examiner can check the implementation against what was actually decided:

1. **Home independence (owner requirement).** `returnHome` needs only the operational key, so the home must differ from the owner. The treasury enforces this at creation, in `setHome` and in `rotateOwner`. Factory v1 lacked it and is superseded; the smoke campaign shows why.
2. **Delivery receipts (x402 #3006).** The official privacy-minimal receipt does not bind amount, asset, payee or request. Merchants also issue a Firstcall EIP-712 delivery receipt binding merchant, asset, amount, payer, beneficiary, request hash, response hash, transaction and payment id. The SDK rejects any delivery whose receipt does not match what it paid for.
3. **Payment id.** `fc_` + keccak(payer, nonce). The nonce alone repeats across envelopes, because tUSD8 scopes nonces per payer.
4. **AC-13 wording.** One settlement per request under retries. A merchant replays its cached response. After a cache loss it re-runs the service without a new charge, but only against chain evidence (sponsored: the signed request hash in calldata) or its own signed receipt (self-paid).
5. **Time.** Payment windows use wall-clock time. Aevum's latest block timestamp was observed up to 496 s behind real time, and facilitators judge windows by their own clocks.
6. **Own-funds budget.** Spending is derived from the journal, counting only nonces tUSD8 shows as used, so it survives restarts.
7. **Verifier gate V outcome.** V-b was chosen: eth-act opt-v3, unmodified, with the key-exclusivity argument and tests in [PQ.md](PQ.md). V-a (patched ZKNox) was not needed.

8. **Independent examination findings (fixed in factory v3).**
   - `fundEnvelope` now refuses a closed envelope.
   - `returnHome` sweeps every envelope, closed ones included, since tokens can reach a closed envelope by a plain transfer.
   - The envelope implementation is locked in its constructor.

   The demo campaign remains on factory v2 (source at commit `ab03221`). The fixes are proven live in the `fixcheck-v3` campaign.
9. **Reopened envelopes.** Reopening a merchant's envelope (hybrid `openEnvelope`) creates a new payer address, so agents' per-merchant quotas start again there. A sponsor reopening an envelope is choosing that.
