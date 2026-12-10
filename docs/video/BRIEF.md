# Firstcall demo film: brief

**Length:** 3:00–3:30. **Style:** clean, cinematic, professional, simple, straightforward. Dark UI, slow cursor, one idea per shot, no music under the narration's key sentences.

**Tone:** build on what QDay has made: Aevum, tUSD8 with ERC-1271 authorizations, x402, the coming Signet and Trellis. Never frame QDay as missing something.

**Honesty rule:** every number on screen comes from the live app or the explorer. Say "our test agents" and "demonstration merchants". Never imply customers or traction.

## Shots

| # | Time | On screen | Narration |
|---|---|---|---|
| 1 | 0:00–0:15 | Home page hero, "The first call is on us." | "Pay-per-call APIs remove sign-ups, and with them the free trial. Firstcall brings the free trial back for AI agents on QDay." |
| 2 | 0:15–0:35 | Scroll to "How it works", four cards | "A sponsor funds a campaign. A new agent gets a voucher. It buys from a standard x402 merchant, and the campaign contract pays, but only within the sponsor's rules. Then the sponsor sees exactly what its money bought." |
| 3 | 0:35–1:20 | /try: highlight the agent balance "0 tUSD8 · 0 tQDAY", press **Run the agent**, timeline fills: 402 → sign → "sponsor paid … receipt verified" twice | "This agent was created in my browser a second ago. It holds nothing, not even gas. It asks for a voucher, gets HTTP 402 from two merchants, and pays with the sponsor's campaign. The official x402 facilitator settles each payment on Aevum." |
| 4 | 1:20–1:35 | The final balance line, still 0 and 0; scroll to the brief | "Afterwards the agent still holds nothing. The merchants were paid by the sponsor, and the agent has its counterparty brief." |
| 5 | 1:35–1:55 | Click a settlement hash → Aevum explorer tx: `transferWithAuthorization` from the envelope to the merchant | "On Aevum, tUSD8 asked the campaign's contract, through ERC-1271, whether this payment was allowed. It said yes because the merchant, the price, the agent and the quota all matched." |
| 6 | 1:55–2:25 | Home page "Removing power is cheap. Granting it is not." list; open one reverted tx | "The rules are enforced by the token itself. A payment redirected elsewhere, an amount over the cap, a forged voucher, an exhausted quota: all reverted on-chain. Pausing costs thirty thousand gas with the sponsor's normal key. Unpausing, appointing an issuer or withdrawing also needs an ML-DSA-65 signature, verified on Aevum by a formally verified verifier, ready for QDay's post-quantum roadmap." |
| 7 | 2:25–2:50 | /campaign: metrics, envelopes, purchases table, self-paid section | "The sponsor's ledger: purchases decoded from each settlement, activated agents, and, kept separate, agents that later paid with their own funds, only after their owner authorized it." |
| 8 | 2:50–3:05 | Terminal: `pnpm verify demo` → "all checks passed" and the same totals | "Anyone can rebuild these numbers from Aevum, with no keys." |
| 9 | 3:05–3:20 | Home page stats + URL | "Firstcall: customer acquisition for agent commerce on QDay. The first call is on us." |

## Facts to use (all checkable)

| Fact | Source |
|---|---|
| Agents start with 0 tUSD8 and 0 tQDAY | /try balance line; EVIDENCE AC-1 |
| Settled by unmodified `@x402/evm` 2.33.0 | EVIDENCE AC-2 |
| Rule violations reverted by tUSD8 | Home page list; EVIDENCE AC-4..7 |
| Pause about 30k gas; hybrid actions about 3.83M gas | EVIDENCE "Measured costs" |
| ML-DSA-65 verifier: eth-act, formally verified, 57/57 vectors | docs/PQ.md |
| Numbers in the ledger = `pnpm verify demo` | EVIDENCE AC-17 |

Do not say: "users", "customers", "traction", "quantum-proof", "secure against quantum computers".
