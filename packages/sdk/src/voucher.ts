import {
  encodeAbiParameters,
  keccak256,
  recoverTypedDataAddress,
  toBytes,
  type Address,
  type Hex,
  type LocalAccount,
} from "viem";
import { fromB64url, toB64url } from "./b64.ts";
import { AEVUM_CHAIN_ID } from "./chain.ts";

/** What an agent receives from a sponsor's issuer. Off-chain; costs nothing to issue. */
export type Voucher = {
  chainId: number;
  treasury: Address;
  beneficiary: Address;
  expiry: number;
  issuerEpoch: number;
  signature: Hex;
};

export const firstcallDomain = (treasury: Address, chainId = AEVUM_CHAIN_ID) =>
  ({ name: "Firstcall", version: "1", chainId, verifyingContract: treasury }) as const;

export const voucherTypes = {
  Voucher: [
    { name: "treasury", type: "address" },
    { name: "beneficiary", type: "address" },
    { name: "expiry", type: "uint64" },
    { name: "issuerEpoch", type: "uint64" },
  ],
} as const;

export const redeemTypes = {
  Redeem: [
    { name: "envelope", type: "address" },
    { name: "authorization", type: "bytes32" },
    { name: "request", type: "bytes32" },
  ],
} as const;

export async function signVoucher(
  issuer: LocalAccount,
  v: { treasury: Address; beneficiary: Address; expiry: number; issuerEpoch: number; chainId?: number },
): Promise<Voucher> {
  const chainId = v.chainId ?? AEVUM_CHAIN_ID;
  const signature = await issuer.signTypedData({
    domain: firstcallDomain(v.treasury, chainId),
    types: voucherTypes,
    primaryType: "Voucher",
    message: { treasury: v.treasury, beneficiary: v.beneficiary, expiry: BigInt(v.expiry), issuerEpoch: BigInt(v.issuerEpoch) },
  });
  return { chainId, treasury: v.treasury, beneficiary: v.beneficiary, expiry: v.expiry, issuerEpoch: v.issuerEpoch, signature };
}

export async function voucherSigner(v: Voucher): Promise<Address> {
  return recoverTypedDataAddress({
    domain: firstcallDomain(v.treasury, v.chainId),
    types: voucherTypes,
    primaryType: "Voucher",
    message: { treasury: v.treasury, beneficiary: v.beneficiary, expiry: BigInt(v.expiry), issuerEpoch: BigInt(v.issuerEpoch) },
    signature: v.signature,
  });
}

/** Compact, URL-safe voucher code for links: base64url(JSON). */
export const encodeVoucher = (v: Voucher) => toB64url(v);
export const decodeVoucher = (code: string) => fromB64url<Voucher>(code);

/** Path and query of a URL; the host is left out so a merchant behind a proxy hashes the same target. */
export const requestTarget = (url: string) => {
  const u = new URL(url, "http://firstcall.invalid");
  return u.pathname + u.search;
};

/**
 * Binds a payment to one HTTP request: method, target (path + query) and body. The agent signs it with
 * the payment, so the settlement calldata records which request the sponsor paid for.
 */
export function requestHash(req: { method: string; url: string; body?: string | Uint8Array }): Hex {
  const body = req.body === undefined ? new Uint8Array() : typeof req.body === "string" ? toBytes(req.body) : req.body;
  return keccak256(
    encodeAbiParameters(
      [{ type: "string" }, { type: "string" }, { type: "bytes32" }],
      [req.method.toUpperCase(), requestTarget(req.url), keccak256(body)],
    ),
  );
}
