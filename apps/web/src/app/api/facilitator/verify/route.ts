import { NextResponse, type NextRequest } from "next/server";
import { facilitator } from "@/server/facilitator";
import { checkPayee } from "@/server/facilitator-policy";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body?.paymentPayload || !body?.paymentRequirements) return NextResponse.json({ error: "expected { paymentPayload, paymentRequirements }" }, { status: 400 });
  const { paymentPayload, paymentRequirements } = body;
  const refused = checkPayee(paymentRequirements);
  if (refused) return NextResponse.json(refused, { status: 400 });
  const result = await facilitator().verify(paymentPayload, paymentRequirements);
  if (!result.isValid) console.warn("facilitator verify refused", result.invalidReason, result.invalidMessage ?? "", result.payer);
  return NextResponse.json(result);
}
