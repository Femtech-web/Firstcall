import { NextResponse } from "next/server";
import { facilitator } from "@/server/facilitator";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(facilitator().getSupported());
}
