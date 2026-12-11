# Verification and evidence

Every claim can be checked without trusting us.

## One purchase

Paste a transaction on [Verify](/verify), or run:

```bash
npx @firstcall/cli verify <tx>
```

It reads the chain and reports who paid, which merchant was paid, which agent it was for, and whether the payment came from a Firstcall campaign envelope under its rules. Add the merchant's delivery receipt to check it names the same payment.

## Every public claim

From a clone of the repository:

```bash
node scripts/check-live.mjs
```

It checks 13 claims against Aevum and the live site: the verifier's bytecode, the contracts' opcodes, the demo campaign's limits and authority, every recorded authority transaction, and that every purchase in the ledger is a real settlement with its nonce spent.

## The ledger

Campaign pages show numbers pinned to one Aevum block. Rebuild them from raw chain data, with no keys:

```bash
pnpm verify demo --to-block <block>
```

## Independent examination

Six rounds by separate AI agents that never wrote Firstcall code: the contracts, the services under attack, a first-time user, an outside developer, the payment processor under faults, and a nontechnical reader. Every finding and its status is listed in [examiner/README.md](https://github.com/Femtech-web/firstcall/blob/main/examiner/README.md); the transactions behind each result are in [docs/EVIDENCE.md](https://github.com/Femtech-web/firstcall/blob/main/docs/EVIDENCE.md).
