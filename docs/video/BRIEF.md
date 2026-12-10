# Firstcall demo film: brief

**Length:** 2:45–3:15. **Style:** clean, cinematic, professional, simple, straightforward, clear. Dark UI, slow cursor, one idea per shot, calm music low under the voice.

**Story first, proof second.** A viewer who knows nothing about blockchains should understand the idea in the first 45 seconds. Only then show the proof.

**Tone:** build on what QDay has made (Aevum, tUSD8, x402). Never frame QDay as missing something.

**Honesty:** every number on screen comes from the live app, the explorer or `check-live`. Say "test dollars", "our demonstration services" and "our test agents". Never imply customers or traction.

**Record against:** https://firstcall-two.vercel.app (production), 1440×900, a fresh browser profile. Use the public demo invite, not the judges' link.

## Shots

| # | Time | On screen | Voice |
|---|---|---|---|
| 1 | 0:00–0:15 | Home hero, "The first call is on us." | "A new restaurant with great food sponsors a few meals, so people can taste it and come back as paying customers. Firstcall does the same for AI agents." |
| 2 | 0:15–0:35 | Scroll to "Good services need their first customers." | "An AI agent doing research for its owner needs paid services: data, a website summary, an on-chain record. But its wallet is empty, and its owner isn't sure those services are worth paying for. And the services need customers. With pay-per-request services there's no sign-up, so there's no free trial." |
| 3 | 0:35–1:00 | "Sponsor access, not wallets.": the who-pays diagram, then the rules list | "Firstcall lets a sponsor (say, QDay) set a budget and the rules: which businesses, how much per purchase, how many free purchases per agent, and when it ends. The agent gets the service for free. The business still gets paid in full. The sponsor covers the cost, within its rules." |
| 4 | 1:00–1:15 | The "Why not simply give every agent $5?" table | "Why not just hand out money? It can be spent anywhere, sent away, and you never learn what it bought. Firstcall doesn't distribute money. It distributes access to useful services." |
| 5 | 1:15–1:50 | /try: "no money and no gas", press Run the agent; the four steps tick; "You paid 0 · Sponsor paid 0.03" | "Here it is live on QDay's test network. This agent was created in my browser seconds ago. It holds nothing. It asks for a free pass, buys two services, and writes its report. I paid nothing. The sponsor paid three test cents, to two businesses." |
| 6 | 1:50–2:05 | Click "verify this purchase": the plain-words line and the green checks | "Anyone can check it, straight from the chain: who paid, who was paid, and that no one else could have received it." |
| 7 | 2:05–2:25 | Home "From first purchase to paying customer", then a campaign page's "Bought again themselves" | "When the free purchases run out, the agent stops. It can never silently spend its owner's money. If the owner allows it, it carries on, and the sponsor sees which agents went on to pay for themselves." |
| 8 | 2:25–2:45 | "Your campaign. Your rules." section; then the campaign page's Pause / End and refund buttons | "The money sits in the campaign, not with us. Stopping is one click; giving power back is harder. With post-quantum protection on, that needs a second, quantum-safe key, checked on QDay." |
| 9 | 2:45–3:00 | Terminal: `node scripts/check-live.mjs` scrolling to "13/13 claims hold"; then `npm install @firstcall/sdk` | "Every claim can be checked from a clone, with one command. Developers can add it with one package." |
| 10 | 3:00–3:10 | Home hero + URL | "Firstcall. Customer acquisition for the agent economy, on QDay. The first call is on us." |

## Facts to use (all checkable)

| Fact | Where it comes from |
|---|---|
| The agent starts with 0 tUSD8 and 0 tQDAY | /try, before the run |
| The sponsor paid 0.03 tUSD8 to two services | /try result |
| Every payment can be checked | /verify |
| `check-live` reports 13/13 | `node scripts/check-live.mjs` |
| Published on npm | npmjs.com/package/@firstcall/sdk |

Do not say: "users", "customers" (as in ours), "traction", "quantum-proof", "audited".
