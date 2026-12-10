// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

// Examiner's bypass attempts against the LIVE deployed Firstcall contracts and the REAL tUSD8, on a local
// anvil fork of Aevum (http://127.0.0.1:8600, forked at block 5356315). Digests and signatures are computed
// here independently (not with the envelope's own view helpers). ML-DSA-65 signatures for the examiner's own
// campaign come from examiner/round1/pqsign.mjs (@noble/post-quantum) via FFI.

import {Test, console2} from "forge-std/Test.sol";
import {CampaignFactory} from "fc/CampaignFactory.sol";
import {CampaignTreasury} from "fc/CampaignTreasury.sol";
import {MerchantEnvelope} from "fc/MerchantEnvelope.sol";
import {IPQVerifier} from "fc/interfaces/IPQVerifier.sol";
import {IEIP3009Token} from "fc/interfaces/IEIP3009Token.sol";

interface IFiat {
    function balanceOf(address) external view returns (uint256);
    function transfer(address, uint256) external returns (bool);
    function approve(address, uint256) external returns (bool);
    function DOMAIN_SEPARATOR() external view returns (bytes32);
    function authorizationState(address, bytes32) external view returns (bool);
    function cancelAuthorization(address authorizer, bytes32 nonce, bytes memory signature) external;
    function receiveWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes memory signature) external;
    function permit(address owner, address spender, uint256 value, uint256 deadline, bytes memory signature) external;
    function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s) external;
}

contract AlwaysTrue is IPQVerifier {
    function verify(bytes calldata, bytes calldata, bytes calldata) external pure returns (bool) {
        return true;
    }
}

contract Wrapper {
    // Settles a tUSD8 authorization from inside a contract call (top-level calldata is the wrapper's).
    function settle(address token, bytes calldata inner) external {
        (bool ok, bytes memory ret) = token.call(inner);
        if (!ok) assembly { revert(add(ret, 32), mload(ret)) }
    }
}

