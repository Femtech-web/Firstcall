// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ECDSA} from "openzeppelin-contracts/contracts/utils/cryptography/ECDSA.sol";
import {IEIP3009Token} from "./interfaces/IEIP3009Token.sol";

interface ICampaignState {
    function redemptionState() external view returns (bool active, address issuer, uint64 issuerEpoch, uint64 end);
}

/// @notice One merchant's share of a campaign. It is the x402 payer: tUSD8 asks it, through ERC-1271,
/// whether a TransferWithAuthorization signed "by" it is valid, and it answers only for redemptions that
/// meet the campaign's terms. Money can leave an envelope only to its merchant, or back to its treasury.
contract MerchantEnvelope {
    bytes32 internal constant TRANSFER_TYPEHASH = keccak256(
        "TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
    );
    bytes32 internal constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 public constant VOUCHER_TYPEHASH =
        keccak256("Voucher(address treasury,address beneficiary,uint64 expiry,uint64 issuerEpoch)");
    bytes32 public constant REDEEM_TYPEHASH =
        keccak256("Redeem(address envelope,bytes32 authorization,bytes32 request)");
    bytes4 internal constant MAGIC = 0x1626ba7e;
    bytes4 internal constant INVALID = 0xffffffff;

    /// @dev Everything a sponsored payment carries, ABI-encoded into the EIP-3009 `bytes signature`.
    /// Settlement calldata therefore holds its own evidence.
    struct Redemption {
        uint256 value;
        uint256 validAfter;
        uint256 validBefore;
        address beneficiary;
        uint32 index;
        uint64 voucherExpiry;
        bytes32 requestHash;
        bytes voucherSignature;
        bytes beneficiarySignature;
    }

    address public treasury;
    IEIP3009Token public token;
    address public merchant;
    uint128 public maxPerCall;
    uint32 public usesPerAgent;
    bool public closed;

    error AlreadyInitialized();
    error NotTreasury();

    /// @dev Locks the implementation; EIP-1167 clones do not run the constructor and initialize normally.
    constructor() {
        treasury = address(0xdead);
    }

    function initialize(IEIP3009Token token_, address merchant_, uint128 maxPerCall_, uint32 usesPerAgent_) external {
        if (treasury != address(0)) revert AlreadyInitialized();
        treasury = msg.sender;
        token = token_;
        merchant = merchant_;
        maxPerCall = maxPerCall_;
        usesPerAgent = usesPerAgent_;
    }

    modifier onlyTreasury() {
        if (msg.sender != treasury) revert NotTreasury();
        _;
    }

    function setLimits(uint128 maxPerCall_, uint32 usesPerAgent_) external onlyTreasury {
        maxPerCall = maxPerCall_;
        usesPerAgent = usesPerAgent_;
    }

    /// @notice Stops all redemptions for good and hands the balance back to the treasury.
    function close() external onlyTreasury returns (uint256 returned) {
        closed = true;
        returned = token.balanceOf(address(this));
        if (returned != 0) require(token.transfer(treasury, returned));
    }

    function nonceFor(address beneficiary, uint32 index) public view returns (bytes32) {
        return keccak256(abi.encode(treasury, beneficiary, index));
    }

    function domainSeparator() public view returns (bytes32) {
        return keccak256(abi.encode(DOMAIN_TYPEHASH, keccak256("Firstcall"), keccak256("1"), block.chainid, treasury));
    }

    function voucherDigest(address beneficiary, uint64 expiry, uint64 issuerEpoch) public view returns (bytes32) {
        return keccak256(
            abi.encodePacked(
                "\x19\x01",
                domainSeparator(),
                keccak256(abi.encode(VOUCHER_TYPEHASH, treasury, beneficiary, expiry, issuerEpoch))
            )
        );
    }

    function redeemDigest(bytes32 authorization, bytes32 requestHash) public view returns (bytes32) {
        return keccak256(
            abi.encodePacked(
                "\x19\x01", domainSeparator(), keccak256(abi.encode(REDEEM_TYPEHASH, address(this), authorization, requestHash))
            )
        );
    }

    /// @notice The tUSD8 digest this envelope would sign for a redemption (what tUSD8 passes as `hash`).
    function authorizationDigest(Redemption memory r) public view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                TRANSFER_TYPEHASH,
                address(this),
                merchant,
                r.value,
                r.validAfter,
                r.validBefore,
                nonceFor(r.beneficiary, r.index)
            )
        );
        return keccak256(abi.encodePacked("\x19\x01", token.DOMAIN_SEPARATOR(), structHash));
    }

    function isValidSignature(bytes32 hash, bytes calldata signature) external view returns (bytes4) {
        if (closed) return INVALID;
        Redemption memory r = abi.decode(signature, (Redemption));

        (bool active, address issuer, uint64 issuerEpoch, uint64 end) = ICampaignState(treasury).redemptionState();
        if (!active) return INVALID;

        // Binds token, payer, destination (this merchant), amount, validity window and nonce.
        if (authorizationDigest(r) != hash) return INVALID;
        if (r.value == 0 || r.value > maxPerCall) return INVALID;
        if (r.index >= usesPerAgent) return INVALID;
        if (block.timestamp > r.voucherExpiry) return INVALID;
        if (r.validBefore > r.voucherExpiry || r.validBefore > end) return INVALID;

        (address voucherSigner, ECDSA.RecoverError e1,) =
            ECDSA.tryRecover(voucherDigest(r.beneficiary, r.voucherExpiry, issuerEpoch), r.voucherSignature);
        if (e1 != ECDSA.RecoverError.NoError || voucherSigner != issuer) return INVALID;

        (address agent, ECDSA.RecoverError e2,) = ECDSA.tryRecover(redeemDigest(hash, r.requestHash), r.beneficiarySignature);
        if (e2 != ECDSA.RecoverError.NoError || agent != r.beneficiary || agent == address(0)) return INVALID;

        return MAGIC;
    }
}
