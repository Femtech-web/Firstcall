// Orchestrator helpers: anvil RPC, a fault-injecting JSON-RPC proxy per instance, a fake Blockscout
// explorer, instance processes, and fork setup (a real Firstcall campaign created on the fork).
import http from "node:http";
import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  createPublicClient, createWalletClient, http as httpT, parseEventLogs, parseUnits, zeroAddress, zeroHash, type Address, type Hex,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { aevum, factoryAbi, tokenAbi, treasuryAbi, TUSD8 } from "@firstcall/sdk";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const WEB = resolve(HERE, "../../../apps/web");
export const ANVIL = process.env.R5_ANVIL ?? "http://127.0.0.1:8545";
export const LOGDIR = process.env.R5_LOGDIR ?? resolve(HERE, "../results/logs");
mkdirSync(LOGDIR, { recursive: true });

export const t0 = Date.now();
export const ts = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6);
export const say = (...a: unknown[]) => console.log(`[orch ${ts()}s]`, ...a);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let rpcId = 1;
export async function rpc<T = any>(method: string, params: unknown[] = [], url = ANVIL): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: rpcId++, method, params }) });
  const j = (await r.json()) as { result?: T; error?: { message: string } };
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result as T;
}
export const pub = createPublicClient({ chain: aevum, transport: httpT(ANVIL, { retryCount: 0 }), pollingInterval: 300 });

// ---------- fault-injecting RPC proxy ----------
export type Faults = {
  hang: Set<string>; // never answer (the client's own timeout decides)
  failAfterForward: Map<string, number>; // forward to anvil, then answer an error; count = how many times
  failBeforeForward: Map<string, number>; // answer an error without forwarding
  down: boolean; // every method hangs
  downAfter: string | null; // after forwarding this method once, the whole RPC goes down
  gasPrice: Hex | null; // answer eth_gasPrice with this (Aevum answers 1 gwei)
  aevumEstimate: boolean; // Aevum's eth_estimateGas ignores the nonce (checked live, read-only); anvil's does not
};
export type Proxy = { url: string; faults: Faults; log: { t: string; method: string; note?: string }[]; close: () => void };
const ERR_PARAMS = { code: -32602, message: "Missing or invalid parameters" };

export function startProxy(port: number, name: string): Promise<Proxy> {
  const faults: Faults = { hang: new Set(), failAfterForward: new Map(), failBeforeForward: new Map(), down: false, downAfter: null, gasPrice: "0x3b9aca00", aevumEstimate: true };
  const log: Proxy["log"] = [];
  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    const one = async (msg: { id: number; method: string; params: unknown[] }) => {
      const m = msg.method;
      if (faults.down || faults.hang.has(m)) {
        log.push({ t: ts(), method: m, note: "hang" });
        return new Promise<never>(() => {});
      }
      const before = faults.failBeforeForward.get(m) ?? 0;
      if (before > 0) {
        faults.failBeforeForward.set(m, before - 1);
        log.push({ t: ts(), method: m, note: "error, not forwarded" });
        return { jsonrpc: "2.0", id: msg.id, error: ERR_PARAMS };
      }
      if (m === "eth_gasPrice" && faults.gasPrice) {
        log.push({ t: ts(), method: m, note: `answered ${BigInt(faults.gasPrice)}` });
        return { jsonrpc: "2.0", id: msg.id, result: faults.gasPrice };
      }
      let fwd = msg;
      if (m === "eth_estimateGas" && faults.aevumEstimate && Array.isArray(msg.params) && msg.params[0]) {
        const { nonce: _n, ...rest } = msg.params[0] as Record<string, unknown>;
        fwd = { ...msg, params: [rest, ...msg.params.slice(1)] };
      }
      const r = await fetch(ANVIL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(fwd) });
      const j = await r.json();
      if (faults.downAfter === m) {
        faults.downAfter = null;
        faults.down = true;
        log.push({ t: ts(), method: m, note: "forwarded; RPC now down for this instance" });
        return new Promise<never>(() => {});
      }
      const after = faults.failAfterForward.get(m) ?? 0;
      if (after > 0) {
        faults.failAfterForward.set(m, after - 1);
        log.push({ t: ts(), method: m, note: `forwarded (anvil said ${JSON.stringify(j.result ?? j.error).slice(0, 80)}), answered error` });
        return { jsonrpc: "2.0", id: msg.id, error: ERR_PARAMS };
      }
      log.push({ t: ts(), method: m, note: j.error ? `error ${j.error.message}` : undefined });
      return j;
    };
    try {
      const out = Array.isArray(body) ? await Promise.all(body.map(one)) : await one(body);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(out));
    } catch (e) {
      res.writeHead(500);
      res.end(String(e));
    }
  });
  return new Promise((ok) =>
    server.listen(port, () => ok({ url: `http://127.0.0.1:${port}`, faults, log, close: () => server.close() })),
  );
}

// ---------- fake Blockscout explorer ----------
// /api/v2/addresses/:a/transactions?filter=from -> items with the nonces of MINED txs only (Blockscout
// indexes blocks), optionally lagging by `lag` txs, or a forced `maxNonce` (e.g. a dropped tx it listed).
export type Explorer = { url: string; ctl: { lag: number; maxNonce: number | null; hits: number }; close: () => void };
export function startExplorer(port: number): Promise<Explorer> {
  const ctl = { lag: 0, maxNonce: null as number | null, hits: 0 };
  const server = http.createServer(async (req, res) => {
    ctl.hits++;
    const m = /\/api\/v2\/addresses\/(0x[0-9a-fA-F]{40})\/transactions/.exec(req.url ?? "");
    if (!m) return void (res.writeHead(404), res.end());
    const mined = Number(BigInt(await rpc<Hex>("eth_getTransactionCount", [m[1], "latest"])));
    const top = ctl.maxNonce ?? mined - 1 - ctl.lag;
    const items = top >= 0 ? [{ nonce: top }, ...(top > 0 ? [{ nonce: top - 1 }] : [])] : [];
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ items, next_page_params: null }));
  });
  return new Promise((ok) => server.listen(port, () => ok({ url: `http://127.0.0.1:${port}`, ctl, close: () => server.close() })));
}

