import { NextResponse, type NextRequest } from "next/server";
import { demoTreasury } from "@/server/config";
import { summary } from "@/server/ledger";
import { CACHE, campaignLedger } from "@/server/ledger-route";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// GET /api/ledger?treasury=0x… (defaults to the demo campaign): totals, merchants and authority, pinned to the
// explorer block `atBlock`. Histories are paged by /api/ledger/purchases. The body carries its own age.
export async function GET(req: NextRequest) {
  const r = await campaignLedger(req, demoTreasury);
  if (r.response) return r.response;
  return NextResponse.json(summary(r.ledger), { headers: CACHE });
}
