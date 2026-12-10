<div align="center">

<img src="docs/media/logo.svg" width="72" height="72" alt="Firstcall logo" />

# Firstcall

**The first call is on us.** Customer acquisition for agent commerce on QDay.

### A sponsor pays for a new AI agent's first purchases from standard x402 merchants on Aevum.
**The sponsor's rules are enforced by the token itself, merchants change nothing, and every purchase can be checked from the chain.**

[Live app](https://firstcall-two.vercel.app) · [Try it as an agent](https://firstcall-two.vercel.app/try) · [Launch a campaign](https://firstcall-two.vercel.app/sponsor) · [Campaigns](https://firstcall-two.vercel.app/campaign) · [Verify a purchase](https://firstcall-two.vercel.app/verify) · [Developers](https://firstcall-two.vercel.app/developers) · [SDK](https://www.npmjs.com/package/@firstcall/sdk) and [CLI](https://www.npmjs.com/package/@firstcall/cli) on npm

[![CI](https://github.com/Femtech-web/firstcall/actions/workflows/ci.yml/badge.svg)](https://github.com/Femtech-web/firstcall/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-f6b24e)](LICENSE)
[![npm](https://img.shields.io/npm/v/@firstcall/sdk?label=%40firstcall%2Fsdk&color=f6b24e)](https://www.npmjs.com/package/@firstcall/sdk)
[![npm](https://img.shields.io/npm/v/@firstcall/cli?label=%40firstcall%2Fcli&color=f6b24e)](https://www.npmjs.com/package/@firstcall/cli)
![Tests](https://img.shields.io/badge/tests-58%20passing-f6b24e)
![Live check](https://img.shields.io/badge/live%20check-13%2F13-5bd6a1)
![Examiners](https://img.shields.io/badge/independent%20examiners-2×%20PASS-5bd6a1)
![Aevum](https://img.shields.io/badge/QDay%20Aevum-x402%20·%20tUSD8%20·%20ML--DSA--65-5bd6a1)

**QDay Aevum Builder Challenge #1** · Aevum testnet (chain 44005) · test tokens only · not audited

</div>

![Firstcall](docs/media/home-desktop.png)

## The problem

x402 removes the sign-up: an agent pays per call. That also removes the free trial, the main way an API wins customers. Operators are rebuilding trials privately ([x402 #4254](https://github.com/x402-foundation/x402/issues/4254)), and none of the patterns hold up:
- **Charge first, rebate later.** The agent needs funds before it can try anything, and can't check the rebate is real.
- **Signature-keyed free calls.** Farmable. One operator reports 78% of 3,248 trial wallets never came back and **3 ever paid**.
- **A sponsor's hot key signing each payment.** Whoever steals it spends the budget anywhere; eligibility and fraud are left to each implementation ([#4548](https://github.com/x402-foundation/x402/issues/4548)).

On QDay a new agent also starts with no tUSD8 and no gas, and a new merchant starts with no customers.

## What Firstcall does

**A campaign contract becomes the x402 payer for an agent's first calls, and the token asks it before every payment.**

1. **A sponsor launches a campaign.** It may be an ecosystem fund, an agent platform or a merchant. It chooses:
   - the merchants, each with its own allocation;
   - a price cap per call;
   - the calls each agent gets;
   - an end date;
   - a **home** address for unused funds, which must differ from its operational key.
2. **New agents get vouchers** from the sponsor's issuer, off-chain and free. The sponsor controls eligibility with an invite code or a signed invite link.
3. **The agent calls a standard x402 merchant**, holding nothing. The SDK builds a normal `exact` payment whose payer is the campaign's **envelope** for that merchant. tUSD8 asks the envelope, through ERC-1271, whether the payment is allowed.
4. **The merchant is paid** through the official facilitator. It returns the result with a signed delivery receipt.
5. **The sponsor sees what it bought:**
   - sponsored purchases and activated agents;
   - purchases those agents later paid for themselves, kept apart from sponsored ones.
6. **When the sponsorship runs out, the agent stops** unless its owner signed a spend authorization. There is no silent spending.

![How Firstcall works: the sponsor's issuer gives an agent a voucher, the agent pays a standard x402 merchant with the campaign envelope as payer, the official facilitator settles, and tUSD8 asks the envelope through ERC-1271 before moving any money](docs/media/how-it-works.png)

The envelope approves a payment only if every rule holds ([`MerchantEnvelope.sol`](contracts/evm/src/MerchantEnvelope.sol)):

```solidity
function isValidSignature(bytes32 hash, bytes calldata signature) external view returns (bytes4) {
    if (closed) return INVALID;
    Redemption memory r = abi.decode(signature, (Redemption));
    (bool active, address issuer, uint64 issuerEpoch, uint64 end) = ICampaignState(treasury).redemptionState();
    if (!active) return INVALID;
    if (authorizationDigest(r) != hash) return INVALID;           // token, payer, this merchant, amount, window, nonce
    if (r.value == 0 || r.value > maxPerCall) return INVALID;     // price cap
    if (r.index >= usesPerAgent) return INVALID;                  // quota: nonce = keccak(treasury, agent, index)
    if (block.timestamp > r.voucherExpiry) return INVALID;
    if (r.validBefore > r.voucherExpiry || r.validBefore > end) return INVALID;
    // the voucher is from the current issuer, and the agent signed this exact request
    ...
    return MAGIC;
}
```

Because the check runs inside tUSD8's own signature verification, a facilitator that skips its checks, or anyone submitting straight to the token, is refused just the same.

## For judges

**Check every public claim in one command**, from a clone, with Node 20+, nothing to install, no account and no key:

```bash
node scripts/check-live.mjs
```

It reads Aevum and the live site and prints one `PASS` line per claim:
- the ML-DSA-65 verifier is the upstream bytecode, unmodified;
- Firstcall's contracts use no opcode Aevum lacks;
- the demo campaign is in hybrid mode with an independent home and a bounded public budget;
- every recorded authority transaction ended as claimed, the refusals included;
- every sponsored purchase is a tUSD8 EIP-3009 settlement paid by a campaign envelope, with its nonce spent;
- the ledger's totals equal what the envelopes paid;
- the merchants answer unpaid calls with a standard x402 402.

**Five minutes, no wallet:**
1. **[Try it as an agent](https://firstcall-two.vercel.app/try).** Your browser creates an agent holding **0 tUSD8 and 0 tQDAY**, which vets a counterparty by buying two paid services. You get the brief, with sources, limitations and receipts, and its balance is still 0 and 0. The submission also gives judges a private link to their own campaign, so a busy public demo can't use up their budget.
2. **[Verify](https://firstcall-two.vercel.app/verify).** Follow any "verify this purchase" link. Your browser decodes the settlement from Aevum: the campaign, merchant, agent, the request the agent signed for, and its quota slot.
3. **[The campaign console](https://firstcall-two.vercel.app/campaign).** What the sponsor bought, each merchant's exposure, the authority state, and the owner controls.

The proof matrix against the seven judging criteria is in [docs/JUDGING.md](docs/JUDGING.md).

## Proven on Aevum

Every row has its transactions in [docs/EVIDENCE.md](docs/EVIDENCE.md), mapped to 22 acceptance criteria.

| Claim | Result on Aevum |
|---|---|
| Agents with nothing can buy | Agents holding 0 tQDAY and 0 tUSD8 bought an address lookup and a page extract, from the CLI, the hosted app and the browser |
| The token enforces the rules | A wrong destination, an over-cap amount, a forged voucher and an exhausted quota were sent **straight to tUSD8**, skipping the facilitator, and were mined as **reverted** |
| Removing power is cheap; granting it is not | Pause and revoke cost about 30k gas with ECDSA alone. Unpause, appoint issuer and withdraw with ECDSA alone were **reverted**; with ECDSA + ML-DSA-65 verified on-chain they succeeded (about 3.83M gas each) |
| Funds never lock | After a campaign ended, a **stranger** sent its unused funds to the sponsor's independent home |
| Retries never pay twice | With the merchant's cache wiped, four paid requests were re-served under their original transactions; no balance moved |
| Own funds need permission | Without the owner's authorization the agent stopped. With it, it made one self-paid purchase, attributed to the same agent |
| Bounded public budget | The demo envelopes were closed and reopened smaller (0.80 + 0.40 tUSD8); 1.49 tUSD8 stays in the treasury and needs ECDSA + ML-DSA-65 to release |
| Reproducible accounting | The console's numbers are pinned to an Aevum block; `pnpm verify demo --to-block <that block>` rebuilds them from raw chain data with no keys, and they match exactly |
| The sponsor's whole lifecycle, in the browser | Launch, invite link, an invited agent buying, pause (agents refused), resume, stop approving agents (refused), approve again, add money, give a merchant more, stop paying a merchant, end and refund: one wallet confirmation each ([record](docs/results/live/web-lifecycle.json)) |
| Post-quantum protection for a web-launched campaign | The ML-DSA-65 key is made on the sponsor's machine with `npx @firstcall/cli pq-key`; only its hash goes into the launch page; `protect` registers the verifier after an on-chain proof of possession; protected actions are refused without the key and succeed with it ([record](docs/results/live/web-pq-campaign.json)) |
| Works outside this repository | `@firstcall/sdk` from npm, in an empty project, took an agent with 0 tUSD8 to a sponsored payment on production; `npx @firstcall/cli verify` checked it ([record](docs/results/live/sdk-fresh-project.json)) |

**Who ran these.** Almost every purchase was made by our own test agents, buying from our two demonstration merchants. The first independent examiner bought both services with a key it generated. An outside reviewer ran a fresh agent in a browser at our request: [lookup](https://explorer-test.qday.info/tx/0x1902a275d96f88dbe144bca95ee65a4c310cba7bf33a383c80b8afd0b61b34e0), [extract](https://explorer-test.qday.info/tx/0xaffcef501bac4e6776ed15e2d4c8f200e6b664e27a2e9d4f3959e59138e7b1d1). **None of this is organic demand**, and no merchant has been independently onboarded yet.

## How it works

![Firstcall system design: off-chain, the sponsor keeps its ECDSA and ML-DSA-65 keys and uses the console or CLI, the Firstcall service runs the issuer, facilitator and two demo merchants, the agent uses the SDK, and anyone can re-check; on-chain, the campaign treasury funds one envelope per merchant, verifies ML-DSA-65 for power-granting actions, returns unused funds only to the home address, and tUSD8 asks the envelope before paying a merchant](docs/media/system-design.png)

The diagrams are drawn from [`docs/diagrams/diagrams.html`](docs/diagrams/diagrams.html).

- **One envelope per merchant.** Each is a small clone holding that merchant's allocation. Its balance is the most that merchant can ever receive, so a colluding merchant can take at most its own envelope.
- **Quotas live in the token.** The payment nonce is `keccak(treasury, agent, index)` with `index < usesPerAgent`. tUSD8's own nonce registry stops reuse, so no per-agent state is needed.
- **Asymmetric authority.** Pausing, revoking the issuer, closing an envelope and returning funds home need only the owner's ECDSA key. Unpausing, appointing an issuer, funding, opening, extending and withdrawing also need an ML-DSA-65 signature, verified on Aevum by formally verified bytecode. A stolen ECDSA key can stop the campaign but can only move money to the fixed home.
- **No duplicate payments.** The SDK journals every signed payment. After a timeout or crash it collects or re-sends the same payment rather than signing a new one, and merchants re-serve a paid request without charging again.
- **Receipts that bind.** The merchant's EIP-712 delivery receipt binds the merchant, amount, payer, agent, request hash, response hash and settlement transaction. The official x402 receipt binds less ([x402 #3006](https://github.com/x402-foundation/x402/issues/3006)).

## What it uses on QDay

| QDay component | How Firstcall uses it |
|---|---|
| **tUSD8** | The settlement asset. Its EIP-3009 `transferWithAuthorization(…, bytes)` calls ERC-1271 on contract payers; that is where the sponsor's rules run |
| **x402 on Aevum** | Official `@x402/*` 2.33.0 packages for the merchants, the facilitator and the agent's client, unmodified |
| **Post-quantum** | ML-DSA-65 (FIPS 204) on the treasury's power-granting actions, verified on-chain by [eth-act/ml-dsa-fv](https://github.com/eth-act/ml-dsa-fv) bytecode (Lean-proved, unmodified), with proof of possession at registration. See [docs/PQ.md](docs/PQ.md) |
| **Aevum's EVM** | Shanghai-safe contracts (no MCOPY or TSTORE), checked opcode by opcode; payment windows use wall-clock time because Aevum's block time runs about 8 minutes behind |

## For builders

- **Merchants change nothing.** A standard x402 v2 route on `eip155:44005` in tUSD8 accepts sponsored agents as-is: the official facilitator already settles for contract payers. Optionally, check the request hash and sign delivery receipts, as our merchants do ([`paid.ts`](apps/web/src/server/paid.ts)).
- **Agents get a fetch.** `npm install @firstcall/sdk viem`. `createFirstcallFetch` from [`@firstcall/sdk`](https://www.npmjs.com/package/@firstcall/sdk) pays from the sponsor's campaign on HTTP 402, never twice for one request, and from the agent's own funds only under an owner-signed spend authorization.
- **Sponsors** launch and run campaigns in the [web console](https://firstcall-two.vercel.app/sponsor). Actions that need the post-quantum key run on the sponsor's own machine with the published CLI, with no clone needed: `npx @firstcall/cli manage <campaign> protect | fund | unpause | …`. Anyone can run `npx @firstcall/cli verify <tx>`.
- **A runnable example**, [`examples/sponsored-payment`](examples/sponsored-payment), installs the SDK from npm and makes one sponsored payment.

The [developers page](https://firstcall-two.vercel.app/developers) has the merchant route, the agent quickstart, the CLI and the API.

## Checked and attacked

- **Contracts: 38 Foundry tests.** They cover every redemption rule, the authority lifecycle, exposure with 120 agents, fuzzing, a broken verifier that must never lock funds, and the examiner's fixes.
- **SDK: 17 tests.** They cover retry plans after crashes and timeouts, receipt mismatches, request binding and the own-funds rules.
- **Web: 3 tests.** They cover the SSRF guard on the page-extract merchant.
- **Two independent examiners**, separate agents that wrote their own tools ([examiner/](examiner/README.md)). Both rated it **PASS (strong)**, with no critical or high findings:
  - Round 1 made about 40 bypass attempts on a fork of the live contracts, including replays of the real ML-DSA-65 signatures, and rebuilt the accounting independently, matching to the unit.
  - Round 2 attacked the services: SSRF, malformed input, concurrent redemption, receipt replay, restarts, compromised keys and Sybil vouchers.
  - It also traced the live ML-DSA-65 verification on a Shanghai node: **0 MCOPY executions**.
  - Every finding is fixed, and the retests are listed.
- **The deployed contracts are the reviewed code.** `make match-bytecode` compares the factory, envelope implementation, both v3 treasuries and the verifier adapter with this tree: byte-identical.
- **Bugs that live testing exposed, each fixed:**
  - payment ids collided across merchants;
  - the own-funds total was forgotten after a restart;
  - Aevum's clock lags wall-clock time.

  All are listed in [EVIDENCE.md](docs/EVIDENCE.md#incidents-found-while-building-and-fixed).
- **No secret in the repository.** Keys live in a git-ignored `.secrets/`. A gitleaks pre-commit hook and a CI scan of the full history enforce it.

## What you still trust

Firstcall bounds what each party can do. It does not remove every trust assumption:
- **Eligibility is the sponsor's policy.** A voucher or agent key does not prove a unique person; Sybil resistance comes from how vouchers are issued. The hosted issuer limits new agents per minute and per hour and stops admitting them once a campaign's on-chain spend in the last hour passes a cap. The envelope balances are the hard ceiling.
- **Merchants are bounded, not trusted.** A merchant colluding with fake agents can turn at most its own envelope into cash.
- **Post-quantum scope.** Only the treasury's power-granting actions are post-quantum protected. Payments, vouchers and tUSD8 itself use ECDSA. Firstcall is **not** quantum-resistant end to end.
- **The token's administrator** can pause or blacklist, as with any FiatToken.
- **Unaudited.** Testnet only.

## Run it from source

```bash
make install         # JS packages (Node 22, pnpm 10); Foundry for the contracts
make test            # 38 contract tests, then every TypeScript package: typecheck + tests
make check-shanghai  # no opcode Aevum lacks in Firstcall's bytecode
make match-bytecode  # the deployed contracts are byte-identical to this tree
make check-live      # every public claim, read live
make verify          # rebuild the demo campaign's accounting from raw chain data, no keys
make agent           # the counterparty-brief agent, with a fresh key that holds nothing
make hooks           # the pre-commit secret scan
```

| Suite | Tests |
|---|---:|
| Contracts: redemption rules, authority lifecycle, exposure, fuzz, examiner fixes | 38 |
| SDK: retries and reconciliation, receipts, vouchers, request binding, own-funds rules | 17 |
| Web: SSRF guard | 3 |

**Operating a campaign** needs funded keys in `.secrets/` (git-ignored; `pnpm firstcall keys <role…>` creates them and prints only addresses). `pnpm firstcall` lists the commands:

| Command | What it does |
|---|---|
| `create-campaign` | Create a campaign through the factory (`--budget --reserve --hours --pq`) |
| `manage` | Every owner action: `pause`, `revoke`, `close`, `return-home` (ECDSA) and `unpause`, `appoint`, `open`, `fund`, `limits`, `extend`, `withdraw` (ECDSA + ML-DSA-65) |
| `invite` | Sign an invite link with the owner's key |
| `status` | Wallet balances, a campaign's state and envelopes |
| `authority-live`, `conversion`, `rerun-check`, `fixcheck`, `g1-settle`, `pq-vectors` | The recorded live scenarios behind [EVIDENCE.md](docs/EVIDENCE.md) |

## Deployment

Aevum testnet (chain 44005). The factory, both treasuries and the adapter are source-verified on the [explorer](https://explorer-test.qday.info); the v3 envelope implementation shows the explorer's similar-contract match. `make match-bytecode` shows the v3 contracts and the adapter are this tree's code, byte for byte.

| Contract | Address |
|---|---|
| `CampaignFactory` (v3) | [`0xBd56F583383582c115bF7859fEaf4004C6eD7F1C`](https://explorer-test.qday.info/address/0xBd56F583383582c115bF7859fEaf4004C6eD7F1C) |
| `MerchantEnvelope` implementation (v3) | [`0xe6b712E9fF3e3c65826f409C9C6e3D1ee5CdBeE1`](https://explorer-test.qday.info/address/0xe6b712E9fF3e3c65826f409C9C6e3D1ee5CdBeE1) |
| `MlDsa65BytecodeVerifier` (adapter) | [`0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415`](https://explorer-test.qday.info/address/0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415) |
| ML-DSA-65 verifier (eth-act, unmodified) | [`0x481f077908e9f3a12b0d86272baf892194f06530`](https://explorer-test.qday.info/address/0x481f077908e9f3a12b0d86272baf892194f06530) |
| Demo campaign (hybrid, factory v2) | [`0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB`](https://explorer-test.qday.info/address/0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB) |
| Judges' campaign (factory v3) | [`0xB7233f3915A9aA759684acCC985939a6EF91aF66`](https://explorer-test.qday.info/address/0xB7233f3915A9aA759684acCC985939a6EF91aF66) |
| tUSD8 | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |

The demo campaign runs on factory v2 (source at commit `ab03221`), which lacks only the round-1 examiner fixes, all of them about closed envelopes. Every other record is in [`deployments/`](deployments/). The web app hosts the issuer, the official facilitator and two demonstration merchants, Page Extract and Aevum Lookup.

## Business model

- **The contracts take no fee.** Unused budget always returns to the sponsor's home.
- **The hosted service** (issuer, console, facilitator) would charge on **redeemed** spend, not deposits, or a flat fee per campaign. Performance pricing per verified self-paid purchase comes later.
- **Who pays:**
  - ecosystem funds that want activity at their merchants instead of farmable airdrops;
  - agent platforms onboarding users' agents;
  - merchants paying for their own trials.

## Limits

1. **No outside users or merchants yet.** All purchases come from our test agents, two examiners and one invited reviewer, at our two demonstration merchants.
2. **Quotas are per merchant.** tUSD8 counts nonces per payer and each merchant has its own envelope; the cross-merchant ceiling is the sum.
3. **Reopening an envelope** (a hybrid action) gives agents a fresh quota at that merchant. We did this once on the demo campaign to cut its public budget.
4. **The retry cache is per server instance.** Re-delivery after a cache loss is backed by chain evidence or the merchant's own signed receipt.
5. **Aevum's public RPC sometimes stalls.** On 10 December two calls (`eth_getTransactionCount` and `eth_gasPrice`) timed out for 30–45 s while the rest answered in about a second. The payment processor now works around both. A settlement can still fail during such a stall; the agent then re-sends the same signed payment and never pays twice.

## Roadmap

| When | What |
|---|---|
| Next | An independent merchant on a campaign, and conversion measured per cohort: how many sponsored agents later pay for themselves |
| Next | Eligibility plug-ins for the issuer: agent registries (ERC-8004), proof of a funded owner, platform attestations |
| Then | QDay's native ML-DSA precompile in place of the bytecode verifier, through the treasury's verifier slot (`setVerifier`, with proof of possession) |
| Then | Publish `@firstcall/sdk`, and a merchant middleware that signs delivery receipts |
| Later | Campaigns that pay per verified self-paid purchase, settled from the same ledger |

## Hackathon

- **Challenge:** QDay Aevum Builder Challenge #1. Agentic payments on Aevum.
- **Built during the challenge:** every commit is from 2026-12-10 on. None of the author's earlier code is used.
- **AI-assisted:** written with Claude Code. The examiners were separate agents with no access to the implementation's keys. The design, the scope and every decision on what to deploy and spend were the author's.
- **Libraries:** Solidity 0.8.28 with Foundry, forge-std and OpenZeppelin; TypeScript with viem, the official `@x402/*` packages and `@noble/post-quantum`; Next.js 16 and Tailwind 4. The ML-DSA-65 verifier bytecode is eth-act/ml-dsa-fv (Apache-2.0). Third-party notices are in [NOTICE.md](NOTICE.md).

## Repository

| Path | What |
|---|---|
| `contracts/evm/` | `CampaignFactory`, `CampaignTreasury`, `MerchantEnvelope`, `verifiers/MlDsa65BytecodeVerifier`, and the Foundry tests |
| `packages/sdk/` | `@firstcall/sdk`: vouchers, sponsored payments, request binding, retry reconciliation, own-funds authorization, delivery receipts, `createFirstcallFetch` |
| `packages/agent/` | The counterparty-brief agent; runs in the browser and as a CLI |
| `packages/ledger/` | Accounting rebuilt from raw chain data: `pnpm verify` |
| `packages/cli/` | `@firstcall/cli` on npm: verify purchases, inspect campaigns, invite links, owner actions, post-quantum keys |
| `apps/web/` | Next.js: home, launch, campaign console, try, verify, developers; the issuer, the official facilitator and two merchants |
| `apps/cli/` | `pnpm firstcall`: the operators' CLI for this deployment (keys in `.secrets/`) and the recorded live scenarios |
| `examples/` | A sponsored payment with the published SDK |
| `scripts/` | `check-live.mjs`, `deploy/`, `keys/`, `validation/` (Shanghai opcodes, bytecode match) |
| `deployments/` | Addresses, campaign records and invites |
| `docs/` | [SPEC](docs/SPEC.md), [EVIDENCE](docs/EVIDENCE.md), [JUDGING](docs/JUDGING.md), [PQ](docs/PQ.md), `diagrams/` (the source of the diagrams), and `results/`: every recorded live run |
| `examiner/` | Two independent examinations, with their own tools and reports |

## License

[MIT](LICENSE).
