// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IPQVerifier} from "../interfaces/IPQVerifier.sol";

/// @notice Adapts a raw ML-DSA-65 verifier contract with the EIP-8355 calldata layout
/// (publicKey ‖ signature ‖ message, empty context; returns one word, 1 iff valid) to IPQVerifier.
/// Fails closed: any revert, short return or other value means "invalid".
contract MlDsa65BytecodeVerifier is IPQVerifier {
    uint256 public constant PUBLIC_KEY_BYTES = 1952;
    uint256 public constant SIGNATURE_BYTES = 3309;

    address public immutable implementation;
    uint256 public immutable gasLimit;

    constructor(address implementation_, uint256 gasLimit_) {
        implementation = implementation_;
        gasLimit = gasLimit_;
    }

    function verify(bytes calldata publicKey, bytes calldata message, bytes calldata signature)
        external
        view
        returns (bool)
    {
        if (publicKey.length != PUBLIC_KEY_BYTES || signature.length != SIGNATURE_BYTES) return false;
        (bool ok, bytes memory out) =
            implementation.staticcall{gas: gasLimit}(abi.encodePacked(publicKey, signature, message));
        return ok && out.length == 32 && abi.decode(out, (uint256)) == 1;
    }
}
