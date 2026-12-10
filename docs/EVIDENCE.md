# Evidence matrix

Every acceptance criterion in [SPEC.md](SPEC.md) §10, with how it is checked, the live evidence on Aevum testnet (chain 44005), the measured result, and what it does not prove. All transactions are on <https://explorer-test.qday.info>. Recorded runs are in [`docs/results/`](results/); `pnpm verify demo` rebuilds the accounting from chain data with no keys.

Scope: every live run used our own wallets: test agents, a test owner and our two demonstration merchants. This is evidence that the mechanism works, not that anyone wants it.

## Contracts (source-verified on the explorer)

| Contract | Address | Notes |
|---|---|---|
| CampaignFactory v2 | [0x27b2a9c9…1de1](https://explorer-test.qday.info/address/0x27b2a9c9e85982D52aecE201DD82C71496651de1) | Deployed in [0xe458…bad3](https://explorer-test.qday.info/tx/0xe45841dd026aa9b822f7fb2a3104f8ce9ff534e7fc5bd777bf51c5203bf5bad3) |
| MerchantEnvelope (implementation) | [0x192a281f…e877](https://explorer-test.qday.info/address/0x192a281fb942Cb8bD11c21b9093F313799b7e877) | Envelopes are EIP-1167 clones of it |
| Demo campaign treasury | [0x8Aa77FB0…0DfB](https://explorer-test.qday.info/address/0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB) | Created in [0x1241…ac0b](https://explorer-test.qday.info/tx/0x1241196b684bcfa2c73cf79545a2e9cd0fbe275fa9b6e2c5af86d34bfca7ac0b) |
| ML-DSA-65 verifier (eth-act bytecode, unmodified) | [0x481f0779…6530](https://explorer-test.qday.info/address/0x481f077908e9f3a12b0d86272baf892194f06530) | keccak of code `0x4ee1e67b…aa01`, equal to upstream `MlDsaOpt/65/opt.hex` |
| IPQVerifier adapter | [0xbbc2b6e9…8415](https://explorer-test.qday.info/address/0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415) | Fails closed; 8M gas cap per verification |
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
| AC-8 | Revocation | Forge `test_revokeIsCheapAndKillsVouchers`; live (`packages/ops/src/authority-live.ts`) | `revokeIssuer` [0x10bc…e798](https://explorer-test.qday.info/tx/0x10bc853dbba3386a4a52dc80e09679c45d8ff5738d7d9196b5cd8c6c600de798), 30,167 gas; the same voucher then fails the official facilitator's verify | PASS | — |
| AC-9 | Replacement needs hybrid | Forge `test_appointNeedsHybridAndOldVouchersStayDead`; live | ECDSA only, reverted: [0x0346…0a98](https://explorer-test.qday.info/tx/0x03463ca204ff95a4ed719330042232544638402aaa4a0b2a5b99c307cab00a98). ECDSA + ML-DSA-65: [0x5076…769a](https://explorer-test.qday.info/tx/0x50762c074c82fcedbd37e7e001b7b69d070a3efe40300fd9745b8ee5de3c769a) (3,832,198 gas). The old-epoch voucher stays dead | PASS | — |
| AC-10 | Pause / unpause asymmetry | Forge `test_pauseIsCheapAndBlocksRedemptions`, `test_unpauseNeedsHybrid`; live | Pause [0x634f…81cf](https://explorer-test.qday.info/tx/0x634f061992d9bd7789e6b39318b8e2327a85a54db1716c3778fcd7ceddc481cf) (29,777 gas); ECDSA-only unpause reverted [0x4ff7…4722](https://explorer-test.qday.info/tx/0x4ff7aa83abbd33fc626dfc965f9bf39757f78eeeb5141287b4da7929782d4722); hybrid unpause [0xfaa2…bf74](https://explorer-test.qday.info/tx/0xfaa2ad12857800b2a4afec6d834ba44ac62f0ac8c20ef315a37715ca759abf74) | PASS | — |
| AC-11 | Funds never locked | Forge `test_returnHome*`, `test_brokenVerifierNeverLocksFunds`, `test_stolenOwnerKeyCannotRouteFundsToItself`, `test_homeMustBeIndependentOfOwnerKey`; live (`return-home.ts`) | Lifecycle campaign, a non-owner after end + grace: 0.05 tUSD8 to the independent home `0xC46F…A6ca`, [0xf7e7…e84c](https://explorer-test.qday.info/tx/0xf7e7c9b8797b710d14677cf62832955e7b5bb33a7d612a7a8b68a2da4da6e84c) | PASS | The smoke campaign (factory v1) had home == owner. Its returnHome [0xce0c…0f85](https://explorer-test.qday.info/tx/0xce0c081759f746ea141e53efce64079c145bd8b65c1a9f3f4314db792a610f85) shows why v2 forbids that |
| AC-12 | Merchant exposure | Forge `test_merchantExposureCappedByEnvelope` (120 agents against a 1.00 envelope pay exactly 1.00); `pnpm verify` checks paid ≤ funded per envelope | Envelope balances on the campaign page | PASS | A colluding merchant can still take its whole envelope |
| AC-13 | No duplicate payment on retry | SDK reconciliation (`packages/sdk/src/reconcile.ts`); live rerun check (`rerun-check.ts`) after the merchant's cache was wiped | All 4 paid requests (3 sponsored + 1 self-paid) served again under their original txs (`demo-rerun-agent-4.json`); balances unchanged | PASS | One settlement per request. A cold-cache redelivery re-runs the service, without charging. If the agent loses both journal and receipts, the on-chain nonce still prevents a double charge, but the result cannot be collected again |
| AC-14 | No silent own-funds spending | Conversion run (`conversion.ts`) | Quota spent and no authorization: refused, nothing moved. Unauthorized merchant: refused. Over the authorized total: refused | PASS | Enforced by the SDK and by the official x402 client's spend controls; the on-chain ceiling is the agent wallet's balance |
| AC-15 | Self-paid purchase attributed | `pnpm verify` and the campaign page | Agent `0xf280…2877`: activation [0xf3ba…18e6](https://explorer-test.qday.info/tx/0xf3baf07b567473ca1acd8f45a846c273eee929e3d2f8e8c2075651f238c018e6), owner funding [0x5497…c783](https://explorer-test.qday.info/tx/0x54972a76cea4fc9711cdec573385e0d75cb79ad92d4accaa25d352405e33c783), self-paid x402 payment [0xd9d4…993c](https://explorer-test.qday.info/tx/0xd9d41ab4cf0cd5e1b086b9007d59ba1960172c7992808101dea2ffba1d19993c) | PASS | "Verified self-paid" means an EIP-3009 x402 payment from the activated agent's address. It is never called organic: we funded it |
| AC-16 | Receipts | Merchant-signed EIP-712 delivery receipt (`packages/sdk/src/receipt.ts`) binding merchant, asset, amount, payer, beneficiary, request hash, response hash, tx, payment id; checked by the SDK before accepting a response and by `pnpm verify` | In every recorded run file | PASS | The official offer-receipt binds less (x402 #3006), so we add ours alongside it |
| AC-17 | Reproducible accounting | `pnpm verify demo` (raw RPC logs + calldata decoding, no keys) vs the campaign page (explorer index) | Both report the same sponsored purchases, activations and self-paid purchases | PASS | The page reads the explorer's index for speed; `verify` is authoritative |
| AC-18 | Shanghai safety | `scripts/ops/check-shanghai.sh` (no MCOPY/TLOAD/TSTORE/BLOB* in runtime bytecode) | Clean for all four Firstcall contracts | PASS | The eth-act verifier contains MCOPY on a key-determined path: see [PQ.md](PQ.md) |
| AC-19 | Verified source | `forge verify-contract` on Blockscout | Factory, envelope implementation, demo treasury, adapter: "Pass - Verified" | PASS | The verifier bytecode is raw bytecode (no Solidity source); its identity is shown by hash |
| AC-20 | Fresh setup | README steps from a clean copy | See the examiner report | See [examiner/REPORT.md](../examiner/REPORT.md) | — |
| AC-21 | Independent examination | A separate agent with only SPEC.md, the addresses and the live service; its own tools in `examiner/` | [examiner/REPORT.md](../examiner/REPORT.md) | See report | — |
| AC-22 | Honest claims | Review of README, site and docs | — | Self-assessed; also part of the examiner's scope | — |

## Measured costs (Aevum, about 1 gwei)

| Operation | Gas |
|---|---|
| Sponsored settlement (tUSD8 transfer checked through the envelope's ERC-1271) | 109,460 – 143,335 |
| Campaign creation (treasury + 2 envelopes, funded) | ~3.13–3.19M |
| Pause / revoke issuer (ECDSA only) | ~30k |
| Hybrid action (ECDSA + ML-DSA-65 verified on-chain) | ~3.83–3.86M |
| ML-DSA-65 verification alone (estimate, Shanghai) | ~3.8M |

## Incidents found while building (and fixed)

1. **Payment-id collision across merchants.** Nonces repeat across envelopes (tUSD8 scopes them per payer), so a payment id derived from the nonce alone collided. One merchant replayed another's cached response; the SDK accepted it because it did not yet check receipts. Fixed: the id covers payer + nonce, the cache is per merchant and per request, and the SDK rejects any response whose receipt does not match the merchant, amount, request and body.
2. **Own-funds budget forgotten after a restart.** Own-funds spending was tracked in memory. Fixed: it is derived from the journal, counting only nonces tUSD8 shows as used.
3. **Self-paid redelivery after a cache reset.** It now requires the merchant's own signed receipt for the same request and settlement.
4. **Aevum's block time runs behind wall-clock time** (we observed 496 s). Payment windows computed from block time were already expired by the facilitator's clock. Fixed: windows use wall-clock time; tUSD8 only requires `block.timestamp < validBefore`.
5. **A recovery destination equal to the operational key.** It let a stolen owner key route funds to itself through `returnHome`. Fixed in factory v2: home must be independent of the owner, at creation, at `setHome` and at owner rotation.
