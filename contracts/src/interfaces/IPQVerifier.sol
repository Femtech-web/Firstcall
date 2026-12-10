// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice ML-DSA-65 verification slot. Same inputs as QDay's planned Phase 2 precompile:
/// public key (1952 bytes), message, signature (3309 bytes).
interface IPQVerifier {
    function verify(bytes calldata publicKey, bytes calldata message, bytes calldata signature)
        external
        view
        returns (bool);
}
