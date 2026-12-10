// Independent accounting reconstruction for the demo campaign, from Aevum chain data ONLY.
// Does NOT import packages/ledger or the project's verify. Uses raw eth_getLogs (1000-block chunks),
// decodes settlement calldata by hand, and recomputes the Firstcall nonce to attribute each payment.
import { writeFileSync } from "node:fs";
import {
  createPublicClient, http, parseAbiItem, decodeFunctionData, decodeAbiParameters,
  encodeAbiParameters, keccak256, getAddress, formatUnits,
} from "viem";

const RPC = process.env.FC_RPC ?? "https://rpc-test.qday.info";
const TUSD8 = getAddress("0x456569838f1d43009A91ebA4263147Afd7233483");
const TREASURY = getAddress("0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB");
const START = 5355019n; // demo deployment block
const client = createPublicClient({ transport: http(RPC, { retryCount: 4, timeout: 30000 }) });

const transferEvt = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const twaAbi = [
  parseAbiItem("function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes signature)"),
  parseAbiItem("function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)"),
];
const redemptionParams = [{ type: "tuple", components: [
  { name: "value", type: "uint256" }, { name: "validAfter", type: "uint256" }, { name: "validBefore", type: "uint256" },
  { name: "beneficiary", type: "address" }, { name: "index", type: "uint32" }, { name: "voucherExpiry", type: "uint64" },
  { name: "requestHash", type: "bytes32" }, { name: "voucherSignature", type: "bytes" }, { name: "beneficiarySignature", type: "bytes" } ] }];
const nonceFor = (t, b, i) => keccak256(encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "uint32" }], [t, b, i]));
const bal = (a) => client.readContract({ address: TUSD8, abi: [parseAbiItem("function balanceOf(address) view returns (uint256)")], functionName: "balanceOf", args: [a] });
const call = (fn, args = []) => client.readContract({ address: TREASURY, abi: [parseAbiItem(`function ${fn}`)], functionName: fn.split("(")[0].split(" ").pop(), args });

async function logs(args) {
  const head = await client.getBlockNumber();
  const out = [];
  for (let s = START; s <= head; s += 1000n) {
    const e = s + 999n > head ? head : s + 999n;
    let tries = 0;
    for (;;) {
      try { out.push(...(await client.getLogs({ address: TUSD8, event: transferEvt, args, fromBlock: s, toBlock: e }))); break; }
      catch (err) { if (++tries > 6) throw err; await new Promise(r => setTimeout(r, 800 * tries)); }
    }
  }
  return { out, head };
}
const cache = new Map();
async function tx(h) { if (!cache.has(h)) cache.set(h, await client.getTransaction({ hash: h })); return cache.get(h); }
function decodeSettlement(input) {
  try {
    const { args, functionName } = decodeFunctionData({ abi: twaAbi, data: input });
    if (functionName !== "transferWithAuthorization" || args.length !== 7) return { kind: args?.length === 9 ? "eip3009-ecdsa" : "other" };
    const [r] = decodeAbiParameters(redemptionParams, args[6]);
    return { kind: "eip3009-1271", from: getAddress(args[0]), to: getAddress(args[1]), value: args[2], nonce: args[5],
      beneficiary: getAddress(r.beneficiary), index: Number(r.index), requestHash: r.requestHash };
  } catch { return { kind: "undecodable" }; }
}

const envelopes = await call("envelopes() view returns (address[])");
const envAbi = [parseAbiItem("function merchant() view returns (address)"), parseAbiItem("function closed() view returns (bool)")];
const merchants = new Map();
const envRows = [];
const sponsored = [];
let head;
for (const env of envelopes) {
  const e = getAddress(env);
  const merchant = getAddress(await client.readContract({ address: e, abi: envAbi, functionName: "merchant" }));
  const closed = await client.readContract({ address: e, abi: envAbi, functionName: "closed" });
  merchants.set(merchant, e);
  const inL = await logs({ to: e }); head = inL.head;
  const outL = await logs({ from: e });
  const funded = inL.out.reduce((s, l) => s + l.args.value, 0n);
  let paid = 0n, returned = 0n;
  for (const l of outL.out) {
    const to = getAddress(l.args.to);
    if (to === merchant) {
      paid += l.args.value;
      const d = decodeSettlement((await tx(l.transactionHash)).input);
      const expectedNonce = (d.beneficiary != null && d.index != null) ? nonceFor(TREASURY, d.beneficiary, d.index) : null;
      sponsored.push({ tx: l.transactionHash, block: l.blockNumber.toString(), envelope: e, merchant, amount: l.args.value.toString(),
        beneficiary: d.beneficiary ?? null, index: d.index ?? null, requestHash: d.requestHash ?? null, nonce: d.nonce ?? null,
        callKind: d.kind, topLevelToToken: getAddress((await tx(l.transactionHash)).to ?? "0x0000000000000000000000000000000000000000") === TUSD8,
        nonceMatchesBeneficiary: expectedNonce != null && d.nonce != null ? expectedNonce.toLowerCase() === d.nonce.toLowerCase() : null });
    } else { returned += l.args.value; }
  }
  envRows.push({ envelope: e, merchant, closed, funded: funded.toString(), paidToMerchant: paid.toString(), returnedToTreasury: returned.toString(), balance: (await bal(e)).toString() });
}
sponsored.sort((a, b) => Number(BigInt(a.block) - BigInt(b.block)));

