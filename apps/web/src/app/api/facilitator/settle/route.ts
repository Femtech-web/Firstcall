import { NextResponse, type NextRequest } from "next/server";
import { facilitator, serialized } from "@/server/facilitator";
import { checkPayee } from "@/server/facilitator-policy";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body?.paymentPayload || !body?.paymentRequirements) return NextResponse.json({ error: "expected { paymentPayload, paymentRequirements }" }, { status: 400 });
  const { paymentPayload, paymentRequirements } = body;
  const refused = checkPayee(paymentRequirements);
  if (refused) return NextResponse.json(refused, { status: 400 });
  const result = await serialized(() => facilitator().settle(paymentPayload, paymentRequirements));
  if (!result.success) console.warn("facilitator settle failed", result.errorReason, (result.errorMessage ?? "").slice(0, 300), result.payer);
  else console.log("facilitator settled", result.transaction, result.payer);
  return NextResponse.json(result);
}
