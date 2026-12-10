// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Base} from "./Base.t.sol";
import {CampaignTreasury} from "../src/CampaignTreasury.sol";
import {MerchantEnvelope} from "../src/MerchantEnvelope.sol";
import {IPQVerifier} from "../src/interfaces/IPQVerifier.sol";
import {IEIP3009Token} from "../src/interfaces/IEIP3009Token.sol";

contract RevertingVerifier is IPQVerifier {
    function verify(bytes calldata, bytes calldata, bytes calldata) external pure returns (bool) {
        revert("broken");
    }
}

contract RedemptionTest is Base {
    function test_sponsoredPaymentSettlesToMerchant() public {
        address env = treasury.envelopeOf(merchantA);
        uint256 before = token.balanceOf(env);
        assertTrue(_settle(_defaultPay(merchantA)));
        assertEq(token.balanceOf(merchantA), 10_000);
        assertEq(token.balanceOf(env), before - 10_000);
        assertTrue(token.authorizationState(env, MerchantEnvelope(env).nonceFor(agent, 0)));
        assertEq(token.balanceOf(agent), 0, "agent never holds tokens");
    }

    function test_secondMerchantSameVoucher() public {
        assertTrue(_settle(_defaultPay(merchantA)));
        assertTrue(_settle(_defaultPay(merchantB)));
        assertEq(token.balanceOf(merchantB), 10_000);
    }

    function test_replayRejected() public {
        Pay memory p = _defaultPay(merchantA);
        (address from, uint256 vb, bytes32 nonce, bytes memory sig) = _build(p);
        vm.prank(facilitator);
        token.transferWithAuthorization(from, merchantA, p.value, 0, vb, nonce, sig);
        vm.prank(facilitator);
        vm.expectRevert(bytes("FiatTokenV2: authorization is used or canceled"));
        token.transferWithAuthorization(from, merchantA, p.value, 0, vb, nonce, sig);
    }

    function test_quotaPerAgentPerMerchant() public {
        Pay memory p = _defaultPay(merchantA);
        for (uint32 i; i < USES; ++i) {
            p.index = i;
            assertTrue(_settle(p));
        }
        p.index = USES;
        assertFalse(_settle(p), "index == usesPerAgent refused");
        p.index = 0;
        assertFalse(_settle(p), "reused index refused by the token");
    }

    function test_quotaIsSharedAcrossVouchers() public {
        Pay memory p = _defaultPay(merchantA);
        for (uint32 i; i < USES; ++i) {
            p.index = i;
            p.voucherExpiry = uint64(block.timestamp + 1 days + i); // a different voucher each time
            assertTrue(_settle(p));
        }
        p.voucherExpiry = uint64(block.timestamp + 2 days);
        for (uint32 i; i <= USES; ++i) {
            p.index = i;
            assertFalse(_settle(p), "a fresh voucher does not reset the agent's quota");
        }
    }

    function test_unapprovedDestinationRefused() public {
        Pay memory p = _defaultPay(merchantA);
        p.to = stranger;
        assertFalse(_settle(p));
        p.to = merchantB; // another campaign merchant, but not this envelope's
        assertFalse(_settle(p));
        assertEq(token.balanceOf(stranger), 0);
    }

    function test_overCapAndZeroRefused() public {
        Pay memory p = _defaultPay(merchantA);
        p.value = CAP_A + 1;
        assertFalse(_settle(p));
        p.value = 0;
        assertFalse(_settle(p));
        p.value = CAP_A;
        assertTrue(_settle(p));
    }

    function test_voucherMustComeFromIssuer() public {
        Pay memory p = _defaultPay(merchantA);
        p.voucherSignerKey = strangerKey;
        assertFalse(_settle(p));
    }

    function test_beneficiaryMustSign() public {
        Pay memory p = _defaultPay(merchantA);
        p.beneficiarySignerKey = strangerKey;
        assertFalse(_settle(p));
    }

    function test_stolenVoucherUselessWithoutAgentKey() public {
        // A thief holding the agent's voucher redeems it as themselves: the voucher names `agent`.
        Pay memory p = _defaultPay(merchantA);
        p.beneficiary = stranger;
        p.beneficiarySignerKey = strangerKey;
        (address from, uint256 vb, bytes32 nonce, bytes memory sig) = _build(p);
        MerchantEnvelope.Redemption memory r = abi.decode(sig, (MerchantEnvelope.Redemption));
        MerchantEnvelope e = MerchantEnvelope(from);
        r.voucherSignature = _sign(issuerKey, e.voucherDigest(agent, p.voucherExpiry, p.epoch));
        vm.prank(facilitator);
        vm.expectRevert(bytes("FiatTokenV2: invalid signature"));
        token.transferWithAuthorization(from, merchantA, p.value, 0, vb, nonce, abi.encode(r));
    }

    function test_expiredVoucherRefused() public {
        Pay memory p = _defaultPay(merchantA);
        p.voucherExpiry = uint64(block.timestamp + 5 minutes); // shorter than the 10 minute payment window
        assertFalse(_settle(p), "validBefore beyond voucher expiry");
        p.voucherExpiry = uint64(block.timestamp + 1 days);
        vm.warp(block.timestamp + 2 days);
        assertFalse(_settle(p), "voucher expired");
    }

    function test_campaignEndRefused() public {
        Pay memory p = _defaultPay(merchantA);
        p.voucherExpiry = uint64(campaignEnd + 1 days);
        vm.warp(campaignEnd);
        assertFalse(_settle(p));
    }

    function test_requestHashIsBound() public {
        Pay memory p = _defaultPay(merchantA);
        (address from, uint256 vb, bytes32 nonce, bytes memory sig) = _build(p);
        MerchantEnvelope.Redemption memory r = abi.decode(sig, (MerchantEnvelope.Redemption));
        r.requestHash = keccak256("a different request");
        vm.prank(facilitator);
        vm.expectRevert(bytes("FiatTokenV2: invalid signature"));
        token.transferWithAuthorization(from, merchantA, p.value, 0, vb, nonce, abi.encode(r));
    }

    function test_voucherFromAnotherCampaignRefused() public {
        token.mint(owner, BUDGET);
        CampaignTreasury other = _createCampaign(IPQVerifier(address(pq)));
        // Voucher signed for `other`, presented to `treasury`'s envelope.
        Pay memory p = _defaultPay(merchantA);
        (address from, uint256 vb, bytes32 nonce, bytes memory sig) = _build(p);
        MerchantEnvelope.Redemption memory r = abi.decode(sig, (MerchantEnvelope.Redemption));
        MerchantEnvelope otherEnv = MerchantEnvelope(other.envelopeOf(merchantA));
        r.voucherSignature = _sign(issuerKey, otherEnv.voucherDigest(agent, p.voucherExpiry, 1));
        vm.prank(facilitator);
        vm.expectRevert(bytes("FiatTokenV2: invalid signature"));
        token.transferWithAuthorization(from, merchantA, p.value, 0, vb, nonce, abi.encode(r));
    }

    function test_merchantExposureCappedByEnvelope() public {
        // Envelope B holds 1.00 tUSD8 at 0.01 per call: 100 agents x 3 uses would want 3.00.
        uint256 paid;
        for (uint256 a = 1; a <= 120; ++a) {
            Pay memory p = _defaultPay(merchantB);
            p.beneficiarySignerKey = 0x1000 + a;
            p.beneficiary = vm.addr(p.beneficiarySignerKey);
            if (_settle(p)) paid += p.value;
        }
        assertEq(paid, 1_000_000);
        assertEq(token.balanceOf(merchantB), 1_000_000);
        assertEq(token.balanceOf(treasury.envelopeOf(merchantB)), 0);
    }

    function testFuzz_onlyThisMerchantCanBePaid(address to, uint256 value, uint32 index) public {
        vm.assume(to != merchantA && to != address(0));
        Pay memory p = _defaultPay(merchantA);
        p.to = to;
        p.value = bound(value, 1, CAP_A);
        p.index = uint32(bound(index, 0, USES - 1));
        assertFalse(_settle(p));
    }
}

