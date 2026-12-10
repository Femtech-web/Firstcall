import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import {
  bytesToHex, decodeAbiParameters, decodeFunctionData, encodeAbiParameters, getAddress, hexToBytes, keccak256, parseAbi, parseUnits,
  toBytes, toFunctionSelector, zeroAddress, zeroHash, type Address, type Hex, type LocalAccount, type PublicClient,
} from "viem";
import { AEVUM_CHAIN_ID, PQ_VERIFIER, TUSD8, redemptionParams, tokenAbi, treasuryAbi } from "@firstcall/sdk";

/** An ML-DSA-65 (FIPS 204) key derived from a 32-byte seed. The seed never leaves the caller's machine. */
export function pqFromSeed(seed: Hex) {
  const { publicKey, secretKey } = ml_dsa65.keygen(hexToBytes(seed));
  return { publicKey: bytesToHex(publicKey), keyHash: keccak256(publicKey), sign: (message: Hex): Hex => bytesToHex(ml_dsa65.sign(hexToBytes(message), secretKey)) };
}
export type PqKey = ReturnType<typeof pqFromSeed>;

const AUTH = "(uint256 deadline, bytes pqPublicKey, bytes pqSignature)";
const SPEC = "(address merchant, uint128 maxPerCall, uint32 usesPerAgent, uint256 amount)";
export const ownerAbi = parseAbi([
  "function pause()",
  "function revokeIssuer()",
  "function closeEnvelope(address merchant)",
  "function tightenLimits(address merchant, uint128 maxPerCall, uint32 usesPerAgent)",
  "function shortenEnd(uint64 newEnd)",
  "function returnHome()",
  `function unpause(${AUTH} auth)`,
  `function appointIssuer(address newIssuer, ${AUTH} auth)`,
  `function openEnvelope(${SPEC} spec, ${AUTH} auth)`,
  `function fundEnvelope(address merchant, uint256 amount, ${AUTH} auth)`,
  `function setLimits(address merchant, uint128 maxPerCall, uint32 usesPerAgent, ${AUTH} auth)`,
  `function extendEnd(uint64 newEnd, ${AUTH} auth)`,
  `function withdraw(address to, uint256 amount, ${AUTH} auth)`,
  `function setVerifier(address newVerifier, bytes possessionSignature, ${AUTH} auth)`,
]);

/** Owner actions, by what they do to the campaign's power. The first group needs only the owner's ECDSA key. */
export const ACTIONS = {
  removing: ["pause", "revoke", "close <merchant>", "tighten <merchant> <cap> <uses>", "shorten <iso-date>", "return-home"],
  granting: ["protect", "unpause", "appoint <issuer>", "open <merchant> <cap> <uses> <amount>", "fund <merchant> <amount>", "limits <merchant> <cap> <uses>", "extend <iso-date>", "withdraw <to> <amount>"],
};

const usd = (v: string) => parseUnits(v, 6);
const when = (iso: string) => BigInt(Math.floor(Date.parse(iso) / 1000));
const enc = (types: string[], values: unknown[]) => keccak256(encodeAbiParameters(types.map((type) => ({ type })), values));

/**
 * The contract call for an owner action. Power-granting actions carry a hybrid authorization: in a campaign with a
 * post-quantum verifier it must include an ML-DSA-65 signature over this treasury, chain, action, parameters, nonce
 * and deadline, so `pq` is required there.
 */
