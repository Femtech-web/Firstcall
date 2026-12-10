# @firstcall/sdk

Sponsored x402 payments for AI agents on QDay Aevum. A sponsor's [Firstcall](https://firstcall-two.vercel.app) campaign pays for an agent's first calls to pay-per-call (x402) services. This package gives the agent a `fetch` that handles HTTP 402 for it:
- It pays from the sponsor's campaign while the agent's access pass (a "voucher") allows.
- It never pays twice for the same request, even after a timeout or a crash.
- It pays from the agent's own wallet only within a spending limit its owner signed. Otherwise it stops.

Every payment settles in tUSD8 on Aevum testnet (chain 44005), through the standard x402 `exact` scheme.

```bash
npm install @firstcall/sdk viem
```

## Quickstart: a sponsored payment from an agent that holds nothing

```js
import { createPublicClient, http } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { AEVUM_RPC, MemoryJournal, aevum, createFirstcallFetch } from "@firstcall/sdk";

const BASE = "https://firstcall-two.vercel.app";
const publicClient = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC) });
const agent = privateKeyToAccount(generatePrivateKey()); // 0 tUSD8, 0 gas

// 1. Get an access pass from the campaign's issuer: an invite code, or a sponsor's signed invite link.
//    The public demo code gives each agent 3 free calls at each of two services (0.01 and 0.02 tUSD8).
const res = await fetch(`${BASE}/api/issuer/voucher`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ beneficiary: agent.address, invite: "firstcall-demo" }),
});
const { voucher, error } = await res.json();
if (!res.ok) throw new Error(error);

// 2. Use paidFetch like fetch.
const paidFetch = createFirstcallFetch({ publicClient, agent, voucher, journal: new MemoryJournal() });
const { response, payment } = await paidFetch(`${BASE}/api/m/aevum?address=0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b`);

console.log(response.status, await response.json());
console.log("paid by the sponsor:", payment?.mode === "sponsored", payment?.transaction);
console.log("check it:", `${BASE}/verify?tx=${payment?.transaction}`);
```

A runnable copy is in [`examples/sponsored-payment`](https://github.com/Femtech-web/Firstcall/tree/main/examples/sponsored-payment).

To use a sponsor's invite link (`…/try?c=…&code=…&l=…&e=…&s=…`), send its parts to the issuer:

```js
const u = new URL(inviteLink);
body: JSON.stringify({
  beneficiary: agent.address,
  invite: u.searchParams.get("code"),
  treasury: u.searchParams.get("c"),
  policy: { voucherLifetime: Number(u.searchParams.get("l")), expiry: Number(u.searchParams.get("e")), signature: u.searchParams.get("s") },
}),
```

## What `paidFetch` returns

`{ response, payment, stopped?, rejected? }`

| Field | Meaning |
|---|---|
| `response` | The merchant's HTTP response. |
| `payment` | What was paid: `mode` (`"sponsored"` or `"own-funds"`), `amount` (tUSD8 base units, 6 decimals), `merchant`, `payer`, `transaction`, `requestHash`, and the merchant's signed delivery `receipt`. `null` if nothing was paid. |
| `stopped` | Why it did not pay, for example the free calls at this merchant are used up and no owner authorized own funds. |
| `notSettled` | The merchant did not complete a payment the agent sent, with its reason (QDay's testnet is sometimes slow). Call again for the same request with the same journal: the SDK collects the payment if it settled late, or re-sends the same signed payment. |
| `rejected` | The merchant answered 200, but its receipt does not match what was paid for. Don't trust that response. |

## Never paying twice

Give `createFirstcallFetch` a journal that survives restarts. `PersistentJournal(initial, save)` takes the saved attempts and a callback that persists them: a file, a database row, or `localStorage`. Before signing, the SDK checks the journal and Aevum for an earlier payment for the same request. It then does one of three things:
- **collects** the earlier payment if it has settled;
- **re-sends** the same signed payment if it has not;
- **signs a new one** only if neither applies.

## Letting an agent continue on its own money

```js
import { signSpendAuthorization } from "@firstcall/sdk";
// The owner (a key the agent does not hold) allows up to 0.05 tUSD8 in total, 0.02 per purchase, at these merchants.
const spendAuthorization = await signSpendAuthorization(owner, {
  agent: agent.address,
  merchants: ["0x4Dd39418B3481248E888137026C3f85E028b931b"],
  maxPerPurchase: 20_000n,
  total: 50_000n,
  expiry: Math.floor(Date.now() / 1000) + 86_400,
});
createFirstcallFetch({ publicClient, agent, voucher, journal, spendAuthorization });
```

Without it, the agent stops when the sponsored calls run out.

## For merchants and sponsors

- **Merchants** need nothing from this package. A standard x402 v2 route on `eip155:44005` in tUSD8 accepts sponsored payments; the official `@x402/evm` facilitator settles for contract payers. `signDeliveryReceipt` and `verifyDeliveryReceipt` are here if you want to return receipts that bind the request, response and settlement.
- **Sponsors** launch and manage campaigns in the [web console](https://firstcall-two.vercel.app/sponsor), or from a terminal with [`@firstcall/cli`](https://www.npmjs.com/package/@firstcall/cli) (`npx @firstcall/cli help`).

## Also exported

- Chain constants: `aevum`, `AEVUM_RPC`, `TUSD8`.
- ABIs.
- Vouchers: `signVoucher`, `voucherSigner`, `requestHash`.
- Sponsored payments: `buildSponsoredPayment`, `nonceFor`, `readEnvelope`.
- Retry planning: `planPayment`.

Testnet only. Not audited. MIT licensed.