// ---------- instances ----------
export type Instance = { name: string; url: string; proc: ChildProcess; exited: Promise<number | null>; kill: () => void };
export function spawnInstance(name: string, port: number, rpcUrl: string, explorerUrl: string, keys: Keys, extraEnv: Record<string, string> = {}): Promise<Instance> {
  const out = createWriteStream(resolve(LOGDIR, `${name}.log`), { flags: "a" });
  const proc = spawn(process.execPath, ["--import", "tsx", "--import", resolve(HERE, "register.mjs"), resolve(HERE, "instance.ts")], {
    cwd: WEB,
    env: {
      PATH: process.env.PATH ?? "",
      HOME: process.env.HOME ?? "",
      PORT: String(port),
      R5_NAME: name,
      R5_RPC: rpcUrl,
      R5_EXPLORER: explorerUrl,
      FACILITATOR_PRIVATE_KEY: keys.facilitator,
      MERCHANT_EXTRACT_PRIVATE_KEY: keys.merchant,
      ...extraEnv,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exited = new Promise<number | null>((r) => proc.on("exit", (c) => r(c)));
  let ready!: () => void;
  const isReady = new Promise<void>((r) => (ready = r));
  const onData = (d: Buffer) => {
    const s = d.toString();
    out.write(s);
    for (const line of s.split("\n").filter(Boolean)) {
      if (process.env.R5_QUIET !== "1") console.log("   " + line);
      if (line.includes("listening")) ready();
    }
  };
  proc.stdout!.on("data", onData);
  proc.stderr!.on("data", onData);
  return isReady.then(() => ({ name, url: `http://127.0.0.1:${port}`, proc, exited, kill: () => proc.kill("SIGKILL") }));
}

// ---------- fork setup ----------
export type Keys = { facilitator: Hex; merchant: Hex; sponsor: Hex; home: Hex; issuer: Hex; owner: Hex; agents: Hex[] };
const RICH = "0x94ef5dB164e7BBf4149e298c5588C035Ea8E9C05" as Address; // largest tUSD8 holder on Aevum
const FACTORY_V3 = "0xBd56F583383582c115bF7859fEaf4004C6eD7F1C" as Address;

export async function fund(addr: Address, tusd8: bigint) {
  await rpc("anvil_setBalance", [addr, "0x8ac7230489e80000"]);
  if (tusd8 > 0n) {
    await rpc("anvil_impersonateAccount", [RICH]);
    await rpc("anvil_setBalance", [RICH, "0x8ac7230489e80000"]);
    const w = createWalletClient({ account: RICH, chain: aevum, transport: httpT(ANVIL) });
    const h = await w.writeContract({ address: TUSD8, abi: tokenAbi, functionName: "transfer", args: [addr, tusd8] });
    await pub.waitForTransactionReceipt({ hash: h });
  }
}

export async function setupFork() {
  const k: Keys = {
    facilitator: generatePrivateKey(), merchant: generatePrivateKey(), sponsor: generatePrivateKey(), home: generatePrivateKey(),
    issuer: generatePrivateKey(), owner: generatePrivateKey(), agents: [generatePrivateKey(), generatePrivateKey(), generatePrivateKey(), generatePrivateKey()],
  };
  const A = (h: Hex) => privateKeyToAccount(h);
  await rpc("anvil_setAutomine", [true]);
  for (const h of [k.facilitator, k.sponsor, k.home, k.issuer, k.owner]) await fund(A(h).address, 0n);
  await fund(A(k.sponsor).address, parseUnits("50", 6));
  // agents[2], agents[3] pay from their own funds
  await fund(A(k.agents[2]).address, parseUnits("5", 6));
  await fund(A(k.agents[3]).address, parseUnits("5", 6));
  const sponsor = createWalletClient({ account: A(k.sponsor), chain: aevum, transport: httpT(ANVIL) });
  const budget = parseUnits("10", 6);
  let h = await sponsor.writeContract({ address: TUSD8, abi: tokenAbi, functionName: "approve", args: [FACTORY_V3, budget] });
  await pub.waitForTransactionReceipt({ hash: h });
  const now = Math.floor(Date.now() / 1000);
  h = await sponsor.writeContract({
    address: FACTORY_V3,
    abi: factoryAbi,
    functionName: "createCampaign",
    args: [
      { pqKeyHash: zeroHash, verifier: zeroAddress, home: A(k.home).address, issuer: A(k.issuer).address, end: BigInt(now + 7 * 86400), grace: 3600n, budget },
      [{ merchant: A(k.merchant).address, maxPerCall: 20000n, usesPerAgent: 50, amount: budget }],
      "0x",
      "0x",
    ],
  });
  const rc = await pub.waitForTransactionReceipt({ hash: h });
  if (rc.status !== "success") throw new Error("createCampaign reverted");
  const [created] = parseEventLogs({ abi: factoryAbi, logs: rc.logs, eventName: "CampaignCreated" });
  const treasury = created.args.treasury as Address;
  const envelope = await pub.readContract({ address: treasury, abi: treasuryAbi, functionName: "envelopeOf", args: [A(k.merchant).address] });
  return { keys: k, treasury, envelope };
}
