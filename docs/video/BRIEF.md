# Firstcall demo film: brief

**Length:** 3:00–3:30. **Style:** clean, cinematic, professional, simple, straightforward, clear. Dark UI, slow cursor, one idea per shot, no music under the narration's key sentences. Record against production after the redeploy, in a fresh browser profile, at 1440×900.

**Tone:** build on what QDay has made: Aevum, tUSD8 with ERC-1271 authorizations, x402, and the coming Signet and Trellis. Never frame QDay as missing something.

**Honesty rule:** every number on screen comes from the live app, the explorer or `check-live`. Say "our test agents" and "demonstration merchants". Never imply customers or traction.

## Shots

| # | Time | On screen | Narration |
|---|---|---|---|
| 1 | 0:00–0:15 | Home hero, "The first call is on us." | "Pay-per-call APIs removed the sign-up, and with it the free trial. Firstcall brings the free trial back for AI agents on QDay: a sponsor pays for their first calls." |
| 2 | 0:15–0:35 | The three value cards, then the comparison table | "A sponsor funds access, controls the spending, and measures the result. Agents start with nothing, merchants change nothing, and the money can only go to the merchants the sponsor chose." |
| 3 | 0:35–0:55 | /sponsor: the merchant rows, allocation, price cap, calls per agent, reserve, end date, home address; the review panel | "Launching a campaign is one form and two wallet confirmations. The budget is split into one envelope per merchant, and each envelope is the most that merchant can ever receive." |
| 4 | 0:55–1:45 | /try from the judges' invite link: the agent holds 0 and 0. Press Run; the four steps tick: access approved, record checked, document read, brief ready. Then "You paid 0 · Sponsor paid 0.03" | "This agent was created in my browser a moment ago. It holds no tokens and no gas. It is vetting a counterparty: it buys an on-chain lookup and a document extract from two x402 merchants. The sponsor's campaign pays both, on Aevum. I paid nothing." |
| 5 | 1:45–2:00 | Scroll the brief: the assessment, sources, limitations, evidence; click "Download evidence .json" | "What I get is a brief I can use, with its sources, its limits, and the merchants' signed receipts." |
| 6 | 2:00–2:20 | Click "verify this purchase" → /verify: six green checks | "Anyone can check any purchase. My browser reads it straight from Aevum: paid by the campaign's envelope, to that envelope's own merchant, for this agent, for this exact request, in its first quota slot. tUSD8 checked all of it through ERC-1271 before paying." |
| 7 | 2:20–2:45 | /campaign: metrics, merchants, authority panel; hover Pause and Return funds home | "The sponsor sees what it bought. Removing power is cheap: pause, revoke, close or send everything home with the normal key. Granting power, funding or withdrawing also needs an ML-DSA-65 signature, verified on Aevum by a formally verified verifier." |
| 8 | 2:45–3:05 | Terminal: `node scripts/check-live.mjs` scrolling to "13/13 claims hold" | "Every claim on this page can be checked from a clone, with no key: thirteen of thirteen hold, read live. Two independent examiners attacked it; both passed it." |
| 9 | 3:05–3:20 | Home hero + URL | "Firstcall. Customer acquisition for agent commerce on QDay. The first call is on us." |

## Facts to use (all checkable)

| Fact | Source |
|---|---|
| Agents start with 0 tUSD8 and 0 tQDAY | /try; EVIDENCE AC-1 |
| Settled by the unmodified official `@x402/evm` 2.33.0 | EVIDENCE AC-2 |
| Rule violations reverted by tUSD8 itself | `check-live`; EVIDENCE AC-4 to AC-7 |
| Pause about 30k gas; hybrid actions about 3.83M gas | EVIDENCE "Measured costs" |
| ML-DSA-65 verifier: eth-act, formally verified, unmodified, 57/57 vectors | docs/PQ.md; `check-live` |
| Two independent examinations, both PASS (strong) | examiner/README.md |
| `check-live` 13/13 | `node scripts/check-live.mjs` |

Do not say: "users", "customers", "traction", "quantum-proof", "secure against quantum computers".
