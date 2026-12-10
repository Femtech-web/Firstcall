import { NextResponse, type NextRequest } from "next/server";
import { facilitator } from "@/server/facilitator";
import { checkPayee } from "@/server/facilitatorPolicy";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const { paymentPayload, paymentRequirements } = await req.json();
  const refused = checkPayee(paymentRequirements);
  if (refused) return NextResponse.json(refused, { status: 400 });
  const result = await facilitator().verify(paymentPayload, paymentRequirements);
  if (!result.isValid) console.warn("facilitator verify refused", result.invalidReason, result.invalidMessage ?? "", result.payer);
  return NextResponse.json(result);
}
