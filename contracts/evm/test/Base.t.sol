// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {CampaignFactory} from "../src/CampaignFactory.sol";
import {CampaignTreasury} from "../src/CampaignTreasury.sol";
import {MerchantEnvelope} from "../src/MerchantEnvelope.sol";
import {IEIP3009Token} from "../src/interfaces/IEIP3009Token.sol";
import {IPQVerifier} from "../src/interfaces/IPQVerifier.sol";
import {MockFiatToken} from "./mocks/MockFiatToken.sol";
import {MockPQVerifier} from "./mocks/MockPQVerifier.sol";

abstract contract Base is Test {
    MockFiatToken internal token;
    CampaignFactory internal factory;
    MockPQVerifier internal pq;
    CampaignTreasury internal treasury;

    uint256 internal ownerKey = 0xA11CE;
    uint256 internal issuerKey = 0x155;
    uint256 internal agentKey = 0xA6E;
    uint256 internal strangerKey = 0xBAD;
    address internal owner;
    address internal issuer;
    address internal agent;
    address internal stranger;
    address internal home = address(0x40E);
    address internal merchantA = address(0xA);
    address internal merchantB = address(0xB);
    address internal facilitator = address(0xFAC);

    bytes32 internal pqSecret = keccak256("owner pq secret");
    bytes internal pqPublicKey;

    uint64 internal campaignEnd;
    uint256 internal constant BUDGET = 10_000_000; // 10 tUSD8
    uint128 internal constant CAP_A = 20_000; // 0.02 tUSD8
    uint128 internal constant CAP_B = 10_000; // 0.01 tUSD8
    uint32 internal constant USES = 3;

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        owner = vm.addr(ownerKey);
        issuer = vm.addr(issuerKey);
        agent = vm.addr(agentKey);
        stranger = vm.addr(strangerKey);
        token = new MockFiatToken();
        factory = new CampaignFactory(IEIP3009Token(address(token)));
        pq = new MockPQVerifier();
        pqPublicKey = abi.encodePacked(keccak256(abi.encodePacked(pqSecret)));
        campaignEnd = uint64(block.timestamp + 7 days);
        token.mint(owner, BUDGET);
        treasury = _createCampaign(IPQVerifier(address(pq)));
    }

    function _createCampaign(IPQVerifier verifier) internal returns (CampaignTreasury t) {
        CampaignTreasury.EnvelopeSpec[] memory specs = new CampaignTreasury.EnvelopeSpec[](2);
        specs[0] = CampaignTreasury.EnvelopeSpec(merchantA, CAP_A, USES, 2_000_000);
        specs[1] = CampaignTreasury.EnvelopeSpec(merchantB, CAP_B, USES, 1_000_000);
        CampaignFactory.CampaignParams memory p = CampaignFactory.CampaignParams({
            pqKeyHash: keccak256(pqPublicKey),
            verifier: verifier,
            home: home,
            issuer: issuer,
            end: campaignEnd,
            grace: 1 days,
            budget: 5_000_000
        });
        bytes memory pop;
        if (address(verifier) != address(0)) {
            // The possession message does not depend on the treasury address.
            bytes32 m = keccak256(
                abi.encode(
                    keccak256("FirstcallKeyPossession(uint256 chainId,address owner,bytes32 pqKeyHash,address verifier)"),
                    block.chainid,
                    owner,
                    keccak256(pqPublicKey),
                    address(verifier)
                )
            );
            pop = _pqSign(abi.encodePacked(m));
        }
        vm.startPrank(owner);
        token.approve(address(factory), type(uint256).max);
        t = factory.createCampaign(p, specs, pqPublicKey, pop);
        vm.stopPrank();
    }

    // ------------------------------------------------------------ signing helpers

    function _pqSign(bytes memory message) internal view returns (bytes memory) {
        return abi.encode(pqSecret, keccak256(abi.encodePacked(pqSecret, message)));
    }

    function _hybrid(bytes4 action, bytes32 params) internal view returns (CampaignTreasury.HybridAuth memory a) {
        a.deadline = block.timestamp + 1 hours;
        a.pqPublicKey = pqPublicKey;
        bytes32 m = treasury.hybridMessage(action, params, treasury.hybridNonce(), a.deadline);
        a.pqSignature = _pqSign(abi.encodePacked(m));
    }

    function _classicalOnly() internal view returns (CampaignTreasury.HybridAuth memory a) {
        a.deadline = block.timestamp + 1 hours;
        a.pqPublicKey = pqPublicKey;
        a.pqSignature = hex"";
    }

    function _sign(uint256 key, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    struct Pay {
        address merchant;
        address to;
        uint256 value;
        uint32 index;
        uint256 voucherSignerKey;
        uint256 beneficiarySignerKey;
        address beneficiary;
        uint64 voucherExpiry;
        uint64 epoch;
        bytes32 requestHash;
    }

    function _defaultPay(address merchant) internal view returns (Pay memory p) {
        p.merchant = merchant;
        p.to = merchant;
        p.value = 10_000;
        p.index = 0;
        p.voucherSignerKey = issuerKey;
        p.beneficiarySignerKey = agentKey;
        p.beneficiary = agent;
        p.voucherExpiry = uint64(block.timestamp + 1 days);
        p.epoch = treasury.issuerEpoch();
        p.requestHash = keccak256("GET https://extract.example/v1/extract?url=https://qday.io");
    }

    /// @dev Builds what the Firstcall SDK sends: the EIP-3009 authorization fields and the redemption bytes.
    function _build(Pay memory p)
        internal
        view
        returns (address from, uint256 validBefore, bytes32 nonce, bytes memory signature)
    {
        MerchantEnvelope e = MerchantEnvelope(treasury.envelopeOf(p.merchant));
        from = address(e);
        validBefore = block.timestamp + 10 minutes;
        nonce = e.nonceFor(p.beneficiary, p.index);
        bytes32 hash = keccak256(
            abi.encodePacked(
                "\x19\x01",
                token.DOMAIN_SEPARATOR(),
                keccak256(abi.encode(token.TRANSFER_WITH_AUTHORIZATION_TYPEHASH(), from, p.to, p.value, uint256(0), validBefore, nonce))
            )
        );
        MerchantEnvelope.Redemption memory r;
        r.value = p.value;
        r.validAfter = 0;
        r.validBefore = validBefore;
        r.beneficiary = p.beneficiary;
        r.index = p.index;
        r.voucherExpiry = p.voucherExpiry;
        r.requestHash = p.requestHash;
        r.voucherSignature = _sign(p.voucherSignerKey, e.voucherDigest(p.beneficiary, p.voucherExpiry, p.epoch));
        r.beneficiarySignature = _sign(p.beneficiarySignerKey, e.redeemDigest(hash, p.requestHash));
        signature = abi.encode(r);
    }

    /// @dev Submits as a facilitator would (tUSD8's bytes overload). Returns false if the token refused.
    function _settle(Pay memory p) internal returns (bool) {
        (address from, uint256 validBefore, bytes32 nonce, bytes memory signature) = _build(p);
        vm.prank(facilitator);
        try token.transferWithAuthorization(from, p.to, p.value, 0, validBefore, nonce, signature) {
            return true;
        } catch {
            return false;
        }
    }
}
