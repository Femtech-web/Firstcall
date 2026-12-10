> Transcribed verbatim from the round 3 examiner's final report (the harness does not let examiner agents write report files). Key screenshots are in this folder. Responses to its findings are in [examiner/README.md](../README.md).

# Firstcall: independent examination, round 3 (first-time user)

- **Product:** https://firstcall-two.vercel.app (QDay Aevum Builder Challenge #1)
- **Date:** 2026-12-10, 22:00–22:45 UTC
- **Method:** the public site only, using a headless Chromium driven by `agent-browser` (sessions `r3-desk` and `r3-side` at 1440×900, `r3-mobile` at 390×844), plus the public README, public GitHub pages, the public explorer API and public npm (`@firstcall/sdk@0.1.0`, `@firstcall/cli@0.1.0`). I did not read any source code, secrets or deployment files. No browser wallet was installed.
- **Redeploys during the session:** the home page changed to a new story layout between 22:30 and 22:33 UTC. The Vercel `age` header was 109 s at 22:35:40, so the new page had been served since about 22:33:50. I read the old home page (v1) at 22:00 UTC and the new one (v2) at 22:35 UTC. The /verify wording and the campaign console's post-quantum line also changed by about 22:37–22:40 UTC. Findings say which version they apply to, and every finding I re-checked after the redeploy is marked "still present" or "fixed".

## Verdict

Firstcall does what it claims, and a first-time visitor can see it working. On my first try with the defaults, a new browser agent holding 0 tUSD8 and 0 tQDAY bought both services in 19.7 s. The page said clearly that I paid 0, the sponsor paid 0.03 tUSD8 to 2 merchants, and both receipts were checked. The downloads hold real evidence, and the receipt checker accepted the genuine receipt while rejecting a mismatched one and a tampered one. I checked on-chain that a failed document is not charged and that re-running the same request does not charge again. The published npm CLI verified the same purchase from a terminal. The product also refuses correctly: an ended campaign is refused, an invite with a past expiry is blocked before anything runs, and pressing "Connect wallet" with no wallet installed explains what to do. There are no blockers. The two major problems are: (1) on a phone, the sponsor's campaign console scrolls sideways and cuts off the merchant table, the owner and refund addresses, and the manage button; (2) /verify can show a previous transaction's green checks next to a different hash. Smaller problems: several error messages give the wrong cause, a refused transaction is labelled "Sponsored purchase" on /verify, the evidence links inside the brief are broken by a trailing comma, and there are some accessibility gaps (shared page titles, unlabelled inputs, low-contrast small text). The new home page tells the story well through an analogy, but QDay, tUSD8 and the post-quantum part only appear well below the fold.

## Findings

Severity: blocker / major / minor / note. "v2" means after the redeploy at about 22:33 UTC.

