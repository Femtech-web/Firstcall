import { parseAbi } from "viem";

export const envelopeAbi = parseAbi([
  "function treasury() view returns (address)",
  "function merchant() view returns (address)",
  "function maxPerCall() view returns (uint128)",
  "function usesPerAgent() view returns (uint32)",
  "function closed() view returns (bool)",
  "function nonceFor(address beneficiary, uint32 index) view returns (bytes32)",
]);

export const treasuryAbi = parseAbi([
  "function owner() view returns (address)",
  "function home() view returns (address)",
  "function issuer() view returns (address)",
  "function issuerEpoch() view returns (uint64)",
  "function end() view returns (uint64)",
  "function grace() view returns (uint64)",
  "function paused() view returns (bool)",
  "function ended() view returns (bool)",
  "function verifier() view returns (address)",
  "function pqKeyHash() view returns (bytes32)",
  "function hybridNonce() view returns (uint256)",
  "function envelopes() view returns (address[])",
  "function envelopeOf(address merchant) view returns (address)",
  "function redemptionState() view returns (bool active, address issuer, uint64 issuerEpoch, uint64 end)",
  "function hybridMessage(bytes4 action, bytes32 params, uint256 nonce, uint256 deadline) view returns (bytes32)",
  "function possessionMessage(address owner, bytes32 keyHash, address verifier) view returns (bytes32)",
  "event EnvelopeOpened(address indexed merchant, address envelope, uint128 maxPerCall, uint32 usesPerAgent)",
  "event EnvelopeFunded(address indexed merchant, address envelope, uint256 amount)",
  "event EnvelopeClosed(address indexed merchant, address envelope, uint256 returned)",
  "event ReturnedHome(address home, uint256 amount, address by)",
  "event Withdrawn(address to, uint256 amount, uint256 hybridNonce)",
  "event IssuerRevoked(address issuer, uint64 epoch)",
  "event IssuerAppointed(address issuer, uint64 epoch, uint256 hybridNonce)",
  "event Paused(address by)",
  "event Unpaused(uint256 hybridNonce)",
]);

export const factoryAbi = parseAbi([
  "struct CampaignParams { bytes32 pqKeyHash; address verifier; address home; address issuer; uint64 end; uint64 grace; uint256 budget; }",
  "struct EnvelopeSpec { address merchant; uint128 maxPerCall; uint32 usesPerAgent; uint256 amount; }",
  "function createCampaign(CampaignParams p, EnvelopeSpec[] specs, bytes pqPublicKey, bytes possessionSignature) returns (address)",
  "function campaignCount() view returns (uint256)",
  "function campaigns(uint256) view returns (address)",
  "event CampaignCreated(address indexed owner, address treasury, address verifier, uint256 budget, uint64 end)",
]);

export const tokenAbi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function approve(address spender, uint256 value) returns (bool)",
  "function transfer(address to, uint256 value) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function authorizationState(address authorizer, bytes32 nonce) view returns (bool)",
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes signature)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce)",
]);

/** ABI layout of MerchantEnvelope.Redemption, carried in the EIP-3009 `bytes signature`. */
export const redemptionParams = [
  {
    type: "tuple",
    components: [
      { name: "value", type: "uint256" },
      { name: "validAfter", type: "uint256" },
      { name: "validBefore", type: "uint256" },
      { name: "beneficiary", type: "address" },
      { name: "index", type: "uint32" },
      { name: "voucherExpiry", type: "uint64" },
      { name: "requestHash", type: "bytes32" },
      { name: "voucherSignature", type: "bytes" },
      { name: "beneficiarySignature", type: "bytes" },
    ],
  },
] as const;
