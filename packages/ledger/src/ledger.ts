import {
  decodeAbiParameters,
  decodeFunctionData,
  getAddress,
  parseAbi,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { TUSD8, redemptionParams, tokenAbi, treasuryAbi } from "@firstcall/sdk";

const transferEvent = parseAbi(["event Transfer(address indexed from, address indexed to, uint256 value)"])[0];
const eip3009Abi = parseAbi([
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes signature)",
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)",
]);
const CHUNK = 1000n; // Aevum RPC refuses eth_getLogs over more than 1,000 blocks

export type SponsoredPayment = {
  tx: Hex;
  block: bigint;
  envelope: Address;
  merchant: Address;
  amount: bigint;
  beneficiary: Address | null;
  requestHash: Hex | null;
  index: number | null;
  nonce: Hex | null;
  evidence: "decoded-calldata" | "undecodable";
};

export type SelfPaidPurchase = { tx: Hex; block: bigint; beneficiary: Address; merchant: Address; amount: bigint; kind: "eip3009" | "plain-transfer" };

export type CampaignLedger = {
  treasury: Address;
  fromBlock: bigint;
  toBlock: bigint;
  envelopes: { envelope: Address; merchant: Address; funded: bigint; paid: bigint; balance: bigint; closed: boolean }[];
  sponsored: SponsoredPayment[];
  activations: { beneficiary: Address; firstTx: Hex; firstBlock: bigint }[];
  selfPaid: SelfPaidPurchase[];
  totals: {
    sponsoredSpend: bigint;
    sponsoredPurchases: number;
    activatedAgents: number;
    verifiedSelfPaidPurchases: number;
    verifiedSelfPaidSpend: bigint;
    agentsWithSelfPaidPurchase: number;
    unverifiedTransfers: number;
    unusedBudget: bigint;
    returnedHome: bigint;
    perMerchant: { merchant: Address; sponsored: bigint; selfPaid: bigint }[];
  };
};

async function logsInChunks(client: PublicClient, from: bigint, to: bigint, args: { from?: Address; to?: Address }) {
  const out = [];
  for (let start = from; start <= to; start += CHUNK) {
    const end = start + CHUNK - 1n > to ? to : start + CHUNK - 1n;
    const logs = await client.getLogs({ address: TUSD8, event: transferEvent, args, fromBlock: start, toBlock: end });
    out.push(...logs);
  }
  return out;
}

/** Decodes the Firstcall redemption carried in a settlement's EIP-3009 `bytes signature` argument. */
export function decodeSettlement(input: Hex) {
  try {
    const { args } = decodeFunctionData({ abi: eip3009Abi, data: input });
    if (args.length !== 7) return null;
    const [r] = decodeAbiParameters(redemptionParams, args[6] as Hex);
    return { from: getAddress(args[0]), to: getAddress(args[1]), value: args[2], nonce: args[5] as Hex, beneficiary: getAddress(r.beneficiary), requestHash: r.requestHash, index: r.index };
  } catch {
    return null;
  }
}

