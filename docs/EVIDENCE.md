# Evidence matrix

Every acceptance criterion in [SPEC.md](SPEC.md) §10, with how it is checked, the live evidence on Aevum testnet (chain 44005), the measured result, and what it does not prove. All transactions are on <https://explorer-test.qday.info>. Recorded runs are in [`docs/results/`](results/); `pnpm verify demo` rebuilds the accounting from chain data with no keys.

Scope: almost every live run used our own wallets: test agents, a test owner and our two demonstration merchants. The rest came from two independent examiner agents and one invited reviewer ([who made which purchases](#who-made-these-purchases)). This is evidence that the mechanism works, not that anyone wants it.

## Contracts (source-verified on the explorer)

| Contract | Address | Notes |
|---|---|---|
| CampaignFactory v3 (current source) | [0xBd56F583…7F1C](https://explorer-test.qday.info/address/0xBd56F583383582c115bF7859fEaf4004C6eD7F1C) | Fixes the examiner's findings; implementation [0xe6b712E9…BeE1](https://explorer-test.qday.info/address/0xe6b712E9fF3e3c65826f409C9C6e3D1ee5CdBeE1). Proven in campaign `fixcheck-v3` |
| CampaignFactory v2 (runs the demo campaign) | [0x27b2a9c9…1de1](https://explorer-test.qday.info/address/0x27b2a9c9e85982D52aecE201DD82C71496651de1) | Deployed in [0xe458…bad3](https://explorer-test.qday.info/tx/0xe45841dd026aa9b822f7fb2a3104f8ce9ff534e7fc5bd777bf51c5203bf5bad3). Source: commit `ab03221` |
| MerchantEnvelope v2 (implementation) | [0x192a281f…e877](https://explorer-test.qday.info/address/0x192a281fb942Cb8bD11c21b9093F313799b7e877) | The demo's envelopes are EIP-1167 clones of it |
| Demo campaign treasury | [0x8Aa77FB0…0DfB](https://explorer-test.qday.info/address/0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB) | Created in [0x1241…ac0b](https://explorer-test.qday.info/tx/0x1241196b684bcfa2c73cf79545a2e9cd0fbe275fa9b6e2c5af86d34bfca7ac0b) |
| ML-DSA-65 verifier (eth-act bytecode, unmodified) | [0x481f0779…6530](https://explorer-test.qday.info/address/0x481f077908e9f3a12b0d86272baf892194f06530) | keccak of code `0x4ee1e67b…aa01`, equal to upstream `MlDsaOpt/65/opt.hex` |
| IPQVerifier adapter | [0xbbc2b6e9…8415](https://explorer-test.qday.info/address/0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415) | Fails closed; 8M gas cap per verification |
| Judges' campaign treasury (v3) | [0xB7233f39…aF66](https://explorer-test.qday.info/address/0xB7233f3915A9aA759684acCC985939a6EF91aF66) | Created in [0xaabc…2efc](https://explorer-test.qday.info/tx/0xaabce9137bbbd3308650beecffe4ed520653ee72895369b531c53cecff382efc) (3,195,581 gas); 1.0 tUSD8, 0.2 in reserve; reached by an owner-signed invite link |
| CampaignFactory v1 (superseded) | [0x2773d464…403B](https://explorer-test.qday.info/address/0x2773d464C7A5b06c82fB51B2709ef762eF8B403B) | Allowed home == owner; used only by the smoke campaign |

## Acceptance criteria

| ID | Criterion | How checked | Live evidence | Result | Limits |
|---|---|---|---|---|---|
| AC-1 | Unfunded agent buys | Agent CLI (`packages/agent`) and the hosted Try-it page; balances read before and after | G1: [0x684b…fe08](https://explorer-test.qday.info/tx/0x684bdcd3a617458328f6eb5d0e06bb48ad671b24a02b32093ea0f749176cfe08). G2, agent `0x20CF…04E2`: lookup [0xa2bd…47fb](https://explorer-test.qday.info/tx/0xa2bd5a91563124aeb4ab77197725a8b9dc54b2d8e8b5f1751651685ae8c147fb), extract [0x291a…2f45](https://explorer-test.qday.info/tx/0x291a017f0b4dd5115244a82ebd9473bd21bce83ecc7566f0bfe5f8bc942c2f45). Hosted, fresh agent `0xefbc…3E29`: [0x68b1…1ef5](https://explorer-test.qday.info/tx/0x68b1746c8f523452e1ff03219ed3f274cc918cddb27ba078574e649141b51ef5), [0x1a9e…7dd5](https://explorer-test.qday.info/tx/0x1a9ef507172e1dda458bdcc3472de799d7565880c1f8f49b4c03236080c47dd5) | PASS. Agents held 0 tQDAY and 0 tUSD8 before and after; each got its result | — |
| AC-2 | Official mechanism | Settlement by `@x402/evm` 2.33.0 `ExactEvmScheme` (unmodified); merchants on `@x402/next` `withX402` + official extensions | Every settlement tx calls `transferWithAuthorization(…, bytes)` on tUSD8 from the facilitator `0xddeF…1CCf` | PASS | Our merchants add a Firstcall layer for receipts and retries (`apps/web/src/server/paid.ts`); payment verification is the official code |
| AC-3 | Second merchant | Same agent, same campaign | G2 extract [0x291a…2f45](https://explorer-test.qday.info/tx/0x291a017f0b4dd5115244a82ebd9473bd21bce83ecc7566f0bfe5f8bc942c2f45) | PASS | — |
| AC-4 | Unapproved destination refused | Forge `test_unapprovedDestinationRefused`, `testFuzz_onlyThisMerchantCanBePaid` (512 runs); live direct submission skipping the facilitator | Reverted by tUSD8: [0x194a…46bd](https://explorer-test.qday.info/tx/0x194a438367344a450bb6b6186b47d21cf00bb6ba0ceb7e03c52e3e501ed246bd) ("FiatTokenV2: invalid signature") | PASS | — |
| AC-5 | Over-cap amount refused | Forge `test_overCapAndZeroRefused`; live | Reverted: [0xb6c6…c358](https://explorer-test.qday.info/tx/0xb6c6c1b95af0b6c494e30d8b2a1d7016de9fd87d2881454cb32abf99a30dc358) | PASS | — |
| AC-6 | Quota enforced | Forge `test_quotaPerAgentPerMerchant`, `test_quotaIsSharedAcrossVouchers`; live; conversion run step 4 | Reverted at index 3: [0x0670…681a](https://explorer-test.qday.info/tx/0x0670aa22837fc9f89b2195dd91d4d75f3e02b769ccf21ea70f6adfff65e9681a) | PASS | Quota is per agent **per merchant** (tUSD8 scopes nonces per payer) |
| AC-7 | Forged voucher / wrong signer refused | Forge `test_voucherMustComeFromIssuer`, `test_beneficiaryMustSign`, `test_stolenVoucherUselessWithoutAgentKey`, `test_voucherFromAnotherCampaignRefused`, `test_requestHashIsBound`; live | Forged voucher reverted: [0xeb43…6eb9](https://explorer-test.qday.info/tx/0xeb4347e9d4cf166d680bd5630d17c251ba4fb59cc5fef48cf0f4af0106ef6eb9) | PASS | — |
| AC-8 | Revocation | Forge `test_revokeIsCheapAndKillsVouchers`; live (`apps/cli/src/scenarios/authority-live.ts`) | `revokeIssuer` [0x10bc…e798](https://explorer-test.qday.info/tx/0x10bc853dbba3386a4a52dc80e09679c45d8ff5738d7d9196b5cd8c6c600de798), 30,167 gas; the same voucher then fails the official facilitator's verify | PASS | — |
| AC-9 | Replacement needs hybrid | Forge `test_appointNeedsHybridAndOldVouchersStayDead`; live | ECDSA only, reverted: [0x0346…0a98](https://explorer-test.qday.info/tx/0x03463ca204ff95a4ed719330042232544638402aaa4a0b2a5b99c307cab00a98). ECDSA + ML-DSA-65: [0x5076…769a](https://explorer-test.qday.info/tx/0x50762c074c82fcedbd37e7e001b7b69d070a3efe40300fd9745b8ee5de3c769a) (3,832,198 gas). The old-epoch voucher stays dead | PASS | — |
| AC-10 | Pause / unpause asymmetry | Forge `test_pauseIsCheapAndBlocksRedemptions`, `test_unpauseNeedsHybrid`; live | Pause [0x634f…81cf](https://explorer-test.qday.info/tx/0x634f061992d9bd7789e6b39318b8e2327a85a54db1716c3778fcd7ceddc481cf) (29,777 gas); ECDSA-only unpause reverted [0x4ff7…4722](https://explorer-test.qday.info/tx/0x4ff7aa83abbd33fc626dfc965f9bf39757f78eeeb5141287b4da7929782d4722); hybrid unpause [0xfaa2…bf74](https://explorer-test.qday.info/tx/0xfaa2ad12857800b2a4afec6d834ba44ac62f0ac8c20ef315a37715ca759abf74) | PASS | — |
| AC-11 | Funds never locked | Forge `test_returnHome*`, `test_brokenVerifierNeverLocksFunds`, `test_stolenOwnerKeyCannotRouteFundsToItself`, `test_homeMustBeIndependentOfOwnerKey`; live (`return-home.ts`) | Lifecycle campaign, a non-owner after end + grace: 0.05 tUSD8 to the independent home `0xC46F…A6ca`, [0xf7e7…e84c](https://explorer-test.qday.info/tx/0xf7e7c9b8797b710d14677cf62832955e7b5bb33a7d612a7a8b68a2da4da6e84c) | PASS | The smoke campaign (factory v1) had home == owner. Its returnHome [0xce0c…0f85](https://explorer-test.qday.info/tx/0xce0c081759f746ea141e53efce64079c145bd8b65c1a9f3f4314db792a610f85) shows why v2 forbids that |
| AC-12 | Merchant exposure | Forge `test_merchantExposureCappedByEnvelope` (120 agents against a 1.00 envelope pay exactly 1.00); `pnpm verify` checks paid ≤ funded per envelope | Envelope balances on the campaign page | PASS | A colluding merchant can still take its whole envelope |
| AC-13 | No duplicate payment on retry | SDK reconciliation (`packages/sdk/src/reconcile.ts`); live rerun check (`rerun-check.ts`) after the merchant's cache was wiped | All 4 paid requests (3 sponsored + 1 self-paid) served again under their original txs (`demo-rerun-agent-4.json`); balances unchanged | PASS | One settlement per request. A cold-cache redelivery re-runs the service, without charging. If the agent loses both journal and receipts, the on-chain nonce still prevents a double charge, but the result cannot be collected again |
| AC-14 | No silent own-funds spending | Conversion run (`conversion.ts`) | Quota spent and no authorization: refused, nothing moved. Unauthorized merchant: refused. Over the authorized total: refused | PASS | Enforced by the SDK and by the official x402 client's spend controls; the on-chain ceiling is the agent wallet's balance |
| AC-15 | Self-paid purchase attributed | `pnpm verify` and the campaign page | Agent `0xf280…2877`: activation [0xf3ba…18e6](https://explorer-test.qday.info/tx/0xf3baf07b567473ca1acd8f45a846c273eee929e3d2f8e8c2075651f238c018e6), owner funding [0x5497…c783](https://explorer-test.qday.info/tx/0x54972a76cea4fc9711cdec573385e0d75cb79ad92d4accaa25d352405e33c783), self-paid x402 payment [0xd9d4…993c](https://explorer-test.qday.info/tx/0xd9d41ab4cf0cd5e1b086b9007d59ba1960172c7992808101dea2ffba1d19993c) | PASS | "Verified self-paid" means an EIP-3009 x402 payment from the activated agent's address. It is never called organic: we funded it |
| AC-16 | Receipts | Merchant-signed EIP-712 delivery receipt (`packages/sdk/src/receipt.ts`) binding merchant, asset, amount, payer, beneficiary, request hash, response hash, tx, payment id; checked by the SDK before accepting a response and by `pnpm verify` | In every recorded run file | PASS | The official offer-receipt binds less (x402 #3006), so we add ours alongside it |
| AC-17 | Reproducible accounting | `pnpm verify demo` (raw RPC logs + calldata decoding, no keys) vs the campaign page (explorer index) | Both report the same sponsored purchases, activations and self-paid purchases | PASS | The page reads the explorer's index for speed; `verify` is authoritative |
| AC-18 | Shanghai safety | `scripts/validation/check-shanghai.sh` (no MCOPY/TLOAD/TSTORE/BLOB* in runtime bytecode) | Clean for the four contracts we wrote | PASS for Firstcall's own contracts | The scan does not cover the third-party ML-DSA-65 bytecode, which contains MCOPY on a path unreachable for our key (argued and tested, not proved on Shanghai): see [PQ.md](PQ.md) |
| AC-19 | Verified source | `forge verify-contract` on Blockscout | Factory, envelope implementation, demo treasury, adapter: "Pass - Verified" | PASS | The verifier bytecode is raw bytecode (no Solidity source); its identity is shown by hash |
| AC-20 | Fresh setup | The examiner followed the README from a clean copy (no secrets, no build output) | install, `forge test` (35 at the time), `pnpm test` (17), the opcode scan and `pnpm verify demo` all passed. Its own zero-balance agent bought both services live from the hosted app (lookup `0xe3ad90…`, extract `0x185b83…`) | PASS | — |
| AC-21 | Independent examination | A separate agent with only SPEC.md, the addresses and the live service, writing its own tools (`examiner/round1/`) | Verdict **PASS (strong)**: about 40 bypass attempts on a fork of the live contracts, including replays of the real ML-DSA-65 signatures; its own accounting equals `pnpm verify demo` to the unit; the verifier bytecode is byte-identical to upstream; 24/24 of its own ML-DSA vectors agree with `@noble/post-quantum`. Report: [examiner/REPORT.md](../examiner/REPORT.md) | PASS | Findings below |
| AC-22 | Honest claims | Review of README, site and docs | — | Self-assessed; also part of the examiner's scope | — |

## Independent examination findings and what we did

Both reports, with the examiners' own tools, are in [`examiner/`](../examiner/README.md).

### Round 1: specification conformance

| Severity | Finding | Response |
|---|---|---|
| Medium | `fundEnvelope` accepted a closed envelope, and a stranger's `returnHome` skipped closed envelopes, so funds there needed the owner to recover them | Fixed in v3: funding a closed envelope reverts (`EnvelopeIsClosed`), and `returnHome` sweeps every envelope. Forge `test_fundingAClosedEnvelopeIsRefused`, `test_permissionlessReturnHomeSweepsClosedEnvelopes`. Live in `fixcheck-v3`: funding a closed envelope reverted [0xb25d…053e](https://explorer-test.qday.info/tx/0xb25d34ccfd24612f4bf2feb9042560355b43bf4796ae0334b76474c69999053e); stray tokens were sent to the closed envelope [0xad68…df2f](https://explorer-test.qday.info/tx/0xad68bce3fe823b63a21acc73bbbddf7d4442f947bbfe2bb1952c642f6a91df2f); a stranger's returnHome swept it, so home received the full 0.031 tUSD8 [0xe7dd…b0e4](https://explorer-test.qday.info/tx/0xe7ddc28f05c2b244df73ba212f89d33d4b3b57bf7889cb2b0408734365b3b0e4) |
| Low | The envelope implementation could be initialized by anyone (harmless: it holds nothing) | Fixed in v3: locked in the constructor. Forge `test_implementationCannotBeInitialized`. Live: initializing the v3 implementation reverted [0xd295…9c8f](https://explorer-test.qday.info/tx/0xd29570ba23e6486e000fdbcce50ecaed991ae3ccad003dfbb9a8843bf2f29c8f) |
| Low | README said 37 contract tests; there were 35 | Corrected. Now 38 with the v3 tests |
| Low | The agent CLI's `--out` path is relative to the repository root | Documented in the README |
| Info | The opcode scan covers Firstcall's own contracts, not the ML-DSA bytecode | AC-18 row reworded |
| Info | The cross-merchant per-agent cap is the sum of per-merchant quotas | Already disclosed |
| Info | Reopening an envelope starts agents' quotas again at that merchant | Documented (SPEC §15.9, README limits) |
| Info | "Home" independence is home ≠ owner, not proof that home belongs to the funder | SPEC wording corrected |

### Round 2: security

| Severity | Finding | Response |
|---|---|---|
| Medium (disclosed in SPEC §7) | The public demo invite lets anyone mint vouchers with fresh keys; the only throttle was in memory per server instance, so the demo budget could be drained within an hour | The demo envelopes were closed (ECDSA, [0xab42…29b3](https://explorer-test.qday.info/tx/0xab424ea3b005c6d64e3e4633587f55eb0ba1cdee47cb6b28d47942559c4029b3), [0x086a…bc91](https://explorer-test.qday.info/tx/0x086a7c75e9be2b2960c22d4c95d7f6556d9fdb2b61e8568eabcc9869453abc91), 67,221 gas each). They were reopened smaller through hybrid `openEnvelope`: Page Extract 0.80 ([0x0ddf…1dde](https://explorer-test.qday.info/tx/0x0ddf457528a3e899d6fdc631b6bce9a9e962e38792db2fc645cda666d5021dde)) and Aevum Lookup 0.40 ([0x6710…8837](https://explorer-test.qday.info/tx/0x6710d7c5df4894f7d6901562f7c30063c9584b96536160f8f8ea44393a7f8837)), about 4.05M gas each. 1.49 tUSD8 stays in the treasury. The issuer now stops admitting agents once the campaign's sponsored spend in the last hour, read from Aevum, reaches 0.6 tUSD8, a limit that holds across server instances. Judges get their own campaign, with an invite link shared privately (signed links are git-ignored). Record: [demo-manage.json](results/live/demo-manage.json) |
| Low | Page Extract: IPv4-mapped IPv6 and NAT64 forms passed the private-address check, and DNS could answer differently between the check and the fetch | The check covers mapped, compatible, NAT64, 6to4 and Teredo forms. The connection resolves and checks in one lookup, so it can't be rebound. The 2 MB cap is enforced while streaming. [`extract.test.ts`](../apps/web/test/extract.test.ts), 3/3 |
| Low | The facilitator answered 500 to a non-JSON body | It now answers 400; payee checks no longer throw on malformed addresses |
| Confirmed | MCOPY unreachable for the sponsor's key | On a Shanghai node the live verifier returned valid with 0 MCOPY executions (3,798,956 gas); none of the key's 30 ExpandA instances needs the sixth SHAKE128 block |

## Invite links

A campaign owner signs an EIP-712 `InvitePolicy` (campaign, invite-code hash, voucher lifetime, expiry) in the console, or with `pnpm firstcall invite`. The hosted issuer honours a link only if the signer is the campaign's on-chain owner and the hosted issuer is the campaign's current issuer. The first judges' invite was run end to end through the web app: a fresh agent holding 0 tUSD8 and 0 tQDAY got a voucher, then bought Aevum Lookup ([0x55dd…30e9](https://explorer-test.qday.info/tx/0x55dd8375a5130bab1ae8a89e7e242293ee38b3039266b42fc203d4937df730e9)) and Page Extract ([0xa8f0…0b71](https://explorer-test.qday.info/tx/0xa8f05c97af0c78b82f50be59b5e1608cc695f3388935afbc5cd003619b750b71)) from the judges' campaign.

## The sponsor's whole lifecycle, in the browser

Run through the web app on Aevum, one wallet confirmation per step ([web-lifecycle.json](results/live/web-lifecycle.json)). A local QA signing bridge stood in for MetaMask; the key never entered the page.

| Step | Transaction | Gas |
|---|---|---|
| Launch: approve the budget, create the campaign (0.20 tUSD8, two merchants, 0.05 held back) | [0xebea…f473](https://explorer-test.qday.info/tx/0xebea144ecc2cab2e341fc8cc83c7ec8d3695dbf98350f519518b1fb64d8bf473), [0x7f7b…be1e](https://explorer-test.qday.info/tx/0x7f7b8c99eb1e100c39d5abb815547c64990ab4fa5563e3a6068700a1f852be1e) | 55,580; 3,175,285 |
| Invite link signed in the console; an invited agent with 0 tUSD8 bought both services | off-chain signature; two sponsored settlements | — |
| Pause all spending; a new agent was then refused ("paused or has ended") | [0x8607…29ee](https://explorer-test.qday.info/tx/0x86078d2a1caae8790b8d8eebbf9944484c889aaa2bf5eba2d7ebb4c36b8a29ee) | 29,777 |
| Resume | [0x45b2…9b75](https://explorer-test.qday.info/tx/0x45b23a410b12e20b0c4fa9d84f79cecc343261384bf5490c4fe80d28467c9b75) | 55,222 |
| Stop approving agents; a new agent was then refused ("not appointed the hosted issuer") | [0x169f…a1f5](https://explorer-test.qday.info/tx/0x169fed08013a71a2ed5d6334f9b209ed2f90923cccb5d0bec9d730accea5a1f5) | 30,167 |
| Approve agents again | [0xfd72…af4c](https://explorer-test.qday.info/tx/0xfd72075d03382416de38840221206af1bcd9fec59f94826fae3c0df22da6af4c) | 41,648 |
| Add money (0.05 tUSD8) | [0xcfc0…864a](https://explorer-test.qday.info/tx/0xcfc03919f564153b138933f91fafe2cc85703f65886b533f5cf64b8d5898864a) | 45,271 |
| Give Aevum Lookup 0.05 more | [0x5569…51dc](https://explorer-test.qday.info/tx/0x5569bc64e325fb1aca6ce545012bd19884ff05bab4c8d99997cbe35cb6e051dc) | 73,876 |
| Stop paying Page Extract | [0x0c67…1125](https://explorer-test.qday.info/tx/0x0c67768b73aedf5551d2a1bfcf27dace4963393413e8f20f4c8a0add6f951125) | 67,221 |
| End and refund everything unspent | [0xbfa0…ec7d](https://explorer-test.qday.info/tx/0xbfa04b652399e0d76ed497af5d552d2c27422b51fdbbd690bc278466b2c3ec7d) | 106,528 |

The judges' campaign ([0x8623…9f50](https://explorer-test.qday.info/address/0x8623039dEC21A2D970BAcF0326355d9A2cb99f50)) was launched the same way. Its invite link is shared privately. Its predecessor had its link published in the repository by mistake; it was paused, then ended and refunded from the console ([0x449f…b7bf](https://explorer-test.qday.info/tx/0x449f64cb890313a4df4a233b58f52ab143f63d97dcec9ff5d07a7cbb5b5db7bf)).

**Incident during this run.** Around 21:00 UTC, Aevum's RPC answered `eth_blockNumber` in under a second, but `eth_getTransactionCount` timed out after 30–40 s for every address.
- The "stop paying" transaction above was in fact mined, but the console reported a timeout.
- Retrying it closed an already-closed envelope, which is harmless ([0x92e8…49fa](https://explorer-test.qday.info/tx/0x92e8c05b2ab1ceff58c2c338443120869fb9f6d0be12f6a00f19c3f0e7cc49fa), 53,541 gas).
- The console now says that a timed-out transaction may still confirm, and links it, instead of reporting a failure.
- The facilitator now counts its own nonces after one query, so a settlement no longer waits on that call each time.

## Post-quantum protection for a campaign launched in the browser

[web-pq-campaign.json](results/live/web-pq-campaign.json):
1. The sponsor created an ML-DSA-65 key on its machine with `npx @firstcall/cli pq-key`.
2. It pasted only the key's hash into the launch page, which created [0xfD83…81bE](https://explorer-test.qday.info/address/0xfD8353dFa5424Eab12000d63E2aD5C1120f081bE).
3. `manage … protect` registered the verifier once the contract had checked a proof of possession on Aevum ([0x60f5…3f50](https://explorer-test.qday.info/tx/0x60f5b4d0349289ebd8808db112058a5b134468d97799f52a1fa02cedf8e43f50), 3,917,012 gas).
4. A `fund` without the seed was refused before sending. With it, both signatures were verified on-chain ([0x541d…dcc5](https://explorer-test.qday.info/tx/0x541de1b416d43201b08ed2ac5410297ec891c17d1990d6a63b51e4627adbdcc5), 3,912,601 gas).

The browser never saw the post-quantum key.

## Outside the repository

The packed `@firstcall/sdk` and `@firstcall/cli` 0.1.0 were installed with npm into empty projects ([sdk-fresh-project.json](results/live/sdk-fresh-project.json)):
- **A sponsored payment.** The example script took an agent from 0 tUSD8 to a sponsored Aevum Lookup on production ([0x2bcc…1126](https://explorer-test.qday.info/tx/0x2bccccc15792a9740fb22cc3de41be616b2ab7584b9721072d1e7260bbde1126)), with the merchant's signed receipt. The paid call took 10.0 s, the whole script 16.6 s.
- **An independent check.** `npx firstcall verify` checked that payment.
- **A protected action.** The same CLI ran a hybrid `fund` on the demo campaign ([0x14e0…4c66](https://explorer-test.qday.info/tx/0x14e0c81679b83322e40bc4c3840e5ca5493d168fbc443fbabb6bd853f38e4c66)). On 11 December the published 0.1.1 packages were installed from npm into an empty project and made a sponsored payment on production for an agent holding nothing, confirmed by `npx @firstcall/cli@0.1.1 verify` ([sdk-0.1.1-fresh-project.json](results/live/sdk-0.1.1-fresh-project.json)).

## Accounting at one block

The console's numbers are pinned to the explorer block they were read at (`atBlock`). `pnpm verify <campaign> --to-block <atBlock>` rebuilds them from raw RPC logs and calldata, with balances read at that block. At block 5,363,199 both gave:
- 25 sponsored purchases;
- 0.34 tUSD8 spent;
- 13 activated agents;
- 2 verified self-paid purchases;
- 2.66 tUSD8 unused.

### Keeping the judges' link private

The replacement judges' invite is stored only in `deployments/invites/` (git-ignored) and is shared outside the repository. On 10 December it was searched for, by its invite code and signature, in:
- every commit in the git history;
- every non-ignored file;
- the web build output;
- the published npm packages;
- the production HTML and all 19 JavaScript files it loads.

It was in none of them. The deploy script now also leaves `deployments/invites/` out of what it uploads.

## Who made these purchases

| Source | What it is | Purchases |
|---|---|---|
| Our test agents | Keys we generated, run by the CLI, scenario scripts, the hosted app and our browser tests | Nearly all of them |
| Examiner, round 1 | A separate agent, independent of the implementation, with a key it generated | 2 sponsored, on the demo campaign: [0xe3ad…a21d](https://explorer-test.qday.info/tx/0xe3ad907f9252ea3bc7fa1c992798cf0066ebd51db44ea33d576eee5338aaa21d), [0x185b…b9b9](https://explorer-test.qday.info/tx/0x185b83644795cb35535c0837b776c4942f65ac12ef531ab693092d954361b9b9) |
| Examiner, round 2 | A separate agent; it requested 3 vouchers only to measure the rate limit | 0 |
| Invited reviewer | An outside reviewer we asked to try the live app in a fresh browser | 2 sponsored: [0x1902…34e0](https://explorer-test.qday.info/tx/0x1902a275d96f88dbe144bca95ee65a4c310cba7bf33a383c80b8afd0b61b34e0), [0xaffc…b1d1](https://explorer-test.qday.info/tx/0xaffcef501bac4e6776ed15e2d4c8f200e6b664e27a2e9d4f3959e59138e7b1d1) |
| Organic users or merchants | — | None yet |

## Alternatives, measured where we could

| | Send tUSD8 to each agent | Merchant free tier (API keys) | Charge, then rebate | Firstcall campaign |
|---|---|---|---|---|
| Sponsor setup | One transfer per agent, up front | Not possible for a third party | The merchant's own rebate system | Two transactions (approve, create: about 3.2M gas) for any number of agents; invite links are off-chain signatures |
| Merchant changes | None | Sign-up, keys, quotas | Rebate accounting | None: standard x402 |
| Agent needs | A wallet | An account | Funds before the first call | A key; 0 tUSD8, 0 gas |
| Cost per first call | Transfer gas + the price | The merchant's serving cost | The price, refunded later | The price; settlement gas of 110–143k, paid by the merchant's facilitator |
| Most a sponsor can lose | Everything sent, spendable anywhere | — | — | Each merchant's envelope balance, payable only to that merchant |
| Unused funds | Stay with the agents | — | — | Return to the sponsor's fixed home, by anyone after the end |
| Settlement time | One block | Instant (no settlement) | Two settlements | One settlement; see [Performance](#performance) |

## Performance

The figures are wall-clock times against the production deployment, measured from the builder's connection in West Africa.

**Before** ([baseline](results/perf/)):

| Measurement | Result |
|---|---|
| Home page, cold | 42.0 s, because the page waited for the ledger to be rebuilt |
| `/api/ledger`, cold | 28.6 s |
| Warm pages | 0.4–0.7 s |
| Agent run, end to end | 80 s |
| Lookup, from plan to paid | 39.5 s |
| Extract, from plan to paid | 31.7 s |

**Changes:**
- The home page is static; its live stats load afterwards and show their age.
- The ledger is cached for 15 s and served stale while it refreshes. It is read through the explorer's index with bounded parallelism, and each settlement's calldata is decoded once.
- The CDN caches `/api/ledger`.
- Merchants call the facilitator in-process rather than over HTTP. Transaction receipts are polled every 0.5 s, and reads are batched through Multicall3.
- Merchants return `Server-Timing`, broken down into verify, service, settle and receipt.

None of the changes skip a check. Verification, authorization and retry reconciliation are unchanged.

**After**, on production, measured with [`scripts/validation/perf.mjs`](../scripts/validation/perf.mjs): every target 5 times, first request and min / median / max, failures counted ([results](results/perf/)).

| Measurement | Before | After (commit 2d44b38, 65 requests, 0 failures) |
|---|---|---|
| Home page | 42.0 s cold, 0.6 s warm | 0.69 s first, 0.16 s median |
| Other pages | 0.4–0.9 s | 0.15–0.51 s first, 0.13–0.16 s median; campaign console 1.1 s first, 0.27 s median |
| `/api/ledger`, demo campaign | 28.6 s cold | 0.17 s median (cached at the edge; the summary carries its block and age) |
| `/api/ledger`, a campaign not yet indexed | could exceed the 60 s function limit | 2.2 s first read; a campaign that takes longer answers "indexing" within 8 s and the page retries |
| Purchase history, one page of 20 | the whole history in one response | 0.15 s median |

"First" is the first request of each series, not a guaranteed serverless cold start.

**The agent workflow** (a fresh key holding nothing, buying both services) on production, three runs 65 s apart ([agent-prod-72b0f43-*.json](results/perf/)):
- **Runs 1 and 2:** completed in 15.5 s and 16.7 s.
- **Run 3:** failed. Aevum's `eth_getTransactionCount` was timing out, so each settlement attempt took about 35 s. The agent re-sent the same signed payment twice, paid nothing twice, and stopped after three attempts.
- **Failure rate:** 1 of 3.

The before figure for a whole run was 80 s, with 39.5 s and 31.7 s per paid call. The payment processor now:
- counts its own nonces;
- takes the nonce from the explorer when the RPC stalls;
- reuses the last gas price.

With that, a payment settled locally during the same stall ([0xf62d…0828](https://explorer-test.qday.info/tx/0xf62d755813479e1d268b9a025b23fa1b80a30ff3a362d0ca02aa3e5faa5e0828)).

## Measured costs (Aevum, about 1 gwei)

| Operation | Gas |
|---|---|
| Sponsored settlement (tUSD8 transfer checked through the envelope's ERC-1271) | 109,460 – 143,335 |
| Campaign creation (treasury + 2 envelopes, funded) | ~3.13–3.19M |
| Pause / revoke issuer (ECDSA only) | ~30k |
| Close an envelope (ECDSA only) | 67,221 |
| Hybrid action (ECDSA + ML-DSA-65 verified on-chain) | ~3.83–3.86M |
| Open an envelope (hybrid, includes the clone) | ~4.05M |
| ML-DSA-65 verification alone (estimate, Shanghai) | ~3.8M |

## Incidents found while building (and fixed)

1. **Payment-id collision across merchants.** Nonces repeat across envelopes (tUSD8 scopes them per payer), so a payment id derived from the nonce alone collided. One merchant replayed another's cached response; the SDK accepted it because it did not yet check receipts. Fixed: the id covers payer + nonce, the cache is per merchant and per request, and the SDK rejects any response whose receipt does not match the merchant, amount, request and body.
2. **Own-funds budget forgotten after a restart.** Own-funds spending was tracked in memory. Fixed: it is derived from the journal, counting only nonces tUSD8 shows as used.
3. **Self-paid redelivery after a cache reset.** It now requires the merchant's own signed receipt for the same request and settlement.
4. **Aevum's block time runs behind wall-clock time** (we observed 496 s). Payment windows computed from block time were already expired by the facilitator's clock. Fixed: windows use wall-clock time; tUSD8 only requires `block.timestamp < validBefore`.
5. **A recovery destination equal to the operational key.** It let a stolen owner key route funds to itself through `returnHome`. Fixed in factory v2: home must be independent of the owner, at creation, at `setHome` and at owner rotation.