| # | Severity | Where | What happened | Expected |
|---|---|---|---|---|
| 1 | major | `/campaign/<address>` at 390×844 (demo and ended campaign) | The page scrolls sideways: `scrollWidth` is 618 against `innerWidth` 390. The "Merchants you pay for" table and the "Who controls this campaign" card are cut off at the right, including the owner and refund addresses and the "Connect the owner's wallet to manage" button. The purchases search box is squeezed to show only "Sear". Still present at 22:39 UTC. Every other page fits (scrollWidth ≤ innerWidth). | No page-level horizontal scroll. Wide tables scroll inside their own card. |
| 2 | major | `/verify` | After a different hash is entered, the previous result stays on screen. With `0x1234` plus a click on Verify, the page shows "Paste a 0x… transaction hash (66 characters)" and, below it, the earlier purchase's six green checks. Enter does not submit (the input is not in a form), so typing a new valid hash and pressing Enter leaves the old green result beside the new hash. The URL keeps `?tx=<old>` after verifying another hash. Still present on v2. | Clear the old result when the input changes or on error. Submit on Enter. Update `?tx=`. |
| 3 | minor | `/verify` with a reverted transaction, e.g. `0x194a43…46bd` ("payment redirected to an unapproved address → refused", listed on the v1 home page) | The heading reads "Sponsored purchase" (on v2: "Sponsored purchase: the agent paid nothing"), with Amount 0.01, "Paid to", "Paid by". Three checks show ✕, but nothing at the top says the payment failed. | A top-line verdict such as "Refused: this transaction reverted, nothing was paid". |
| 4 | minor | `/try` result, brief section "Evidence: what was bought" | Both settlement links include the trailing comma (`…/tx/0x1125…19a4,`). The explorer answers "Request cannot be processed… perhaps a mistyped tx/block/address hash". The "verify this purchase" links and the short-hash links in the Progress panel work. | Links without the comma. |
| 5 | minor | `/try` with a document that can't be fetched (`https://example.invalid/`, `http://127.0.0.1/`) | Handled safely: the step shows "! Their document read · not delivered (HTTP 400)", the brief is marked "Incomplete", and nothing was charged for the document (no transfer from the Page Extract envelope after 22:01:43 UTC). However, the page gives no reason (unresolvable or private address) and never says "not charged". The technical log stops at "sign a sponsored payment (use 2)" with no failure line. The brief's Sources still says "Document as fetched at 2026-12-10T22:08:02Z: https://example.invalid/". | Give the reason, say plainly that nothing was charged, log the failure, and drop the "as fetched" line. |
| 6 | minor | `/try` re-run with the same agent and counterparty | The lookup was re-delivered under the original payment (evidence JSON: `replay: "redelivered"`, same tx `0x8fbfa6…`; the log says "collect an earlier payment for this request"). The summary still says "SPONSOR PAID 0.01 tUSD8 to 1 merchant" and the step says "0.01 tUSD8, paid by the sponsor", which reads as new spending. | Something like "already paid earlier, re-delivered, no new charge". |
| 7 | minor | Ended-campaign invite link (`/try?c=0x0A15…`) | On load the page says "Invite signed by the campaign's owner, valid until 13/12/2026, 21:52:17" and Run is enabled. After Run (3.8 s): "This campaign is paused or has ended." It doesn't say which, and it offers no next step. | Check the campaign state on load, say "ended" when it has ended, and link to the demo campaign. |
| 8 | minor | Ended campaign `0x0A15…6A92`: console and `/campaign` list | The console header reads "Ended" next to "ends Sat, 12 Dec 2026 20:51:23 UTC", a future date. The list shows "Planned end 12/12/2026" with no "ended" marker, although two other ended campaigns are marked "ended 10/12/2026". | "Ended early on …" in both places. |
| 9 | minor | `/campaign/<non-campaign contract>` (tUSD8 token, `0x2CFB…`) | After 3–4 s, every time (3 of 3): "Could not load this campaign: Aevum or its explorer did not answer in time. Try again in a moment.." The cause is wrong and there is a double full stop. The badge stays "Loading" and the empty dashboard still says "0.0% of the money put in has been spent". For a wallet address (EOA) it correctly says "not a Firstcall campaign", but it still offers "Try again" and the "Loading" badge. Still present on v2. A malformed address correctly gives "That is not a valid campaign address." | "This address is not a Firstcall campaign", with the dashboard skeleton hidden. |
| 10 | minor | `/try` Copy button | Copy writes the 2,012-character Markdown brief, but nothing visible changes (no "Copied", no live region), even when I stubbed the clipboard write to succeed. When the browser denied clipboard permission, the failure was silent. | A "Copied" state, and an error if the copy fails. |
| 11 | minor | `/verify` receipt checker | Pasting the whole downloaded evidence `.json` gives "That is not a valid receipt JSON". The page doesn't say which part to paste (`purchases[n].payment.receipt`). The genuine receipt passes all four checks. The other purchase's receipt correctly fails 3 of 4, and a receipt with the amount altered correctly fails the signature check. | Accept the evidence file and pick the receipt for this transaction, or explain which part to paste. |
| 12 | minor | Demo console, "Merchants you pay for" | Page Extract and Aevum Lookup each appear twice (one row "0 (closed)", one live row). The page doesn't explain this. The README does: the envelopes were closed and reopened smaller. | A short note, or label the closed rows "earlier budget (closed)". |
| 13 | minor | `/try`, consoles | Voucher expiry ("valid until 01:01:26") and purchase times are shown in the browser's local time with no time zone, while campaign end dates are shown in UTC. | Label the time zone, or use one zone throughout. |
| 14 | minor | `/sponsor` without a wallet | No inline validation. A budget of `-1`, a price limit of `abc`, refund address `0x123` and `0` days are accepted silently. The review then shows "Total budget 0.3 tUSD8" (the merchant with the invalid budget is silently left out) and "Ends —". I couldn't test validation after connecting a wallet. The page doesn't say how a sponsor gets testnet tUSD8 or tQDAY. | Inline errors on each field, and a link to a faucet or other source of test tokens. |
| 15 | minor | `/campaign` list | The last column has no header, and its link text "open" reads like a status ("ended 10/12/2026 · open"). On mobile that column sits off-screen inside the scrolled table, and the address cells are not links. | Make the address the link, or call the action "View". |
| 16 | minor | Accessibility | (a) Every page except /developers has the same title, "Firstcall: the first call is on us". (b) /sponsor, /campaign, the console, /try and /verify have only an h1; section titles are styled divs, not headings. (c) The /verify hash input has only a placeholder for a name, and the receipt textarea has no accessible name. (d) /sponsor repeats accessible names: two each of "BUDGET (TUSD8)", "PRICE LIMIT PER CALL", "PAYS TO" and "FREE CALLS PER AGENT"; an added merchant's checkbox is named "Merchant name". The console has two inputs both named "Search purchases". (e) The /try progress area has no `aria-live`, so a screen reader doesn't announce the steps. (f) The "new" agent button has no description. (g) Faint grey text, rgb(107,114,135) on the card backgrounds, measures 3.6–4.1:1 at 10–14 px: labels, helper text, merchant addresses, the 9.8 px `npx @firstcall/cli pq-key` command on /sponsor and the `pnpm verify` command. That is below the 4.5:1 AA minimum. (h) There is no skip link. Keyboard focus is visible: browser focus ring on links and buttons, amber border on inputs. | Per-page titles, real headings, labels, unique names, a live region, AA contrast. |
| 17 | note | Demo console, post-quantum badge | At 22:2x UTC the "Post-quantum protected" badge was explained only in a `title` tooltip. By 22:37 v2 shows a visible sentence: "Adding money, restarting, approving agents again and withdrawing need the owner's wallet and its ML-DSA-65 (post-quantum) key…" | Fixed. |
| 18 | note | `/verify` with a plain tUSD8 `transfer` (`0x3ce21d…20e5`) | At 22:05 the page showed the raw library error `Encoded function signature "0xa9059cbb" not found on ABI.` On v2 (22:41) it shows: "This is a tUSD8 transaction, but not a pre-authorized payment, so it is not a Firstcall purchase." A missing hash still shows the raw viem message ("Transaction receipt with hash … could not be found. The Transaction may not be processed on a block yet."). An unrelated contract call correctly shows "This transaction is not a tUSD8 payment." | Plain-language message fixed for transfers. |
| 19 | note | Owner controls on the console without a wallet | The console shows only "Connect the owner's wallet to manage", so a visitor can't see which actions exist. The home page and /developers list them. | Show the list of actions, disabled. |
| 20 | note | Mobile navigation and footer | The mobile nav (Launch, Campaigns, Try it, Verify, Docs) works, and I clicked through it. "Source" is hidden on mobile (`display:none`), and the footer has no links, so GitHub can't be reached from the mobile site. | A footer link to the source. |
| 21 | note | README | At 22:00 the README said "The SDK is not on npm yet", although `@firstcall/sdk` and `@firstcall/cli` 0.1.0 had been published at 21:45 UTC. By 22:36 the README linked npm, but its Roadmap still lists "Then: Publish `@firstcall/sdk`". | Remove the stale roadmap item. |
| 22 | note | Brief text | "1 payments". | "1 payment". |
| 23 | note | Home v2 | The eyebrow changed from "Customer acquisition for agent commerce on QDay" to "…for the agent economy". QDay, tUSD8 and post-quantum are not named above the fold (see question 1). | Name QDay and tUSD8 in the hero. |

