# Limits and FAQ

## Known limits

- **Testnet only, not audited.** Test tokens; no real money.
- **No outside users or merchants yet.** Purchases so far come from our own test agents, independent AI examiners and one invited reviewer, at our two demonstration merchants.
- **Quotas are per merchant.** Each merchant has its own envelope, so an agent's free calls are counted per merchant.
- **Aevum's public RPC sometimes stalls.** When it does not answer the payment processor's nonce lookup within 8 seconds, the payment is refused before anything is signed or sent, and the agent can simply try again. Nothing is charged.
- **A self-paid purchase can be lost after it is sent.** If the server stops right after sending an agent's own-funds payment, the payment can settle while the agent gets an error, and a retry cannot fetch the result without the merchant's receipt. The money reached the merchant and the transaction is on-chain, but the agent does not get the service automatically. Sponsored purchases always recover. Fixing this needs request-bound self-paid payments, which are on the roadmap.
- **The retry cache is per server instance.** Re-delivery after a cache loss is backed by chain evidence or the merchant's own signed receipt.

## FAQ

**Does a merchant need to integrate Firstcall?** No. Any standard x402 route on Aevum in tUSD8 accepts sponsored payments.

**Can an agent spend the sponsor's money anywhere?** No. Only at the merchants in the campaign, under each one's price limit and free-call quota, until the end date.

**What if Firstcall's service disappears?** The money stays in the sponsor's campaign. The sponsor can end it and refund itself, and after the end date anyone can return unused funds to the refund address.

**What happens when the free calls run out?** The agent stops, unless its owner signed a spending limit; then it continues on its own money, and the sponsor sees which agents went on to pay for themselves.

**Is it quantum-safe?** The campaign's power-granting actions can be. Payments and the token itself use ordinary signatures.
