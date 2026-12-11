# For merchants

**You change nothing.** A standard x402 v2 route that asks for tUSD8 on `eip155:44005` already accepts sponsored agents: the official facilitator settles payments from contract payers such as campaign envelopes.

To be in a campaign, give the sponsor your pay-to address. Its budget, price limit and free-call quota for you are set in the campaign.

## A complete merchant

The [Developers page](/developers) has a single-file merchant with the official x402 packages and an in-process facilitator: copy it, set your pay-to address and a facilitator key funded with a little tQDAY, and run it.

Keep your price at or below the campaign's price limit for you; a sponsored payment above it is refused by the envelope.

## Optional: receipts and request binding

Firstcall's own merchants do two more things, both available from `@firstcall/sdk`:
- **Check the request hash.** A sponsored payment names the exact request it pays for; refusing a mismatch stops a payment being reused for a different request.
- **Sign delivery receipts** (`signDeliveryReceipt`). An EIP-712 receipt that binds merchant, amount, payer, agent, request, response and settlement transaction. Agents check it, and it lets a merchant re-serve a paid request without charging again.

See [`apps/web/src/server/paid.ts`](https://github.com/Femtech-web/firstcall/blob/main/apps/web/src/server/paid.ts) for the reference implementation.
