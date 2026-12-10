import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient, getAddress, http, isAddress, recoverTypedDataAddress, type Address, type Hex } from "viem";
import { AEVUM_RPC, aevum, encodeVoucher, signVoucher, treasuryAbi } from "@firstcall/sdk";
import { demoTreasury, inviteCodes, issuerAccount } from "@/server/config";
import { codeHash, inviteDomain, inviteTypes } from "@/lib/campaign";
import { BLOCKS_PER_HOUR, ledgerWithin } from "@/server/ledger";

export const runtime = "nodejs";

const client = createPublicClient({ chain: aevum, batch: { multicall: true }, transport: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) });
const DEMO_LIFETIME_SECONDS = 2 * 3600;
const MAX_LIFETIME_SECONDS = 7 * 24 * 3600;
const PER_CLIENT_WINDOW_MS = 60_000;
const PER_CAMPAIGN_PER_HOUR = Number(process.env.VOUCHERS_PER_CAMPAIGN_PER_HOUR ?? 30);
const SPEND_PER_HOUR = BigInt(process.env.CAMPAIGN_SPEND_PER_HOUR ?? "600000");

// The two in-memory limits are best-effort, per server instance. The spend guard is read from Aevum, so it holds
// across instances and restarts. The hard bound on what vouchers can spend is on-chain: each merchant's envelope
// balance, the price cap and the calls per agent. None of this proves a unique person.
const lastByClient = new Map<string, number>();
const issuedByCampaign = new Map<string, number[]>();

type Body = {
  beneficiary?: string;
  invite?: string;
  treasury?: string;
  policy?: { voucherLifetime: number; expiry: number; signature: Hex };
};

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Body;
  if (!body.beneficiary || !isAddress(body.beneficiary)) return NextResponse.json({ error: "beneficiary must be an address" }, { status: 400 });
  if (!body.invite || body.invite.length > 128) return NextResponse.json({ error: "an invite code is required" }, { status: 400 });
  const agent = getAddress(body.beneficiary);
  const treasury: Address = body.treasury && isAddress(body.treasury) ? getAddress(body.treasury) : demoTreasury();
  const nowSec = Math.floor(Date.now() / 1000);

  // Eligibility: the public demo code for the demo campaign, or a policy the campaign's on-chain owner signed.
  let lifetime = DEMO_LIFETIME_SECONDS;
  const owner = await client.readContract({ address: treasury, abi: treasuryAbi, functionName: "owner" }).catch(() => null);
  if (!owner) return NextResponse.json({ error: "not a Firstcall campaign" }, { status: 404 });
  if (body.policy) {
    const p = body.policy;
    if (!(p.expiry > nowSec)) return NextResponse.json({ error: "this invite link has expired" }, { status: 403 });
    const signer = await recoverTypedDataAddress({
      domain: inviteDomain(treasury),
      types: inviteTypes,
      primaryType: "InvitePolicy",
      message: { treasury, code: codeHash(body.invite), voucherLifetime: p.voucherLifetime, expiry: BigInt(p.expiry) },
      signature: p.signature,
    }).catch(() => null);
    if (!signer || getAddress(signer) !== getAddress(owner)) {
      return NextResponse.json({ error: "this invite was not signed by the campaign's owner" }, { status: 403 });
    }
    lifetime = Math.min(Math.max(p.voucherLifetime, 300), MAX_LIFETIME_SECONDS);
  } else if (!(treasury === demoTreasury() && inviteCodes().includes(body.invite))) {
    return NextResponse.json({ error: "invite code not recognised" }, { status: 403 });
  }

  const ip = req.headers.get("x-vercel-forwarded-for") ?? req.headers.get("x-forwarded-for") ?? "local";
  const nowMs = Date.now();
  for (const k of [agent, ip]) {
    if (nowMs - (lastByClient.get(k) ?? 0) < PER_CLIENT_WINDOW_MS) {
      return NextResponse.json({ error: "One voucher per minute per agent and per visitor. Please wait a moment." }, { status: 429, headers: { "retry-after": "60" } });
    }
  }
  const recent = (issuedByCampaign.get(treasury) ?? []).filter((t) => nowMs - t < 3_600_000);
  if (recent.length >= PER_CAMPAIGN_PER_HOUR) {
    return NextResponse.json({ error: "This campaign has reached its hourly limit for new agents. Try again later." }, { status: 429, headers: { "retry-after": "600" } });
  }

  // Waits at most 2.5 s for the ledger; a campaign not yet indexed keeps indexing, and the on-chain bounds still apply.
  const { value: recentLedger } = await ledgerWithin(treasury, 2_500).catch(() => ({ value: null }));
  if (recentLedger) {
    const since = recentLedger.atBlock - BLOCKS_PER_HOUR;
    const spent = recentLedger.sponsored.filter((x) => x.block > since).reduce((sum, x) => sum + BigInt(x.amount), 0n);
    if (spent >= SPEND_PER_HOUR) {
      return NextResponse.json({ error: "This campaign has reached its hourly spending limit for new agents. Try again later." }, { status: 429, headers: { "retry-after": "600" } });
    }
  }

  const [active, issuer, epoch, end] = await client.readContract({ address: treasury, abi: treasuryAbi, functionName: "redemptionState" });
  const account = issuerAccount();
  if (getAddress(issuer) !== account.address) {
    return NextResponse.json({ error: "This campaign has not appointed the hosted Firstcall issuer (or revoked it)." }, { status: 409 });
  }
  if (!active) {
    const [ended, paused] = await Promise.all([
      client.readContract({ address: treasury, abi: treasuryAbi, functionName: "ended" }),
      client.readContract({ address: treasury, abi: treasuryAbi, functionName: "paused" }),
    ]).catch(() => [false, false]);
    const why = ended ? "This campaign has ended." : paused ? "This campaign is paused by its sponsor." : "This campaign is past its end date.";
    return NextResponse.json({ error: why }, { status: 409 });
  }

  const voucher = await signVoucher(account, {
    treasury,
    beneficiary: agent,
    expiry: Math.min(nowSec + lifetime, Number(end)),
    issuerEpoch: Number(epoch),
  });
  lastByClient.set(agent, nowMs);
  lastByClient.set(ip, nowMs);
  issuedByCampaign.set(treasury, [...recent, nowMs]);
  return NextResponse.json({ voucher, code: encodeVoucher(voucher) });
}
