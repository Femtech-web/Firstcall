# Independent examination

Two examiners, each a separate agent that never wrote Firstcall code. Each was given [docs/SPEC.md](../docs/SPEC.md), the deployed addresses and the live service, and wrote its own tools. Neither had access to `.secrets/` or the service's environment. Their reports are kept verbatim; the paths inside them are as they were when written (since then `contracts/` became `contracts/evm/`, `packages/ops/` became `apps/cli/`, round 1's files moved into `round1/`, and `server/services/` became `server/merchants/`).

| Round | Focus | Verdict | Report | Tools |
|---|---|---|---|---|
| 1 | Spec conformance, ~40 bypass attempts on a fork of the live contracts, independent accounting, PQ provenance, a fresh setup from the README | **PASS (strong)**, no critical or high findings | [round1/REPORT.md](round1/REPORT.md) | `accounting.mjs`, `decode-live-hybrid.mjs`, `pqsign.mjs`, `forge/test/ExaminerFork.t.sol` |
| 2 | Security: SSRF, malformed and oversized input, concurrent redemption, receipt replay, restarts, compromised keys, Sybil vouchers, the MCOPY claim | **PASS (strong)**, no critical or high findings | [round2/REPORT.md](round2/REPORT.md) | `expanda.mjs` (FIPS 204 ExpandA byte count), `trace.mjs` (Shanghai opcode trace) |

## Findings, fixes and retests

| Round | Severity | Finding | Fix | Retest |
|---|---|---|---|---|
| 1 | Medium | `fundEnvelope` accepted a closed envelope; a stranger's `returnHome` skipped closed envelopes | Factory v3: funding a closed envelope reverts; `returnHome` sweeps every envelope | Forge tests, and live on `fixcheck-v3`: [0xb25d…053e](https://explorer-test.qday.info/tx/0xb25d34ccfd24612f4bf2feb9042560355b43bf4796ae0334b76474c69999053e) reverted, [0xe7dd…b0e4](https://explorer-test.qday.info/tx/0xe7ddc28f05c2b244df73ba212f89d33d4b3b57bf7889cb2b0408734365b3b0e4) swept |
| 1 | Low | The envelope implementation could be initialized | Locked in its constructor (v3) | Live: [0xd295…9c8f](https://explorer-test.qday.info/tx/0xd29570ba23e6486e000fdbcce50ecaed991ae3ccad003dfbb9a8843bf2f29c8f) reverted |
| 1 | Low | README test count was wrong | Corrected | — |
| 2 | Medium (disclosed) | The public demo invite lets anyone mint vouchers with fresh keys and drain the demo budget; the only throttle was per server instance | Demo envelopes cut to 0.80 + 0.40 tUSD8, with 1.49 held back in the treasury (releasing it needs ECDSA + ML-DSA-65); the issuer stops admitting agents once the campaign's on-chain spend in the last hour passes 0.6 tUSD8 (read from Aevum, so it holds across instances); a separate judges' campaign with an owner-signed invite | Close and hybrid reopen on Aevum, logged in [demo-manage.json](../docs/results/live/demo-manage.json) |
| 2 | Low | Page Extract SSRF: IPv4-mapped IPv6 and NAT64 forms passed the private-address check; DNS could change between check and fetch | The check covers mapped, compatible, NAT64, 6to4 and Teredo forms; the connection resolves and checks in the same lookup; the 2 MB cap is enforced while streaming | [apps/web/test/extract.test.ts](../apps/web/test/extract.test.ts): 3/3, including `http://[::ffff:169.254.169.254]/` |
| 2 | Low | The facilitator answered 500 to a non-JSON body | 400 with a message; payee checks no longer throw on malformed addresses | — |

Round 2 also confirmed what round 1 could not trace: on a Shanghai node the live ML-DSA-65 verifier returns valid for the sponsor's real key and signature with **zero MCOPY executions** (3,798,956 gas, 1,204,308 steps), and none of the key's 30 ExpandA instances needs the sixth SHAKE128 block where MCOPY sits.

The reviewed contracts are byte-identical to this source tree: `make match-bytecode`.
