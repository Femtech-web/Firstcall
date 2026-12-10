import { after, NextResponse, type NextRequest } from "next/server";
import { getAddress, isAddress, type Address } from "viem";
import { ledgerWithin } from "./ledger";

// How long a request waits for a campaign this server instance has never indexed before answering "indexing".
const FIRST_INDEX_WAIT_MS = 8_000;

/** Resolves ?treasury= and the ledger, or the response to send instead (bad input, still indexing, not a campaign). */
export async function campaignLedger(req: NextRequest, fallback: () => Address) {
  const t = req.nextUrl.searchParams.get("treasury");
  if (t && !isAddress(t)) return { response: NextResponse.json({ error: "treasury must be an address" }, { status: 400 }) };
  const treasury = t ? getAddress(t) : fallback();
  try {
    const { value, pending } = await ledgerWithin(treasury, FIRST_INDEX_WAIT_MS);
    if (pending) after(() => pending.then(() => undefined, () => undefined));
    if (!value) {
      return {
        response: NextResponse.json(
          { status: "indexing", message: "Reading this campaign from Aevum for the first time. This takes a few seconds." },
          { status: 503, headers: { "retry-after": "3", "cache-control": "no-store" } },
        ),
      };
    }
    return { treasury, ledger: value };
  } catch (e) {
    const msg = (e as Error).message;
    const notCampaign = /returned no data|execution reverted|function selector/i.test(msg);
    return {
      response: NextResponse.json(
        { error: notCampaign ? "not a Firstcall campaign" : "Aevum or its explorer did not answer in time. Try again in a moment." },
        { status: notCampaign ? 404 : 502, headers: { "cache-control": "no-store" } },
      ),
    };
  }
}

export const CACHE = { "cache-control": "public, s-maxage=15, stale-while-revalidate=300" };
