// Live authority and enforcement scenario on a campaign (SPEC §4.3, AC-4..AC-11). Expected failures are sent
// as real transactions with fixed gas (no pre-simulation), so they are mined as reverted and visible on-chain.
// Usage: pnpm firstcall authority-live [campaign]
import { ExactEvmScheme } from "@x402/evm/exact/facilitator";
import { toFacilitatorEvmSigner } from "@x402/evm";
import type { PaymentRequirements } from "@x402/core/types";
import { encodeAbiParameters, encodeFunctionData, keccak256, parseAbi, toFunctionSelector, zeroHash, type Address, type Hex } from "viem";
import {
  AEVUM_NETWORK, TUSD8, TUSD8_DOMAIN, buildSponsoredPayment, readEnvelope, requestHash, signVoucher, tokenAbi, treasuryAbi, txUrl,
} from "@firstcall/sdk";
import { account, addressOf, nowSeconds, publicClient, readJson, walletClient, writeJson } from "../env.ts";
import { pqKey } from "../pq.ts";

const name = process.argv[2] ?? "demo";
const campaign = readJson<{ treasury: Address }>(`deployments/campaigns/${name}.json`);
const deployments = readJson<{ pqVerifier: { adapter: Address } }>("deployments/aevum.json");
const T = campaign.treasury;
const owner = walletClient("sponsor");
const pq = pqKey("sponsor");
const AUTH = "(uint256 deadline, bytes pqPublicKey, bytes pqSignature)";
const abi = parseAbi([
  `function setVerifier(address newVerifier, bytes possessionSignature, ${AUTH} auth)`,
  `function unpause(${AUTH} auth)`,
  `function appointIssuer(address newIssuer, ${AUTH} auth)`,
  `function fundEnvelope(address merchant, uint256 amount, ${AUTH} auth)`,
  `function withdraw(address to, uint256 amount, ${AUTH} auth)`,
  "function pause()",
  "function revokeIssuer()",
]);
const sel = (sig: string) => toFunctionSelector(sig.replace(/\$AUTH/g, "(uint256,bytes,bytes)"));

