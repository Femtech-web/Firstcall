# CLI

```bash
npx @firstcall/cli help
```

## Anyone, no key

```bash
npx @firstcall/cli verify <tx>          # who paid, which merchant, which agent, and four checks, read from the chain
npx @firstcall/cli campaign <treasury>  # state, owner, refund address, unassigned money, each merchant's budget
```

## Campaign owners

The owner key is read from the environment, never from an argument:

```bash
export FIRSTCALL_OWNER_KEY=0x…
npx @firstcall/cli invite <treasury> --days 7 --hours 2   # an invite link signed by you
npx @firstcall/cli manage <treasury> pause                # stop all spending now
```

| Takes power away (owner key only) | Grants power (also the ML-DSA-65 key when protected) |
|---|---|
| `pause` | `unpause` |
| `revoke`: stop approving agents | `appoint <issuer>` |
| `close <merchant>` | `open <merchant> <cap> <uses> <amount>` |
| `tighten <merchant> <cap> <uses>` | `fund <merchant> <amount>`, `limits <merchant> <cap> <uses>` |
| `shorten <date>` | `extend <date>` |
| `return-home`: end and refund | `withdraw <to> <amount>`, `protect` |

Amounts are in tUSD8, for example `0.02`. `FIRSTCALL_URL` and `AEVUM_RPC` override the site and RPC.
