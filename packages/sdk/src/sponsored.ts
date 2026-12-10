import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import {
  encodeAbiParameters,
  getAddress,
  hashTypedData,
  keccak256,
  type Address,
  type Hex,
  type LocalAccount,
  type PublicClient,
} from "viem";
import { envelopeAbi, redemptionParams, tokenAbi, treasuryAbi } from "./abi.ts";
import { firstcallDomain, redeemTypes, type Voucher } from "./voucher.ts";

const transferWithAuthorizationTypes = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

export const nonceFor = (treasury: Address, beneficiary: Address, index: number): Hex =>
  keccak256(encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "uint32" }], [treasury, beneficiary, index]));

/**
 * Payment identifier derived from the payer (envelope) and its on-chain nonce, so a retry of the same
 * payment is recognisable. The nonce alone repeats across envelopes: tUSD8 scopes nonces per payer.
 */
export const paymentIdFor = (payer: Address, nonce: Hex) =>
  `fc_${keccak256(encodeAbiParameters([{ type: "address" }, { type: "bytes32" }], [payer, nonce])).slice(2)}`;

export type EnvelopeInfo = {
  envelope: Address;
  merchant: Address;
  maxPerCall: bigint;
  usesPerAgent: number;
  closed: boolean;
  balance: bigint;
};

export async function readEnvelope(client: PublicClient, treasury: Address, merchant: Address, token: Address) {
  const envelope = await client.readContract({ address: treasury, abi: treasuryAbi, functionName: "envelopeOf", args: [merchant] });
  if (envelope === "0x0000000000000000000000000000000000000000") return null;
  const [maxPerCall, usesPerAgent, closed, balance] = await Promise.all([
    client.readContract({ address: envelope, abi: envelopeAbi, functionName: "maxPerCall" }),
    client.readContract({ address: envelope, abi: envelopeAbi, functionName: "usesPerAgent" }),
    client.readContract({ address: envelope, abi: envelopeAbi, functionName: "closed" }),
    client.readContract({ address: token, abi: tokenAbi, functionName: "balanceOf", args: [envelope] }),
  ]);
  return { envelope, merchant: getAddress(merchant), maxPerCall, usesPerAgent, closed, balance } satisfies EnvelopeInfo;
}

export type SponsoredPayment = {
  payload: PaymentPayload;
  envelope: Address;
  nonce: Hex;
  index: number;
  paymentId: string;
  validBefore: bigint;
  requestHash: Hex;
};

/**
 * Builds a standard x402 v2 `exact` payment whose payer (`authorization.from`) is the merchant's
 * campaign envelope. The beneficiary agent signs it; tUSD8 checks it through the envelope's ERC-1271.
 */
export async function buildSponsoredPayment(args: {
  requirements: PaymentRequirements;
  extensions?: Record<string, unknown>;
  voucher: Voucher;
  agent: LocalAccount;
  envelope: Address;
  index: number;
  requestHash: Hex;
  nowSeconds: number;
  validitySeconds?: number;
}): Promise<SponsoredPayment> {
  const { requirements: req, voucher, agent, envelope, index } = args;
  if (getAddress(agent.address) !== getAddress(voucher.beneficiary)) throw new Error("voucher is for a different agent");
  const extra = req.extra as { name?: string; version?: string };
  if (!extra?.name || !extra?.version) throw new Error("payment requirements lack the token's EIP-712 name/version");
  const chainId = Number(req.network.split(":")[1]);
  const nonce = nonceFor(voucher.treasury, voucher.beneficiary, index);
  const validAfter = 0n;
  const validBefore = BigInt(
    Math.min(args.nowSeconds + (args.validitySeconds ?? Math.min(req.maxTimeoutSeconds, 600)), voucher.expiry),
  );
  const value = BigInt(req.amount);
  const to = getAddress(req.payTo);

  const authorization = hashTypedData({
    domain: { name: extra.name, version: extra.version, chainId, verifyingContract: getAddress(req.asset) },
    types: transferWithAuthorizationTypes,
    primaryType: "TransferWithAuthorization",
    message: { from: envelope, to, value, validAfter, validBefore, nonce },
  });
  const beneficiarySignature = await agent.signTypedData({
    domain: firstcallDomain(voucher.treasury, chainId),
    types: redeemTypes,
    primaryType: "Redeem",
    message: { envelope, authorization, request: args.requestHash },
  });
  const signature = encodeAbiParameters(redemptionParams, [
    {
      value,
      validAfter,
      validBefore,
      beneficiary: voucher.beneficiary,
      index,
      voucherExpiry: BigInt(voucher.expiry),
      requestHash: args.requestHash,
      voucherSignature: voucher.signature,
      beneficiarySignature,
    },
  ]);

  const paymentId = paymentIdFor(envelope, nonce);
  const extensions = structuredClone(args.extensions ?? {}) as Record<string, any>;
  if (extensions["payment-identifier"]?.info) extensions["payment-identifier"].info.id = paymentId;

  const payload: PaymentPayload = {
    x402Version: 2,
    accepted: req,
    payload: {
      signature,
      authorization: {
        from: envelope,
        to,
        value: value.toString(),
        validAfter: validAfter.toString(),
        validBefore: validBefore.toString(),
        nonce,
      },
    },
    extensions,
  };
  return { payload, envelope, nonce, index, paymentId, validBefore, requestHash: args.requestHash };
}
