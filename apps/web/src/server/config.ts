import { getAddress, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`missing environment variable ${name}`);
  return v;
}

export function baseUrl(): string {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

export const facilitatorAccount = () => privateKeyToAccount(required("FACILITATOR_PRIVATE_KEY") as Hex);
export const issuerAccount = () => privateKeyToAccount(required("ISSUER_PRIVATE_KEY") as Hex);

export type MerchantKey = "extract" | "aevum";

export const merchants: Record<MerchantKey, { name: string; price: string; path: string; envKey: string }> = {
  extract: { name: "Page Extract", price: "20000", path: "/api/m/extract", envKey: "MERCHANT_EXTRACT_PRIVATE_KEY" },
  aevum: { name: "Aevum Lookup", price: "10000", path: "/api/m/aevum", envKey: "MERCHANT_AEVUM_PRIVATE_KEY" },
};

export const merchantAccount = (key: MerchantKey) => privateKeyToAccount(required(merchants[key].envKey) as Hex);

export const demoTreasury = (): Address => getAddress(required("FIRSTCALL_TREASURY"));

export const inviteCodes = () =>
  (process.env.INVITE_CODES ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
