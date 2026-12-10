# Sponsored payment example

An agent with a brand-new key (0 tUSD8, 0 gas) gets an access pass from a Firstcall campaign and buys one call from an x402 merchant on QDay Aevum. The campaign pays.

```bash
npm install
node index.mjs                      # the public demo campaign
node index.mjs "<invite link>"      # a sponsor's campaign, from its invite link
```

It prints the settlement transaction, the merchant's signed receipt and a link to check the payment yourself.
