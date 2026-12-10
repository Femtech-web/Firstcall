// Signs an invite policy with the campaign owner's key and prints the invite link. Nothing is sent on-chain.
// Usage: pnpm firstcall invite <campaign-name> --code <code> [--lifetime 7200] [--until 2026-12-16T00:00:00Z] [--base https://…]
import { keccak256, toBytes, type Address } from "viem";
import { account, readJson, writeJson } from "../env.ts";

const args = process.argv.slice(2);
const opt = (flag: string, fallback: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback);
const name = args[0];
const { treasury, owner } = readJson<{ treasury: Address; owner: Address }>(`deployments/campaigns/${name}.json`);
const code = opt("--code", `${name}-invite`);
const voucherLifetime = Number(opt("--lifetime", "7200"));
const expiry = Math.floor(Date.parse(opt("--until", new Date(Date.now() + 7 * 86400_000).toISOString())) / 1000);
const base = opt("--base", "https://firstcall-two.vercel.app");

const signer = account("sponsor");
if (signer.address !== owner) throw new Error(`the sponsor wallet is not the owner of ${name}`);
const signature = await signer.signTypedData({
  domain: { name: "Firstcall Invite", version: "1", chainId: 44005, verifyingContract: treasury },
  types: { InvitePolicy: [{ name: "treasury", type: "address" }, { name: "code", type: "bytes32" }, { name: "voucherLifetime", type: "uint32" }, { name: "expiry", type: "uint64" }] },
  primaryType: "InvitePolicy",
  message: { treasury, code: keccak256(toBytes(code)), voucherLifetime, expiry: BigInt(expiry) },
});
const url = `${base}/try?${new URLSearchParams({ c: treasury, code, l: String(voucherLifetime), e: String(expiry), s: signature })}`;
writeJson(`deployments/invites/${name}.json`, { campaign: name, treasury, code, voucherLifetime, expiry, signer: signer.address, signature, url });
console.log(url);
