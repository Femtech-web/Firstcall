import type { NextRequest } from "next/server";
import { paidRoute } from "@/server/paid";
import { lookupAddress } from "@/server/merchants/aevum";

export const runtime = "nodejs";
export const maxDuration = 60;

// Aevum Lookup: a counterparty profile of an Aevum address. 0.01 tUSD8 per call.
export const GET = paidRoute("aevum", (req: NextRequest) => lookupAddress(req.nextUrl.searchParams.get("address")));
