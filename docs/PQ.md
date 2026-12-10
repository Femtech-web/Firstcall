# Post-quantum protection in Firstcall

## What is protected, and what is not

The long-lived, high-value authority in Firstcall is the sponsor's **campaign treasury**. Actions that grant power or move money anywhere except merchants and the fixed home need **both** the owner's ECDSA key (the transaction sender) and an **ML-DSA-65** signature (FIPS 204) over the exact action:

- unpause
- appoint an issuer
- fund or open an envelope
- raise limits or extend the end
- withdraw
- change home, verifier or owner

Removing power stays cheap (ECDSA only): pause, revoke the issuer, close an envelope, return funds home. That way a broken or unavailable verifier can never lock funds. The return path's destination is fixed and must be independent of the operational key.

**Not protected:** per-payment redemptions, vouchers and the agent's signatures are ECDSA, and tUSD8 itself checks ECDSA or ERC-1271 signatures. A per-payment ML-DSA verification would cost about 3.8M gas. Firstcall is **not** quantum-resistant end to end, and does not claim to be.

## How a hybrid action is authorized

`CampaignTreasury._authorize` checks, in order:

1. `msg.sender == owner`, which is the ECDSA half.
2. The deadline has not passed.
3. The hybrid nonce, which increments on use.
4. The ML-DSA-65 signature, checked if a verifier is set, over this 32-byte message:

```
keccak256(abi.encode(HYBRID_TYPEHASH, treasury, chainId, actionSelector, keccak256(params), nonce, deadline))
```

The signature must verify under the public key whose hash was committed at creation. So one signature cannot be replayed across actions, parameters, treasuries, chains or nonces (forge `test_hybridAuthIsSingleUseAndActionBound`).

Registering or rotating a PQ key, and switching verifiers, needs an on-chain **proof of possession**: the key signs a possession message, which is verified under the chosen verifier before anything depends on it.

## The verifier

The verifier is the eth-act [`ml-dsa-fv`](https://github.com/eth-act/ml-dsa-fv) ML-DSA-65 bytecode, tag `opt-v3-proved` (`MlDsaOpt/65/opt.hex`, Apache-2.0):

- It is proved in Lean 4 to compute FIPS 204 `ML-DSA.Verify` behind the EIP-8355 interface (calldata `pk ‖ σ ‖ M`, empty context; returns one word, 1 iff valid).
- We deployed it **unmodified** by a plain CREATE: [0x481f0779…6530](https://explorer-test.qday.info/address/0x481f077908e9f3a12b0d86272baf892194f06530). The code hash is `0x4ee1e67b…aa01`, equal to the upstream file.
- It is wrapped by [`MlDsa65BytecodeVerifier`](../contracts/evm/src/verifiers/MlDsa65BytecodeVerifier.sol) ([0xbbc2b6e9…8415](https://explorer-test.qday.info/address/0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415)). The wrapper checks lengths, caps gas at 8M (above the proved worst case of 5,199,370) and fails closed.
- The wrapper exposes `verify(pk, message, sig) → bool`, the shape of QDay's planned Phase 2 ML-DSA-65 precompile. When that ships, a hybrid-authorized `setVerifier` (with proof of possession) switches to it.

### The MCOPY question, and why it does not affect this deployment

Aevum runs Shanghai, which has no MCOPY. The opt-v3 bytecode contains MCOPY in exactly one place. Its authors document that "MCOPY occurs only on the sixth-squeeze path" of the RejNTTPoly fix-up: a sixth SHAKE128 block requested when an ExpandA instance needs more than 5 × 168 = 840 bytes (docs/opt.md, "SHAKE and ExpandA" and "Opcodes").

- In FIPS 204 verification, RejNTTPoly is called only by ExpandA(ρ), and ρ is the first 32 bytes of the **public key**.
- The other XOF uses in the verifier (μ, tr, SampleInBall, c̃) never need a sixth block in that design.
- So whether MCOPY can ever execute is a property of the key alone.

We computed it exactly for the sponsor's key (`apps/cli/src/scenarios/pq-vectors.ts`, `expandABytes`). The largest of its 30 ExpandA instances needs **771 bytes** (5 blocks), so the MCOPY path is unreachable for this key. If it were reachable, verification would revert, which fails closed, and the funds would still be safe through `returnHome`.

The PoP check at registration covers the key in use. A key that hit the path could not be registered, because its proof of possession would revert.

### Tests (`docs/results/pq/vectors.json`)

On a local EVM with Shanghai rules (`anvil --hardfork shanghai`), the bytecode was deployed by plain CREATE and its deployed code matched the file.

| Test | Result |
|---|---|
| All 57 upstream EIP-8355 vectors (NIST-derived valid cases plus malformed, boundary and empty-calldata cases) | **57/57 three-way agreement**: bytecode = expected = `@noble/post-quantum` 0.8.0, an independent FIPS 204 implementation |
| Vector keys needing a sixth SHAKE128 block | 0 |
| 20 signatures from the sponsor's key | 20/20 verify |
| 20 tampered signatures | 20/20 rejected |
| Gas per verification | about 3.80M |

**Live on Aevum** (`docs/results/live/demo-authority.json`):

| Action | Transaction | Gas | Result |
|---|---|---|---|
| Classical → hybrid upgrade with on-chain proof of possession | [0x76db…fa6d](https://explorer-test.qday.info/tx/0x76dbe3ceb70cf5e3fbb8be8fe67b73c6c21575429e43aa11058fd65343b0fa6d) | 3,864,383 | success |
| Hybrid unpause | [0xfaa2…bf74](https://explorer-test.qday.info/tx/0xfaa2ad12857800b2a4afec6d834ba44ac62f0ac8c20ef315a37715ca759abf74) | — | success |
| Hybrid appointIssuer | [0x5076…769a](https://explorer-test.qday.info/tx/0x50762c074c82fcedbd37e7e001b7b69d070a3efe40300fd9745b8ee5de3c769a) | — | success |
| Hybrid fundEnvelope | [0x2a03…69bf](https://explorer-test.qday.info/tx/0x2a03410ce2ab8b0f883c6e561167f300733ce8c8398ce5d4c4b823e16b2669bf) | — | success |
| Unpause, ECDSA only | [0x4ff7…4722](https://explorer-test.qday.info/tx/0x4ff7aa83abbd33fc626dfc965f9bf39757f78eeeb5141287b4da7929782d4722) | — | reverted |
| appointIssuer, ECDSA only | [0x0346…0a98](https://explorer-test.qday.info/tx/0x03463ca204ff95a4ed719330042232544638402aaa4a0b2a5b99c307cab00a98) | — | reverted |
| Withdraw, ECDSA only | [0x5df3…af19](https://explorer-test.qday.info/tx/0x5df33af9012ae3386bd4c390b492a31fbaf13de08ae8324556148cf22051af19) | — | reverted |

## Limits

- The verifier's formal proof covers the bytecode on an Osaka-semantics EVM. On Shanghai, our argument rests on the authors' statement of where MCOPY occurs, on FIPS 204's structure, and on our tests. It is not a new proof.
- The sponsor's ML-DSA-65 seed sits in a local file in this demo. In practice it belongs in an HSM or offline signer.
- Only the treasury is protected. See the list at the top.
