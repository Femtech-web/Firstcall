import type { NextRequest } from "next/server";
import { paidRoute } from "@/server/paid";
import { extractPage } from "@/server/merchants/extract";

export const runtime = "nodejs";
export const maxDuration = 60;

// Page Extract: URL → clean Markdown, title, description, outline, word count. 0.02 tUSD8 per call.
export const GET = paidRoute("extract", (req: NextRequest) => extractPage(req.nextUrl.searchParams.get("url")));