export async function ownerCall(client: PublicClient, treasury: Address, action: string, a: string[], pq?: PqKey) {
  async function hybrid(signature: string, params: Hex) {
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 900);
    const verifier = await client.readContract({ address: treasury, abi: treasuryAbi, functionName: "verifier" });
    if (verifier === zeroAddress) return { deadline, pqPublicKey: "0x" as Hex, pqSignature: "0x" as Hex };
    if (!pq) throw new Error("this campaign is post-quantum protected: set FIRSTCALL_PQ_SEED to the owner's ML-DSA-65 seed");
    const nonce = await client.readContract({ address: treasury, abi: treasuryAbi, functionName: "hybridNonce" });
    const message = await client.readContract({ address: treasury, abi: treasuryAbi, functionName: "hybridMessage", args: [toFunctionSelector(signature), params, nonce, deadline] });
    return { deadline, pqPublicKey: pq.publicKey, pqSignature: pq.sign(message) };
  }
  switch (action) {
    case "pause": return { functionName: "pause", args: [] };
    case "revoke": return { functionName: "revokeIssuer", args: [] };
    case "close": return { functionName: "closeEnvelope", args: [getAddress(a[0])] };
    case "tighten": return { functionName: "tightenLimits", args: [getAddress(a[0]), usd(a[1]), Number(a[2])] };
    case "shorten": return { functionName: "shortenEnd", args: [when(a[0])] };
    case "return-home": return { functionName: "returnHome", args: [] };
    case "unpause": return { functionName: "unpause", args: [await hybrid("unpause((uint256,bytes,bytes))", zeroHash)] };
    case "appoint": return { functionName: "appointIssuer", args: [getAddress(a[0]), await hybrid("appointIssuer(address,(uint256,bytes,bytes))", enc(["address"], [getAddress(a[0])]))] };
    case "open": {
      const spec = { merchant: getAddress(a[0]), maxPerCall: usd(a[1]), usesPerAgent: Number(a[2]), amount: usd(a[3]) };
      const params = keccak256(encodeAbiParameters([{ type: "tuple", components: [{ type: "address" }, { type: "uint128" }, { type: "uint32" }, { type: "uint256" }] }], [[spec.merchant, spec.maxPerCall, spec.usesPerAgent, spec.amount]]));
      return { functionName: "openEnvelope", args: [spec, await hybrid("openEnvelope((address,uint128,uint32,uint256),(uint256,bytes,bytes))", params)] };
    }
    case "fund": return { functionName: "fundEnvelope", args: [getAddress(a[0]), usd(a[1]), await hybrid("fundEnvelope(address,uint256,(uint256,bytes,bytes))", enc(["address", "uint256"], [getAddress(a[0]), usd(a[1])]))] };
    case "limits": return { functionName: "setLimits", args: [getAddress(a[0]), usd(a[1]), Number(a[2]), await hybrid("setLimits(address,uint128,uint32,(uint256,bytes,bytes))", enc(["address", "uint128", "uint32"], [getAddress(a[0]), usd(a[1]), Number(a[2])]))] };
    case "extend": return { functionName: "extendEnd", args: [when(a[0]), await hybrid("extendEnd(uint64,(uint256,bytes,bytes))", enc(["uint64"], [when(a[0])]))] };
    case "withdraw": return { functionName: "withdraw", args: [getAddress(a[0]), usd(a[1]), await hybrid("withdraw(address,uint256,(uint256,bytes,bytes))", enc(["address", "uint256"], [getAddress(a[0]), usd(a[1])]))] };
    case "protect": {
      // Switches post-quantum protection on: registers the verifier, proving the committed ML-DSA-65 key works with it.
      if (!pq) throw new Error("set FIRSTCALL_PQ_SEED or FIRSTCALL_PQ_SEED_FILE to the seed whose hash this campaign committed at launch");
      const [owner, keyHash] = await Promise.all([
        client.readContract({ address: treasury, abi: treasuryAbi, functionName: "owner" }),
        client.readContract({ address: treasury, abi: treasuryAbi, functionName: "pqKeyHash" }),
      ]);
      if (keyHash !== pq.keyHash) throw new Error(`this seed's key hash ${pq.keyHash} is not the one the campaign committed (${keyHash})`);
      const possession = pq.sign(await client.readContract({ address: treasury, abi: treasuryAbi, functionName: "possessionMessage", args: [owner, keyHash, PQ_VERIFIER] }));
      const auth = await hybrid("setVerifier(address,bytes,(uint256,bytes,bytes))", enc(["address"], [PQ_VERIFIER]));
      return { functionName: "setVerifier", args: [PQ_VERIFIER, possession, { ...auth, pqPublicKey: pq.publicKey }] };
    }
    default: throw new Error(`unknown action "${action}". Removing power: ${ACTIONS.removing.join(", ")}. Granting power: ${ACTIONS.granting.join(", ")}.`);
  }
}

/** An invite link for a campaign: the owner signs the policy; the hosted issuer checks it against the on-chain owner. */
export async function signInvite(owner: LocalAccount, treasury: Address, o: { code: string; voucherLifetime: number; expiry: number; base: string }) {
  const signature = await owner.signTypedData({
    domain: { name: "Firstcall Invite", version: "1", chainId: AEVUM_CHAIN_ID, verifyingContract: treasury },
    types: { InvitePolicy: [{ name: "treasury", type: "address" }, { name: "code", type: "bytes32" }, { name: "voucherLifetime", type: "uint32" }, { name: "expiry", type: "uint64" }] },
    primaryType: "InvitePolicy",
    message: { treasury, code: keccak256(toBytes(o.code)), voucherLifetime: o.voucherLifetime, expiry: BigInt(o.expiry) },
  });
  return `${o.base.replace(/\/$/, "")}/try?${new URLSearchParams({ c: treasury, code: o.code, l: String(o.voucherLifetime), e: String(o.expiry), s: signature })}`;
}

const eip3009 = parseAbi([
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes signature)",
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)",
]);
const envelopeAbi = parseAbi(["function treasury() view returns (address)", "function merchant() view returns (address)"]);

/** Decodes a tUSD8 settlement from Aevum and checks it, using only the chain. */
export async function inspectPurchase(client: PublicClient, hash: Hex) {
  const [tx, receipt] = await Promise.all([client.getTransaction({ hash }), client.getTransactionReceipt({ hash })]);
  if (!tx.to || getAddress(tx.to) !== TUSD8) throw new Error("not a tUSD8 transaction");
  const { args } = decodeFunctionData({ abi: eip3009, data: tx.input });
  const [from, to, value, , , nonce] = args as unknown as [Address, Address, bigint, bigint, bigint, Hex];
  const checks: [string, boolean][] = [["succeeded on Aevum", receipt.status === "success"]];
  checks.push(["tUSD8 marks the authorization used (it can never be charged again)", await client.readContract({ address: TUSD8, abi: tokenAbi, functionName: "authorizationState", args: [from, nonce] })]);
  const code = await client.getCode({ address: from });
  if (!code || code === "0x" || args.length !== 7) return { kind: "self-paid" as const, from, to, value, checks };
  const [r] = decodeAbiParameters(redemptionParams, args[6] as Hex);
  const [treasury, merchant] = await Promise.all([
    client.readContract({ address: from, abi: envelopeAbi, functionName: "treasury" }),
    client.readContract({ address: from, abi: envelopeAbi, functionName: "merchant" }),
  ]);
  checks.push(["paid to the envelope's own merchant", getAddress(merchant) === getAddress(to)]);
  checks.push(["the nonce is this agent's free-call slot in this campaign", keccak256(encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "uint32" }], [treasury, r.beneficiary, r.index])) === nonce]);
  return { kind: "sponsored" as const, from, to, value, treasury, beneficiary: r.beneficiary, requestHash: r.requestHash, call: r.index + 1, checks };
}
