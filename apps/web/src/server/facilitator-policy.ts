import { getAddress, isAddress } from "viem";
import { AEVUM_NETWORK, TUSD8 } from "@firstcall/sdk";
import { merchantAccount, merchants, type MerchantKey } from "./config";

// This hosted facilitator pays gas only for the listed merchants, in tUSD8, on Aevum.
// It is still the official facilitator; the policy only decides whose payments it relays.
export function checkPayee(req: { network?: string; asset?: string; payTo?: string } | undefined) {
  if (!req || req.network !== AEVUM_NETWORK || !req.asset || !isAddress(req.asset) || getAddress(req.asset) !== TUSD8) {
    return { isValid: false, invalidReason: "unsupported_network_or_asset" };
  }
  const allowed = (Object.keys(merchants) as MerchantKey[]).map((k) => merchantAccount(k).address);
  if (!req.payTo || !isAddress(req.payTo) || !allowed.includes(getAddress(req.payTo))) {
    return { isValid: false, invalidReason: "payee_not_served_by_this_facilitator" };
  }
  return null;
}
