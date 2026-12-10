import type { FirstcallEvent, PaidResult, PaymentRecord } from "@firstcall/sdk";

export type BriefInput = { baseUrl: string; counterparty: string; documentUrl: string };

type Lookup = {
  address: string;
  kind: "contract" | "account";
  contractName: string | null;
  sourceVerified: boolean | null;
  balances: { tQDAY: string | null; tUSD8: string | null };
  activity: { transactions: number | null; tokenTransfers: number | null };
  recentTUSD8Counterparties: { address: string; payments: number; sent: string; received: string }[];
  explorer: string;
};
type Extract = { url: string; title: string | null; description: string | null; wordCount: number; outline: string[]; markdown: string };

export type Purchase = { service: string; url: string; status: number; payment: PaymentRecord | null; attempts: number; stopped?: string; notSettled?: string; receipt?: unknown };
export type Assessment = "no-red-flags" | "review" | "incomplete";
export type BriefResult = {
  ok: boolean;
  brief: string;
  assessment: Assessment;
  generatedAt: string;
  input: BriefInput;
  lookup: Lookup | null;
  document: Omit<Extract, "markdown"> | null;
  purchases: Purchase[];
  notes: string[];
};

const EXPLORER = "https://explorer-test.qday.info";

/** One sentence a non-specialist can act on, from the on-chain lookup. */
function plainWords(l: Lookup): string {
  const parts = [l.kind === "contract" ? "This address is a program (a smart contract), not a person." : "This address is a wallet, run by a person or an agent."];
  const dollars = Number(l.balances.tUSD8 ?? "0");
  const money = `It holds about ${Math.round(dollars).toLocaleString("en-US")} test dollars`;
  parts.push(l.activity.transactions === null ? `${money}; its activity could not be checked.` : `${money} and has made ${l.activity.transactions} transactions.`);
  if (l.kind === "contract" && !l.sourceVerified) parts.push("Its code is not published, so be careful before paying it.");
  else if (l.activity.transactions !== null && l.activity.transactions < 5) parts.push("It is new, so be careful before paying it.");
  return parts.join(" ");
}

const MAX_ATTEMPTS = 3;

/**
 * A deterministic agent task: decide whether a counterparty looks safe to transact with.
 * It buys two paid services and writes a brief. Payment decisions are the SDK's: sponsored first,
 * own funds only if authorized, never twice for one request.
 */
