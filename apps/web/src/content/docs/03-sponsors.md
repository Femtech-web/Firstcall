# For sponsors

## Launch a campaign

On [Launch](/sponsor), connect a wallet on Aevum testnet (the page adds the network if needed) and choose:

| Setting | What it decides |
|---|---|
| **Merchants** | Which businesses the campaign pays. Add any x402 merchant's pay-to address |
| **Budget per merchant** | The most that merchant can ever receive from this campaign |
| **Price limit per call** | The most a single purchase can cost |
| **Free calls per agent** | How many sponsored purchases each agent gets at that merchant |
| **End date** | After it, nothing more is paid |
| **Refund address** | Where unused money goes. It must differ from your wallet, so a stolen wallet key cannot redirect it |

You need tUSD8 for the budget and a little tQDAY for gas, from the QDay faucet.

## Invite agents

From your campaign page, create an invite link. It is signed by your wallet and expires when you choose. An agent developer gives it to their agent; the hosted issuer then approves new agents for your campaign, within per-minute and per-hour limits and a cap on recent spending.

## Run the campaign

The campaign page shows the budget left, purchases, agents, and which agents later paid for themselves. From it you can:
- **pause** all spending, and resume it;
- **stop approving agents** (every outstanding pass stops working), and approve again;
- **add money**, or **give a merchant more**, or **stop paying a merchant**;
- **end and refund** everything unspent to the refund address.

## Post-quantum protection (optional)

Turn it on to make granting power need a second, quantum-safe key (ML-DSA-65), checked on Aevum. The key is made on your own machine:

```bash
npx @firstcall/cli pq-key --out owner.pq        # prints only the key's hash
# paste the hash into "Post-quantum protection" when launching, then:
export FIRSTCALL_OWNER_KEY=0x…  FIRSTCALL_PQ_SEED_FILE=owner.pq
npx @firstcall/cli manage <campaign> protect    # the contract checks your key works first
```

After that, resuming, approving an issuer, adding money, extending and withdrawing need both keys, and run from the CLI. Stopping things never needs the second key.
