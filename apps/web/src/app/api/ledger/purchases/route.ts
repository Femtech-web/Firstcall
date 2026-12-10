import { NextResponse, type NextRequest } from "next/server";
import { demoTreasury } from "@/server/config";
import { CACHE, campaignLedger } from "@/server/ledger-route";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const MAX_LIMIT = 100;

// GET /api/ledger/purchases?treasury=&kind=sponsored|self-paid&agent=&merchant=&order=desc|asc&limit=20&cursor=
// One page of a campaign's purchases at the ledger's `atBlock`. `cursor` is the `nextCursor` of the previous page
// ("block:tx"), so pages stay stable while new purchases arrive. `total` counts every match, not just this page.
export async function GET(req: NextRequest) {
  const r = await campaignLedger(req, demoTreasury);
  if (r.response) return r.response;
  const q = req.nextUrl.searchParams;
  const kind = q.get("kind") === "self-paid" ? "self-paid" : "sponsored";
  const agent = q.get("agent")?.toLowerCase().trim();
  const merchant = q.get("merchant")?.toLowerCase().trim();
  const asc = q.get("order") === "asc";
  const limit = Math.min(Math.max(Number(q.get("limit")) || 20, 1), MAX_LIMIT);
  const [cursorBlock, cursorTx] = (q.get("cursor") ?? "").split(":");

  const rows: { tx: string; block: number; beneficiary: string | null; merchant: string }[] = kind === "sponsored" ? r.ledger.sponsored : r.ledger.selfPaid;
  const matching = rows.filter(
    (p) =>
      (!agent || (p.beneficiary ?? "").toLowerCase().includes(agent) || p.tx.toLowerCase().startsWith(agent)) &&
      (!merchant || p.merchant.toLowerCase() === merchant),
  );
  const ordered = asc ? matching : [...matching].reverse();
  const after = (p: { block: number; tx: string }) => {
    if (!cursorBlock) return true;
    const b = Number(cursorBlock);
    return asc ? p.block > b || (p.block === b && p.tx > cursorTx) : p.block < b || (p.block === b && p.tx < cursorTx);
  };
  const items = ordered.filter(after).slice(0, limit);
  const last = items[items.length - 1];
  const more = last ? ordered.indexOf(last) < ordered.length - 1 : false;
  return NextResponse.json(
    { atBlock: r.ledger.atBlock, kind, total: matching.length, items, nextCursor: more && last ? `${last.block}:${last.tx}` : null },
    { headers: CACHE },
  );
}
