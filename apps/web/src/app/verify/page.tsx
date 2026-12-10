"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { decodeAbiParameters, decodeFunctionData, encodeAbiParameters, getAddress, keccak256, parseAbi, type Address, type Hex } from "viem";
import { TUSD8, redemptionParams, tokenAbi, verifyDeliveryReceipt, type DeliveryReceipt } from "@firstcall/sdk";
import { publicClient } from "@/lib/wallet";
import { addrLink, short, txLink, usd8 } from "@/lib/format";

const eip3009 = parseAbi([
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes signature)",
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)",
]);
const envelopeAbi = parseAbi(["function treasury() view returns (address)", "function merchant() view returns (address)"]);

type Check = { label: string; ok: boolean; detail?: string };
type Result = {
  tx: Hex;
  status: string;
  block: bigint;
  kind: "sponsored" | "self-paid" | "other";
  from: Address;
  to: Address;
  value: bigint;
  beneficiary?: Address;
  requestHash?: Hex;
  index?: number;
  treasury?: Address;
  checks: Check[];
};

async function inspect(hash: Hex): Promise<Result> {
  const [tx, receipt] = await Promise.all([publicClient.getTransaction({ hash }), publicClient.getTransactionReceipt({ hash })]).catch(() => {
    throw new Error("Aevum has no confirmed transaction with this hash. Check it, or wait a few seconds if it was just sent.");
  });
  const checks: Check[] = [{ label: "Transaction succeeded on Aevum", ok: receipt.status === "success" }];
  if (!tx.to || getAddress(tx.to) !== TUSD8) throw new Error("This transaction is not a tUSD8 payment, so it is not a Firstcall purchase.");
  let args: readonly unknown[];
  try {
    ({ args } = decodeFunctionData({ abi: eip3009, data: tx.input }));
  } catch {
    throw new Error("This is a tUSD8 transaction, but not a pre-authorized payment, so it is not a Firstcall purchase.");
  }
  const [from, to, value, , , nonce] = args as unknown as [Address, Address, bigint, bigint, bigint, Hex];
  checks.push({ label: "A pre-authorized tUSD8 payment, the standard kind x402 services use", ok: true });
  const used = await publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "authorizationState", args: [from, nonce] });
  checks.push({ label: "tUSD8 marks this payment as used, so it can never be charged again", ok: used });

  const code = await publicClient.getCode({ address: from });
  if (code && code !== "0x" && args.length === 7) {
    const [r] = decodeAbiParameters(redemptionParams, args[6] as Hex);
    const [treasury, merchant] = await Promise.all([
      publicClient.readContract({ address: from, abi: envelopeAbi, functionName: "treasury" }),
      publicClient.readContract({ address: from, abi: envelopeAbi, functionName: "merchant" }),
    ]);
    const expected = keccak256(encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "uint32" }], [treasury, r.beneficiary, r.index]));
    checks.push({ label: "Paid from a Firstcall campaign's budget for this merchant", ok: true, detail: `campaign ${short(treasury)}` });
    checks.push({ label: "Paid to the merchant that budget belongs to (no other destination is possible)", ok: getAddress(merchant) === getAddress(to) });
    checks.push({ label: "Counted as one of this agent's free calls at this merchant", ok: expected === nonce, detail: `free call #${r.index + 1}` });
    return { tx: hash, status: receipt.status, block: receipt.blockNumber, kind: "sponsored", from, to, value, beneficiary: r.beneficiary, requestHash: r.requestHash, index: r.index, treasury, checks };
  }
  return { tx: hash, status: receipt.status, block: receipt.blockNumber, kind: code && code !== "0x" ? "other" : "self-paid", from, to, value, checks };
}

