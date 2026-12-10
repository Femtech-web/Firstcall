import { keccak256, parseAbi, toBytes, type Address, type Hex } from "viem";
import deployments from "../../../../deployments/aevum.json";

export const FACTORY = deployments.factory.address as Address;
export const DEMO_TREASURY = "0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB" as Address;
export const HOSTED_ISSUER = "0x1b34940c57427a576Efe48540Bfd26728D3337FA" as Address;

// The demonstration merchants hosted by this deployment. A sponsor may also add any other x402 merchant address.
export const DEMO_MERCHANTS = [
  { key: "extract", name: "Page Extract", address: "0xa3EED1e615F13715223F8ec83405AB7D5b51a2Bb" as Address, price: 20_000n, what: "Turns any public web page into clean, readable text with its title and outline." },
  { key: "aevum", name: "Aevum Lookup", address: "0x4Dd39418B3481248E888137026C3f85E028b931b" as Address, price: 10_000n, what: "Profiles an address on QDay Aevum: type, balances, activity and who it has paid." },
] as const;

const AUTH = "(uint256 deadline, bytes pqPublicKey, bytes pqSignature)";
export const treasuryWriteAbi = parseAbi([
  "function pause()",
  "function revokeIssuer()",
  "function closeEnvelope(address merchant)",
  "function returnHome()",
  `function unpause(${AUTH} auth)`,
  `function appointIssuer(address newIssuer, ${AUTH} auth)`,
  `function fundEnvelope(address merchant, uint256 amount, ${AUTH} auth)`,
]);
export const factoryWriteAbi = parseAbi([
  "struct CampaignParams { bytes32 pqKeyHash; address verifier; address home; address issuer; uint64 end; uint64 grace; uint256 budget; }",
  "struct EnvelopeSpec { address merchant; uint128 maxPerCall; uint32 usesPerAgent; uint256 amount; }",
  "function createCampaign(CampaignParams p, EnvelopeSpec[] specs, bytes pqPublicKey, bytes possessionSignature) returns (address)",
  "event CampaignCreated(address indexed owner, address treasury, address verifier, uint256 budget, uint64 end)",
]);

/** An empty hybrid authorization: valid only for campaigns without a post-quantum verifier (classical mode). */
export const classicalAuth = () => ({ deadline: BigInt(Math.floor(Date.now() / 1000) + 900), pqPublicKey: "0x" as Hex, pqSignature: "0x" as Hex });

// ---- Invite links: the campaign owner signs a policy; the hosted issuer honours it while it is the campaign's issuer.
export const inviteDomain = (treasury: Address) => ({ name: "Firstcall Invite", version: "1", chainId: 44005, verifyingContract: treasury }) as const;
export const inviteTypes = {
  InvitePolicy: [
    { name: "treasury", type: "address" },
    { name: "code", type: "bytes32" },
    { name: "voucherLifetime", type: "uint32" },
    { name: "expiry", type: "uint64" },
  ],
} as const;
export const codeHash = (code: string) => keccak256(toBytes(code));
export type Invite = { treasury: Address; code: string; voucherLifetime: number; expiry: number; signature: Hex };

export function inviteUrl(origin: string, i: Invite) {
  const q = new URLSearchParams({ c: i.treasury, code: i.code, l: String(i.voucherLifetime), e: String(i.expiry), s: i.signature });
  return `${origin}/try?${q}`;
}

export function parseInvite(params: URLSearchParams): Invite | null {
  const c = params.get("c");
  const code = params.get("code");
  const s = params.get("s");
  if (!c || !code || !s) return null;
  return { treasury: c as Address, code, voucherLifetime: Number(params.get("l") ?? 3600), expiry: Number(params.get("e") ?? 0), signature: s as Hex };
}
