# Firstcall

**A sponsor pays for a new AI agent's first purchases from paid services on QDay. The sponsor's rules are enforced on-chain.**

A new restaurant sponsors a few meals so people can taste the food and come back as paying customers. Firstcall does the same for AI agents and the pay-per-request (x402) services they use. An invited agent gets a free pass, the sponsor pays for its first purchases, the business is paid in full in tUSD8, and the sponsor's rules decide exactly where the money can go.

![Who pays: the sponsor funds a campaign, the campaign pays the merchant within the sponsor's rules, and the agent gets the service for free](/docs/who-pays.png)

## Who it is for

| You are | Firstcall lets you |
|---|---|
| **A sponsor** (an ecosystem, a platform, a marketplace) | Fund a budget, choose the businesses, cap each purchase, limit free purchases per agent, set an end date, and see which agents later paid for themselves |
| **A merchant** (any x402 service) | Get paid in full for sponsored purchases, with no change to your standard x402 route |
| **An agent developer** | Give an agent with an empty wallet a way to try paid services, with a `fetch` that never pays twice |
| **Anyone** | Check every sponsored purchase straight from the chain |

## What is live

Everything runs on QDay's Aevum testnet (chain 44005) with test tokens:
- [Launch a campaign](/sponsor) from a browser wallet, and manage it from its campaign page.
- [Try it as an agent](/try): a new agent with no money and no gas buys two services in your browser.
- [Verify any purchase](/verify) from the chain.
- Install the SDK and CLI from npm: `@firstcall/sdk` and `@firstcall/cli`.

## Words used in these docs

- **tUSD8**: QDay's test dollar. Payments settle in it.
- **Campaign (treasury)**: the sponsor's budget, held in a contract the sponsor controls.
- **Envelope**: the part of a campaign's budget set aside for one merchant.
- **Voucher**: an agent's free pass, issued by the campaign's issuer.
- **Facilitator**: the standard x402 payment processor that submits a payment to the chain.
