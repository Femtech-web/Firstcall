# Round 5 retest

Round 5's harness ([../round5/harness/](../round5/harness/)), unmodified, run by the builders (not the examiner) against the fixed payment processor on 11 December, on an anvil fork of Aevum at block 5367100. The harness was copied here byte-for-byte so its output would not overwrite the examiner's results; the copy was identical (`diff -r`) and is not kept.

```bash
cp -R examiner/round5/harness examiner/round5-retest/harness
cd apps/web && node --import tsx --import ../../examiner/round5-retest/harness/register.mjs ../../examiner/round5-retest/harness/scenarios.ts S0 S1 S2 S3 S4 S5 S6 S7 S7b S8 S10
```

| Scenario | Round 5 (before) | Retest (after) |
|---|---|---|
| S2: two servers, one replaces the other's pending settlement | Both 200; one payment never mined (delivered, never paid) | First 200 and mined; second refused (402) before broadcast; its re-send settles later |
| S8: ghost "pending" nonce in the explorer | Nonce gap; settlement stuck until filled | No gap; refused before signing |
| S1: nonce lookup stalls | Explorer guess; settled on the third try | Refused before signing on every try; nothing charged |
| S0, S3, S4, S5: normal, same-price race, stale cache, 4 at once | All settle | All settle, same results |
| S6, S7, S7b: lost result after broadcast | Sponsored redelivered; own-funds paid, not delivered | Unchanged (F2, open) |
| S9: a stuck settlement outlives the agent's clock; double charge | Agent charged twice for one request | The setup cannot create the stuck settlement: the instance refuses before signing (402) instead of opening a nonce gap, so the harness waits for a kill that never comes (stopped by hand; log `results/run-s9.log`). The double charge needs that stuck settlement. The SDK's own fix (F4) is covered by a unit test |
| S10: `eth_gasPrice` stalls, four payments at once | 8.5, 16.5, 24.5 and 32.6 s | All four settle in under 1 s each (`results/run-s10.log`) |

Per-scenario JSON is in `results/`.
