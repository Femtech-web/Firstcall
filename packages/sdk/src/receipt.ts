import { getAddress, keccak256, recoverTypedDataAddress, toBytes, type Address, type Hex, type LocalAccount } from "viem";
import { fromB64url, toB64url } from "./b64.ts";
import { AEVUM_CHAIN_ID } from "./chain.ts";

/**
 * A merchant's signed statement that it delivered this response, for this request, against this
 * settlement. The official x402 privacy-minimal receipt binds only resource, network and payer
 * (x402 issue #3006); this one also binds amount, asset, payee, request, response and transaction.
 */
export type DeliveryReceipt = {
  merchant: Address;
  asset: Address;
  amount: string;
  payer: Address;
  beneficiary: Address;
  requestHash: Hex;
  responseHash: Hex;
  transaction: Hex;
  paymentId: string;
  deliveredAt: number;
  chainId: number;
  signature: Hex;
};

const domain = (chainId: number) => ({ name: "Firstcall Delivery Receipt", version: "1", chainId }) as const;
const types = {
  DeliveryReceipt: [
    { name: "merchant", type: "address" },
    { name: "asset", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "payer", type: "address" },
    { name: "beneficiary", type: "address" },
    { name: "requestHash", type: "bytes32" },
    { name: "responseHash", type: "bytes32" },
    { name: "transaction", type: "bytes32" },
    { name: "paymentId", type: "string" },
    { name: "deliveredAt", type: "uint64" },
  ],
} as const;

const message = (r: Omit<DeliveryReceipt, "signature" | "chainId">) => ({
  ...r,
  amount: BigInt(r.amount),
  deliveredAt: BigInt(r.deliveredAt),
});

export const responseHash = (body: string | Uint8Array): Hex => keccak256(typeof body === "string" ? toBytes(body) : body);

export async function signDeliveryReceipt(merchant: LocalAccount, r: Omit<DeliveryReceipt, "signature" | "chainId" | "merchant">) {
  const body = { ...r, merchant: merchant.address };
  const signature = await merchant.signTypedData({ domain: domain(AEVUM_CHAIN_ID), types, primaryType: "DeliveryReceipt", message: message(body) });
  return { ...body, chainId: AEVUM_CHAIN_ID, signature } satisfies DeliveryReceipt;
}

/** True iff the merchant named in the receipt signed exactly these fields. */
export async function verifyDeliveryReceipt(r: DeliveryReceipt): Promise<boolean> {
  try {
    const { signature, chainId, ...rest } = r;
    const signer = await recoverTypedDataAddress({ domain: domain(chainId), types, primaryType: "DeliveryReceipt", message: message(rest), signature });
    return getAddress(signer) === getAddress(r.merchant);
  } catch {
    return false;
  }
}

export const RECEIPT_HEADER = "x-firstcall-receipt";
export const encodeReceiptHeader = (r: DeliveryReceipt) => toB64url(r);
export const decodeReceiptHeader = (h: string) => fromB64url<DeliveryReceipt>(h);