### What worked (for balance)

- **Run 1 with the defaults succeeded first time** (19.7 s). It produced a readable brief with sources and limitations. The summary "YOU PAID 0 tUSD8, and 0 gas · SPONSOR PAID 0.03 tUSD8 to 2 merchants · DELIVERED 2/2 services, receipts checked" answers who paid, how much, and that I paid nothing.
- **The technical log is useful:** voucher, 402, sign, settle, receipt verified, each with a timestamp.
- **Both downloads work.** The `.md` (2,019 B) matches the brief. The evidence `.json` (8.6 KB) contains the voucher, both purchases with signed receipts, `requestHash`, `serverTiming`, balances before and after (0/0) and `verifyAt` links.
- **/verify decodes a settlement in about 3 s.** It shows amount, merchant, envelope, agent, request hash and six checks, including "call #1" for the quota slot. Self-paid purchases are labelled "Self-paid purchase".
- **No double charges.** Re-runs reused the original payment, and failed documents cost nothing. I confirmed both on-chain through the explorer API.
- **Invite tampering is blocked.** With a past `e=`, the page said "This invite link has expired. Ask the sponsor for a new one." and Run was disabled, so nothing was sent.
- **"Connect wallet" with no wallet installed** on /sponsor, the console and /campaign ("Show my campaigns") gives "No browser wallet found. Install MetaMask or Rabby, then reload." next to the button that was pressed.
- **The console's list controls work.** "Show more" (20 → 36 of 36), the merchant filter (Page Extract: 12 of 12), sort (oldest first reverses the order) and search all work. Search by agent prefix or full address returns 2; by transaction hash, 1; by nonsense, "Nothing matches." Search does not match merchant names, which is what the placeholder says. None of the controls I tried was decorative. "+ Add another merchant" adds a working merchant row.
- **/developers:** all 5 in-page anchors exist and all 14 links return 200. The agent quickstart's imports (`AEVUM_RPC`, `MemoryJournal`, `PersistentJournal`, `aevum`, `createFirstcallFetch`) exist in `@firstcall/sdk@0.1.0` from npm. `npx @firstcall/cli@0.1.0 verify <tx>` and `campaign <treasury>` work with no key (3–4 s after the first install). The documented endpoints answer: `/api/ledger` 200, and both merchants 402 with a `payment-required` header.
- **CI:** the latest two runs on GitHub passed (`22c28e9`, `1f3b1e0`).

