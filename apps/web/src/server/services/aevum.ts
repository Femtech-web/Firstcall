import { createPublicClient, formatUnits, getAddress, http, isAddress, type Address } from "viem";
import { AEVUM_EXPLORER, AEVUM_RPC, TUSD8, aevum, tokenAbi } from "@firstcall/sdk";
import { ServiceError } from "./extract";

const API = `${AEVUM_EXPLORER}/api/v2`;
const client = createPublicClient({ chain: aevum, transport: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) });

async function explorer<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res || !res.ok) return null;
  return (await res.json()) as T;
}

type AddressInfo = {
  is_contract?: boolean;
  is_verified?: boolean;
  name?: string | null;
  creation_tx_hash?: string | null;
  creator_address_hash?: string | null;
};
type Counters = { transactions_count?: string; token_transfers_count?: string };
type Transfer = {
  from: { hash: string };
  to: { hash: string };
  total: { value: string; decimals?: string };
  timestamp: string;
  transaction_hash: string;
};

/** A counterparty profile of an Aevum address: what it is, what it holds, who it has paid in tUSD8. */
export async function lookupAddress(raw: string | null) {
  if (!raw || !isAddress(raw)) throw new ServiceError(400, "pass ?address=0x… (an Aevum address)");
  const address = getAddress(raw);

  const [code, native, usd8, info, counters, transfers] = await Promise.all([
    client.getCode({ address }).catch(() => undefined),
    client.getBalance({ address }).catch(() => null),
    client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [address] }).catch(() => null),
    explorer<AddressInfo>(`/addresses/${address}`),
    explorer<Counters>(`/addresses/${address}/counters`),
    explorer<{ items: Transfer[] }>(`/addresses/${address}/token-transfers?type=ERC-20&token=${TUSD8}`),
  ]);
  if (native === null && usd8 === null) throw new ServiceError(502, "Aevum RPC unavailable");

  const counterparties = new Map<Address, { address: Address; payments: number; received: bigint; sent: bigint }>();
  let firstSeen: string | null = null;
  for (const t of transfers?.items ?? []) {
    const from = getAddress(t.from.hash);
    const to = getAddress(t.to.hash);
    const other = from === address ? to : from;
    const value = BigInt(t.total.value);
    const c = counterparties.get(other) ?? { address: other, payments: 0, received: 0n, sent: 0n };
    c.payments += 1;
    if (from === address) c.sent += value;
    else c.received += value;
    counterparties.set(other, c);
    if (!firstSeen || t.timestamp < firstSeen) firstSeen = t.timestamp;
  }
  const isContract = Boolean(code && code !== "0x");

  return {
    address,
    kind: isContract ? "contract" : "account",
    contractName: info?.name ?? null,
    sourceVerified: info?.is_verified ?? null,
    createdBy: info?.creator_address_hash ?? null,
    balances: {
      tQDAY: native === null ? null : formatUnits(native, 18),
      tUSD8: usd8 === null ? null : formatUnits(usd8, 6),
    },
    activity: {
      transactions: counters?.transactions_count ? Number(counters.transactions_count) : null,
      tokenTransfers: counters?.token_transfers_count ? Number(counters.token_transfers_count) : null,
      earliestRecentTUSD8Transfer: firstSeen,
    },
    recentTUSD8Counterparties: [...counterparties.values()]
      .sort((a, b) => b.payments - a.payments)
      .slice(0, 8)
      .map((c) => ({ address: c.address, payments: c.payments, sent: formatUnits(c.sent, 6), received: formatUnits(c.received, 6) })),
    explorer: `${AEVUM_EXPLORER}/address/${address}`,
    checkedAt: new Date().toISOString(),
  };
}
