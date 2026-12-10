# Firstcall — Second Independent Examiner Report (round 2)

VERDICT: PASS (strong), with one live-abuse caveat the spec already discloses.
0 paid purchases; 3 voucher requests (only to measure the rate limit); no live state-changing tx.
On-chain work on a LOCAL non-fork `anvil --hardfork shanghai`. Scripts/data in examiner/round2/.

## Per-area table
| # | Area | Result | Note |
|---|---|---|---|
| 1 | Page-Extract SSRF | FAIL (2 code bypasses) but ALL SSRF checks run AFTER payment | mapped-IPv6 + DNS TOCTOU |
| 2 | Aevum lookup input | PASS | behind payment; graceful RPC degradation |
| 3 | Malformed payment headers / size | PASS (one low) | facilitator JSON parse -> 500 not 400 |
| 4 | Concurrent redemption | PASS (reasoned) | EIP-3009 nonce + facilitator serialized() |
| 5 | Cross-merchant receipt/replay | PASS | receiptProblem + signed requestHash + per-envelope payment id |
| 6 | Restart behaviour | PASS | matches SPEC 15.4 |
| 7 | Compromised keys | PASS | stolen owner-ECDSA cannot move money except to fixed home |
| 8 | Voucher Sybil | MEDIUM (disclosed) | public invite + soft per-instance 1/min limit |
| 9 | MCOPY / PQ claim | PASS (verified beyond round 1) | Shanghai opcode trace MCOPY=0 |
| 10 | Misleading a judge | PASS | honest |

## FINDINGS

### MEDIUM — Live demo budget drainable via Sybil vouchers (disclosed SPEC 7/5)
Invite `firstcall-demo` is public and works (fresh addr -> 200 voucher). Only throttle: in-memory
(beneficiary, client-IP) 60s window. Measured: REQ1 fresh A1 -> 200; REQ2 same A1 -> 429 (per-key);
REQ3 fresh A2 same IP -> 429 (per-IP). Per-key limit is useless against fresh keys (the design); real
throttle is 1 voucher/min/IP/serverless-instance, map resets on cold start / not shared across instances,
so IP/instance rotation multiplies it. Each voucher's agent redeems usesPerAgent sponsored calls/merchant,
spending envelope tUSD8 + sponsor gas. Ceiling = envelope balances (~2.48 tUSD8 round-1 => ~124-248 calls to
empty). Remaining live demo budget could be burned in <1h by anyone with the public invite. No cash stolen
(services consumed). Exactly SPEC 7 "Sybil reward farming" + SPEC 5 "invite code in v1" => working as
disclosed, not hidden. Recommend: small envelope tranches / durable shared rate limit / per-judge invite.

### LOW — SSRF isPrivate misses IPv4-mapped IPv6; check/fetch DNS TOCTOU
extract.ts checkTarget IPv6 branch only catches ::1, fc/fd/fe80, ::, literal ::ffff:127. . WHATWG URL
normalizes a mapped literal to compressed hex, never matched. Node repro:
  [::ffff:169.254.169.254] -> ::ffff:a9fe:a9fe -> isPrivate FALSE (allowed, cloud metadata)
  [::ffff:10.0.0.1] -> ::ffff:a00:1 -> FALSE ;  [::ffff:7f00:1] (loopback) -> FALSE ; [64:ff9b::a9fe:a9fe] NAT64 FALSE
Decimal/octal/hex IPv4 (2130706433, 0x7f.1, 127.1) are NOT a bypass (URL normalizes to dotted, caught).
Also checkTarget resolves hostname then fetch() re-resolves by name => DNS rebinding TOCTOU for names.
LOW because: service is fully paywalled (both merchant endpoints return 402 unpaid, confirmed; checkTarget
runs only inside the paid handler), so each attempt costs a settled payment; response must be
text/html|text/plain, body <=2MB, md truncated to 20KB. Not proven live (would cost a purchase; deterministic
from code). Fix: block mapped-IPv6/NAT64 private forms; fetch by the already-resolved pinned IP.

### LOW — facilitator verify/settle return 500 on non-JSON body (unwrapped req.json()). No state change.

