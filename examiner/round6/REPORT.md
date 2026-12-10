> Transcribed verbatim from the round 6 reviewer's final report (the harness does not let reviewer agents write report files). Responses are in [examiner/README.md](../README.md).

# Round 6: nontechnical reader review

Reviewer role: a smart reader with no background in blockchains, wallets, x402, stablecoins or post-quantum cryptography (for example a small-business owner or a product manager). The reviewer did not build Firstcall.

Read on 2026-12-10, about 23:40–23:55 WAT, in this order: the live homepage (https://firstcall-two.vercel.app), then the public README (https://raw.githubusercontent.com/Femtech-web/Firstcall/main/README.md, sections 1–9 closely, the rest skimmed). The reviewer also used the Try page and one Verify page reached from it. No other files or source code were read.

## Verdict

**Pass, narrowly.** A nontechnical reader can answer all nine questions from the homepage and README without outside help. The core story is excellent: the restaurant analogy, "the agent gets the service for free, the merchant still gets paid", the diagram and the "Why not simply give every agent $5?" table all land within seconds. Blockchain vocabulary breaks the story in four places:
- **Security** (Q6): post-quantum, ML-DSA-65, "wallet confirmation", and a sentence that seems to contradict itself.
- **QDay** (Q8): QDay is used as the example sponsor before the page says who QDay is, and Aevum, Trellis and Signet are only names.
- **The try-it result** (Q9): the delivered "counterparty brief" is a report on a blockchain address that a layperson can't judge, and the Verify checkmarks are mostly jargon.
- **Undefined terms on first use:** tUSD8 is used four times before it is defined, and tQDAY and "gas" are never defined.

None of these stops a reader from answering, but Q6 and Q8 take real effort. A stricter judge could fail Q6 on the apparent contradiction about where unused money can go.

## The nine questions

| # | Question | Score (1–5) |
|---|---|---|
| 1 | What problem does Firstcall solve? | 4 |
| 2 | Who would use it? | 4 |
| 3 | Who pays for the services? | 5 |
| 4 | Why not simply hand out stablecoins? | 5 |
| 5 | What happens when the sponsorship ends? | 4 |
| 6 | How is the sponsor's money protected? | 3 |
| 7 | How could Firstcall make money? | 4 |
| 8 | Why is it valuable to QDay? | 3 |
| 9 | Can you experience and verify it yourself today? | 4 |

Average: 4.0.

### 1. What problem does Firstcall solve? (4/5)

**My answer:** AI programs ("agents") sometimes have to buy small online services, paying a little for each request. A new agent has no money, and its owner doesn't yet know whether the services are worth paying for. The businesses selling those services need first customers. Normally they would offer a free trial, but these services have no sign-up or accounts, so there is nowhere to put a free trial.

**Where:** Homepage, "The problem": "pay-per-request services for agents have no sign-up and no account, so the usual free trial has nowhere to live." README section 2 says the same thing.

**What confused me:**
- I had to accept that an AI agent has its own "wallet" and buys things. The page assumes this.
- The evidence paragraph ("trial calls keyed to wallet signatures: of 3,248 trial wallets, 78% never came back and 3 went on to pay (x402 #4254)") lost me:
  - I couldn't tell whether "3 paid" shows the problem (trials don't convert) or the opportunity.
  - "Keyed to wallet signatures" and "#4254" mean nothing to me.
  - The README explains the point ("free calls handed to anonymous wallets are easy to farm and hard to measure"). The homepage doesn't.

### 2. Who would use it? (4/5)

**My answer:**
- **Sponsors pay:** blockchain ecosystems, AI platforms, API marketplaces, and service providers running their own introductory offers.
- **AI agents (and their owners)** get free first purchases.
- **The businesses selling services** get paid customers.

**Where:** Homepage, "Who it is for": "Blockchain ecosystems fund the first purchases new agents make…", "Service providers pay for their own introductory offers." README section 8: "Who would sponsor".

