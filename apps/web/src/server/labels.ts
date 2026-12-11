import { AEVUM_EXPLORER } from "@firstcall/sdk";
import { readLabel, type CampaignLabel } from "@/lib/label";

const API = `${AEVUM_EXPLORER}/api/v2`;
// Launch transactions never change, so a label is cached for good once read.
const byTx = new Map<string, CampaignLabel | null>();
const byTreasury = new Map<string, string>();

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
  if (!res.ok) throw new Error(`explorer ${res.status}`);
  return (await res.json()) as T;
}

export async function labelOfTx(tx: string): Promise<CampaignLabel | null> {
  if (byTx.has(tx)) return byTx.get(tx)!;
  const { raw_input } = await get<{ raw_input?: string }>(`/transactions/${tx}`);
  const label = raw_input ? readLabel(raw_input) : null;
  byTx.set(tx, label);
  return label;
}

export async function labelOfCampaign(treasury: string): Promise<CampaignLabel | null> {
  let tx = byTreasury.get(treasury);
  if (!tx) {
    const a = await get<{ creation_transaction_hash?: string; creation_tx_hash?: string }>(`/addresses/${treasury}`);
    tx = a.creation_transaction_hash ?? a.creation_tx_hash;
    if (!tx) return null;
    byTreasury.set(treasury, tx);
  }
  return labelOfTx(tx);
}