export async function runCounterpartyBrief(
  input: BriefInput,
  paidFetch: (url: string, init?: RequestInit) => Promise<PaidResult>,
  extractReceipt: (res: Response) => unknown = () => undefined,
  log: (e: FirstcallEvent | { type: "step"; text: string }) => void = () => {},
): Promise<BriefResult> {
  const purchases: Purchase[] = [];

  async function buy<T>(service: string, url: string): Promise<T | null> {
    log({ type: "step", text: `buy ${service}` });
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const r = await paidFetch(url);
        const p: Purchase = { service, url, status: r.response.status, payment: r.payment, attempts: attempt, stopped: r.stopped ?? r.rejected, notSettled: r.notSettled };
        if (r.rejected) {
          log({ type: "step", text: `${service}: delivery rejected (${r.rejected})` });
          purchases.push(p);
          return null;
        }
        if (r.response.ok) {
          p.receipt = extractReceipt(r.response);
          purchases.push(p);
          return (await r.response.json()) as T;
        }
        // Retry server errors, and a 402 that follows a payment we sent: the SDK re-sends the same signed
        // payment (or collects it if it settled), so a retry never pays twice.
        const retryable = r.response.status >= 500 || (r.response.status === 402 && !r.stopped);
        if (retryable && attempt < MAX_ATTEMPTS) continue;
        // The merchant refused to serve (and so did not charge): keep its reason.
        if (!p.stopped && !p.notSettled && r.response.status < 500) {
          const body = (await r.response.clone().json().catch(() => null)) as { error?: string } | null;
          if (body?.error) p.stopped = body.error;
        }
        purchases.push(p);
        return null;
      } catch (e) {
        log({ type: "step", text: `${service} attempt ${attempt} failed: ${(e as Error).message}` });
        if (attempt === MAX_ATTEMPTS) purchases.push({ service, url, status: 0, payment: null, attempts: attempt, stopped: (e as Error).message });
      }
    }
    return null;
  }

  const base = input.baseUrl.replace(/\/$/, "");
  const lookup = await buy<Lookup>("Aevum Lookup", `${base}/api/m/aevum?address=${encodeURIComponent(input.counterparty)}`);
  const rawDoc = await buy<Extract>("Page Extract", `${base}/api/m/extract?url=${encodeURIComponent(input.documentUrl)}`);
  const doc = rawDoc && Array.isArray(rawDoc.outline) ? rawDoc : null;

  const notes: string[] = [];
  const generatedAt = new Date().toISOString();
  const body: string[] = [];
  if (lookup) {
    const tx = lookup.activity.transactions;
    body.push(`## On Aevum`, ``);
    body.push(`- Type: ${lookup.kind}${lookup.contractName ? ` (${lookup.contractName})` : ""}`);
    if (lookup.kind === "contract") {
      body.push(`- Source verified on the explorer: ${lookup.sourceVerified ? "yes" : "no"}`);
      if (!lookup.sourceVerified) notes.push("Contract source is not verified: review before paying it.");
    }
    body.push(`- Balances: ${lookup.balances.tUSD8 ?? "?"} tUSD8, ${lookup.balances.tQDAY ?? "?"} tQDAY`);
    if (tx === null) {
      body.push(`- Activity: unknown (the explorer did not answer)`);
      notes.push("Activity could not be checked; treat the counterparty as unverified.");
    } else {
      body.push(`- Activity: ${tx} transactions, ${lookup.activity.tokenTransfers ?? "unknown"} token transfers`);
      if (tx < 5) notes.push(`New counterparty: only ${tx} transactions on Aevum.`);
    }
    if (lookup.recentTUSD8Counterparties.length) {
      body.push(`- Recent tUSD8 counterparties:`);
      for (const c of lookup.recentTUSD8Counterparties.slice(0, 5)) body.push(`  - \`${c.address}\`: ${c.payments} ${c.payments === 1 ? "payment" : "payments"}, sent ${c.sent}, received ${c.received}`);
    } else {
      notes.push("No recent tUSD8 history.");
    }
    body.push(``);
  } else {
    notes.push("Could not buy the Aevum lookup; the brief is incomplete.");
  }
  if (doc) {
    body.push(`## Document`, ``, `- Title: ${doc.title ?? "(none)"}`, `- ${doc.wordCount} words`);
    if (doc.description) body.push(`- Summary: ${doc.description}`);
    if (doc.outline.length) {
      body.push(`- Outline:`);
      for (const h of doc.outline.slice(0, 8)) body.push(`  - ${h.replace(/^#+\s*/, "")}`);
    }
    body.push(``);
  } else {
    notes.push("Could not buy the page extract; the brief is incomplete.");
  }

  const assessment: Assessment = !lookup || !doc ? "incomplete" : notes.length ? "review" : "no-red-flags";
  const verdict = {
    "no-red-flags": "No red flags in the two sources checked.",
    review: "Review before transacting: see the notes below.",
    incomplete: "Incomplete: at least one source could not be bought.",
  }[assessment];

  const lines: string[] = [
    `# Counterparty brief`,
    ``,
    `Counterparty: \`${input.counterparty}\``,
    `Document: ${input.documentUrl}`,
    `Prepared: ${generatedAt}`,
    ``,
    `**Assessment:** ${verdict}`,
    ...(lookup ? [``, `**In plain words:** ${plainWords(lookup)}`] : []),
    ``,
    ...body,
    `## Notes`,
    ``,
    ...(notes.length ? notes.map((n) => `- ${n}`) : ["- Nothing unusual found."]),
    ``,
    `## Sources`,
    ``,
    `- Aevum explorer: ${lookup?.explorer ?? `${EXPLORER}/address/${input.counterparty}`}`,
    doc ? `- Document as fetched at ${generatedAt}: ${input.documentUrl}` : `- Document: ${input.documentUrl} (could not be fetched; nothing was charged for it)`,
    ``,
    `## Limitations`,
    ``,
    `- Two sources only: the address's on-chain record on QDay Aevum testnet and one public document. No identity, legal or off-chain reputation check.`,
    `- The document is a snapshot of the page when it was fetched; it may have changed since.`,
    `- Activity counts come from the explorer and can lag the chain.`,
    `- This is an automated summary, not advice.`,
    ``,
    `## Evidence: what was bought`,
    ``,
  ];
  for (const p of purchases) {
    const pay = p.payment;
    lines.push(
      `- ${p.service}: HTTP ${p.status}` +
        (pay ? `, ${Number(pay.amount) / 1e6} tUSD8 ${pay.mode === "sponsored" ? "paid by the sponsor" : "paid from own funds"}` : "") +
        (pay?.transaction ? `, settlement ${EXPLORER}/tx/${pay.transaction}` : "") +
        (pay?.receipt ? `, merchant receipt signed by \`${pay.receipt.merchant}\`` : "") +
        (p.stopped ? `, stopped: ${p.stopped}` : ""),
    );
  }
  const document = doc ? { url: doc.url, title: doc.title, description: doc.description, wordCount: doc.wordCount, outline: doc.outline } : null;
  return { ok: Boolean(lookup && doc), brief: lines.join("\n"), assessment, generatedAt, input, lookup, document, purchases, notes };

}
