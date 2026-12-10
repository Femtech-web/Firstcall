# Sponsored payment example

An agent with a brand-new key (0 tUSD8, 0 gas) gets an access pass from a Firstcall campaign and buys one call from an x402 merchant on QDay Aevum. The campaign pays.

```bash
npm install
node index.mjs                      # the public demo campaign
node index.mjs "<invite link>"      # a sponsor's campaign, from its invite link
```

It prints the settlement transaction, the merchant's signed receipt and a link to check the payment yourself.

The agent's throwaway key and its payment journal are kept in `agent-state.json`. If a payment doesn't complete (QDay's testnet is sometimes slow), run the same command again: it collects the payment if it settled late, or re-sends the same signed payment, and never pays twice. Delete `agent-state.json` to start over with a new agent. Each agent gets 3 free calls per merchant on the demo campaign.
