// QA harness: lets a headless browser drive the web app's wallet flows with a test key, in place of MetaMask.
// The key stays in this process; the page gets an EIP-1193 shim that forwards requests here. It listens on
// 127.0.0.1 only, answers only the listed origins, and logs every signature it makes.
// Usage: pnpm firstcall browser-wallet [role=sponsor] [port=8787]   then inject the shim it prints into the page.
import { createServer } from "node:http";
import { createWalletClient, http, type Hex } from "viem";
import { AEVUM_RPC, aevum } from "@firstcall/sdk";
import { account, nowSeconds } from "../env.ts";

const role = process.argv[2] ?? "sponsor";
const port = Number(process.argv[3] ?? 8787);
const ORIGINS = new Set(["http://localhost:3000", "https://firstcall-two.vercel.app"]);
const signer = account(role);
const wallet = createWalletClient({ account: signer, chain: aevum, transport: http(AEVUM_RPC, { retryCount: 2, timeout: 60_000 }) });

async function rpc(method: string, params: unknown[]) {
  const res = await fetch(AEVUM_RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const body = await res.json();
  if (body.error) throw Object.assign(new Error(body.error.message), { code: body.error.code });
  return body.result;
}

async function handle(method: string, params: any[]): Promise<unknown> {
  switch (method) {
    case "eth_requestAccounts":
    case "eth_accounts":
      return [signer.address];
    case "eth_chainId":
      return "0xabe5";
    case "wallet_switchEthereumChain":
    case "wallet_addEthereumChain":
      return null;
    case "eth_sendTransaction": {
      const t = params[0];
      const hash = await wallet.sendTransaction({ to: t.to, data: t.data, value: t.value ? BigInt(t.value) : undefined, gas: t.gas ? BigInt(t.gas) : undefined, type: "legacy" });
      console.log(new Date().toISOString(), "sent", t.to, (t.data ?? "").slice(0, 10), hash);
      return hash;
    }
    case "eth_signTypedData_v4": {
      const typed = typeof params[1] === "string" ? JSON.parse(params[1]) : params[1];
      const { EIP712Domain, ...types } = typed.types;
      // JSON carries integers as strings; restore them as bigints before hashing.
      const message = { ...typed.message };
      for (const f of types[typed.primaryType] as { name: string; type: string }[]) if (/^u?int/.test(f.type)) message[f.name] = BigInt(message[f.name]);
      const domain = { ...typed.domain, chainId: typed.domain.chainId === undefined ? undefined : Number(typed.domain.chainId) };
      const sig = await signer.signTypedData({ domain, types, primaryType: typed.primaryType, message });
      console.log(new Date().toISOString(), "signed typed data", typed.primaryType, typed.domain?.verifyingContract);
      return sig as Hex;
    }
    default:
      return rpc(method, params);
  }
}

createServer(async (req, res) => {
  const origin = req.headers.origin ?? "";
  const allowed = ORIGINS.has(origin);
  if (allowed) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("access-control-allow-headers", "content-type");
    res.setHeader("access-control-allow-private-network", "true");
  }
  if (req.method === "OPTIONS") return res.end();
  if (!allowed) {
    res.statusCode = 403;
    return res.end();
  }
  let body = "";
  for await (const chunk of req) body += chunk;
  const { method, params } = JSON.parse(body);
  try {
    res.end(JSON.stringify({ result: await handle(method, params ?? []) }));
  } catch (e) {
    res.end(JSON.stringify({ error: { message: (e as Error).message.split("\n")[0], code: (e as { code?: number }).code ?? -32000 } }));
  }
}).listen(port, "127.0.0.1", async () => {
  console.log(`browser wallet for ${role} ${signer.address} on http://127.0.0.1:${port} (chain time ${await nowSeconds()})`);
  console.log(
    `shim: window.ethereum={request:async({method,params})=>{const r=await fetch('http://127.0.0.1:${port}',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({method,params})}).then(r=>r.json());if(r.error)throw Object.assign(new Error(r.error.message),{code:r.error.code});return r.result},on(){},removeListener(){}}`,
  );
});
