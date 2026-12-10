import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient, getAddress, http, isAddress } from "viem";
import { AEVUM_RPC, aevum, encodeVoucher, signVoucher, treasuryAbi } from "@firstcall/sdk";
import { demoTreasury, inviteCodes, issuerAccount } from "@/server/config";

export const runtime = "nodejs";

const client = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) });
const LIFETIME_SECONDS = 2 * 3600;
const issued = new Map<string, number>(); // beneficiary or ip -> last issue time (ms)
const WINDOW_MS = 60_000;

// The sponsor's eligibility rule for this demo campaign: a valid invite code, one voucher per agent
// key and per client per minute. Vouchers are signatures; issuing one costs nothing on-chain.
export async function POST(req: NextRequest) {
  const { beneficiary, invite } = (await req.json().catch(() => ({}))) as { beneficiary?: string; invite?: string };
  if (!beneficiary || !isAddress(beneficiary)) return NextResponse.json({ error: "beneficiary must be an address" }, { status: 400 });
  if (!invite || !inviteCodes().includes(invite)) return NextResponse.json({ error: "invite code not recognised" }, { status: 403 });
  const ip = req.headers.get("x-vercel-forwarded-for") ?? req.headers.get("x-forwarded-for") ?? "local";
  const agent = getAddress(beneficiary);
  const nowMs = Date.now();
  for (const k of [agent, ip]) {
    if (nowMs - (issued.get(k) ?? 0) < WINDOW_MS) return NextResponse.json({ error: "slow down: one voucher per minute" }, { status: 429 });
  }

  const treasury = demoTreasury();
  const [active, issuer, epoch, end] = await client.readContract({ address: treasury, abi: treasuryAbi, functionName: "redemptionState" });
  const account = issuerAccount();
  if (!active || getAddress(issuer) !== account.address) {
    return NextResponse.json({ error: "campaign is not accepting new agents (paused, ended or issuer changed)" }, { status: 409 });
  }
  const nowSec = Math.floor(nowMs / 1000);
  const voucher = await signVoucher(account, {
    treasury,
    beneficiary: agent,
    expiry: Math.min(nowSec + LIFETIME_SECONDS, Number(end)),
    issuerEpoch: Number(epoch),
  });
  issued.set(agent, nowMs);
  issued.set(ip, nowMs);
  return NextResponse.json({ voucher, code: encodeVoucher(voucher) });
}
