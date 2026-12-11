# Security model

## Who holds the money

Not Firstcall. The budget sits in the campaign's own contract on Aevum, controlled by the sponsor's wallet. Firstcall's hosted service only hands out free passes. A pass can only buy from the businesses the sponsor approved, within its limits, and unused money can only go to the refund address fixed at launch.

## What each key can do

| Action | Standard campaign | With post-quantum protection |
|---|---|---|
| Pause, stop approving agents, stop paying a merchant, tighten limits, shorten, end and refund | Wallet key | Wallet key |
| Resume, approve an issuer, add money, open or fund a merchant, raise limits, extend | Wallet key | Wallet key **and** ML-DSA-65 key |
| Withdraw, change the refund address, change the verifier, hand over ownership | Wallet key | Wallet key **and** ML-DSA-65 key |

**If the wallet key is stolen:** in a standard campaign, the thief controls the campaign, including withdrawals. With post-quantum protection on, the thief can only stop things and send unused money to the refund address.

The ML-DSA-65 check runs on Aevum with formally verified bytecode ([eth-act/ml-dsa-fv](https://github.com/eth-act/ml-dsa-fv)), registered with an on-chain proof that the sponsor holds the key.

## Payments

- **Rules are enforced by the token.** tUSD8 asks the envelope before every sponsored transfer, so no server can bypass them.
- **Bounded exposure.** Each merchant can receive at most its envelope's balance, even if it colludes with fake agents.
- **No double payment.** One signed payment settles at most once (tUSD8's nonce), and the SDK never signs a second while the first may still settle.
- **Receipts that bind.** The merchant's delivery receipt names the request, the response and the settlement transaction.

## What you still trust

- **Eligibility is the sponsor's policy.** A voucher doesn't prove a unique person. The hosted issuer limits new agents and stops approving them once recent spending passes a cap; envelope balances are the hard ceiling.
- **Post-quantum scope.** Only the campaign's power-granting actions are post-quantum protected. Payments, vouchers and tUSD8 itself use ordinary signatures.
- **tUSD8's administrator** can pause or blacklist, as with any FiatToken.
- **Not audited.** Testnet only.
