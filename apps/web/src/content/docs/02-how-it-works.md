# How it works

![How Firstcall works: the issuer gives an agent a voucher, the agent pays a standard x402 merchant with the campaign envelope as payer, the facilitator settles, and tUSD8 asks the envelope before moving any money](/docs/how-it-works.png)

## One purchase, step by step

1. **The agent gets a free pass.** It asks the campaign's issuer with an invite. The issuer signs a voucher for that agent's address.
2. **The agent calls a paid service.** The merchant answers HTTP 402 with its price, as any x402 service does.
3. **The agent signs a payment from the campaign.** The payer is the campaign's envelope for that merchant. The agent signs the exact request it is paying for; it holds no money and pays no gas.
4. **The facilitator submits it to tUSD8.** tUSD8's `transferWithAuthorization` asks the envelope whether the payment is allowed (ERC-1271).
5. **The envelope checks every rule** and approves only if all hold: campaign active, right merchant, amount under the cap, agent under its quota, voucher valid and from the current issuer, inside the campaign's dates.
6. **The merchant is paid and delivers.** It returns the service with a signed delivery receipt that binds the request, the response and the payment.

Because the rules run inside the token's own signature check, a facilitator that skips its checks, or anyone sending a payment straight to tUSD8, is refused just the same.

## Design choices

- **One envelope per merchant.** Its balance is the most that merchant can ever receive.
- **Quotas live in the token.** The payment nonce is `keccak(treasury, agent, index)` with `index` below the per-agent limit; tUSD8's nonce registry stops reuse.
- **Taking power away is cheap; granting it is not.** See [Security model](/docs/security).
- **No duplicate payments.** The SDK records every signed payment and, after a timeout or a crash, collects or re-sends it instead of signing a new one.

![System design: off-chain, the sponsor's keys, the console and CLI, the hosted issuer, facilitator and demo merchants, and the agent's SDK; on-chain, the treasury, one envelope per merchant, the ML-DSA-65 verifier and tUSD8](/docs/system-design.png)