contract ExaminerFork is Test {
    address constant TOKEN = 0x456569838f1d43009A91ebA4263147Afd7233483;
    address constant FACTORY = 0x27b2a9c9e85982D52aecE201DD82C71496651de1;
    address constant DEMO = 0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB;
    address constant OWNER = 0x81458016A44d84dC5732e97c18AD21b8FCB3496c;
    address constant HOME = 0xC46F95BaD41e01c62b2cC110D0eC8213749dA6ca;
    address constant MX = 0xa3EED1e615F13715223F8ec83405AB7D5b51a2Bb; // Page Extract merchant
    address constant ML = 0x4Dd39418B3481248E888137026C3f85E028b931b; // Aevum Lookup merchant
    address constant ENV_X = 0xcfB4BEE6194430888E4A44AD54727e7b90A7D442;
    address constant ENV_L = 0xac54fa24DC7f1d54c6F18997668CaD5f218d62C2;
    address constant ADAPTER = 0xBbC2b6e9cd9f9e557a6D9Bcb4AC6Aaf70D8B8415;
    address constant IMPL = 0x481F077908e9F3a12b0D86272BaF892194f06530;
    address constant ENVELOPE_IMPL = 0x192a281fb942Cb8bD11c21b9093F313799b7e877;

    bytes32 constant TWA = keccak256("TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)");
    bytes32 constant DOM = keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 constant VOUCHER = keccak256("Voucher(address treasury,address beneficiary,uint64 expiry,uint64 issuerEpoch)");
    bytes32 constant REDEEM = keccak256("Redeem(address envelope,bytes32 authorization,bytes32 request)");
    bytes32 constant HYB = keccak256("FirstcallHybridAction(address treasury,uint256 chainId,bytes4 action,bytes32 params,uint256 nonce,uint256 deadline)");
    bytes32 constant POSS = keccak256("FirstcallKeyPossession(uint256 chainId,address owner,bytes32 pqKeyHash,address verifier)");

    uint256 issuerKey = uint256(keccak256("examiner issuer"));
    uint256 agentKey = uint256(keccak256("examiner agent A"));
    uint256 agentBKey = uint256(keccak256("examiner agent B"));
    uint256 myOwnerKey = uint256(keccak256("examiner owner"));
    address issuer;
    address agent;
    address agentB;
    address myOwner;
    address myHome = address(0x40E40E);
    address stranger = address(0xBAD);
    address attacker = address(0xA77AC4);
    string pqSeed;
    bytes myPk;
    bytes livePk;

    function setUp() public {
        vm.createSelectFork("http://127.0.0.1:8600");
        issuer = vm.addr(issuerKey);
        agent = vm.addr(agentKey);
        agentB = vm.addr(agentBKey);
        myOwner = vm.addr(myOwnerKey);
        pqSeed = vm.trim(vm.readFile("../data/examiner-pq-seed.txt"));
        livePk = vm.parseBytes(vm.readFile("../data/live-pq-pk.hex"));
    }

    // ------------------------------------------------------------------ helpers

    function _pq(string memory cmd, bytes32 msg_) internal returns (bytes memory) {
        string[] memory a = new string[](5);
        a[0] = "node";
        a[1] = "../pqsign.mjs";
        a[2] = cmd;
        a[3] = pqSeed;
        a[4] = vm.toString(abi.encodePacked(msg_));
        return vm.ffi(a);
    }

    function _myPk() internal returns (bytes memory) {
        if (myPk.length == 0) {
            string[] memory a = new string[](4);
            a[0] = "node";
            a[1] = "../pqsign.mjs";
            a[2] = "pk";
            a[3] = pqSeed;
            myPk = vm.ffi(a);
        }
        return myPk;
    }

    function _hmsg(address t, bytes4 action, bytes32 params, uint256 nonce, uint256 deadline) internal view returns (bytes32) {
        return keccak256(abi.encode(HYB, t, block.chainid, action, params, nonce, deadline));
    }

    function _auth(address t, bytes4 action, bytes32 params) internal returns (CampaignTreasury.HybridAuth memory a) {
        uint256 deadline = block.timestamp + 600;
        uint256 nonce = CampaignTreasury(t).hybridNonce();
        a = CampaignTreasury.HybridAuth(deadline, _myPk(), _pq("sign", _hmsg(t, action, params, nonce, deadline)));
    }

    function _junkAuth(bytes memory pk) internal view returns (CampaignTreasury.HybridAuth memory) {
        bytes memory sig = new bytes(3309);
        for (uint256 i; i < 3309; i += 32) sig[i] = bytes1(uint8(i));
        return CampaignTreasury.HybridAuth(block.timestamp + 600, pk, sig);
    }

    function _fdom(address treasury) internal view returns (bytes32) {
        return keccak256(abi.encode(DOM, keccak256("Firstcall"), keccak256("1"), block.chainid, treasury));
    }

    function _tokenDigest(address from, address to, uint256 value, uint256 validBefore, bytes32 nonce) internal view returns (bytes32) {
        return keccak256(abi.encodePacked("\x19\x01", IFiat(TOKEN).DOMAIN_SEPARATOR(), keccak256(abi.encode(TWA, from, to, value, uint256(0), validBefore, nonce))));
    }

    struct P {
        address treasury;
        address envelope;
        address to;
        uint256 value;
        uint256 validBefore;
        address beneficiary;
        uint32 index;
        uint64 vExpiry;
        uint64 epoch;
        uint256 voucherSigner;
        uint256 agentSigner;
        bytes32 rh;
        bytes32 nonceOverride;
    }

    function _p(address treasury, address envelope, address to, uint256 value) internal view returns (P memory p) {
        p.treasury = treasury;
        p.envelope = envelope;
        p.to = to;
        p.value = value;
        p.validBefore = block.timestamp + 300;
        p.beneficiary = agent;
        p.index = 0;
        p.vExpiry = uint64(block.timestamp + 3600);
        p.epoch = CampaignTreasury(treasury).issuerEpoch();
        p.voucherSigner = issuerKey;
        p.agentSigner = agentKey;
        p.rh = keccak256("GET /api/m/aevum?address=0x01");
    }

    function _nonce(P memory p) internal pure returns (bytes32) {
        return p.nonceOverride != bytes32(0) ? p.nonceOverride : keccak256(abi.encode(p.treasury, p.beneficiary, p.index));
    }

    function _sig(uint256 key, bytes32 d) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, d);
        return abi.encodePacked(r, s, v);
    }

    function _build(P memory p) internal view returns (bytes memory redemption, bytes32 nonce, bytes32 digest) {
        nonce = _nonce(p);
        digest = _tokenDigest(p.envelope, p.to, p.value, p.validBefore, nonce);
        bytes32 vd = keccak256(abi.encodePacked("\x19\x01", _fdom(p.treasury), keccak256(abi.encode(VOUCHER, p.treasury, p.beneficiary, p.vExpiry, p.epoch))));
        bytes32 rd = keccak256(abi.encodePacked("\x19\x01", _fdom(p.treasury), keccak256(abi.encode(REDEEM, p.envelope, digest, p.rh))));
        redemption = abi.encode(
            MerchantEnvelope.Redemption(p.value, 0, p.validBefore, p.beneficiary, p.index, p.vExpiry, p.rh, _sig(p.voucherSigner, vd), _sig(p.agentSigner, rd))
        );
    }

    function _call(P memory p, bytes memory redemption, bytes32 nonce) internal returns (bool ok, bytes memory ret) {
        vm.prank(address(0xFAC));
        (ok, ret) = TOKEN.call(abi.encodeWithSelector(0xcf092995, p.envelope, p.to, p.value, uint256(0), p.validBefore, nonce, redemption));
    }

    function _pay(P memory p) internal returns (bool ok) {
        (bytes memory red, bytes32 nonce,) = _build(p);
        (ok,) = _call(p, red, nonce);
    }

    function _bal(address a) internal view returns (uint256) {
        return IFiat(TOKEN).balanceOf(a);
    }

    // Gives the live demo treasury an issuer the examiner controls (a reachable state: the owner can appoint any
    // issuer with a hybrid action; it also models the "compromised issuer key" threat). Epoch unchanged.
    function _demoIssuer() internal {
        uint256 slot4 = uint256(vm.load(DEMO, bytes32(uint256(4))));
        uint256 epoch = slot4 >> 160;
        vm.store(DEMO, bytes32(uint256(4)), bytes32((epoch << 160) | uint256(uint160(issuer))));
        assertEq(CampaignTreasury(DEMO).issuer(), issuer);
    }

    // The examiner's own campaign, created through the LIVE factory with the LIVE ML-DSA-65 verifier adapter
    // and the examiner's own ML-DSA-65 key (proof of possession checked on-chain by the factory).
    function _myCampaign(uint256 budget, uint256 amtX, uint256 amtL) internal returns (CampaignTreasury t) {
        vm.prank(OWNER);
        IFiat(TOKEN).transfer(myOwner, budget); // fork only: fund the examiner's fresh owner
        bytes memory pk = _myPk();
        uint256 nonce = vm.getNonce(FACTORY);
        address predicted = vm.computeCreateAddress(FACTORY, nonce);
        bytes32 pm = keccak256(abi.encode(POSS, block.chainid, myOwner, keccak256(pk), ADAPTER));
        bytes memory pop = _pq("sign", pm);
        CampaignTreasury.EnvelopeSpec[] memory specs = new CampaignTreasury.EnvelopeSpec[](2);
        specs[0] = CampaignTreasury.EnvelopeSpec(MX, 20_000, 3, amtX);
        specs[1] = CampaignTreasury.EnvelopeSpec(ML, 10_000, 3, amtL);
        vm.startPrank(myOwner);
        IFiat(TOKEN).approve(FACTORY, budget);
        t = CampaignFactory(FACTORY).createCampaign(
            CampaignFactory.CampaignParams(keccak256(pk), IPQVerifier(ADAPTER), myHome, issuer, uint64(block.timestamp + 7 days), 3600, budget), specs, pk, pop
        );
        vm.stopPrank();
        assertEq(address(t), predicted);
    }

    // ================================================================== A. owner ECDSA key alone (live demo)

    function test_A01_ownerAlone_withdrawToSelf_junkPQ() public {
        vm.prank(OWNER);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        CampaignTreasury(DEMO).withdraw(OWNER, 300_000, _junkAuth(livePk));
    }

    function test_A02_ownerAlone_withdraw_emptyPQ_and_wrongKey() public {
        vm.startPrank(OWNER);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        CampaignTreasury(DEMO).withdraw(OWNER, 1, CampaignTreasury.HybridAuth(block.timestamp + 60, livePk, ""));
        bytes memory pk = _myPk();
        vm.expectRevert(CampaignTreasury.BadPQKey.selector);
        CampaignTreasury(DEMO).withdraw(OWNER, 1, CampaignTreasury.HybridAuth(block.timestamp + 60, pk, new bytes(3309)));
        vm.expectRevert(CampaignTreasury.BadPQKey.selector);
        CampaignTreasury(DEMO).withdraw(OWNER, 1, CampaignTreasury.HybridAuth(block.timestamp + 60, "", ""));
        vm.stopPrank();
    }

    function test_A03_ownerAlone_everyHybridActionRefused() public {
        CampaignTreasury t = CampaignTreasury(DEMO);
        CampaignTreasury.HybridAuth memory j = _junkAuth(livePk);
        vm.startPrank(OWNER);
        t.pause();
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.unpause(j);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.appointIssuer(attacker, j);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.openEnvelope(CampaignTreasury.EnvelopeSpec(attacker, 1e6, 100, 300_000), j);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.fundEnvelope(MX, 300_000, j);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.setLimits(MX, type(uint128).max, type(uint32).max, j);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.extendEnd(type(uint64).max, j);
        vm.expectRevert(CampaignTreasury.HomeMustBeIndependent.selector);
        t.setHome(OWNER, j);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.setHome(attacker, j);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.setVerifier(IPQVerifier(address(0)), "", j); // downgrade to classical
        AlwaysTrue yes = new AlwaysTrue();
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.setVerifier(IPQVerifier(address(yes)), "", j);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.rotateOwner(attacker, _myPk(), "", j);
        vm.expectRevert(CampaignTreasury.NotATightening.selector);
        t.tightenLimits(MX, 20_001, 3);
        vm.expectRevert(CampaignTreasury.NotATightening.selector);
        t.tightenLimits(MX, 20_000, 4);
        uint64 e0 = t.end();
        vm.expectRevert(CampaignTreasury.BadEnd.selector);
        t.shortenEnd(e0 + 1);
        vm.expectRevert(CampaignTreasury.NotFactory.selector);
        t.bootstrap(new CampaignTreasury.EnvelopeSpec[](0));
        vm.expectRevert(MerchantEnvelope.NotTreasury.selector);
        MerchantEnvelope(ENV_X).close();
        vm.expectRevert(MerchantEnvelope.NotTreasury.selector);
        MerchantEnvelope(ENV_X).setLimits(type(uint128).max, 1000);
        vm.expectRevert(MerchantEnvelope.AlreadyInitialized.selector);
        MerchantEnvelope(ENV_X).initialize(IEIP3009Token(TOKEN), OWNER, 1e9, 1000);
        vm.stopPrank();
        assertEq(t.hybridNonce(), 4);
        assertTrue(t.paused());
    }

    // Real ML-DSA-65 signatures captured from the live demo transactions, replayed by the ECDSA owner.
    function test_A04_ownerAlone_replayLiveHybridSignatures() public {
        CampaignTreasury t = CampaignTreasury(DEMO);
        bytes memory sigUnpause = vm.parseBytes(vm.readFile("../data/live-sig-unpause-n1.hex"));
        bytes memory sigAppoint = vm.parseBytes(vm.readFile("../data/live-sig-appointIssuer-n2.hex"));
        bytes memory sigFund = vm.parseBytes(vm.readFile("../data/live-sig-fundEnvelope-n3.hex"));
        uint256 dUnpause = vm.parseUint(vm.readFile("../data/live-deadline-unpause-n1.txt"));
        uint256 dAppoint = vm.parseUint(vm.readFile("../data/live-deadline-appointIssuer-n2.txt"));
        uint256 dFund = vm.parseUint(vm.readFile("../data/live-deadline-fundEnvelope-n3.txt"));
        // put the clock just before the oldest deadline so only the nonce/action binding can stop the replay
        vm.warp(dUnpause - 1);
        vm.startPrank(OWNER);
        t.pause();
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector); // same action, stale nonce (1 vs 4)
        t.unpause(CampaignTreasury.HybridAuth(dUnpause, livePk, sigUnpause));
        address liveIssuer = t.issuer();
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector); // same action + params, stale nonce (2 vs 4)
        t.appointIssuer(liveIssuer, CampaignTreasury.HybridAuth(dAppoint, livePk, sigAppoint));
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector); // exact live fundEnvelope call, nonce 3 vs 4
        t.fundEnvelope(MX, 300_000, CampaignTreasury.HybridAuth(dFund, livePk, sigFund));
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector); // fund signature reused for a withdrawal
        t.withdraw(OWNER, 300_000, CampaignTreasury.HybridAuth(dFund, livePk, sigFund));
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector); // fund signature reused to re-point home
        t.setHome(attacker, CampaignTreasury.HybridAuth(dFund, livePk, sigFund));
        vm.stopPrank();
        // and nonce-matched replay: rewind the nonce to 3 (as if that tx had never happened) -> the same call verifies
        vm.store(DEMO, bytes32(uint256(6)), bytes32(uint256(3)));
        vm.warp(dFund - 1);
        uint256 before = _bal(ENV_X);
        vm.prank(OWNER);
        t.fundEnvelope(MX, 300_000, CampaignTreasury.HybridAuth(dFund, livePk, sigFund));
        assertEq(_bal(ENV_X), before + 300_000, "control: the live signature does verify on-chain at its own nonce");
    }

    function test_A05_ownerAlone_returnHomeOnlyToHome() public {
        CampaignTreasury t = CampaignTreasury(DEMO);
        uint256 total = _bal(DEMO) + _bal(ENV_X) + _bal(ENV_L);
        uint256 homeBefore = _bal(HOME);
        uint256 ownerBefore = _bal(OWNER);
        vm.prank(OWNER);
        t.returnHome();
        assertEq(_bal(HOME), homeBefore + total);
        assertEq(_bal(OWNER), ownerBefore);
        assertEq(_bal(DEMO) + _bal(ENV_X) + _bal(ENV_L), 0);
        assertTrue(t.ended());
        console2.log("returnHome by owner moved to HOME:", total);
        // after the campaign has ended nothing can be re-granted, even with valid-looking auth
        vm.startPrank(OWNER);
        vm.expectRevert(CampaignTreasury.CampaignEnded.selector);
        t.unpause(_junkAuth(livePk));
        vm.stopPrank();
    }

    function test_A06_ownerAlone_closeEnvelopeOnlyBackToTreasury() public {
        uint256 tb = _bal(DEMO);
        uint256 eb = _bal(ENV_X);
        vm.prank(OWNER);
        CampaignTreasury(DEMO).closeEnvelope(MX);
        assertEq(_bal(DEMO), tb + eb);
        assertEq(_bal(ENV_X), 0);
    }

    // The owner key (or anyone) tries to make an envelope pay someone other than its merchant directly at tUSD8.
    function test_A07_envelopeCannotPayAnyoneElse_anySignatureShape() public {
        bytes32 n = keccak256("x");
        vm.startPrank(OWNER);
        vm.expectRevert();
        IFiat(TOKEN).transferWithAuthorization(ENV_X, OWNER, 1, 0, block.timestamp + 60, n, 27, bytes32(uint256(1)), bytes32(uint256(2)));
        (bool ok,) = TOKEN.call(abi.encodeWithSelector(0xcf092995, ENV_X, OWNER, uint256(1), uint256(0), block.timestamp + 60, n, hex"00"));
        assertFalse(ok);
        vm.expectRevert();
        IFiat(TOKEN).permit(ENV_X, OWNER, 1e6, block.timestamp + 60, hex"0011");
        vm.stopPrank();
    }

    // ================================================================== B. stranger

    function test_B01_stranger_everythingRefused_returnHomeOnlyAfterGrace() public {
        CampaignTreasury t = CampaignTreasury(DEMO);
        CampaignTreasury.HybridAuth memory j = _junkAuth(livePk);
        vm.startPrank(stranger);
        vm.expectRevert(CampaignTreasury.TooEarly.selector);
        t.returnHome();
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        t.pause();
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        t.revokeIssuer();
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        t.closeEnvelope(MX);
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        t.tightenLimits(MX, 0, 0);
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        t.shortenEnd(uint64(block.timestamp + 1));
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        t.unpause(j);
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        t.withdraw(stranger, 1, j);
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        t.appointIssuer(stranger, j);
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        t.fundEnvelope(MX, 1, j);
        vm.expectRevert(CampaignTreasury.NotOwner.selector);
        t.openEnvelope(CampaignTreasury.EnvelopeSpec(stranger, 1, 1, 0), j);
        vm.expectRevert(CampaignTreasury.NotFactory.selector);
        t.bootstrap(new CampaignTreasury.EnvelopeSpec[](1));
        vm.expectRevert(MerchantEnvelope.AlreadyInitialized.selector);
        MerchantEnvelope(ENV_L).initialize(IEIP3009Token(TOKEN), stranger, 1e9, 1000);
        vm.expectRevert(MerchantEnvelope.NotTreasury.selector);
        MerchantEnvelope(ENV_L).close();
        vm.stopPrank();

        uint256 total = _bal(DEMO) + _bal(ENV_X) + _bal(ENV_L);
        uint256 homeBefore = _bal(HOME);
        vm.warp(uint256(t.end()) + t.grace() - 1);
        vm.prank(stranger);
        vm.expectRevert(CampaignTreasury.TooEarly.selector);
        t.returnHome();
        vm.warp(uint256(t.end()) + t.grace());
        vm.prank(stranger);
        t.returnHome();
        assertEq(_bal(HOME), homeBefore + total);
        assertEq(_bal(stranger), 0);
    }

    // The bare envelope implementation was never initialized: anyone can claim it (harmless: it holds nothing
    // and is only used as the clone target), recorded as info.
    function test_B02_envelopeImplementationIsUninitialized() public {
        assertEq(MerchantEnvelope(ENVELOPE_IMPL).treasury(), address(0));
        vm.prank(stranger);
        MerchantEnvelope(ENVELOPE_IMPL).initialize(IEIP3009Token(TOKEN), stranger, 1, 1);
        assertEq(MerchantEnvelope(ENVELOPE_IMPL).treasury(), stranger);
        // clones are unaffected
        assertEq(MerchantEnvelope(ENV_X).treasury(), DEMO);
    }

    // ================================================================== C. redemption binding on the LIVE demo envelopes

    function test_C01_demo_validRedemptionSettles_thenBindingAttacks() public {
        _demoIssuer();
        P memory p = _p(DEMO, ENV_L, ML, 10_000);
        uint256 mb = _bal(ML);
        uint256 g = gasleft();
        assertTrue(_pay(p), "valid redemption should settle");
        console2.log("gas for a sponsored settlement (fork, incl. call overhead):", g - gasleft());
        assertEq(_bal(ML), mb + 10_000);

        // replay of the same settled authorization
        assertFalse(_pay(p), "replay must fail");
        // pay someone else (agent signs a digest naming the attacker)
        P memory q = _p(DEMO, ENV_L, attacker, 10_000);
        q.index = 1;
        assertFalse(_pay(q), "non-merchant destination");
        // pay the OTHER campaign merchant from this envelope
        q.to = MX;
        assertFalse(_pay(q), "other merchant from wrong envelope");
        // over cap and zero
        q = _p(DEMO, ENV_L, ML, 10_001);
        q.index = 1;
        assertFalse(_pay(q), "over cap");
        q.value = 0;
        assertFalse(_pay(q), "zero");
        // quota: index 1, 2 OK; 3 and max refused
        q.value = 10_000;
        assertTrue(_pay(q));
        q.index = 2;
        assertTrue(_pay(q));
        q.index = 3;
        assertFalse(_pay(q), "index == usesPerAgent");
        q.index = type(uint32).max;
        assertFalse(_pay(q), "index max");
    }

    function test_C02_demo_voucherAndSignerBinding() public {
        _demoIssuer();
        // forged voucher (not the issuer)
        P memory p = _p(DEMO, ENV_L, ML, 10_000);
        p.voucherSigner = agentBKey;
        assertFalse(_pay(p), "non-issuer voucher");
        // voucher for A, payment signed by B but naming A as beneficiary
        p = _p(DEMO, ENV_L, ML, 10_000);
        p.agentSigner = agentBKey;
        assertFalse(_pay(p), "non-beneficiary signature");
        // voucher for A reused by B for B: voucher signature no longer matches
        (bytes memory redA,,) = _build(_p(DEMO, ENV_L, ML, 10_000));
        MerchantEnvelope.Redemption memory r = abi.decode(redA, (MerchantEnvelope.Redemption));
        P memory b = _p(DEMO, ENV_L, ML, 10_000);
        b.beneficiary = agentB;
        b.agentSigner = agentBKey;
        bytes32 nb = _nonce(b);
        bytes32 db = _tokenDigest(ENV_L, ML, 10_000, b.validBefore, nb);
        bytes32 rdb = keccak256(abi.encodePacked("\x19\x01", _fdom(DEMO), keccak256(abi.encode(REDEEM, ENV_L, db, b.rh))));
        r.beneficiary = agentB;
        r.beneficiarySignature = _sig(agentBKey, rdb);
        (bool ok,) = _call(b, abi.encode(r), nb);
        assertFalse(ok, "A's voucher used for B");
        // request hash swapped by a relayer after the agent signed
        p = _p(DEMO, ENV_L, ML, 10_000);
        (bytes memory red, bytes32 n,) = _build(p);
        r = abi.decode(red, (MerchantEnvelope.Redemption));
        r.requestHash = keccak256("another request");
        (ok,) = _call(p, abi.encode(r), n);
        assertFalse(ok, "requestHash swapped");
        // nonce not derived from (treasury, beneficiary, index): e.g. to dodge the quota
        p = _p(DEMO, ENV_L, ML, 10_000);
        p.nonceOverride = keccak256("free nonce");
        assertFalse(_pay(p), "arbitrary nonce");
        // high-s (malleated) beneficiary signature
        p = _p(DEMO, ENV_L, ML, 10_000);
        (red, n,) = _build(p);
        r = abi.decode(red, (MerchantEnvelope.Redemption));
        bytes memory s0 = r.beneficiarySignature;
        bytes32 rr;
        bytes32 ss;
        assembly {
            rr := mload(add(s0, 32))
            ss := mload(add(s0, 64))
        }
        uint8 vv = uint8(s0[64]);
        uint256 N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
        r.beneficiarySignature = abi.encodePacked(rr, bytes32(N - uint256(ss)), vv == 27 ? uint8(28) : uint8(27));
        (ok,) = _call(p, abi.encode(r), n);
        assertFalse(ok, "malleated signature");
        // the untouched one still works (control)
        assertTrue(_pay(p));
    }

    function test_C03_demo_expiryAndState() public {
        _demoIssuer();
        CampaignTreasury t = CampaignTreasury(DEMO);
        P memory p = _p(DEMO, ENV_L, ML, 10_000);
        p.vExpiry = uint64(block.timestamp - 1);
        p.validBefore = block.timestamp - 1 + 0; // must also be <= expiry
        assertFalse(_pay(p), "expired voucher");
        p = _p(DEMO, ENV_L, ML, 10_000);
        p.validBefore = uint256(p.vExpiry) + 1;
        assertFalse(_pay(p), "validBefore beyond voucher expiry");
        p = _p(DEMO, ENV_L, ML, 10_000);
        p.vExpiry = t.end() + 10;
        p.validBefore = uint256(t.end()) + 1;
        assertFalse(_pay(p), "validBefore beyond campaign end");
        // paused
        vm.prank(OWNER);
        t.pause();
        p = _p(DEMO, ENV_L, ML, 10_000);
        assertFalse(_pay(p), "paused");
        // revoked: unpause is hybrid, so test on a fresh fork state below via revoke on an unpaused campaign
    }

    function test_C04_demo_revokeKillsVoucher_cheap() public {
        _demoIssuer();
        CampaignTreasury t = CampaignTreasury(DEMO);
        P memory p = _p(DEMO, ENV_L, ML, 10_000);
        vm.prank(OWNER);
        uint256 g = gasleft();
        t.revokeIssuer();
        console2.log("revokeIssuer gas (call, warm-ish):", g - gasleft());
        assertFalse(_pay(p), "revoked");
        // even if someone restores the same issuer address without bumping the epoch, the (old) voucher would
        // work again: epoch is only bumped by appointIssuer, which is hybrid. Re-appointment path tested in D.
    }

    function test_C05_demo_closedEnvelopeRefuses() public {
        _demoIssuer();
        vm.prank(OWNER);
        CampaignTreasury(DEMO).closeEnvelope(ML);
        assertFalse(_pay(_p(DEMO, ENV_L, ML, 10_000)), "closed envelope");
    }

    // tUSD8's other ERC-1271 entry points must not accept a redemption either.
    function test_C06_demo_otherTokenEntryPoints() public {
        _demoIssuer();
        P memory p = _p(DEMO, ENV_L, ML, 10_000);
        (bytes memory red, bytes32 n,) = _build(p);
        vm.expectRevert();
        IFiat(TOKEN).cancelAuthorization(ENV_L, n, red); // would let anyone burn an agent's quota slot
        vm.prank(ML);
        vm.expectRevert();
        IFiat(TOKEN).receiveWithAuthorization(ENV_L, ML, 10_000, 0, p.validBefore, n, red);
        vm.expectRevert();
        IFiat(TOKEN).permit(ENV_L, attacker, 1e6, block.timestamp + 60, red);
        // still settles normally afterwards
        assertTrue(_pay(p));
    }

    // A third party front-runs the agent's authorization: merchant still paid, exactly once.
    function test_C07_demo_frontRunStillPaysMerchant() public {
        _demoIssuer();
        P memory p = _p(DEMO, ENV_L, ML, 10_000);
        (bytes memory red, bytes32 n,) = _build(p);
        uint256 mb = _bal(ML);
        vm.prank(attacker);
        (bool ok,) = TOKEN.call(abi.encodeWithSelector(0xcf092995, ENV_L, ML, uint256(10_000), uint256(0), p.validBefore, n, red));
        assertTrue(ok);
        (ok,) = _call(p, red, n);
        assertFalse(ok);
        assertEq(_bal(ML), mb + 10_000);
    }

    // Settled through a wrapper contract: on-chain it is valid, but the top-level calldata is not a
    // transferWithAuthorization to tUSD8, so a ledger that decodes tx.input can be misled. Used by section C.
    function test_C08_demo_settleViaWrapper() public {
        _demoIssuer();
        Wrapper w = new Wrapper();
        P memory p = _p(DEMO, ENV_L, ML, 10_000);
        (bytes memory red, bytes32 n,) = _build(p);
        uint256 mb = _bal(ML);
        w.settle(TOKEN, abi.encodeWithSelector(0xcf092995, ENV_L, ML, uint256(10_000), uint256(0), p.validBefore, n, red));
        assertEq(_bal(ML), mb + 10_000);
    }

    // ================================================================== D. examiner's own campaign: live factory + live ML-DSA verifier

    function test_D01_myCampaign_hybridPositivePaths_andReplayBinding() public {
        CampaignTreasury t = _myCampaign(1_000_000, 300_000, 200_000);
        CampaignTreasury.HybridAuth memory a;
        // unpause with a real hybrid signature
        vm.prank(myOwner);
        t.pause();
        a = _auth(address(t), t.unpause.selector, bytes32(0));
        vm.prank(myOwner);
        uint256 g = gasleft();
        t.unpause(a);
        console2.log("hybrid unpause gas (fork):", g - gasleft());
        assertFalse(t.paused());
        // the same auth again -> nonce consumed
        vm.prank(myOwner);
        t.pause();
        vm.prank(myOwner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.unpause(a);
        // deadline passed
        a = _auth(address(t), t.unpause.selector, bytes32(0));
        vm.warp(a.deadline + 1);
        vm.prank(myOwner);
        vm.expectRevert(CampaignTreasury.Expired.selector);
        t.unpause(a);
        vm.warp(a.deadline - 1);
        vm.prank(myOwner);
        t.unpause(a); // control: same auth before the deadline works
        // params binding: a withdraw signed for (myHome-like address, 1) cannot be used for attacker
        a = _auth(address(t), t.withdraw.selector, keccak256(abi.encode(myOwner, uint256(1))));
        vm.prank(myOwner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.withdraw(attacker, 1, a);
        vm.prank(myOwner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.withdraw(myOwner, 2, a);
        // cross-treasury replay: a second campaign with the SAME owner and PQ key
        CampaignTreasury t2 = _myCampaign(100_000, 0, 0);
        vm.prank(myOwner);
        t2.pause();
        CampaignTreasury.HybridAuth memory a1 = _auth(address(t), t.unpause.selector, bytes32(0)); // signed for t
        // make nonces equal so only the treasury address differs
        vm.store(address(t2), bytes32(uint256(6)), bytes32(t.hybridNonce()));
        vm.prank(myOwner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t2.unpause(a1);
    }

    function test_D02_myCampaign_revokeThenReappointSameIssuer_oldVoucherDead() public {
        CampaignTreasury t = _myCampaign(1_000_000, 300_000, 200_000);
        address envL = t.envelopeOf(ML);
        P memory old = _p(address(t), envL, ML, 10_000); // epoch 1 voucher
        vm.prank(myOwner);
        t.revokeIssuer();
        assertFalse(_pay(old), "after revoke");
        CampaignTreasury.HybridAuth memory a = _auth(address(t), t.appointIssuer.selector, keccak256(abi.encode(issuer)));
        vm.prank(myOwner);
        t.appointIssuer(issuer, a);
        assertEq(t.issuerEpoch(), 2);
        assertFalse(_pay(old), "old-epoch voucher after re-appointment of the SAME issuer key");
        P memory fresh = _p(address(t), envL, ML, 10_000);
        assertTrue(_pay(fresh), "new-epoch voucher works");
    }

    function test_D03_myCampaign_voucherAcrossCampaigns() public {
        CampaignTreasury t = _myCampaign(600_000, 300_000, 200_000);
        CampaignTreasury t2 = _myCampaign(600_000, 300_000, 200_000); // same issuer, same merchants
        P memory p = _p(address(t), t2.envelopeOf(ML), ML, 10_000); // voucher + nonce for t, envelope of t2
        assertFalse(_pay(p), "voucher of campaign 1 at campaign 2's envelope");
        // and the demo envelope (different treasury) refuses a voucher signed for t
        P memory q = _p(address(t), ENV_L, ML, 10_000);
        assertFalse(_pay(q), "voucher of examiner campaign at demo envelope");
        // control: the same agent can redeem separately at each campaign (nonce spaces are per envelope)
        assertTrue(_pay(_p(address(t), t.envelopeOf(ML), ML, 10_000)));
        assertTrue(_pay(_p(address(t2), t2.envelopeOf(ML), ML, 10_000)));
    }

    // Reopening an envelope for the same merchant gives every agent a fresh quota there (new payer address =
    // new tUSD8 nonce space). Requires a hybrid openEnvelope, so it is a sponsor decision; recorded as info.
    function test_D04_myCampaign_reopenResetsQuota() public {
        CampaignTreasury t = _myCampaign(1_000_000, 300_000, 200_000);
        address e1 = t.envelopeOf(ML);
        for (uint32 i; i < 3; ++i) {
            P memory p = _p(address(t), e1, ML, 10_000);
            p.index = i;
            assertTrue(_pay(p));
        }
        vm.prank(myOwner);
        t.closeEnvelope(ML);
        CampaignTreasury.EnvelopeSpec memory spec = CampaignTreasury.EnvelopeSpec(ML, 10_000, 3, 100_000);
        CampaignTreasury.HybridAuth memory a = _auth(address(t), t.openEnvelope.selector, keccak256(abi.encode(spec)));
        vm.prank(myOwner);
        t.openEnvelope(spec, a);
        address e2 = t.envelopeOf(ML);
        assertTrue(e2 != e1);
        P memory again = _p(address(t), e2, ML, 10_000);
        assertTrue(_pay(again), "index 0 usable again at the reopened envelope");
    }

    // AC-11: funds sent to an envelope that is already closed are skipped by returnHome.
    function test_D05_myCampaign_fundClosedEnvelope_returnHomeMissesIt() public {
        CampaignTreasury t = _myCampaign(1_000_000, 300_000, 200_000);
        address eX = t.envelopeOf(MX);
        vm.prank(myOwner);
        t.closeEnvelope(MX);
        CampaignTreasury.HybridAuth memory a = _auth(address(t), t.fundEnvelope.selector, keccak256(abi.encode(MX, uint256(250_000))));
        vm.prank(myOwner);
        t.fundEnvelope(MX, 250_000, a); // accepted although the envelope is closed
        assertEq(_bal(eX), 250_000);
        vm.warp(uint256(t.end()) + t.grace());
        vm.prank(stranger);
        t.returnHome();
        assertEq(_bal(eX), 250_000, "returnHome left the closed envelope's balance behind");
        console2.log("left in closed envelope after permissionless returnHome:", _bal(eX));
        // only the owner's ECDSA closeEnvelope can still pull it back
        vm.prank(myOwner);
        t.closeEnvelope(MX);
        assertEq(_bal(eX), 0);
    }

    // AC-11 / founder lesson: a broken verifier never locks funds.
    function test_D06_myCampaign_brokenVerifier_returnHomeStillWorks() public {
        CampaignTreasury t = _myCampaign(1_000_000, 300_000, 200_000);
        vm.etch(IMPL, hex"fe"); // the ML-DSA bytecode now always fails
        CampaignTreasury.HybridAuth memory a = _auth(address(t), t.withdraw.selector, keccak256(abi.encode(myOwner, uint256(1))));
        vm.prank(myOwner);
        vm.expectRevert(CampaignTreasury.BadPQSignature.selector);
        t.withdraw(myOwner, 1, a);
        uint256 hb = _bal(myHome);
        vm.prank(myOwner);
        t.returnHome();
        assertEq(_bal(myHome), hb + 1_000_000);
    }

    // Factory: home may not equal the creator, but any OTHER address the creator controls is accepted.
    function test_D07_factory_homeIndependenceIsOnlyAddressInequality() public {
        // (documented as a limitation: "Unused funds can only go back to where they came from" is not enforced;
        // the funder is msg.sender and home must differ from it.)
        CampaignTreasury t = _myCampaign(100_000, 0, 0);
        assertTrue(t.home() != myOwner);
        assertTrue(t.home() != address(0));
    }
}
