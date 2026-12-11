"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAccount } from "wagmi";
import { formatUnits, getAddress, isAddress, parseEventLogs, parseUnits, zeroAddress, zeroHash, type Address, type WalletClient } from "viem";
import { TUSD8, tokenAbi } from "@firstcall/sdk";
import { DEMO_MERCHANTS, FACTORY, HOSTED_ISSUER, factoryWriteAbi } from "@/lib/campaign";
import { connectWallet, explain, publicClient } from "@/lib/wallet";
import { addrLink, txLink } from "@/lib/format";
import { labelSuffix } from "@/lib/label";

type Row = { name: string; address: string; enabled: boolean; allocation: string; cap: string; uses: string; custom?: boolean };
type Step = { label: string; state: "todo" | "active" | "done" | "error"; tx?: string };

const toUnits = (v: string) => {
  try {
    return parseUnits(v || "0", 6);
  } catch {
    return -1n;
  }
};

export default function SponsorPage() {
  const router = useRouter();
  const [wallet, setWallet] = useState<{ client: WalletClient; account: Address } | null>(null);
  const [balances, setBalances] = useState<{ tUSD8: bigint; tQDAY: bigint } | null>(null);
  const [rows, setRows] = useState<Row[]>(
    DEMO_MERCHANTS.map((m) => ({ name: m.name, address: m.address, enabled: true, allocation: m.key === "extract" ? "0.30" : "0.20", cap: formatUnits(m.price, 6), uses: "3" })),
  );
  const [name, setName] = useState("");
  const [reserve, setReserve] = useState("0.10");
  const [days, setDays] = useState("7");
  const [home, setHome] = useState("");
  const [issuer, setIssuer] = useState<"hosted" | "custom">("hosted");
  const [customIssuer, setCustomIssuer] = useState("");
  const [pqHash, setPqHash] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function connect() {
    setError(null);
    try {
      const w = await connectWallet();
      setWallet(w);
      const [t, n] = await Promise.all([
        publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "balanceOf", args: [w.account] }),
        publicClient.getBalance({ address: w.account }),
      ]);
      setBalances({ tUSD8: t, tQDAY: n });
    } catch (e) {
      setError(explain(e));
    }
  }

  // Follow the wallet chosen in the header: connecting there fills this page, disconnecting clears it.
  const { address: connected } = useAccount();
  useEffect(() => {
    if (!connected) {
      setWallet(null);
      setBalances(null);
    } else if (connected !== wallet?.account) void connect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  const enabled = rows.filter((r) => r.enabled);
  const allocations = enabled.map((r) => toUnits(r.allocation));
  const budget = allocations.reduce((a, b) => a + (b > 0n ? b : 0n), 0n) + (toUnits(reserve) > 0n ? toUnits(reserve) : 0n);
  const firstCalls = enabled.reduce((n, r) => {
    const cap = toUnits(r.cap);
    return cap > 0n ? n + Number(toUnits(r.allocation) / cap) : n;
  }, 0);

  const problems = useMemo(() => {
    const p: string[] = [];
    if (!enabled.length) p.push("Choose at least one merchant.");
    for (const r of enabled) {
      if (!isAddress(r.address)) p.push(`${r.name || "Merchant"}: not a valid address.`);
      if (toUnits(r.allocation) <= 0n) p.push(`${r.name}: budget must be above zero.`);
      if (toUnits(r.cap) <= 0n) p.push(`${r.name}: price limit must be above zero.`);
      if (!(Number(r.uses) >= 1 && Number(r.uses) <= 100)) p.push(`${r.name}: free calls per agent must be between 1 and 100.`);
    }
    if (toUnits(reserve) < 0n) p.push("Held back is not a valid amount.");
    if (!(Number(days) >= 1 && Number(days) <= 90)) p.push("Duration between 1 and 90 days.");
    if (!isAddress(home)) p.push("Enter the refund address for unused money.");
    else if (wallet && getAddress(home) === wallet.account) p.push("The refund address must differ from this wallet: it is where your money goes if this wallet is ever compromised.");
    if (issuer === "custom" && !isAddress(customIssuer)) p.push("Enter the issuer address.");
    if (pqHash && !/^0x[0-9a-fA-F]{64}$/.test(pqHash)) p.push("The post-quantum key hash is 0x followed by 64 hex characters, as printed by the CLI.");
    if (balances && budget > balances.tUSD8) p.push(`Your wallet holds ${formatUnits(balances.tUSD8, 6)} tUSD8, less than the ${formatUnits(budget, 6)} budget.`);
    return p;
  }, [enabled, reserve, days, home, wallet, issuer, customIssuer, pqHash, balances, budget]);

  async function launch() {
    if (!wallet || problems.length) return;
    setBusy(true);
    setError(null);
    const s: Step[] = [
      { label: `Allow Firstcall to move ${formatUnits(budget, 6)} tUSD8 into the new campaign`, state: "todo" },
      { label: "Create and fund the campaign", state: "todo" },
    ];
    setSteps([...s]);
    const update = (i: number, p: Partial<Step>) => {
      s[i] = { ...s[i], ...p };
      setSteps([...s]);
    };
    try {
      const allowance = await publicClient.readContract({ address: TUSD8, abi: tokenAbi, functionName: "allowance", args: [wallet.account, FACTORY] });
      if (allowance < budget) {
        update(0, { state: "active" });
        const h = await wallet.client.writeContract({ account: wallet.account, chain: undefined, address: TUSD8, abi: tokenAbi, functionName: "approve", args: [FACTORY, budget] });
        update(0, { tx: h });
        const r = await publicClient.waitForTransactionReceipt({ hash: h });
        if (r.status !== "success") throw new Error("The approval transaction failed.");
      }
      update(0, { state: "done" });
      update(1, { state: "active" });
      const end = BigInt(Math.floor(Date.now() / 1000) + Number(days) * 86400);
      const merchantNames = Object.fromEntries(enabled.filter((r) => r.custom && r.name.trim()).map((r) => [getAddress(r.address), r.name.trim()]));
      const label = name.trim() || Object.keys(merchantNames).length ? labelSuffix({ name: name.trim() || undefined, merchants: merchantNames }) : undefined;
      const h = await wallet.client.writeContract({
        account: wallet.account,
        chain: undefined,
        address: FACTORY,
        abi: factoryWriteAbi,
        functionName: "createCampaign",
        args: [
          {
            pqKeyHash: pqHash ? (pqHash as `0x${string}`) : zeroHash,
            verifier: zeroAddress,
            home: getAddress(home),
            issuer: issuer === "hosted" ? HOSTED_ISSUER : getAddress(customIssuer),
            end,
            grace: 3600n,
            budget,
          },
          enabled.map((r) => ({ merchant: getAddress(r.address), maxPerCall: toUnits(r.cap), usesPerAgent: Number(r.uses), amount: toUnits(r.allocation) })),
          "0x",
          "0x",
        ],
        dataSuffix: label,
      });
      update(1, { tx: h });
      const r = await publicClient.waitForTransactionReceipt({ hash: h });
      if (r.status !== "success") throw new Error("The campaign transaction failed.");
      const [created] = parseEventLogs({ abi: factoryWriteAbi, logs: r.logs, eventName: "CampaignCreated" });
      update(1, { state: "done" });
      router.push(`/campaign/${created.args.treasury}?new=1`);
    } catch (e) {
      const i = s.findIndex((x) => x.state === "active");
      if (i >= 0) update(i, { state: "error" });
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-amber";

  return (
    <main className="mx-auto max-w-5xl px-4 pt-10 sm:px-6">
      <p className="label">For sponsors</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Launch a campaign</h1>
      <p className="mt-3 max-w-2xl text-muted">
        Pay for new AI agents&apos; first purchases at the merchants you choose. You set the budget, the price you will pay per call, how many calls
        each agent gets and when it ends. Your money can only go to those merchants, or back to your home address.
      </p>

      <section className="card mt-8 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">1 · Your wallet</div>
            {wallet ? (
              <p className="mt-1 text-sm">
                <a className="hash hover:text-amber" href={addrLink(wallet.account)}>{wallet.account}</a>
                {balances && (
                  <span className="ml-2 text-muted tabular-nums">
                    · {formatUnits(balances.tUSD8, 6)} tUSD8 · {Number(formatUnits(balances.tQDAY, 18)).toFixed(4)} tQDAY
                  </span>
                )}
              </p>
            ) : (
              <p className="mt-1 text-sm text-muted">
                Connect the wallet that will own and fund the campaign, on QDay Aevum testnet. It needs test tUSD8 for the budget and a little tQDAY for
                fees, both free from the <a className="text-amber underline" href="https://faucet.qday.info/en">QDay faucet</a>.
              </p>
            )}
          </div>
          {!wallet && (
            <button onClick={connect} className="rounded-lg bg-amber px-4 py-2 text-sm font-semibold text-ink hover:brightness-110">Connect wallet</button>
          )}
        </div>
        <label className="mt-4 block max-w-md">
          <span className="label">Campaign name (optional)</span>
          <input value={name} maxLength={60} placeholder="e.g. QDay agent launch week" onChange={(e) => setName(e.target.value)} className={field} />
          <span className="mt-1 block text-xs text-faint">Shown on your campaign page and in the campaign list. It is saved with the launch transaction, so it is public.</span>
        </label>
        {balances && (balances.tUSD8 === 0n || balances.tQDAY === 0n) && (
          <p className="mt-3 rounded-lg border border-line bg-panel-2 p-3 text-sm text-muted">
            You need test tUSD8 for the budget and a little tQDAY for gas. Get both free from the{" "}
            <a className="text-amber underline" href="https://faucet.qday.info/en">QDay faucet</a>, or run <span className="hash">/faucet {wallet?.account}</span> in the QDay Discord.
          </p>
        )}
      </section>

      <section className="card mt-4 p-5">
        <div className="label">2 · Merchants and what you pay them</div>
        <p className="mt-1 text-sm text-muted">Each merchant gets its own budget: the most it can ever receive from this campaign. An agent gets a set number of free calls at each, at no more than the price limit.</p>
        <div className="mt-4 space-y-3">
          {rows.map((r, i) => (
            <div key={i} className={`rounded-lg border p-3 ${r.enabled ? "border-line" : "border-line/50 opacity-60"}`}>
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={r.enabled} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))} />
                  {r.custom ? <input placeholder="Merchant name" maxLength={40} aria-label="New merchant's name" value={r.name} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="rounded border border-line bg-ink px-2 py-1" /> : r.name}
                </label>
                {r.custom ? (
                  <button
                    type="button"
                    onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                    aria-label={`Remove ${r.name || "this merchant"}`}
                    title="Remove this merchant"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-faint hover:bg-panel-2 hover:text-text"
                  >
                    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg>
                  </button>
                ) : (
                  <span className="hidden text-xs text-faint sm:block">{DEMO_MERCHANTS[i]?.what}</span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="col-span-2 sm:col-span-1">
                  <span className="label">Pays to<span className="sr-only"> for {r.name || "the new merchant"}</span></span>
                  <input value={r.address} disabled={!r.custom} placeholder="0x… merchant's pay-to address" onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, address: e.target.value.trim() } : x)))} className={`hash ${field} disabled:opacity-60`} />
                </label>
                <label>
                  <span className="label">Budget (tUSD8)<span className="sr-only"> for {r.name || "the new merchant"}</span></span>
                  <input inputMode="decimal" value={r.allocation} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, allocation: e.target.value } : x)))} className={field} />
                </label>
                <label>
                  <span className="label">Price limit per call<span className="sr-only"> for {r.name || "the new merchant"}</span></span>
                  <input inputMode="decimal" value={r.cap} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, cap: e.target.value } : x)))} className={field} />
                </label>
                <label>
                  <span className="label">Free calls per agent<span className="sr-only"> for {r.name || "the new merchant"}</span></span>
                  <input inputMode="numeric" value={r.uses} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, uses: e.target.value } : x)))} className={field} />
                </label>
              </div>
            </div>
          ))}
          <button
            onClick={() => setRows((rs) => [...rs, { name: "", address: "", enabled: true, allocation: "0.10", cap: "0.01", uses: "3", custom: true }])}
            className="text-sm text-amber hover:underline"
          >
            + Add another merchant (any x402 service paid in tUSD8)
          </button>
        </div>
      </section>

      <section className="card mt-4 grid gap-4 p-5 sm:grid-cols-2">
        <div className="label sm:col-span-2">3 · Safety and timing</div>
        <label>
          <span className="label">Held back (tUSD8)</span>
          <input inputMode="decimal" value={reserve} onChange={(e) => setReserve(e.target.value)} className={field} />
          <span className="mt-1 block text-xs text-faint">Not given to any merchant yet. You can assign it later from the campaign page.</span>
        </label>
        <label>
          <span className="label">Runs for (days)</span>
          <input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} className={field} />
          <span className="mt-1 block text-xs text-faint">You can end it early at any time. One hour after it ends, anyone can trigger the refund, so money is never stuck.</span>
        </label>
        <label className="sm:col-span-2">
          <span className="label">Refund address</span>
          <input placeholder="0x… a cold wallet or your organisation's treasury, not this wallet" value={home} onChange={(e) => setHome(e.target.value.trim())} className={`hash ${field}`} />
          <span className="mt-1 block text-xs text-faint">Ending the campaign always refunds here. It is fixed at launch and must differ from this wallet. With post-quantum protection on, a stolen wallet key can only pause the campaign or send the money here.</span>
        </label>
        <div className="sm:col-span-2">
          <span className="label">Who approves new agents</span>
          <div className="mt-2 flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={issuer === "hosted"} onChange={() => setIssuer("hosted")} /> Firstcall, by invite link (you create the links; stop it any time)</label>
            <label className="flex items-center gap-2"><input type="radio" checked={issuer === "custom"} onChange={() => setIssuer("custom")} /> My own approval service (advanced)</label>
          </div>
          {issuer === "custom" && <input placeholder="Issuer address" value={customIssuer} onChange={(e) => setCustomIssuer(e.target.value.trim())} className={`hash ${field}`} />}
        </div>
        <label className="sm:col-span-2">
          <span className="label">Post-quantum protection (optional)</span>
          <input placeholder="0x… public key hash from the CLI" value={pqHash} onChange={(e) => setPqHash(e.target.value.trim())} className={`hash ${field}`} />
          <span className="mt-1 block text-xs text-faint">
            Adds a second, post-quantum key (ML-DSA-65) that must also sign whenever money is added or power restored. Create it on your own
            machine with <span className="hash">npx @firstcall/cli pq-key --out owner.pq</span> and paste the hash it prints; the key itself never
            leaves your machine. After launch, the campaign page shows the one command that switches protection on.
          </span>
        </label>
      </section>

      <section className="card mt-4 p-5">
        <div className="label">4 · Review and launch</div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><div className="text-xs text-faint">Total budget</div><div className="text-xl font-semibold tabular-nums">{formatUnits(budget > 0n ? budget : 0n, 6)} tUSD8</div></div>
          <div><div className="text-xs text-faint">Free calls it can pay for</div><div className="text-xl font-semibold tabular-nums">{firstCalls}</div></div>
          <div><div className="text-xs text-faint">Merchants</div><div className="text-xl font-semibold tabular-nums">{enabled.length}</div></div>
          <div><div className="text-xs text-faint">Ends</div><div className="text-xl font-semibold">{Number(days) > 0 ? `in ${days} days` : "—"}</div></div>
          <div className="col-span-2 sm:col-span-4"><div className="text-xs text-faint">Protection</div><div className="text-sm">{pqHash ? "Post-quantum ready: your wallet controls it until you switch the post-quantum key on with one command after launch." : "Standard: your wallet controls every action. Post-quantum protection can only be added now, at launch."}</div></div>
        </div>
        {problems.length > 0 && (rows.some((r) => r.custom) || wallet || problems.some((p) => !/refund address for unused money/.test(p))) && (
          <ul className="mt-4 space-y-1 text-sm text-bad">{problems.map((p, i) => <li key={`${i}-${p}`}>· {p}</li>)}</ul>
        )}
        {steps.length > 0 && (
          <ol className="mt-4 space-y-2 text-sm">
            {steps.map((s, i) => (
              <li key={i} className="flex items-center gap-3">
                <span className={`hash w-5 text-center ${s.state === "done" ? "text-ok" : s.state === "error" ? "text-bad" : s.state === "active" ? "text-amber" : "text-faint"}`}>
                  {s.state === "done" ? "✓" : s.state === "error" ? "✕" : s.state === "active" ? "…" : "○"}
                </span>
                <span>{s.label}{s.state === "active" && !s.tx ? ": confirm in your wallet" : ""}</span>
                {s.tx && <a href={txLink(s.tx)} className="hash text-faint hover:text-amber">view tx</a>}
              </li>
            ))}
          </ol>
        )}
        {error && <p className="mt-4 rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {!wallet ? (
            <button onClick={connect} className="rounded-lg bg-amber px-5 py-2.5 text-sm font-semibold text-ink hover:brightness-110">Connect wallet to launch</button>
          ) : (
            <button onClick={launch} disabled={busy || problems.length > 0} className="rounded-lg bg-amber px-5 py-2.5 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-40">
              {busy ? "Launching…" : `Launch with ${formatUnits(budget > 0n ? budget : 0n, 6)} tUSD8`}
            </button>
          )}
          <Link href="/campaign" className="text-sm text-muted hover:text-text">Or look at existing campaigns →</Link>
        </div>
        <p className="mt-3 text-xs text-faint">
          Two confirmations in your wallet: permission to move the budget, then the campaign itself. Your keys never touch our servers. Next, you
          create an invite link on the campaign page and share it with the agent developers you want to reach.
        </p>

      </section>
    </main>
  );
}
