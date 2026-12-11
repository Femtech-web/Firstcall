import { NextResponse, type NextRequest } from "next/server";
import { getAddress, isAddress } from "viem";
import { AEVUM_EXPLORER } from "@firstcall/sdk";
import deployments from "../../../../../../deployments/aevum.json";
import { labelOfTx } from "@/server/labels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Log = { block_number: number; transaction_hash: string; decoded: { parameters: { name: string; value: string }[] } | null };
type Campaign = { treasury: string; owner: string; budget: string; end: number; hybridAtCreation: boolean; block: number; tx: string; factory: string };

const FACTORIES = [deployments.factory.address, deployments.factoryV2.address];
let cache: { at: number; value: Campaign[] } | null = null;

async function campaignsOf(factory: string): Promise<Campaign[]> {
  const out: Campaign[] = [];
  let query = `${AEVUM_EXPLORER}/api/v2/addresses/${factory}/logs`;
  for (let page = 0; page < 20; page++) {
    const res = await fetch(query, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (res.status === 404) break;
    if (!res.ok) throw new Error(`explorer ${res.status}`);
    const body = (await res.json()) as { items: Log[]; next_page_params: Record<string, string | number> | null };
    for (const l of body.items) {
      const p = Object.fromEntries((l.decoded?.parameters ?? []).map((x) => [x.name, x.value]));
      if (!p.treasury) continue;
      out.push({ treasury: getAddress(p.treasury), owner: getAddress(p.owner), budget: p.budget, end: Number(p.end), hybridAtCreation: p.verifier !== "0x0000000000000000000000000000000000000000", block: l.block_number, tx: l.transaction_hash, factory });
    }
    if (!body.next_page_params) break;
    query = `${AEVUM_EXPLORER}/api/v2/addresses/${factory}/logs?${new URLSearchParams(Object.entries(body.next_page_params).map(([k, v]) => [k, String(v)]))}`;
  }
  return out;
}

// GET /api/campaigns?owner=0x…&limit=20&cursor=<block> : campaigns created by the Firstcall factories, newest first.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const owner = q.get("owner");
  if (owner && !isAddress(owner)) return NextResponse.json({ error: "owner must be an address" }, { status: 400 });
  try {
    if (!cache || Date.now() - cache.at > 30_000) {
      const lists = await Promise.all(FACTORIES.map(campaignsOf));
      cache = { at: Date.now(), value: lists.flat().sort((a, b) => b.block - a.block) };
    }
    const limit = Math.min(Math.max(Number(q.get("limit")) || 20, 1), 100);
    const cursor = Number(q.get("cursor") ?? Infinity);
    const matching = cache.value.filter((c) => !owner || c.owner === getAddress(owner));
    const page = matching.filter((c) => c.block < cursor).slice(0, limit);
    const items = await Promise.all(page.map(async (c) => ({ ...c, name: (await labelOfTx(c.tx).catch(() => null))?.name ?? null })));
    const last = page[page.length - 1];
    const more = last ? matching.indexOf(last) < matching.length - 1 : false;
    return NextResponse.json(
      { total: matching.length, items, nextCursor: more ? String(last.block) : null },
      { headers: { "cache-control": "public, s-maxage=30, stale-while-revalidate=300" } },
    );
  } catch {
    return NextResponse.json({ error: "The Aevum explorer did not answer in time. Try again in a moment." }, { status: 502 });
  }
}
