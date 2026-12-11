import { hexToString, stringToHex, type Hex } from "viem";

// A campaign's name, and the names a sponsor gave merchants it added, travel with the launch transaction as
// trailing call data after the ABI-encoded arguments. The contracts ignore it; it is public and permanent.
const MARKER = stringToHex("firstcall:label:").slice(2);

export type CampaignLabel = { name?: string; merchants?: Record<string, string> };

export const labelSuffix = (l: CampaignLabel): Hex => `0x${MARKER}${stringToHex(JSON.stringify(l)).slice(2)}`;

export function readLabel(input: string): CampaignLabel | null {
  const i = input.toLowerCase().lastIndexOf(MARKER);
  if (i < 0) return null;
  try {
    const raw = JSON.parse(hexToString(`0x${input.slice(i + MARKER.length)}`)) as CampaignLabel;
    const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 60) : undefined;
    const merchants: Record<string, string> = {};
    for (const [a, n] of Object.entries(raw.merchants ?? {})) if (/^0x[0-9a-fA-F]{40}$/.test(a) && typeof n === "string" && n.trim()) merchants[a.toLowerCase()] = n.trim().slice(0, 40);
    return { name: name || undefined, merchants };
  } catch {
    return null;
  }
}