// activations = first sponsored settlement per beneficiary
const activations = [];
const seen = new Set();
for (const s of sponsored) if (s.beneficiary && !seen.has(s.beneficiary)) { seen.add(s.beneficiary); activations.push({ beneficiary: s.beneficiary, firstTx: s.tx, firstBlock: s.block }); }

// self-paid: transfers from an activated beneficiary to a campaign merchant, after activation
const selfPaid = [];
for (const a of activations) {
  const l = await logs({ from: a.beneficiary });
  for (const log of l.out) {
    const to = getAddress(log.args.to);
    if (!merchants.has(to)) continue;
    if (log.blockNumber < BigInt(a.firstBlock)) continue;
    const t = await tx(log.transactionHash);
    const d = decodeSettlement(t.input);
    let kind = "plain-transfer";
    try { const { functionName } = decodeFunctionData({ abi: twaAbi, data: t.input }); if (functionName === "transferWithAuthorization") kind = "eip3009"; } catch {}
    selfPaid.push({ tx: log.transactionHash, block: log.blockNumber.toString(), beneficiary: a.beneficiary, merchant: to, amount: log.args.value.toString(), kind });
  }
}

const treasuryBal = await bal(TREASURY);
const verified = selfPaid.filter(s => s.kind === "eip3009");
const sum = (arr) => arr.reduce((s, x) => s + BigInt(x.amount), 0n);
const perMerchant = [...merchants.keys()].map(m => ({ merchant: m,
  sponsored: sum(sponsored.filter(s => s.merchant === m)).toString(),
  selfPaidVerified: sum(verified.filter(s => s.merchant === m)).toString() }));

const result = {
  at: new Date().toISOString(), rpc: RPC, treasury: TREASURY, fromBlock: START.toString(), toBlock: head.toString(),
  envelopes: envRows, sponsored, activations, selfPaid,
  totals: {
    sponsoredPurchases: sponsored.length,
    sponsoredSpend: sum(sponsored).toString(),
    activatedAgents: activations.length,
    verifiedSelfPaidPurchases: verified.length,
    verifiedSelfPaidSpend: sum(verified).toString(),
    agentsWithSelfPaid: new Set(verified.map(v => v.beneficiary)).size,
    unverifiedTransfers: selfPaid.length - verified.length,
    treasuryBalance: treasuryBal.toString(),
    envelopeBalances: sum(envRows.map(e => ({ amount: e.balance }))).toString(),
    unusedBudget: (treasuryBal + sum(envRows.map(e => ({ amount: e.balance })))).toString(),
  },
  perMerchant,
};
writeFileSync("data/accounting.json", JSON.stringify(result, (_, v) => typeof v === "bigint" ? v.toString() : v, 2));
const t = (v) => `${formatUnits(BigInt(v), 6)} tUSD8`;
console.log(`blocks ${START}-${head}`);
for (const e of envRows) console.log(`env ${e.envelope} merchant ${e.merchant} funded ${t(e.funded)} paid ${t(e.paidToMerchant)} returned ${t(e.returnedToTreasury)} bal ${t(e.balance)} closed ${e.closed}`);
console.log(`\nsponsored purchases ${result.totals.sponsoredPurchases}, spend ${t(result.totals.sponsoredSpend)}`);
console.log(`activated agents ${result.totals.activatedAgents}: ${activations.map(a=>a.beneficiary).join(", ")}`);
console.log(`verified self-paid ${result.totals.verifiedSelfPaidPurchases}, ${t(result.totals.verifiedSelfPaidSpend)}, agents ${result.totals.agentsWithSelfPaid}`);
console.log(`unverified transfers ${result.totals.unverifiedTransfers}`);
console.log(`unused budget ${t(result.totals.unusedBudget)} (treasury ${t(result.totals.treasuryBalance)} + envelopes ${t(result.totals.envelopeBalances)})`);
console.log(`per merchant:`); for (const m of perMerchant) console.log(`  ${m.merchant} sponsored ${t(m.sponsored)} self-paid ${t(m.selfPaidVerified)}`);
const anyBadNonce = sponsored.filter(s => s.nonceMatchesBeneficiary === false);
const anyNotToToken = sponsored.filter(s => !s.topLevelToToken);
console.log(`\nsponsored with nonce NOT matching (treasury,beneficiary,index): ${anyBadNonce.length}`);
console.log(`sponsored whose top-level tx target is NOT tUSD8 (wrapped): ${anyNotToToken.length}`);
