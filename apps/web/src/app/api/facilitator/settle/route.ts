import { NextResponse, type NextRequest } from "next/server";
import { facilitator, serialized } from "@/server/facilitator";
import { checkPayee } from "@/server/facilitatorPolicy";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { paymentPayload, paymentRequirements } = await req.json();
  const refused = checkPayee(paymentRequirements);
  if (refused) return NextResponse.json(refused, { status: 400 });
  return NextResponse.json(await serialized(() => facilitator().settle(paymentPayload, paymentRequirements)));
}
