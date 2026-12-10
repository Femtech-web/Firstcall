// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IPQVerifier} from "../../src/interfaces/IPQVerifier.sol";

/// @notice Unit-test stand-in for ML-DSA-65: a "signature" is keccak256(secret ‖ message) where the
/// public key is keccak256(secret). Real ML-DSA-65 is exercised in the fork tests.
contract MockPQVerifier is IPQVerifier {
    function verify(bytes calldata publicKey, bytes calldata message, bytes calldata signature)
        external
        pure
        returns (bool)
    {
        if (signature.length != 64) return false;
        (bytes32 secret, bytes32 mac) = abi.decode(signature, (bytes32, bytes32));
        return keccak256(abi.encodePacked(secret)) == bytes32(publicKey) && mac == keccak256(abi.encodePacked(secret, message));
    }
}
