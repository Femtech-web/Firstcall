# @firstcall/cli

Check Firstcall purchases and manage your sponsored-agent campaigns on QDay Aevum testnet from a terminal, without cloning anything.

```bash
npx @firstcall/cli help
```

## Anyone, no key

```bash
npx @firstcall/cli verify <tx>          # who paid, which merchant, which agent, and four checks, read from the chain
npx @firstcall/cli campaign <treasury>  # state, owner, refund address, money not yet assigned, each merchant's budget
```

## Campaign owners

The owner key is read from the environment, never from an argument:

```bash
export FIRSTCALL_OWNER_KEY=0x…
npx @firstcall/cli invite <treasury> --days 7 --hours 2     # an invite link for agent developers, signed by you
npx @firstcall/cli manage <treasury> pause                  # stop all spending now
```

Actions that take power away need only the owner key:
- `pause`
- `revoke`: stop approving new agents; every outstanding access pass stops working.
- `close <merchant>`
- `tighten <merchant> <cap> <uses>`
- `shorten <date>`
- `return-home`: end the campaign and refund everything unspent.

Actions that grant power:
- `protect`
- `unpause`
- `appoint <issuer>`
- `open <merchant> <cap> <uses> <amount>`
- `fund <merchant> <amount>`
- `limits <merchant> <cap> <uses>`
- `extend <date>`
- `withdraw <to> <amount>`

In a post-quantum protected campaign, they also need the owner's ML-DSA-65 key. Amounts and caps are in tUSD8, for example `0.02`.

## Post-quantum protection

```bash
npx @firstcall/cli pq-key --out owner.pq      # creates the key on this machine; prints only its public key hash
# paste the hash into "Post-quantum protection" on the launch page, launch, then:
export FIRSTCALL_PQ_SEED_FILE=owner.pq
npx @firstcall/cli manage <treasury> protect  # registers the verifier; the contract checks your key works first
```

From then on, adding money, restarting or approving agents again also needs the ML-DSA-65 signature, checked on Aevum. Stopping things never does.

Environment variables:

| Variable | What it sets | Default |
|---|---|---|
| `FIRSTCALL_URL` | The Firstcall site | `https://firstcall-two.vercel.app` |
| `AEVUM_RPC` | The Aevum RPC endpoint | Aevum's public endpoint |

Testnet only. Not audited. MIT licensed.
