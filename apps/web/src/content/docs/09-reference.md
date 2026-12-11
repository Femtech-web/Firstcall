# Reference

## Network

| | |
|---|---|
| Chain | QDay Aevum testnet, chain id `44005` (x402 network `eip155:44005`) |
| RPC | `https://rpc-test.qday.info` |
| Explorer | [explorer-test.qday.info](https://explorer-test.qday.info) |
| Gas token | tQDAY |
| Settlement token | tUSD8, 6 decimals: [`0x4565…3483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |

## Contracts

| Contract | Address |
|---|---|
| Campaign factory (v3, new campaigns) | [`0xBd56F583383582c115bF7859fEaf4004C6eD7F1C`](https://explorer-test.qday.info/address/0xBd56F583383582c115bF7859fEaf4004C6eD7F1C) |
| Envelope implementation (v3) | [`0xe6b712E9fF3e3c65826f409C9C6e3D1ee5CdBeE1`](https://explorer-test.qday.info/address/0xe6b712E9fF3e3c65826f409C9C6e3D1ee5CdBeE1) |
| Campaign factory (v2, runs the demo campaign) | [`0x27b2a9c9e85982D52aecE201DD82C71496651de1`](https://explorer-test.qday.info/address/0x27b2a9c9e85982D52aecE201DD82C71496651de1) |
| Demo campaign (treasury) | [`0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB`](https://explorer-test.qday.info/address/0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB) |
| ML-DSA-65 verifier adapter | [`0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415`](https://explorer-test.qday.info/address/0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415) |
| ML-DSA-65 verifier (eth-act/ml-dsa-fv, unmodified) | [`0x481f077908e9f3a12b0d86272baf892194f06530`](https://explorer-test.qday.info/address/0x481f077908e9f3a12b0d86272baf892194f06530) |

`make match-bytecode` checks that the deployed code is byte-identical to the repository.

## HTTP API

| Endpoint | What it does |
|---|---|
| `POST /api/issuer/voucher` | A voucher for `{ beneficiary, invite }`, or a sponsor's signed invite `{ beneficiary, invite, treasury, policy }` |
| `GET /api/m/aevum?address=` | Demo merchant, 0.01 tUSD8: profiles an Aevum address |
| `GET /api/m/extract?url=` | Demo merchant, 0.02 tUSD8: reads a web page and returns its content |
| `GET /api/ledger?treasury=` | A campaign's totals, pinned to an Aevum block |
| `GET /api/ledger/purchases?treasury=&kind=&agent=&merchant=&limit=&cursor=` | A campaign's purchases, page by page |
| `GET /api/campaigns?owner=&cursor=` | Campaigns launched from the factories |
| `GET /api/facilitator/supported`, `POST /api/facilitator/verify`, `POST /api/facilitator/settle` | The hosted x402 facilitator |

## Packages

- [`@firstcall/sdk`](https://www.npmjs.com/package/@firstcall/sdk): the agent's paying `fetch`, vouchers, receipts and retry planning.
- [`@firstcall/cli`](https://www.npmjs.com/package/@firstcall/cli): verify purchases and manage campaigns from a terminal.
- Source: [github.com/Femtech-web/firstcall](https://github.com/Femtech-web/firstcall).