### INFO (confirmations)
- checkPayee enforced LIVE on verify AND settle: wrong net/asset -> unsupported_network_or_asset;
  unapproved payTo on correct net/asset -> payee_not_served_by_this_facilitator (HTTP 400, never reaches chain).
- malformed payment-signature -> falls through to official 402 (no crash); ~200KB header dropped at edge.
- content injection: extract title/desc flow into brief.ts markdown, but agent is deterministic, brief only
  printed, outline strips leading '#': cosmetic at most.

## Area 7 (full contract read)
- Owner ECDSA alone (verifier set): only pause/revokeIssuer/closeEnvelope/tightenLimits/shortenEnd/returnHome;
  returnHome goes to fixed home (ctor home!=owner; setHome/rotateOwner keep independent). _authorize needs
  ECDSA + valid ML-DSA for withdraw/fund/open/appoint/setLimits/extendEnd/setHome/setVerifier/rotateOwner.
  Nonce++ before PQ check but tx reverts on failure => no nonce-exhaustion grief.
- Owner ML-DSA alone: nothing. Issuer: vouchers only, bounded by balances/quota, killed by cheap revokeIssuer.
- Facilitator: relay only to listed merchants (checkPayee); cannot redirect (envelope binds to==merchant);
  can refuse service. Merchant key: forge receipts => free re-delivery of already-settled service (LOW),
  not theft. Classical mode (verifier==0) would let ECDSA alone do all — N/A: live treasury has verifier
  0xBbC2...8415 set (confirmed on-chain).

## Area 9 (MCOPY / PQ) — verified beyond round 1
(b) Upstream clone at tag opt-v3-proved (commit c4b1ee3). 65/opt.asm has exactly 2 MCOPY (lines 6596,6612),
both ';fix', both inside gen_opt.py 'ext' block ("candidates exhausted: squeeze the 6th block once, else
fail") = backup/restore kf4 state around an on-demand 6th SHAKE128 block. Reached only when a RejNTTPoly
instance needs >840 bytes (5 blocks). The 22% ordinary fix-up does NOT reach it (verified gating in source).
Only ExpandA(rho) can reach it; rho = first 32B of the pubkey.
(a) expanda.mjs (my own FIPS204 RejNTTPoly over @noble/hashes SHAKE128, not the project code): keccak(pk)=
0x0c9b973c...9712 = on-chain treasury.pqKeyHash() (so it IS the deployed key). All 30 ExpandA instances
(k6xl5): MAX 771 bytes = 5 blocks; 0 need a 6th block. Reproduces PQ.md "771 bytes <= 840".
(c) Shanghai opcode trace (trace.mjs): etched on-chain impl bytecode (23422B, keccak 0x4ee1e67b...aa01 =
upstream opt.hex = live code at 0x481f...6530, all equal) onto anvil --hardfork shanghai; eth_call +
debug_traceCall with real live pk + real live verifying sig (unpause nonce 1): return 0x...01 VALID,
failed=false, gas 3,798,956, 1,204,308 steps, MCOPY executions = 0. (Round 1 could not get this.)
(d) Fail-closed: bytecode 0x5f5f5f5e00 (executes MCOPY) reverts "EVM error NotActivated" on Shanghai anvil,
succeeds on Cancun anvil (control) => if the 6th-squeeze path were ever hit, staticcall fails, adapter
returns false, hybrid reverts, returnHome (ECDSA-only) still recovers funds. Probability a key needs a 6th
block: P(>=25 rejects in 280 samples, p=8191/2^23) ~ 1.4e-40/instance, ~4.2e-39/key (random search ~2.4e38
keys => infeasible); and a key that hit it could not register (PoP runs the same verifier and reverts).

## Could not / chose not to check
- Live SSRF exploitation (paywalled; would cost a purchase; deterministic from code).
- Live concurrent double-redemption (reasoned from code; light 5x unpaid probe = 402x5 no crash).
- Blockscout "verified" badge (confirmed bytecode-match fallback instead).
- Live RPC flaky; used retries / local artifacts.

## Scripts (examiner/round2/)
- expanda.mjs  independent FIPS204 ExpandA byte-count for the live sponsor key
- trace.mjs    Shanghai anvil etch + eth_call + debug_traceCall MCOPY count
- anvil-shanghai.log
