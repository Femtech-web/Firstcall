// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IEIP3009Token} from "./interfaces/IEIP3009Token.sol";
import {IPQVerifier} from "./interfaces/IPQVerifier.sol";
import {CampaignTreasury} from "./CampaignTreasury.sol";
import {MerchantEnvelope} from "./MerchantEnvelope.sol";

interface ITransferFrom {
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}

/// @notice Deploys campaigns. The caller becomes the owner and funds the campaign in the same
/// transaction (tUSD8 approved to this factory beforehand).
contract CampaignFactory {
    struct CampaignParams {
        bytes32 pqKeyHash;
        IPQVerifier verifier;
        address home;
        address issuer;
        uint64 end;
        uint64 grace;
        uint256 budget;
    }

    IEIP3009Token public immutable token;
    address public immutable envelopeImplementation;
    address[] public campaigns;

    event CampaignCreated(address indexed owner, address treasury, address verifier, uint256 budget, uint64 end);

    error BadPossession();
    error BudgetTooSmall();
    error TransferFailed();

    constructor(IEIP3009Token token_) {
        token = token_;
        envelopeImplementation = address(new MerchantEnvelope());
    }

    function campaignCount() external view returns (uint256) {
        return campaigns.length;
    }

    /// @param pqPublicKey The owner's ML-DSA-65 public key (ignored in classical mode).
    /// @param possessionSignature ML-DSA-65 signature over the possession message; proves the key
    ///        verifies under the chosen verifier before any money depends on it.
    function createCampaign(
        CampaignParams calldata p,
        CampaignTreasury.EnvelopeSpec[] calldata specs,
        bytes calldata pqPublicKey,
        bytes calldata possessionSignature
    ) external returns (CampaignTreasury treasury) {
        uint256 allocated;
        for (uint256 i; i < specs.length; ++i) {
            allocated += specs[i].amount;
        }
        if (allocated > p.budget) revert BudgetTooSmall();

        treasury = new CampaignTreasury(
            token, envelopeImplementation, msg.sender, p.pqKeyHash, p.verifier, p.home, p.issuer, p.end, p.grace
        );
        if (address(p.verifier) != address(0)) {
            if (keccak256(pqPublicKey) != p.pqKeyHash) revert BadPossession();
            bytes memory message =
                abi.encodePacked(treasury.possessionMessage(msg.sender, p.pqKeyHash, address(p.verifier)));
            if (!p.verifier.verify(pqPublicKey, message, possessionSignature)) revert BadPossession();
        }
        if (p.budget != 0 && !ITransferFrom(address(token)).transferFrom(msg.sender, address(treasury), p.budget)) {
            revert TransferFailed();
        }
        treasury.bootstrap(specs);
        campaigns.push(address(treasury));
        emit CampaignCreated(msg.sender, address(treasury), address(p.verifier), p.budget, p.end);
    }
}