type Row = { step: string; expect: "success" | "revert" | "refused"; ok: boolean; tx?: Hex; status?: string; gasUsed?: bigint; detail?: string };
const rows: Row[] = [];
const record = (r: Row) => {
  rows.push(r);
  console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.step}: ${r.status ?? r.detail ?? ""}${r.tx ? ` ${txUrl(r.tx)}` : ""}${r.gasUsed ? ` gas ${r.gasUsed}` : ""}`);
};

async function send(step: string, expect: "success" | "revert", from: ReturnType<typeof walletClient>, to: Address, data: Hex, gas: bigint) {
  const hash = await from.sendTransaction({ to, data, gas, type: "legacy" });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  record({ step, expect, ok: receipt.status === (expect === "success" ? "success" : "reverted"), tx: hash, status: receipt.status, gasUsed: receipt.gasUsed });
  return receipt;
}

async function hybrid(action: Hex, params: Hex, withPq: boolean) {
  const deadline = BigInt((await nowSeconds()) + 900);
  const nonce = await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "hybridNonce" });
  const message = await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "hybridMessage", args: [action, params, nonce, deadline] });
  return { deadline, pqPublicKey: pq.publicKey, pqSignature: withPq ? pq.sign(message) : ("0x" as Hex) };
}

const enc = (types: string, values: unknown[]) => keccak256(encodeAbiParameters(types.split(",").map((t) => ({ type: t })), values));

// 1. Classical → hybrid: register the verifier with a proof that the owner's ML-DSA-65 key verifies under it.
const verifierNow = await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "verifier" });
if (verifierNow === "0x0000000000000000000000000000000000000000") {
  const pop = pq.sign(await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "possessionMessage", args: [owner.account.address, pq.keyHash, deployments.pqVerifier.adapter] }));
  const auth = await hybrid(sel("setVerifier(address,bytes,$AUTH)"), enc("address", [deployments.pqVerifier.adapter]), false);
  await send("setVerifier: classical → hybrid with on-chain proof of possession", "success", owner, T, encodeFunctionData({ abi, functionName: "setVerifier", args: [deployments.pqVerifier.adapter, pop, auth] }), 12_000_000n);
}

// 2. Pause is cheap; unpausing needs both keys.
await send("pause with the ECDSA key alone", "success", owner, T, encodeFunctionData({ abi, functionName: "pause" }), 100_000n);
await send("unpause with the ECDSA key alone → refused", "revert", owner, T, encodeFunctionData({ abi, functionName: "unpause", args: [await hybrid(sel("unpause($AUTH)"), zeroHash, false)] }), 300_000n);
await send("unpause with ECDSA + ML-DSA-65", "success", owner, T, encodeFunctionData({ abi, functionName: "unpause", args: [await hybrid(sel("unpause($AUTH)"), zeroHash, true)] }), 12_000_000n);

// 3. Revoking the issuer is cheap and kills outstanding vouchers; appointing one needs both keys.
const agent = account("agent-3");
const epoch0 = Number(await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "issuerEpoch" }));
const oldVoucher = await signVoucher(account("issuer"), { treasury: T, beneficiary: agent.address, expiry: (await nowSeconds()) + 3600, issuerEpoch: epoch0 });
const fac = walletClient("facilitator");
const facilitator = new ExactEvmScheme(toFacilitatorEvmSigner({ ...fac, address: fac.account.address } as never));
const lookup = addressOf("merchant-aevum");
const env = (await readEnvelope(publicClient, T, lookup, TUSD8))!;
const requirements: PaymentRequirements = { scheme: "exact", network: AEVUM_NETWORK, asset: TUSD8, amount: "10000", payTo: lookup, maxTimeoutSeconds: 300, extra: { ...TUSD8_DOMAIN } };
const rh = requestHash({ method: "GET", url: "/api/m/aevum?address=0x0000000000000000000000000000000000000001" });
const built = await buildSponsoredPayment({ requirements, voucher: oldVoucher, agent, envelope: env.envelope, index: 1, requestHash: rh, nowSeconds: await nowSeconds() });
const before = await facilitator.verify(built.payload, requirements);
record({ step: "old voucher verifies before revocation (facilitator verify, nothing settled)", expect: "success", ok: before.isValid, detail: `isValid=${before.isValid}` });
await send("revokeIssuer with the ECDSA key alone", "success", owner, T, encodeFunctionData({ abi, functionName: "revokeIssuer" }), 100_000n);
const after = await facilitator.verify(built.payload, requirements);
record({ step: "the same voucher after revocation → refused", expect: "refused", ok: !after.isValid, detail: `isValid=${after.isValid} ${after.invalidReason ?? ""}` });
const issuer = addressOf("issuer");
await send("appointIssuer with the ECDSA key alone → refused", "revert", owner, T, encodeFunctionData({ abi, functionName: "appointIssuer", args: [issuer, await hybrid(sel("appointIssuer(address,$AUTH)"), enc("address", [issuer]), false)] }), 300_000n);
await send("appointIssuer with ECDSA + ML-DSA-65 (new epoch)", "success", owner, T, encodeFunctionData({ abi, functionName: "appointIssuer", args: [issuer, await hybrid(sel("appointIssuer(address,$AUTH)"), enc("address", [issuer]), true)] }), 12_000_000n);
const stale = await facilitator.verify(built.payload, requirements);
record({ step: "voucher from the old epoch stays dead under the re-appointed issuer", expect: "refused", ok: !stale.isValid, detail: `isValid=${stale.isValid}` });

// 4. Moving treasury money: funding an envelope needs both keys; a withdrawal with the ECDSA key alone is refused.
const extract = addressOf("merchant-extract");
const amount = 300_000n;
await send("fundEnvelope 0.30 tUSD8 with ECDSA + ML-DSA-65", "success", owner, T, encodeFunctionData({ abi, functionName: "fundEnvelope", args: [extract, amount, await hybrid(sel("fundEnvelope(address,uint256,$AUTH)"), enc("address,uint256", [extract, amount]), true)] }), 12_000_000n);
await send("withdraw to the owner with the ECDSA key alone → refused", "revert", owner, T, encodeFunctionData({ abi, functionName: "withdraw", args: [owner.account.address, 100_000n, await hybrid(sel("withdraw(address,uint256,$AUTH)"), enc("address,uint256", [owner.account.address, 100_000n]), false)] }), 300_000n);

// 5. Redemption rules enforced on-chain: authorizations submitted straight to tUSD8, skipping any facilitator.
const epoch = Number(await publicClient.readContract({ address: T, abi: treasuryAbi, functionName: "issuerEpoch" }));
const voucher = await signVoucher(account("issuer"), { treasury: T, beneficiary: agent.address, expiry: (await nowSeconds()) + 3600, issuerEpoch: epoch });
const forged = await signVoucher(account("agent-owner"), { treasury: T, beneficiary: agent.address, expiry: (await nowSeconds()) + 3600, issuerEpoch: epoch });
const transferAbi = parseAbi(["function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes signature)"]);
async function direct(step: string, req: PaymentRequirements, v: typeof voucher, index: number, overrideTo?: Address) {
  const p = await buildSponsoredPayment({ requirements: req, voucher: v, agent, envelope: (await readEnvelope(publicClient, T, getPayTo(req), TUSD8))!.envelope, index, requestHash: rh, nowSeconds: await nowSeconds() });
  const a = p.payload.payload as { signature: Hex; authorization: { from: Address; to: Address; value: string; validAfter: string; validBefore: string; nonce: Hex } };
  const data = encodeFunctionData({
    abi: transferAbi,
    functionName: "transferWithAuthorization",
    args: [a.authorization.from, overrideTo ?? a.authorization.to, BigInt(a.authorization.value), BigInt(a.authorization.validAfter), BigInt(a.authorization.validBefore), a.authorization.nonce, a.signature],
  });
  await send(step, "revert", fac, TUSD8, data, 400_000n);
}
const getPayTo = (r: PaymentRequirements) => r.payTo as Address;
await direct("payment redirected to an unapproved address → refused by tUSD8 via the envelope", requirements, voucher, 1, addressOf("agent-owner"));
await direct("amount above the price cap (0.02 > 0.01) → refused", { ...requirements, amount: "20000" }, voucher, 1);
await direct("voucher not signed by the issuer → refused", requirements, forged, 1);
await direct("index at the per-agent quota (3) → refused", requirements, voucher, 3);

writeJson(`docs/results/live/${name}-authority.json`, { at: new Date().toISOString(), treasury: T, verifier: deployments.pqVerifier.adapter, rows });
console.log(rows.every((r) => r.ok) ? "\nall steps behaved as specified" : "\nSOME STEPS DID NOT BEHAVE AS SPECIFIED");
