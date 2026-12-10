# Judging Firstcall in three minutes

**One sentence:** a sponsor pays for a new AI agent's first purchases from standard x402 merchants on Aevum, with the rules enforced by tUSD8 through the campaign contract, and every result reproducible from chain data.

## 1. Watch an agent with zero balance buy (about 60 seconds)

1. Open <https://firstcall-two.vercel.app/try>. Your browser has just created a new agent key that holds **0 tUSD8 and 0 tQDAY**.
2. Press **Run the agent**. It gets a voucher, receives HTTP 402 from two merchants, signs sponsored payments, and gets both results. Each step links to its settlement on the Aevum explorer.
3. When it finishes, the page re-reads the agent's balances: still 0 and 0. The sponsor's envelopes paid the merchants.

Run it a few more times with the same agent: after 3 calls per merchant it stops. No owner has authorized it to spend its own funds, so it doesn't.

## 2. See what the sponsor bought (about 30 seconds)

Open <https://firstcall-two.vercel.app/campaign>:

- purchases decoded from settlement calldata (agent, request hash, quota use);
- envelopes, whose balance is each merchant's maximum exposure;
- self-paid purchases kept apart from sponsored ones;
- the authority state: hybrid ECDSA + ML-DSA-65.

Reproduce every number from raw chain data, with no keys:

```bash
pnpm install && pnpm verify demo
```

## 3. Check the controls (about 60 seconds)

The home page lists live transactions, each **mined on Aevum**:

- **Rules enforced by the token, not the facilitator.** A payment redirected to another address, an amount over the cap, a voucher not signed by the issuer, and an exhausted quota were each sent straight to tUSD8 and **reverted**.
- **Asymmetric authority.** Pause and revoke cost about 30k gas with ECDSA alone. Unpause, appoint issuer and withdraw with ECDSA alone **reverted**; with ECDSA + ML-DSA-65 (about 3.8M gas) they succeeded.
- **No locked funds.** After a campaign ended, a stranger sent its unused budget to the sponsor's independent home address.

The full mapping of acceptance criteria to tests and transactions is in [docs/EVIDENCE.md](docs/EVIDENCE.md).

## 4. What we do not claim

- No traction. These are our own test agents and our two demonstration merchants.
- An agent key is not a unique person. Sybil resistance is the sponsor's issuance policy.
- Quotas are per merchant.
- A colluding merchant can take at most its own envelope.
- Only the treasury is post-quantum protected.

See the README's "Security model and limits" section.

## Where to look in the code

- Payment rules: [`contracts/src/MerchantEnvelope.sol`](contracts/src/MerchantEnvelope.sol) `isValidSignature`.
- Authority lifecycle: [`contracts/src/CampaignTreasury.sol`](contracts/src/CampaignTreasury.sol).
- Agent payments, retries and own-funds rule: [`packages/sdk/src/client.ts`](packages/sdk/src/client.ts), [`reconcile.ts`](packages/sdk/src/reconcile.ts).
- Merchants on official x402 packages: [`apps/web/src/server/paid.ts`](apps/web/src/server/paid.ts).
- Independent examination: [`examiner/REPORT.md`](examiner/REPORT.md).
