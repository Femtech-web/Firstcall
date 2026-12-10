import { getAddress, recoverTypedDataAddress, type Address, type Hex, type LocalAccount } from "viem";
import { AEVUM_CHAIN_ID } from "./chain.ts";

/**
 * The owner's explicit permission for an agent to pay from its own wallet once sponsorship runs out.
 * Off-chain and enforced by the SDK; the hard on-chain ceiling is what the owner actually puts in the
 * agent's wallet. On-chain owner policies belong to wallets such as Trellis.
 */
export type SpendAuthorization = {
  chainId: number;
  owner: Address;
  agent: Address;
  merchants: Address[];
  maxPerPurchase: string; // base units
  total: string; // base units
  expiry: number;
  signature: Hex;
};

const domain = (chainId: number) => ({ name: "Firstcall Agent Spend", version: "1", chainId }) as const;
const types = {
  SpendAuthorization: [
    { name: "owner", type: "address" },
    { name: "agent", type: "address" },
    { name: "merchants", type: "address[]" },
    { name: "maxPerPurchase", type: "uint256" },
    { name: "total", type: "uint256" },
    { name: "expiry", type: "uint64" },
  ],
} as const;

const message = (a: Omit<SpendAuthorization, "signature" | "chainId">) => ({
  owner: a.owner,
  agent: a.agent,
  merchants: a.merchants,
  maxPerPurchase: BigInt(a.maxPerPurchase),
  total: BigInt(a.total),
  expiry: BigInt(a.expiry),
});

export async function signSpendAuthorization(
  owner: LocalAccount,
  a: { agent: Address; merchants: Address[]; maxPerPurchase: bigint; total: bigint; expiry: number; chainId?: number },
): Promise<SpendAuthorization> {
  const chainId = a.chainId ?? AEVUM_CHAIN_ID;
  const body = {
    owner: owner.address,
    agent: getAddress(a.agent),
    merchants: a.merchants.map((m) => getAddress(m)),
    maxPerPurchase: a.maxPerPurchase.toString(),
    total: a.total.toString(),
    expiry: a.expiry,
  };
  const signature = await owner.signTypedData({ domain: domain(chainId), types, primaryType: "SpendAuthorization", message: message(body) });
  return { chainId, ...body, signature };
}

export async function verifySpendAuthorization(a: SpendAuthorization): Promise<boolean> {
  const signer = await recoverTypedDataAddress({
    domain: domain(a.chainId),
    types,
    primaryType: "SpendAuthorization",
    message: message(a),
    signature: a.signature,
  });
  return getAddress(signer) === getAddress(a.owner);
}

export type SpendRefusal =
  | "no_authorization"
  | "bad_signature"
  | "wrong_agent"
  | "expired"
  | "merchant_not_authorized"
  | "over_per_purchase"
  | "over_total";

/** Returns null if this purchase is within the owner's authorization, otherwise the reason it is not. */
export async function checkOwnFundsPurchase(args: {
  authorization: SpendAuthorization | undefined;
  agent: Address;
  merchant: Address;
  amount: bigint;
  alreadySpent: bigint;
  nowSeconds: number;
}): Promise<SpendRefusal | null> {
  const a = args.authorization;
  if (!a) return "no_authorization";
  if (!(await verifySpendAuthorization(a))) return "bad_signature";
  if (getAddress(a.agent) !== getAddress(args.agent)) return "wrong_agent";
  if (args.nowSeconds >= a.expiry) return "expired";
  if (!a.merchants.map((m) => getAddress(m)).includes(getAddress(args.merchant))) return "merchant_not_authorized";
  if (args.amount > BigInt(a.maxPerPurchase)) return "over_per_purchase";
  if (args.alreadySpent + args.amount > BigInt(a.total)) return "over_total";
  return null;
}
