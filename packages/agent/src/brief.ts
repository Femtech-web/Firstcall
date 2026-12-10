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

export type Purchase = { service: string; url: string; status: number; payment: PaymentRecord | null; attempts: number; stopped?: string; receipt?: unknown };
export type BriefResult = { ok: boolean; brief: string; purchases: Purchase[]; notes: string[] };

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
        const p: Purchase = { service, url, status: r.response.status, payment: r.payment, attempts: attempt, stopped: r.stopped ?? r.rejected };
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
  const lines: string[] = [`# Counterparty brief`, ``, `Counterparty: \`${input.counterparty}\``, `Document: ${input.documentUrl}`, ``];
  if (lookup) {
    const tx = lookup.activity.transactions;
    lines.push(`## On Aevum`, ``);
    lines.push(`- Type: ${lookup.kind}${lookup.contractName ? ` (${lookup.contractName})` : ""}`);
    if (lookup.kind === "contract") {
      lines.push(`- Source verified on the explorer: ${lookup.sourceVerified ? "yes" : "no"}`);
      if (!lookup.sourceVerified) notes.push("Contract source is not verified: review before paying it.");
    }
    lines.push(`- Balances: ${lookup.balances.tUSD8 ?? "?"} tUSD8, ${lookup.balances.tQDAY ?? "?"} tQDAY`);
    if (tx === null) {
      lines.push(`- Activity: unknown (the explorer did not answer)`);
      notes.push("Activity could not be checked; treat the counterparty as unverified.");
    } else {
      lines.push(`- Activity: ${tx} transactions, ${lookup.activity.tokenTransfers ?? "unknown"} token transfers`);
      if (tx < 5) notes.push(`New counterparty: only ${tx} transactions on Aevum.`);
    }
    if (lookup.recentTUSD8Counterparties.length) {
      lines.push(`- Recent tUSD8 counterparties:`);
      for (const c of lookup.recentTUSD8Counterparties.slice(0, 5)) lines.push(`  - \`${c.address}\`: ${c.payments} payments, sent ${c.sent}, received ${c.received}`);
    } else {
      notes.push("No recent tUSD8 history.");
    }
    lines.push(`- Explorer: ${lookup.explorer}`, ``);
  } else {
    notes.push("Could not buy the Aevum lookup; the brief is incomplete.");
  }
  if (doc) {
    lines.push(`## Document`, ``, `- Title: ${doc.title ?? "(none)"}`, `- ${doc.wordCount} words`);
    if (doc.description) lines.push(`- Summary: ${doc.description}`);
    if (doc.outline.length) {
      lines.push(`- Outline:`);
      for (const h of doc.outline.slice(0, 8)) lines.push(`  - ${h.replace(/^#+\s*/, "")}`);
    }
    lines.push(``);
  } else {
    notes.push("Could not buy the page extract; the brief is incomplete.");
  }
  lines.push(`## Notes`, ``, ...(notes.length ? notes.map((n) => `- ${n}`) : ["- Nothing unusual found."]), ``);
  lines.push(`## Purchases`, ``);
  for (const p of purchases) {
    const pay = p.payment;
    lines.push(
      `- ${p.service}: HTTP ${p.status}` +
        (pay ? `, ${Number(pay.amount) / 1e6} tUSD8 ${pay.mode === "sponsored" ? "paid by the sponsor" : "paid from own funds"}${pay.transaction ? ` (tx ${pay.transaction})` : ""}` : "") +
        (p.stopped ? `, stopped: ${p.stopped}` : ""),
    );
  }
  return { ok: Boolean(lookup && doc), brief: lines.join("\n"), purchases, notes };
}