/** Rebuilds a campaign's accounting from chain data alone. */
export async function buildLedger(client: PublicClient, treasury: Address, fromBlock: bigint, toBlock?: bigint): Promise<CampaignLedger> {
  const head = toBlock ?? (await client.getBlockNumber());
  const envelopes = await client.readContract({ address: treasury, abi: treasuryAbi, functionName: "envelopes", blockNumber: head });
  const envAbi = parseAbi(["function merchant() view returns (address)", "function closed() view returns (bool)"]);

  const sponsored: SponsoredPayment[] = [];
  const envRows: CampaignLedger["envelopes"] = [];
  for (const envelope of envelopes) {
    const [merchant, closed, balance] = await Promise.all([
      client.readContract({ address: envelope, abi: envAbi, functionName: "merchant", blockNumber: head }),
      client.readContract({ address: envelope, abi: envAbi, functionName: "closed", blockNumber: head }),
      client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [envelope], blockNumber: head }),
    ]);
    const [outLogs, inLogs] = await Promise.all([
      logsInChunks(client, fromBlock, head, { from: envelope }),
      logsInChunks(client, fromBlock, head, { to: envelope }),
    ]);
    let paid = 0n;
    for (const l of outLogs) {
      if (getAddress(l.args.to!) !== getAddress(merchant)) continue; // returns to the treasury are not spend
      paid += l.args.value!;
      const tx = await client.getTransaction({ hash: l.transactionHash });
      const d = decodeSettlement(tx.input);
      sponsored.push({
        tx: l.transactionHash,
        block: l.blockNumber,
        envelope,
        merchant: getAddress(merchant),
        amount: l.args.value!,
        beneficiary: d?.beneficiary ?? null,
        requestHash: d?.requestHash ?? null,
        index: d ? Number(d.index) : null,
        nonce: d?.nonce ?? null,
        evidence: d ? "decoded-calldata" : "undecodable",
      });
    }
    const funded = inLogs.reduce((s, l) => s + l.args.value!, 0n);
    envRows.push({ envelope, merchant: getAddress(merchant), funded, paid, balance, closed });
  }
  sponsored.sort((a, b) => Number(a.block - b.block));

  const activations = new Map<Address, { beneficiary: Address; firstTx: Hex; firstBlock: bigint }>();
  for (const s of sponsored) if (s.beneficiary && !activations.has(s.beneficiary)) activations.set(s.beneficiary, { beneficiary: s.beneficiary, firstTx: s.tx, firstBlock: s.block });

  const merchants = new Set(envRows.map((e) => e.merchant));
  const selfPaid: SelfPaidPurchase[] = [];
  for (const a of activations.values()) {
    const logs = await logsInChunks(client, a.firstBlock, head, { from: a.beneficiary });
    for (const l of logs) {
      const to = getAddress(l.args.to!);
      if (!merchants.has(to)) continue;
      const tx = await client.getTransaction({ hash: l.transactionHash });
      let kind: SelfPaidPurchase["kind"] = "plain-transfer";
      try {
        const { functionName } = decodeFunctionData({ abi: eip3009Abi, data: tx.input });
        if (functionName === "transferWithAuthorization") kind = "eip3009";
      } catch {
        /* plain transfer */
      }
      selfPaid.push({ tx: l.transactionHash, block: l.blockNumber, beneficiary: a.beneficiary, merchant: to, amount: l.args.value!, kind });
    }
  }

  const [treasuryBalance, homeLogs] = await Promise.all([
    client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [treasury], blockNumber: head }),
    client.getContractEvents({ address: treasury, abi: treasuryAbi, eventName: "ReturnedHome", fromBlock: head - CHUNK * 20n > fromBlock ? head - CHUNK * 20n : fromBlock, toBlock: head }).catch(() => []),
  ]);
  const verified = selfPaid.filter((p) => p.kind === "eip3009");
  const perMerchant = [...merchants].map((m) => ({
    merchant: m,
    sponsored: sponsored.filter((s) => s.merchant === m).reduce((x, s) => x + s.amount, 0n),
    selfPaid: verified.filter((s) => s.merchant === m).reduce((x, s) => x + s.amount, 0n),
  }));

  return {
    treasury,
    fromBlock,
    toBlock: head,
    envelopes: envRows,
    sponsored,
    activations: [...activations.values()],
    selfPaid,
    totals: {
      sponsoredSpend: sponsored.reduce((x, s) => x + s.amount, 0n),
      sponsoredPurchases: sponsored.length,
      activatedAgents: activations.size,
      verifiedSelfPaidPurchases: verified.length,
      verifiedSelfPaidSpend: verified.reduce((x, s) => x + s.amount, 0n),
      agentsWithSelfPaidPurchase: new Set(verified.map((v) => v.beneficiary)).size,
      unverifiedTransfers: selfPaid.length - verified.length,
      unusedBudget: treasuryBalance + envRows.reduce((x, e) => x + e.balance, 0n),
      returnedHome: (homeLogs as { args: { amount?: bigint } }[]).reduce((x, l) => x + (l.args.amount ?? 0n), 0n),
      perMerchant,
    },
  };
}

export const jsonSafe = (v: unknown) => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === "bigint" ? x.toString() : x)));
