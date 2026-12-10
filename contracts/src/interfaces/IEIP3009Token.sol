// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice The parts of tUSD8 (Circle FiatToken v2.2 style) that Firstcall reads.
interface IEIP3009Token {
    function DOMAIN_SEPARATOR() external view returns (bytes32);
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 value) external returns (bool);
    function authorizationState(address authorizer, bytes32 nonce) external view returns (bool);
}