contract AuthorityTest is Base {
    function test_pauseIsCheapAndBlocksRedemptions() public {
        vm.prank(owner);
        treasury.pause();
        assertFalse(_settle(_defaultPay(merchantA)));
    }

    function test_unpauseNeedsHybrid() public {
        vm.prank(owner);
        treasury.pause();
        CampaignTreasury.HybridAuth memory weak = _classicalOnly();
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.unpause(weak);
        CampaignTreasury.HybridAuth memory a = _hybrid(treasury.unpause.selector, bytes32(0));
        vm.prank(owner);
        treasury.unpause(a);
        assertTrue(_settle(_defaultPay(merchantA)));
    }

    function test_revokeIsCheapAndKillsVouchers() public {
        vm.prank(owner);
        uint256 g = gasleft();
        treasury.revokeIssuer();
        g -= gasleft();
        assertLt(g, 100_000);
        assertFalse(_settle(_defaultPay(merchantA)));
    }

    function test_appointNeedsHybridAndOldVouchersStayDead() public {
        vm.prank(owner);
        treasury.revokeIssuer();
        CampaignTreasury.HybridAuth memory weak = _classicalOnly();
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.appointIssuer(issuer, weak);

        CampaignTreasury.HybridAuth memory a = _hybrid(treasury.appointIssuer.selector, keccak256(abi.encode(issuer)));
        vm.prank(owner);
        treasury.appointIssuer(issuer, a); // same key re-appointed: new epoch
        Pay memory p = _defaultPay(merchantA);
        p.epoch = 1;
        assertFalse(_settle(p), "epoch-1 voucher dead even though the same key is issuer again");
        p.epoch = 2;
        assertTrue(_settle(p));
    }

    function test_strangerCannotUseOwnerPowers() public {
        vm.startPrank(stranger);
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        treasury.pause();
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        treasury.revokeIssuer();
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        treasury.closeEnvelope(merchantA);
        vm.stopPrank();
        CampaignTreasury.HybridAuth memory a = _hybrid(treasury.withdraw.selector, keccak256(abi.encode(stranger, uint256(1))));
        vm.prank(stranger);
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        treasury.withdraw(stranger, 1, a); // a valid PQ signature does not help without the ECDSA owner
    }

    function test_hybridAuthIsSingleUseAndActionBound() public {
        address to = address(0x7E57);
        CampaignTreasury.HybridAuth memory a = _hybrid(treasury.withdraw.selector, keccak256(abi.encode(to, uint256(100))));
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.withdraw(to, 101, a); // different amount
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.withdraw(stranger, 100, a); // different destination
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.fundEnvelope(to, 100, a); // different action
        vm.prank(owner);
        treasury.withdraw(to, 100, a);
        assertEq(token.balanceOf(to), 100);
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.withdraw(to, 100, a); // replay
    }

    function test_hybridDeadline() public {
        CampaignTreasury.HybridAuth memory a = _hybrid(treasury.unpause.selector, bytes32(0));
        vm.warp(a.deadline + 1);
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.Expired.selector);
        treasury.unpause(a);
    }

    function test_wrongPQKeyRefused() public {
        CampaignTreasury.HybridAuth memory a = _hybrid(treasury.unpause.selector, bytes32(0));
        a.pqPublicKey = abi.encodePacked(keccak256("someone else"));
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQKey.selector);
        treasury.unpause(a);
    }

    function test_fundAndLimitsNeedHybrid_tightenIsCheap() public {
        vm.startPrank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.fundEnvelope(merchantA, 1, _classicalOnly());
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.setLimits(merchantA, CAP_A * 2, USES, _classicalOnly());
        vm.expectRevert(CampaignTreasury.NotATightening.selector);
        treasury.tightenLimits(merchantA, CAP_A * 2, USES);
        treasury.tightenLimits(merchantA, CAP_A / 2, 1);
        vm.stopPrank();
        Pay memory p = _defaultPay(merchantA);
        p.value = CAP_A;
        assertFalse(_settle(p), "tightened cap applies");

        CampaignTreasury.HybridAuth memory a =
            _hybrid(treasury.fundEnvelope.selector, keccak256(abi.encode(merchantA, uint256(500_000))));
        address env = treasury.envelopeOf(merchantA);
        uint256 before = token.balanceOf(env);
        vm.prank(owner);
        treasury.fundEnvelope(merchantA, 500_000, a);
        assertEq(token.balanceOf(env), before + 500_000);
    }

    function test_closeEnvelopeReturnsFundsAndStopsPayments() public {
        address env = treasury.envelopeOf(merchantA);
        uint256 inTreasury = token.balanceOf(address(treasury));
        uint256 inEnv = token.balanceOf(env);
        vm.prank(owner);
        treasury.closeEnvelope(merchantA);
        assertEq(token.balanceOf(env), 0);
        assertEq(token.balanceOf(address(treasury)), inTreasury + inEnv);
        assertFalse(_settle(_defaultPay(merchantA)));
        assertTrue(_settle(_defaultPay(merchantB)), "other merchants unaffected");
    }

    function test_returnHomeByOwnerSendsEverythingHome() public {
        assertTrue(_settle(_defaultPay(merchantA)));
        vm.prank(owner);
        treasury.returnHome();
        assertEq(token.balanceOf(home), 5_000_000 - 10_000);
        assertEq(token.balanceOf(address(treasury)), 0);
        assertFalse(_settle(_defaultPay(merchantB)));
    }

    function test_returnHomeIsPermissionlessAfterGrace() public {
        vm.prank(stranger);
        vm.expectRevert(CampaignTreasury.TooEarly.selector);
        treasury.returnHome();
        vm.warp(uint256(campaignEnd) + 1 days);
        vm.prank(stranger);
        treasury.returnHome();
        assertEq(token.balanceOf(home), 5_000_000);
        assertEq(token.balanceOf(stranger), 0);
    }

    function test_brokenVerifierNeverLocksFunds() public {
        CampaignTreasury.HybridAuth memory a = _hybrid(treasury.withdraw.selector, keccak256(abi.encode(owner, uint256(1))));
        vm.etch(address(pq), address(new RevertingVerifier()).code);
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.withdraw(owner, 1, a);
        vm.prank(owner);
        treasury.returnHome();
        assertEq(token.balanceOf(home), 5_000_000);
    }

    function test_setVerifierRequiresPossessionUnderNewVerifier() public {
        RevertingVerifier broken = new RevertingVerifier();
        CampaignTreasury.HybridAuth memory a = _hybrid(treasury.setVerifier.selector, keccak256(abi.encode(address(broken))));
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.setVerifier(IPQVerifier(address(broken)), hex"00", a);
    }

    function test_classicalModeCampaignCanUpgradeToHybrid() public {
        token.mint(owner, BUDGET);
        treasury = _createCampaign(IPQVerifier(address(0)));
        vm.prank(owner);
        treasury.pause();
        vm.prank(owner);
        treasury.unpause(_classicalOnly()); // classical mode: owner alone (disclosed)
        bytes32 pop = treasury.possessionMessage(owner, keccak256(pqPublicKey), address(pq));
        CampaignTreasury.HybridAuth memory a = _classicalOnly();
        vm.prank(owner);
        treasury.setVerifier(IPQVerifier(address(pq)), _pqSign(abi.encodePacked(pop)), a);
        vm.prank(owner);
        treasury.pause();
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.unpause(_classicalOnly());
    }

    function test_rotateOwnerRequiresBothKeysAndNewPossession() public {
        address newOwner = address(0x0E2);
        bytes32 newSecret = keccak256("new pq secret");
        bytes memory newPk = abi.encodePacked(keccak256(abi.encodePacked(newSecret)));
        bytes32 pop = treasury.possessionMessage(newOwner, keccak256(newPk), address(pq));
        bytes memory newPop = abi.encode(newSecret, keccak256(abi.encodePacked(newSecret, abi.encodePacked(pop))));
        CampaignTreasury.HybridAuth memory a =
            _hybrid(treasury.rotateOwner.selector, keccak256(abi.encode(newOwner, keccak256(newPk))));
        vm.prank(owner);
        treasury.rotateOwner(newOwner, newPk, newPop, a);
        assertEq(treasury.owner(), newOwner);
        assertEq(treasury.pqKeyHash(), keccak256(newPk));
    }

    function test_homeMustBeIndependentOfOwnerKey() public {
        CampaignTreasury.HybridAuth memory a = _hybrid(treasury.setHome.selector, keccak256(abi.encode(owner)));
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.HomeMustBeIndependent.selector);
        treasury.setHome(owner, a);

        CampaignTreasury.HybridAuth memory b = _hybrid(treasury.rotateOwner.selector, keccak256(abi.encode(home, keccak256(pqPublicKey))));
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.HomeMustBeIndependent.selector);
        treasury.rotateOwner(home, pqPublicKey, hex"", b);

        address savedHome = home;
        home = owner;
        token.mint(owner, BUDGET);
        vm.expectRevert(CampaignTreasury.HomeMustBeIndependent.selector);
        this.createForTest();
        home = savedHome;
    }

    function createForTest() external returns (CampaignTreasury) {
        return _createCampaign(IPQVerifier(address(pq)));
    }

    function test_stolenOwnerKeyCannotRouteFundsToItself() public {
        // Everything an ECDSA-only key can do moves money only to merchants or the independent home.
        vm.startPrank(owner);
        treasury.pause();
        treasury.revokeIssuer();
        treasury.closeEnvelope(merchantA);
        treasury.returnHome();
        vm.stopPrank();
        assertEq(token.balanceOf(owner), BUDGET - 5_000_000, "owner key gained nothing");
        assertEq(token.balanceOf(home), 5_000_000);
    }

    function test_fundingAClosedEnvelopeIsRefused() public {
        vm.prank(owner);
        treasury.closeEnvelope(merchantA);
        CampaignTreasury.HybridAuth memory a = _hybrid(treasury.fundEnvelope.selector, keccak256(abi.encode(merchantA, uint256(1000))));
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.EnvelopeIsClosed.selector);
        treasury.fundEnvelope(merchantA, 1000, a);
    }

    function test_permissionlessReturnHomeSweepsClosedEnvelopes() public {
        vm.prank(owner);
        treasury.closeEnvelope(merchantA);
        address env = treasury.envelopeOf(merchantA);
        token.mint(stranger, 777);
        vm.prank(stranger);
        token.transfer(env, 777); // stray tokens sent straight to a closed envelope
        vm.warp(uint256(campaignEnd) + 1 days);
        vm.prank(stranger);
        treasury.returnHome();
        assertEq(token.balanceOf(env), 0);
        assertEq(token.balanceOf(home), 5_000_000 + 777);
    }

    function test_implementationCannotBeInitialized() public {
        MerchantEnvelope impl = MerchantEnvelope(factory.envelopeImplementation());
        vm.expectRevert(MerchantEnvelope.AlreadyInitialized.selector);
        impl.initialize(token_(), merchantA, 1, 1);
    }

    function token_() internal view returns (IEIP3009Token) {
        return IEIP3009Token(address(token));
    }

    function test_endChanges() public {
        vm.prank(owner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        treasury.extendEnd(campaignEnd + 1 days, _classicalOnly());
        vm.prank(owner);
        treasury.shortenEnd(campaignEnd - 1 days);
        assertEq(treasury.end(), campaignEnd - 1 days);
    }
}