**What confused me:**
- There are four parties (sponsor, business/merchant, agent, the agent's owner), and it took a while to see that the sponsor is Firstcall's actual customer.
- The three hero buttons ("Try it as an agent", "Launch a campaign", "Install the SDK") speak to three audiences without saying so. "Install the SDK" means nothing to me.
- As a small-business owner I can't tell what I would have to do to be a "merchant". The README's "merchants change nothing" is reassuring but is written for engineers ("standard x402 merchants").
- "API marketplaces" is jargon.

### 3. Who pays for the services? (5/5)

**My answer:** The sponsor. The agent pays nothing, and the business receives its full price from the sponsor's campaign budget.

**Where:** Homepage hero: "a sponsor pays for an agent's first purchases, the business is paid in full". Under the diagram: "The agent gets the service for free, the merchant still gets paid, and the sponsor covers the cost within rules it set in advance." The diagram (Sponsor, then Firstcall campaign, then Merchant, with "full price" and "the service, free") is clear.

**What confused me:** Nothing about who pays. A small point: "business" and "merchant" are used for the same thing. The diagram's "Merchant: a paid service" defines it once.

### 4. Why wouldn't a sponsor simply hand out digital dollars? (5/5)

**My answer:**
- Handed-out money can be spent anywhere or sent away.
- Unused money stays with whoever received it.
- You can't easily tell what it bought.

With Firstcall:
- Only approved services can be paid, and payments go straight to them.
- Unused money comes back to the sponsor.
- Each purchase can be checked.
- You can see which agents later paid with their own money.

**Where:** Homepage, "Why not simply give every agent $5?" table, and: "Firstcall doesn't simply distribute money. It distributes access to useful services." README section 4 has the same table.

**What confused me:**
- Nothing in the argument.
- "Every sponsored purchase can be checked independently": I don't know what "independently" means here (checked by whom, with what?).
- The word "stablecoin" appears only once ("tUSD8 is QDay's test dollar stablecoin") and isn't explained. Using "$5" in the heading was a good choice.

### 5. What happens when the sponsorship ends? (4/5)

**My answer:**
- **For an agent:** when its free purchases run out, it stops. It cannot start spending its owner's money until the owner signs a spending limit (a total, a cap per purchase, allowed businesses, an expiry). After that it continues with its own money.
- **For the sponsor:** Firstcall shows which agents later paid the same businesses themselves. It is honest that this doesn't prove they wouldn't have paid anyway.
- **When the whole campaign ends:** the sponsor gets the unused money back.

**Where:** Homepage, "After the free purchases": "The free purchases run out… It stops", "the owner signs a spending limit", "Firstcall shows which agents later paid the same businesses themselves". Campaign end: "When the campaign ends" (in the rules list), "End the campaign and get the rest back", "Unused money comes back to the sponsor". README section 6.

**What confused me:**
- "Sponsorship ends" means two things: one agent running out of free purchases, and the campaign closing. They are answered in different sections, and I had to piece the campaign half together from the table and the security list.
- I don't know who "the owner" is in practice, or how they "sign".
- I don't know what happens to an agent's half-finished task when it stops.

### 6. How is the sponsor's money protected? (3/5)

**My answer:**
1. The sponsor's rules limit what can be spent: which businesses, the most per purchase, free purchases per agent, the most per business, and an end date.
2. A dishonest business working with fake agents can take at most its own share of the budget.
3. Stopping things (pause, stop paying a business, end and refund) takes one approval. Restarting, adding money or withdrawing needs a second, stronger "post-quantum" key if the sponsor turns that on.
4. Leftover money can only go back to a refund address fixed at the start, so a thief with the main key can only pause the campaign or send the money home.

**Where:** Homepage, "Control and security": "taking power away is easy, giving power back is deliberately harder", "Unused money can only ever go to the sponsor's refund address, fixed when the campaign starts. So a stolen wallet key can only pause the campaign or send the money home." Also "a business that colludes with fake agents can collect at most its own budget". README section 7.

**What confused me:**
- **This reads as a contradiction.** The page says "Unused money can only ever go to the sponsor's refund address". The "Stronger" column directly above lists "Withdraw money to an address". The README adds "or change the refund address". I can tell that "only ever" really means "only, unless both keys are used", but a careful reader will see the two statements disagree.
- "Post-quantum key", "ML-DSA-65 signature (a post-quantum standard, FIPS 204)", "ordinary signatures" and "not quantum-resistant end to end" mean nothing to me. "Threats that are still to come" is vague and sounds like fear-selling. What is the threat, in one sentence?
- "One wallet confirmation": I don't know what a wallet confirmation is.
- **Who actually holds the money?** The diagram says "Firstcall campaign". As a business owner, my first question is whether Firstcall the company could take it. The homepage never answers this plainly. The README's "What you still trust" hints at it in jargon ("the token's administrator can pause or blacklist").
- "Two independent examinations" sounds like human auditors. The README says the examiners are "separate agents that wrote their own tools" (AI agents), and the footer says "not audited". The homepage doesn't say the examiners are AI agents, and a business reader would likely assume a firm.
- "Deciding who gets a free pass stays the sponsor's responsibility", but the homepage never says how a sponsor decides or hands out passes. "Invite code" appears only on the Try page.

### 7. How could Firstcall make money? (4/5)

**My answer:** The core software (the "contracts") charges no fee, and unused money always goes back to the sponsor. Firstcall would run a hosted service (campaign management, analytics, integration support) and charge a small share of what a campaign actually spends, or a subscription. This is only proposed: no paying customers and no tested pricing yet. The README gives an example: 2% of a $10,000 campaign is $200, charged only on purchases that really happened.

**Where:** Homepage, "How Firstcall would earn… would charge a small share of what a campaign actually spends, or a subscription. This is a proposed model". README section 8: "a 2% share of redeemed spend on a $10,000 campaign would earn $200".

**What confused me:**
- On the homepage this is one small paragraph tucked under "Who it is for", easy to miss.
- If the contracts take no fee and the code is open (MIT licence in the README), why would a sponsor pay for the hosted service instead of running it themselves? Not answered.
- "Contracts" vs "hosted service" is a technical distinction a layperson won't get.
- The README's 2% example is helpful and should be on the homepage.

### 8. Why is it valuable to QDay? (3/5)

**My answer:** QDay is building a payment network where people and AI agents buy services. A payment network alone doesn't bring customers. Firstcall lets new agents try paid services on QDay before anyone has put money in their wallets, and gives businesses on QDay paying customers from day one. The README adds that QDay could fund campaigns that pay real businesses for real services, instead of "airdrops that leave the ecosystem".

**Where:** Homepage, near the bottom: "QDay is building payment rails for an economy where people and agents buy services. Rails alone don't bring customers. Firstcall removes one barrier to adoption". README section 9: "merchants on QDay get paid customers from day one", "instead of airdrops that leave the ecosystem".

**What confused me:**
- **I don't know who QDay is until near the bottom of the homepage.** QDay is the example sponsor in "How it works" and appears in "Live on QDay Aevum testnet" long before the one-line description.
- "Payment rails" is a metaphor I can follow, but it isn't plain.
- The Aevum / Trellis / Signet / Firstcall list is four product names with one line each. "Announced" by whom? (The README says "Announced by QDay".)
- "Airdrops" (README) is jargon.
- "Much as Landfall became an on-ramp for the QIE ecosystem" (README) means nothing to an outsider and reads as a name-drop with no evidence.

### 9. Can you experience and verify it yourself today? (4/5)

**My answer:** Yes. I pressed "Try it as an agent", then "Run the agent" once:
- In 20 seconds, four steps were ticked: access approved by the sponsor, on-chain record checked, document read, brief ready.
- A summary showed **"YOU PAID 0 tUSD8, and 0 gas / SPONSOR PAID 0.03 tUSD8 to 2 merchants / DELIVERED 2/2 services, receipts checked"**.
- Below that was a "counterparty brief".

I then followed the first "verify this purchase" link (transaction 0xf7bc64…26b0). The Verify page said **"Sponsored purchase: the agent paid nothing"**, with amount 0.01 tUSD8, who was paid, who paid, the agent, and six green checks. Examples: "Paid to the merchant that budget belongs to (no other destination is possible)" and "Counted as one of this agent's free calls at this merchant · free call #1".

**Did I understand it?**
- **The headline, yes:** I paid nothing, the sponsor paid 3 test cents, I got two services, and I could check the payment.
- **The service itself, no.** The brief is a report on a blockchain address: "Type: contract", "Source verified on the explorer: no", "Balances: 10854.5657 tUSD8, 78.58 tQDAY", a list of 0x… addresses, "Recent tUSD8 counterparties". I couldn't judge whether it was useful, so the "would I come back and pay?" story doesn't land for me.
- **The Verify checks are mostly jargon:** "A pre-authorized tUSD8 payment, the standard kind x402 services use", "tUSD8 marks this payment as used", "Fingerprint of the exact request the agent signed for", "open in explorer".
- "Your browser reads it straight from Aevum, with no Firstcall server in between" is a good idea. As a layperson I can't confirm it, though, so in practice I'm still trusting the page.

**Where:** Homepage buttons "Try it as an agent" and "Run it yourself, in your browser", and "Verify our evidence → Check any purchase yourself". The Try and Verify pages themselves.

**Other friction on the Try page:**
- The form is pre-filled with a hex address and "Invite code: firstcall-demo", with no explanation of what an invite code is.
- The progress line "asking the campaign's issuer for a voucher…" and "voucher for this agent, valid until 01:51:06" use two undefined words.
- "Each agent gets a fixed number of sponsored calls per merchant" never says the number.

*Harness note (not a product finding):* my automation's first click on "Run the agent" reported success but didn't register: the button was below the fold, and the log showed 0 events four minutes later. Only the second click, with the button on screen, started a run, so **exactly one paid run happened** (agent 0x3c138E…c694, transactions 0xf7bc64…26b0 and 0x5c04b8…3100). A real user scrolls, so this isn't a product issue.

## How long it took to get the core idea

- **About 15 seconds** for the gist from the hero: "someone pays for an AI agent's first purchases, like a restaurant's free meals, and the business still gets paid".
- **About 90 seconds** to understand why that's needed (the Problem section) and why it beats handing out money (the $5 table).
- **About 6–8 minutes** of careful reading to answer all nine questions. Q6 and Q8 took the longest.

## Jargon a nontechnical reader meets

"Explained" means explained where the term first appears.

| Term | Where met first | Explained? |
|---|---|---|
| AI agent | Homepage hero | Partly. The "AI agent that researches businesses for its owner" example helps, but it never says an agent can hold money |
| agent economy | Hero eyebrow, "Who it is for" | No |
| sponsor | Hero | Yes, through the restaurant analogy |
| campaign | "Launch a campaign" button | Partly, later, through the rules list |
| SDK, `npm install`, "sponsored fetch" | Hero button, "Get started" | No |
| wallet / empty wallet | Problem section | No (assumed) |
| pay-per-request | Problem section | Yes, roughly ("Each service charges per request") |
| on-chain activity / on-chain record | Problem section; Try page | No |
| x402 | Problem evidence paragraph | Yes, briefly ("the open standard for agents paying per request") |
| "trial calls keyed to wallet signatures", "#4254", "#4548" | Problem evidence paragraph | No |
| merchant | Diagram | Yes ("a paid service"), but used interchangeably with "business" |
| Aevum | "Live on QDay Aevum testnet" | Late: one line near the bottom ("Settles payments in tUSD8") |
| testnet | Same heading; footer | No. Never says "a practice network where the money isn't real" |
| QDay | "How it works" hypothetical | Late: one line near the bottom |
| tUSD8 | "Aevum Lookup · 0.01 tUSD8" | Late: "QDay's test dollar stablecoin", after four uses |
| tQDAY | "0 tUSD8 and 0 tQDAY" | No |
| gas | "(no money and no gas)" | No |
| stablecoin | Under the live stats | No |
| counterparty / counterparty research brief | "Live on Aevum" section; Try page | No |
| signed receipt / delivery receipt | "Live on Aevum" section | Partly (implied: proof of delivery) |
| wallet confirmation | Security section | No |
| post-quantum key, ML-DSA-65, FIPS 204 | Security section | No. "A post-quantum standard" is circular |
| "ordinary signatures", "quantum-resistant end to end" | Security section | No |
| refund address | Security section | Yes, from context |
| payment rails | "Who it is for" (QDay paragraph) | No (metaphor) |
| Trellis, Signet | QDay product list | One line each; who "announced" them is unclear on the homepage |
| "from a clone", `node scripts/check-live.mjs` | Footer, "Verify our evidence" | No |
| not audited | Footer | No (and why it matters isn't said) |
| invite code | Try page | No |
| voucher, issuer | Try page progress | No. The README defines "voucher" only in its engineers' section |
| transaction hash / 0x… addresses | Try and Verify pages | No |
| explorer / "open in explorer" | Verify page, brief | No |
| "fingerprint of the exact request the agent signed for" | Verify page | Partly (fingerprint metaphor) |
| contract / "Source verified on the explorer" | The brief | No |
| README opening: "standard x402 merchants on Aevum", "enforced by the token itself", "checked from the chain" | README lines 9–10, the first thing shown | No. Jargon-heavy for the README's first two lines |
| README: envelope, facilitator, ERC-1271, EIP-3009, EIP-712, nonce, ECDSA, Sybil, SSRF, Shanghai, MCOPY, "3.83M gas", "mined as reverted", FiatToken, blacklist | "Proven on Aevum" table and after | Only voucher, envelope and facilitator are defined, in the engineers' section. Fine for engineers, but "Proven on Aevum" sits right after section 9, so lay readers hit it |
| airdrops, Landfall, QIE | README section 9 | No |

## Contradictions and marketing without substance

### Contradictions or inconsistencies between the homepage and README

1. **Where unused money can go.**
   - Homepage: "Unused money can only ever go to the sponsor's refund address".
   - The same section's stronger column: "Withdraw money to an address".
   - README: "Withdraw to an address, or change the refund address".

   Read literally, these disagree. The precise claim seems to be that one key alone can only send money home.
2. **Free purchases per agent.**
   - The homepage rules list says "How many free purchases each agent gets", which implies one total.
   - The Try page says "a fixed number of sponsored calls per merchant".
   - The README Limits say "Quotas are per merchant… the cross-merchant ceiling is the sum".

   The homepage oversimplifies.
3. **README roadmap is stale.** It says "Then: Publish `@firstcall/sdk`", but the README header, badges, "For builders" and "Proven on Aevum" all say the SDK is already on npm, and the homepage says `npm install @firstcall/sdk`.
4. **The comparison table words differ.** Homepage: "Unused money comes back to the sponsor". README: "Unused campaign funds can be recovered". The README version sounds weaker, as if it needs an action.
5. **Who bought what.** The homepage says purchases include "two independent examiners and one invited reviewer". README "Who ran these" says only "The first independent examiner bought both services", then Limits says "two examiners". Small, but a careful reader notices.
6. **Budget numbers can't be reconciled.** The homepage shows "Sponsor budget left 2.52 tUSD8". The README says the envelopes were reopened at "0.80 + 0.40 tUSD8" with "1.49 tUSD8" in the treasury. Not a contradiction, but a lay reader can't make the numbers agree.

### Wording that could mislead

- **"Two independent examinations" / "independent examiners 2× PASS" badge.** The homepage doesn't say these are AI agents. The README does: "separate agents that wrote their own tools", "The examiners were separate agents". A business reader will assume human or firm reviewers. Say "two independent AI-agent examinations" on the homepage.

### Marketing without substance

- "Customer acquisition for the agent economy" and "Built for the growing agent economy": "growing" isn't backed by anything on the page.
- "Security is built into the product, but security is not the product itself.": a slogan that tells me nothing.
- "threats that are still to come": vague. Say what the threat is in one clause, or drop it.
- README: "Firstcall is meant to outlast this competition, much as Landfall became an on-ramp for the QIE ecosystem": a name-drop that outsiders can't evaluate.

### Credit where due

The honesty caveats build trust and should stay:
- "proof that it works, not proof of demand"
- "there are no paying customers and no validated pricing yet"
- "it does not prove they would not have paid anyway"
- "It doesn't make abuse impossible"

There are now so many that parts of the page read as defensive. Grouping them into one short "What this does and doesn't prove yet" box would keep the honesty and lift the flow.

## Top five changes, ranked

1. **Add a plain-language strip right under the hero, and define every term on first use.**
   - Example: "Runs today on Aevum, QDay's test network for agent payments. Everything is paid in tUSD8, a practice digital dollar with no real value. Agents need no money and no 'gas' (network fees)."
   - Say who QDay is before using it as the example sponsor.
   - Define tQDAY and gas, or stop mentioning them.

   This fixes most of Q8 and the jargon on the Live and Try sections.
2. **Make the Try result meaningful to non-crypto people.**
   - Lead the brief with a plain summary. For example: "This address is a program, not a person. It holds about 10,850 test dollars and has made 184 transactions. Its code isn't published, so be careful before paying it."
   - Rename the progress lines: "voucher" becomes "free pass", "issuer" becomes "the sponsor", and "Invite code" gets a hint ("given to you by the sponsor").
   - On Verify, add a one-line plain summary above the checks ("The sponsor paid this business 1 cent of test money for your agent's free call #1. No one else could have received it.").
3. **Rewrite the security section for a business owner.**
   - Lead with an analogy, for example a shared business account where anyone with one key can freeze it but moving money out needs two.
   - Explain post-quantum in one clause ("a newer kind of signature meant to stay safe even against future quantum computers").
   - Fix the "only ever to the refund address" vs "Withdraw money to an address" conflict.
   - Say plainly who holds the money and that Firstcall the company can't take it (if true).
   - Say the "independent examinations" are AI-agent examinations, not an audit.
4. **Explain eligibility and limits concretely.**
   - How an agent becomes "eligible": invite link or code from the sponsor.
   - Make the rules list say "free purchases per agent at each business".
   - Show the actual numbers the demo campaign uses (how many free calls, the per-business cap), so "rules" becomes something I can see.
5. **Move the business model and the QDay value into the main story, and clean up the README's first screen.**
   - Give "How Firstcall would earn" its own small section with the README's 2%-of-$10,000 example.
   - Say why a sponsor would pay for the hosted service when the contracts are free.
   - Replace "payment rails" and the four-name product list with one plain sentence.
   - Rewrite README lines 9–10 ("standard x402 merchants on Aevum", "enforced by the token itself") in hero language.
   - Drop the Landfall/QIE comparison.
   - Fix the stale roadmap row "Publish `@firstcall/sdk`".
