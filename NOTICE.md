# Third-party notices and provenance

Everything in this repository was written for the QDay Aevum Builder Challenge #1, during the challenge window, except the components below. None of the authors' earlier projects (for example pq-verify) is reused.

## Included or deployed

| Component | Version | License | How it is used |
|---|---|---|---|
| eth-act/ml-dsa-fv, `MlDsaOpt/65/opt.hex` | tag `opt-v3-proved` | Apache-2.0 | ML-DSA-65 verifier bytecode, deployed **unmodified** on Aevum. Not vendored in this repo; fetched from <https://github.com/eth-act/ml-dsa-fv> |

## Dependencies

| Package | Version | License |
|---|---|---|
| @x402/core, @x402/evm, @x402/extensions, @x402/next | 2.33.0 | Apache-2.0 |
| viem | 2.48.11 | MIT |
| @noble/post-quantum | 0.8.0 | MIT |
| OpenZeppelin Contracts | 5.1.0 | MIT |
| forge-std | 1.9.6 | MIT or Apache-2.0 |
| Next.js | 16.4.6 | MIT |
| React, React DOM | 19.3.1 | MIT |
| Tailwind CSS | 4.3.5 | MIT |
| tsx | 4.20.6 | MIT |
| TypeScript | 5.9.3 | Apache-2.0 |

Their own dependencies carry their own licenses (`pnpm licenses list`).

## References

- The Aevum Starter Kit (MIT, PQA Labs) informed the approach: Shanghai opcode checks, 1,000-block log chunking, the tUSD8 EIP-712 domain. No code was copied from it.
- x402 issues #4254, #4548, #3006 and #2943 are cited for the problem and receipt-binding context.
