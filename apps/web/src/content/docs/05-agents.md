# For agents: the SDK

```bash
npm install @firstcall/sdk viem
```

`createFirstcallFetch` gives an agent a `fetch` that handles HTTP 402: it pays from the sponsor's campaign while the agent's voucher allows, never pays twice for one request, and pays from the agent's own wallet only within a limit its owner signed.

## Quickstart

```js
import { createPublicClient, http } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { AEVUM_RPC, MemoryJournal, aevum, createFirstcallFetch } from "@firstcall/sdk";

const BASE = "https://firstcall-two.vercel.app";
const publicClient = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC) });
const agent = privateKeyToAccount(generatePrivateKey()); // 0 tUSD8, 0 gas

const res = await fetch(`${BASE}/api/issuer/voucher`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ beneficiary: agent.address, invite: "firstcall-demo" }),
});
const { voucher, error } = await res.json();
if (!res.ok) throw new Error(error);

const paidFetch = createFirstcallFetch({ publicClient, agent, voucher, journal: new MemoryJournal() });
const { response, payment, notSettled } = await paidFetch(`${BASE}/api/m/aevum?address=0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b`);
console.log(response.status, payment?.transaction ?? notSettled);
```

A runnable copy that keeps its agent and journal between runs is in [`examples/sponsored-payment`](https://github.com/Femtech-web/firstcall/tree/main/examples/sponsored-payment).

## What it returns

| Field | Meaning |
|---|---|
| `response` | The merchant's HTTP response |
| `payment` | What was paid: `mode` (`sponsored` or `own-funds`), `amount`, `merchant`, `payer`, `transaction`, and the merchant's signed `receipt`. `null` if nothing was paid |
| `notSettled` | The merchant did not complete a payment the agent sent, with its reason. Call again for the same request with the same journal |
| `stopped` | Why it did not pay, for example the free calls are used up and no owner authorized own funds |
| `rejected` | The merchant's receipt does not match what was paid for. Don't trust that response |

## Never paying twice

Use `PersistentJournal(initial, save)` so the record of signed payments survives restarts. Before signing, the SDK checks the journal and the chain for an earlier payment for the same request, then **collects** it if it settled, **re-sends** the same signed payment if it may still settle, or **signs a new one** only once the earlier one can never execute, judged by Aevum's own clock.

## Continuing on the agent's own money

```js
import { signSpendAuthorization } from "@firstcall/sdk";
const spendAuthorization = await signSpendAuthorization(owner, {
  agent: agent.address,
  merchants: ["0x4Dd39418B3481248E888137026C3f85E028b931b"],
  maxPerPurchase: 20_000n, // 0.02 tUSD8
  total: 50_000n,
  expiry: Math.floor(Date.now() / 1000) + 86_400,
});
createFirstcallFetch({ publicClient, agent, voucher, journal, spendAuthorization });
```

Without it, the agent stops when the sponsored calls run out. It can never silently spend its owner's money.
