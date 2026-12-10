// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Clones} from "openzeppelin-contracts/contracts/proxy/Clones.sol";
import {IEIP3009Token} from "./interfaces/IEIP3009Token.sol";
import {IPQVerifier} from "./interfaces/IPQVerifier.sol";
import {MerchantEnvelope} from "./MerchantEnvelope.sol";

/// @notice A sponsor's campaign: undistributed budget plus the authority state envelopes read.
/// Removing power (pause, revoke the issuer, close an envelope, send funds home) needs only the owner's
/// ECDSA key. Granting power or moving money anywhere else needs the owner's ECDSA key and, once a
/// verifier is set, an ML-DSA-65 signature over the exact action.
contract CampaignTreasury {
    struct EnvelopeSpec {
        address merchant;
        uint128 maxPerCall;
        uint32 usesPerAgent;
        uint256 amount;
    }

    struct HybridAuth {
        uint256 deadline;
        bytes pqPublicKey;
        bytes pqSignature;
    }

    bytes32 public constant HYBRID_TYPEHASH = keccak256(
        "FirstcallHybridAction(address treasury,uint256 chainId,bytes4 action,bytes32 params,uint256 nonce,uint256 deadline)"
    );
    bytes32 public constant POSSESSION_TYPEHASH =
        keccak256("FirstcallKeyPossession(uint256 chainId,address owner,bytes32 pqKeyHash,address verifier)");

    IEIP3009Token public immutable token;
    address public immutable envelopeImplementation;
    address public immutable factory;

    address public owner;
    bytes32 public pqKeyHash;
    IPQVerifier public verifier;
    address public home;
    address public issuer;
    uint64 public issuerEpoch;
    uint64 public end;
    uint64 public grace;
    bool public paused;
    bool public ended;
    bool internal _bootstrapped;
    uint256 public hybridNonce;

    address[] internal _envelopes;
    mapping(address merchant => address envelope) public envelopeOf;

    event Paused(address by);
    event Unpaused(uint256 hybridNonce);
    event IssuerRevoked(address issuer, uint64 epoch);
    event IssuerAppointed(address issuer, uint64 epoch, uint256 hybridNonce);
    event EnvelopeOpened(address indexed merchant, address envelope, uint128 maxPerCall, uint32 usesPerAgent);
    event EnvelopeFunded(address indexed merchant, address envelope, uint256 amount);
    event EnvelopeClosed(address indexed merchant, address envelope, uint256 returned);
    event LimitsChanged(address indexed merchant, uint128 maxPerCall, uint32 usesPerAgent);
    event EndChanged(uint64 end);
    event Withdrawn(address to, uint256 amount, uint256 hybridNonce);
    event ReturnedHome(address home, uint256 amount, address by);
    event HomeChanged(address home);
    event VerifierChanged(address verifier);
    event OwnerRotated(address owner, bytes32 pqKeyHash);

    error NotOwner();
    error NotFactory();
    error AlreadyBootstrapped();
    error CampaignEnded();
    error Expired();
    error BadPQKey();
    error BadPQSignature();
    error PQKeyRequired();
    error UnknownMerchant();
    error EnvelopeExists();
    error NotATightening();
    error BadEnd();
    error TooEarly();
    error TransferFailed();
    error ZeroAddress();
    error HomeMustBeIndependent();
    error EnvelopeIsClosed();

    constructor(
        IEIP3009Token token_,
        address envelopeImplementation_,
        address owner_,
        bytes32 pqKeyHash_,
        IPQVerifier verifier_,
        address home_,
        address issuer_,
        uint64 end_,
        uint64 grace_
    ) {
        if (owner_ == address(0) || home_ == address(0)) revert ZeroAddress();
        // returnHome needs only the operational key, so its destination must not be that key.
        if (home_ == owner_) revert HomeMustBeIndependent();
        if (end_ <= block.timestamp) revert BadEnd();
        token = token_;
        envelopeImplementation = envelopeImplementation_;
        factory = msg.sender;
        owner = owner_;
        pqKeyHash = pqKeyHash_;
        verifier = verifier_;
        home = home_;
        issuer = issuer_;
        issuerEpoch = 1;
        end = end_;
        grace = grace_;
    }

    // ---------------------------------------------------------------- views

    function redemptionState() external view returns (bool active, address issuer_, uint64 epoch, uint64 end_) {
        active = !paused && !ended && issuer != address(0) && block.timestamp < end;
        return (active, issuer, issuerEpoch, end);
    }

    function envelopes() external view returns (address[] memory) {
        return _envelopes;
    }

    function possessionMessage(address owner_, bytes32 keyHash, address verifier_) public view returns (bytes32) {
        return keccak256(abi.encode(POSSESSION_TYPEHASH, block.chainid, owner_, keyHash, verifier_));
    }

    /// @notice The 32-byte message the owner's ML-DSA-65 key signs for a hybrid action.
    function hybridMessage(bytes4 action, bytes32 params, uint256 nonce, uint256 deadline) public view returns (bytes32) {
        return keccak256(abi.encode(HYBRID_TYPEHASH, address(this), block.chainid, action, params, nonce, deadline));
    }

    // ---------------------------------------------------------------- creation

    /// @dev Called once by the factory, in the same transaction that funded this treasury.
    function bootstrap(EnvelopeSpec[] calldata specs) external {
        if (msg.sender != factory) revert NotFactory();
        if (_bootstrapped) revert AlreadyBootstrapped();
        _bootstrapped = true;
        for (uint256 i; i < specs.length; ++i) {
            _openEnvelope(specs[i]);
        }
    }

    // ---------------------------------------------------------------- removing power (ECDSA)

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    function pause() external onlyOwner {
        paused = true;
        emit Paused(msg.sender);
    }

    function revokeIssuer() external onlyOwner {
        emit IssuerRevoked(issuer, issuerEpoch);
        issuer = address(0);
    }

    function closeEnvelope(address merchant) external onlyOwner {
        _closeEnvelope(merchant);
    }

    function tightenLimits(address merchant, uint128 maxPerCall, uint32 usesPerAgent) external onlyOwner {
        MerchantEnvelope e = _envelope(merchant);
        if (maxPerCall > e.maxPerCall() || usesPerAgent > e.usesPerAgent()) revert NotATightening();
        e.setLimits(maxPerCall, usesPerAgent);
        emit LimitsChanged(merchant, maxPerCall, usesPerAgent);
    }

    function shortenEnd(uint64 newEnd) external onlyOwner {
        if (newEnd >= end || newEnd < block.timestamp) revert BadEnd();
        end = newEnd;
        emit EndChanged(newEnd);
    }

    /// @notice Ends the campaign and sends every unspent unit to the home address fixed at creation.
    /// The owner can call it at any time; anyone can after `end + grace`. Needs no PQ signature, issuer
    /// or operator, so a failed verifier or a lost key can never lock the budget.
    function returnHome() external {
        if (msg.sender != owner && block.timestamp < uint256(end) + grace) revert TooEarly();
        ended = true;
        // Every envelope, closed ones included: tokens can reach a closed envelope by a plain transfer.
        for (uint256 i; i < _envelopes.length; ++i) {
            MerchantEnvelope e = MerchantEnvelope(_envelopes[i]);
            bool wasOpen = !e.closed();
            uint256 returned = e.close();
            if (wasOpen || returned != 0) emit EnvelopeClosed(e.merchant(), address(e), returned);
        }
        uint256 amount = token.balanceOf(address(this));
        if (amount != 0 && !token.transfer(home, amount)) revert TransferFailed();
        emit ReturnedHome(home, amount, msg.sender);
    }

    // ---------------------------------------------------------------- granting power or moving money (hybrid)

    function _authorize(bytes4 action, bytes32 params, HybridAuth calldata auth) internal {
        if (msg.sender != owner) revert NotOwner();
        if (ended) revert CampaignEnded();
        if (block.timestamp > auth.deadline) revert Expired();
        uint256 nonce = hybridNonce++;
        if (address(verifier) == address(0)) return; // classical mode, disclosed in the docs
        if (keccak256(auth.pqPublicKey) != pqKeyHash) revert BadPQKey();
        bytes memory message = abi.encodePacked(hybridMessage(action, params, nonce, auth.deadline));
        if (!_pqVerify(verifier, auth.pqPublicKey, message, auth.pqSignature)) revert BadPQSignature();
    }

    function _pqVerify(IPQVerifier v, bytes calldata pk, bytes memory message, bytes calldata sig) internal view returns (bool) {
        try v.verify(pk, message, sig) returns (bool ok) {
            return ok;
        } catch {
            return false;
        }
    }

    function unpause(HybridAuth calldata auth) external {
        _authorize(this.unpause.selector, bytes32(0), auth);
        paused = false;
        emit Unpaused(hybridNonce - 1);
    }

    function appointIssuer(address newIssuer, HybridAuth calldata auth) external {
        if (newIssuer == address(0)) revert ZeroAddress();
        _authorize(this.appointIssuer.selector, keccak256(abi.encode(newIssuer)), auth);
        issuer = newIssuer;
        issuerEpoch += 1;
        emit IssuerAppointed(newIssuer, issuerEpoch, hybridNonce - 1);
    }

    function openEnvelope(EnvelopeSpec calldata spec, HybridAuth calldata auth) external {
        _authorize(this.openEnvelope.selector, keccak256(abi.encode(spec)), auth);
        _openEnvelope(spec);
    }

    function fundEnvelope(address merchant, uint256 amount, HybridAuth calldata auth) external {
        _authorize(this.fundEnvelope.selector, keccak256(abi.encode(merchant, amount)), auth);
        MerchantEnvelope e = _envelope(merchant);
        if (e.closed()) revert EnvelopeIsClosed();
        if (!token.transfer(address(e), amount)) revert TransferFailed();
        emit EnvelopeFunded(merchant, address(e), amount);
    }

    function setLimits(address merchant, uint128 maxPerCall, uint32 usesPerAgent, HybridAuth calldata auth) external {
        _authorize(this.setLimits.selector, keccak256(abi.encode(merchant, maxPerCall, usesPerAgent)), auth);
        _envelope(merchant).setLimits(maxPerCall, usesPerAgent);
        emit LimitsChanged(merchant, maxPerCall, usesPerAgent);
    }

    function extendEnd(uint64 newEnd, HybridAuth calldata auth) external {
        if (newEnd <= end) revert BadEnd();
        _authorize(this.extendEnd.selector, keccak256(abi.encode(newEnd)), auth);
        end = newEnd;
        emit EndChanged(newEnd);
    }

    function withdraw(address to, uint256 amount, HybridAuth calldata auth) external {
        if (to == address(0)) revert ZeroAddress();
        _authorize(this.withdraw.selector, keccak256(abi.encode(to, amount)), auth);
        if (!token.transfer(to, amount)) revert TransferFailed();
        emit Withdrawn(to, amount, hybridNonce - 1);
    }

    function setHome(address newHome, HybridAuth calldata auth) external {
        if (newHome == address(0)) revert ZeroAddress();
        if (newHome == owner) revert HomeMustBeIndependent();
        _authorize(this.setHome.selector, keccak256(abi.encode(newHome)), auth);
        home = newHome;
        emit HomeChanged(newHome);
    }

    /// @notice Switch verifiers (for example to QDay's precompile at Phase 2). The current key must prove
    /// possession under the new verifier, so a switch can never leave the owner unable to sign.
    function setVerifier(IPQVerifier newVerifier, bytes calldata possessionSignature, HybridAuth calldata auth) external {
        _authorize(this.setVerifier.selector, keccak256(abi.encode(newVerifier)), auth);
        if (address(newVerifier) != address(0)) {
            if (pqKeyHash == bytes32(0)) revert PQKeyRequired();
            if (keccak256(auth.pqPublicKey) != pqKeyHash) revert BadPQKey();
            bytes memory pop = abi.encodePacked(possessionMessage(owner, pqKeyHash, address(newVerifier)));
            if (!_pqVerify(newVerifier, auth.pqPublicKey, pop, possessionSignature)) revert BadPQSignature();
        }
        verifier = newVerifier;
        emit VerifierChanged(address(newVerifier));
    }

    function rotateOwner(
        address newOwner,
        bytes calldata newPqPublicKey,
        bytes calldata newPossessionSignature,
        HybridAuth calldata auth
    ) external {
        if (newOwner == address(0)) revert ZeroAddress();
        if (newOwner == home) revert HomeMustBeIndependent();
        bytes32 newHash = keccak256(newPqPublicKey);
        _authorize(this.rotateOwner.selector, keccak256(abi.encode(newOwner, newHash)), auth);
        if (address(verifier) != address(0)) {
            bytes memory pop = abi.encodePacked(possessionMessage(newOwner, newHash, address(verifier)));
            if (!_pqVerify(verifier, newPqPublicKey, pop, newPossessionSignature)) revert BadPQSignature();
        }
        owner = newOwner;
        pqKeyHash = newHash;
        emit OwnerRotated(newOwner, newHash);
    }

    // ---------------------------------------------------------------- internal

    function _envelope(address merchant) internal view returns (MerchantEnvelope) {
        address e = envelopeOf[merchant];
        if (e == address(0)) revert UnknownMerchant();
        return MerchantEnvelope(e);
    }

    function _openEnvelope(EnvelopeSpec calldata spec) internal {
        if (spec.merchant == address(0)) revert ZeroAddress();
        address existing = envelopeOf[spec.merchant];
        if (existing != address(0) && !MerchantEnvelope(existing).closed()) revert EnvelopeExists();
        address e = Clones.cloneDeterministic(envelopeImplementation, keccak256(abi.encode(spec.merchant, _envelopes.length)));
        MerchantEnvelope(e).initialize(token, spec.merchant, spec.maxPerCall, spec.usesPerAgent);
        envelopeOf[spec.merchant] = e;
        _envelopes.push(e);
        emit EnvelopeOpened(spec.merchant, e, spec.maxPerCall, spec.usesPerAgent);
        if (spec.amount != 0) {
            if (!token.transfer(e, spec.amount)) revert TransferFailed();
            emit EnvelopeFunded(spec.merchant, e, spec.amount);
        }
    }

    function _closeEnvelope(address merchant) internal {
        MerchantEnvelope e = _envelope(merchant);
        uint256 returned = e.close();
        emit EnvelopeClosed(merchant, address(e), returned);
    }
}