## Question 1: the 30-second home-page test

**v2 (live since about 22:33 UTC; the version judges will see).** Within 30 s (the fold plus about two scrolls):

| | Could I state it? | Text that told me, or what was missing |
|---|---|---|
| (a) the problem | Yes | Hero: "A new restaurant with great food sponsors a few meals, so people can taste it and come back as paying customers. Firstcall does the same for AI agents…". Then "Good services need their first customers… the agent's wallet is empty… pay-per-request services for agents have no sign-up and no account, so the usual free trial has nowhere to live." |
| (b) why QDay benefits | No, not within 30 s | QDay isn't named above the fold. It is answered far down: "QDay is building payment rails… Rails alone don't bring customers. Firstcall removes one barrier to adoption: new agents can try useful paid services before anyone funds their wallets." Also the example "Hypothetical: Imagine QDay sets aside $100…". v1's "Why it matters for QDay" block ("merchants earn from day one instead of giving trials away") was clearer. |
| (c) how an agent with no money becomes a customer | Mostly | "An eligible agent then buys services with nothing in its own wallet." Flow: "Agent (holding no money) asks a service… Firstcall campaign checks the rules and pays the merchant the full price." Then "From first purchase to paying customer": "the owner signs a spending limit and the agent continues with its own money". Missing in v2: how an agent becomes eligible. The invite link and free access pass are no longer described; only "Deciding who gets a free pass stays the sponsor's responsibility". |
| (d) merchants receive real stablecoin (tUSD8) | Partly | The hero says "the business is paid in full", without naming the currency. The token appears only in "See it happen on Aevum": "the two businesses receive 0.03 tUSD8 from the sponsor" and "tUSD8 is QDay's test dollar stablecoin". Also "Aevum: Settles payments in tUSD8." |
| (e) how sponsors keep financial control | Yes | Hero: "the sponsor's rules decide exactly where the money can go". "How it works" lists which businesses can be paid, the most per purchase, free purchases per agent, the most per business, and the end date. "Your campaign. Your rules.": "Unused money can only ever go to the sponsor's refund address". |
| (f) what post-quantum protects | Yes, but not within 30 s | "Stronger: wallet plus a post-quantum key · Restart spending · Approve agents again · Add money or give a business more · Withdraw money to an address"… "It protects the campaign's money and powers; the individual payments still use ordinary signatures, so Firstcall is not quantum-resistant end to end." Also "The stronger check is optional and is switched on per campaign." |
| (g) how to check the claims | Yes, lower down | Live list "Latest purchases paid by the sponsor" with a "verify" link on each. "Verify our evidence → Check any purchase yourself, or every claim with one command." Footer: "One command checks every public claim from a clone: node scripts/check-live.mjs." v2 replaced v1's inline list of 13 authority and refusal transactions (with explorer links) with a GitHub link, "Every transaction, recorded" (docs/EVIDENCE.md). |

**v1 (read at 22:00 UTC).** (a), (c), (d) and (e) were all at or just below the fold:

