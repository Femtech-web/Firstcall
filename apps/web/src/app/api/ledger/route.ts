import { NextResponse, type NextRequest } from "next/server";
import { getAddress, isAddress } from "viem";
import { ledger } from "@/server/ledger";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// GET /api/ledger?treasury=0x… (defaults to the demo campaign). Served from the CDN for 15 s, then stale for up to
// 5 minutes while it revalidates; the body carries its own age so pages can show how fresh it is.
export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("treasury");
  if (t && !isAddress(t)) return NextResponse.json({ error: "treasury must be an address" }, { status: 400 });
  try {
    const l = await ledger(t ? getAddress(t) : undefined);
    return NextResponse.json(l, { headers: { "cache-control": "public, s-maxage=15, stale-while-revalidate=300" } });
  } catch (e) {
    const msg = (e as Error).message;
    const notCampaign = /returned no data|execution reverted|function selector/i.test(msg);
    return NextResponse.json(
      { error: notCampaign ? "not a Firstcall campaign treasury" : msg },
      { status: notCampaign ? 404 : 502, headers: { "cache-control": "no-store" } },
    );
  }
}