function VerifyInner() {
  const search = useSearchParams();
  const router = useRouter();
  const [hash, setHash] = useState(search.get("tx") ?? "");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [receiptText, setReceiptText] = useState("");
  const [receiptChecks, setReceiptChecks] = useState<Check[] | null>(null);

  async function go(h = hash) {
    setResult(null);
    setReceiptChecks(null);
    if (!/^0x[0-9a-fA-F]{64}$/.test(h)) return setError("Paste a 0x… transaction hash (66 characters).");
    router.replace(`/verify?tx=${h}`, { scroll: false });
    setLoading(true);
    setError(null);
    try {
      setResult(await inspect(h as Hex));
    } catch (e) {
      setError((e as Error).message.split("\n")[0]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (search.get("tx")) go(search.get("tx")!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function checkReceipt() {
    try {
      // Accept a receipt, or a whole evidence file downloaded from Try it (then use the receipt for this transaction).
      const parsed = JSON.parse(receiptText) as DeliveryReceipt & { purchases?: { payment?: { transaction?: string; receipt?: DeliveryReceipt } }[] };
      const fromFile = parsed.purchases?.find((p) => p.payment?.transaction?.toLowerCase() === result?.tx.toLowerCase())?.payment?.receipt;
      if (parsed.purchases && !fromFile) throw new Error("no receipt for this transaction in that file");
      const r = fromFile ?? parsed;
      setReceiptChecks([
        { label: "Signed by the merchant it names", ok: await verifyDeliveryReceipt(r) },
        { label: "Names this settlement transaction", ok: !!result && r.transaction.toLowerCase() === result.tx.toLowerCase() },
        { label: "Names this merchant and amount", ok: !!result && getAddress(r.merchant) === getAddress(result.to) && BigInt(r.amount) === result.value },
        { label: "Names this request", ok: !!result?.requestHash ? r.requestHash === result.requestHash : true, detail: result?.requestHash ? short(result.requestHash) : "self-paid: no on-chain request hash" },
      ]);
    } catch {
      setReceiptChecks([{ label: "That is not a valid receipt JSON", ok: false }]);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
      <p className="label">Verify a purchase</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Check any payment yourself</h1>
      <p className="mt-2 text-muted">Paste the transaction of any Firstcall purchase. Your browser reads it straight from Aevum, with no Firstcall server in between, and shows who paid, who was paid, for which agent, and whether the rules held.</p>
      <form
        className="mt-6 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <input
          value={hash}
          onChange={(e) => {
            setHash(e.target.value.trim());
            setResult(null);
            setReceiptChecks(null);
            setError(null);
          }}
          placeholder="0x… transaction hash"
          aria-label="Transaction hash to verify"
          className="hash min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-2 outline-none focus:border-amber"
        />
        <button type="submit" disabled={loading} className="rounded-lg bg-amber px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50">{loading ? "Reading…" : "Verify"}</button>
      </form>
      {error && <p className="mt-4 rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
      {result && (
        <section className="card mt-6 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-lg font-semibold">
              {result.status !== "success"
                ? "Refused: this transaction reverted, so nothing was paid"
                : result.kind === "sponsored" ? "Sponsored purchase: the agent paid nothing" : result.kind === "self-paid" ? "Purchase paid from the agent's own wallet" : "A pre-authorized tUSD8 payment"}
            </div>
            <a href={txLink(result.tx)} className="hash text-faint hover:text-amber">open in explorer</a>
          </div>
          {result.status === "success" && (
            <p className="mt-2 text-sm text-muted">
              {result.kind === "sponsored"
                ? `In plain words: a sponsor's campaign paid this business ${usd8(result.value)} test dollars for an agent's free call${result.index !== undefined ? ` #${result.index + 1}` : ""}. No one else could have received it, and it can't be charged twice.`
                : result.kind === "self-paid"
                  ? `In plain words: the agent paid this business ${usd8(result.value)} test dollars from its own wallet.`
                  : `In plain words: a pre-authorized payment of ${usd8(result.value)} test dollars.`}
            </p>
          )}
          <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-faint">Amount</dt><dd className="tabular-nums">{usd8(result.value)} tUSD8</dd></div>
            <div><dt className="text-faint">Paid to</dt><dd><a className="hash hover:text-amber" href={addrLink(result.to)}>{short(result.to)}</a></dd></div>
            <div><dt className="text-faint">{result.kind === "sponsored" ? "Paid by (the campaign's budget for this merchant)" : "Paid by (the agent's own wallet)"}</dt><dd><a className="hash hover:text-amber" href={addrLink(result.from)}>{short(result.from)}</a></dd></div>
            {result.beneficiary && <div><dt className="text-faint">For agent</dt><dd><a className="hash hover:text-amber" href={addrLink(result.beneficiary)}>{short(result.beneficiary)}</a></dd></div>}
            {result.requestHash && <div className="sm:col-span-2"><dt className="text-faint">Fingerprint of the exact request the agent signed for</dt><dd className="hash break-all text-muted">{result.requestHash}</dd></div>}
          </dl>
          <ul className="mt-4 space-y-1.5 text-sm">
            {result.checks.map((c) => (
              <li key={c.label} className="flex gap-2"><span className={c.ok ? "text-ok" : "text-bad"}>{c.ok ? "✓" : "✕"}</span><span>{c.label}{c.detail ? <span className="text-faint"> · {c.detail}</span> : null}</span></li>
            ))}
          </ul>
          <details className="mt-5">
            <summary className="cursor-pointer text-sm text-muted">Check the merchant&apos;s delivery receipt too</summary>
            <p className="mt-2 text-xs text-faint">Agents receive a signed receipt with every purchase. Paste the receipt, or the whole evidence file downloaded from Try it.</p>
            <textarea value={receiptText} onChange={(e) => setReceiptText(e.target.value)} rows={5} aria-label="Delivery receipt or evidence file" className="hash mt-2 w-full rounded-lg border border-line bg-ink p-2 text-xs" />
            <button onClick={checkReceipt} className="mt-2 rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-panel-2">Check receipt</button>
            {receiptChecks && (
              <ul className="mt-3 space-y-1 text-sm">{receiptChecks.map((c) => <li key={c.label} className="flex gap-2"><span className={c.ok ? "text-ok" : "text-bad"}>{c.ok ? "✓" : "✕"}</span>{c.label}{c.detail ? <span className="text-faint"> · {c.detail}</span> : null}</li>)}</ul>
            )}
          </details>
        </section>
      )}
    </main>
  );
}

export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyInner />
    </Suspense>
  );
}