- (a): "a new agent can't try anything until it holds tokens"
- (c): step 02, "Through the sponsor's invite link it gets a free access pass. Issuing one costs nothing."
- (d): step 03, "The campaign pays the merchant its full price in tUSD8, on Aevum"
- (e): "spending rules the token itself enforces"

(b), (f) and (g) had their own sections, "Why it matters for QDay", "What post-quantum protects" and "Don't take our word for it", each one or two screens down.

**Bottom line:** v2 explains the problem and the sponsor's control better. v1 was faster on what is specific to QDay: QDay itself, tUSD8, the invite pass, and post-quantum.

## Timings and failure counts

| Action | Time |
|---|---|
| Home page open | 3.2 s |
| Run 1 (defaults, demo campaign) | 19.7 s total: access pass 3.9 s, Aevum Lookup paid and delivered 8.8 s, Page Extract 7.0 s |
| Run 2 (`https://example.invalid/`) | about 11 s: pass 4.2 s, lookup re-delivered 3.3 s, extract refused 2.8 s |
| Run 3 (ended-campaign invite) | 3.8 s to "This campaign is paused or has ended." |
| Run 4 (`http://127.0.0.1/`) | about 11 s: pass 3.9 s, lookup re-delivered 3.3 s, extract refused 3.2 s |
| /verify decode | about 3 s (all hashes tried returned in 3–6 s) |
| Demo campaign console, full load | about 10 s to "read just now"; ended campaign about 6 s |
| Console for a non-campaign contract | 3–4 s to a (wrong) "did not answer in time" |
| `npx @firstcall/cli` | 17 s first run including install; `verify` 3 s; `campaign` 4 s |

- **Agent runs:** 4 of 4 allowed. Two produced payments; two were the failure tests.
- **Payment attempts:** 2 settlements, 2 succeeded on the first attempt (`attempts: 1`, server timing settle 5.0 s and 3.8 s). Payment failures: 0. RPC stalls observed: 0. Retries needed: 0.
- **Intended failures:** 2 refused documents (HTTP 400, not charged) and 1 refused ended campaign.
- **429 / hourly-limit messages:** none seen. I waited at least 1 minute between issuer requests (22:01, 22:08, 22:11, 22:13 UTC).
- **Console loads:** no real timeouts. The 3 "did not answer in time" messages were the wrong diagnosis for non-campaign contracts (finding 9).
- **Tool note:** a few `agent-browser` clicks on elements outside the viewport reported "Done" without clicking ("Show more", "+ Add another merchant"). After `scrollintoview` they worked. One download command hung because the daemon was busy, and succeeded on retry. These are harness issues, not product issues.

## Transactions I caused

All came from the public demo campaign `0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB`, for my browser agent `0x0e63D09c4134ADa8Fbb05f7622a796Efdda7fbE8` (free call #1 at each merchant):

| UTC | Service | Amount | Paid by (envelope) → merchant | Transaction |
|---|---|---|---|---|
| 22:01:35 | Aevum Lookup | 0.01 tUSD8 | `0x01B4DB4b5AfFa1Ce276FC49f690ef3864B7A516D` → `0x4Dd39418B3481248E888137026C3f85E028b931b` | https://explorer-test.qday.info/tx/0x8fbfa6a92ed23d6b5507d9d10766c1e1638c43cff618c423aacc5c73d4d09a08 |
| 22:01:43 | Page Extract | 0.02 tUSD8 | `0xFBfed7Ed4ba876FBEB65A52a4fB5bcaB6F3fB026` → `0xa3EED1e615F13715223F8ec83405AB7D5b51a2Bb` | https://explorer-test.qday.info/tx/0x1125c2f1984103285d6182f699d9c50f260fe368f382b83a9a3a626c28e519a4 |

- **Total spent:** 0.03 tUSD8 of the demo budget. My agent's balance was 0 tUSD8 and 0 tQDAY before and after every run.
- **Runs 2 and 4** re-delivered the lookup under `0x8fbfa6…` (no new transaction), and their failed extracts produced no transaction.
- **Run 3** produced no transaction.
- **Unused agents:** three more were created by visiting /try in other sessions or pressing "new" (`0x557b28…4196`, `0xAA067E…b15a`, `0xD035a2…f373`). They never ran and caused no transaction.
- **The judges' campaign** `0xB7233f…aF66` was not used.

Screenshots in this folder: `mobile-console-left.png` (finding 1), `verify-stale.png` (finding 2), `verify-reverted.png` (finding 3), `run2-full.png` (finding 5), `run1-full.png` (run 1).
