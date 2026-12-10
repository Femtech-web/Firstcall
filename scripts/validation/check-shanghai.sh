#!/usr/bin/env bash
# Fails if any deployed contract's runtime bytecode contains an opcode Aevum (Shanghai) lacks.
set -euo pipefail
cd "$(dirname "$0")/../../contracts/evm"
status=0
for c in CampaignFactory CampaignTreasury MerchantEnvelope MlDsa65BytecodeVerifier; do
  code=$(jq -r '.deployedBytecode.object' out/$c.sol/$c.json)
  bad=$(cast disassemble "$code" | awk '{print $2}' | grep -E '^(MCOPY|TLOAD|TSTORE|BLOBHASH|BLOBBASEFEE)$' | sort | uniq -c || true)
  if [ -n "$bad" ]; then echo "FAIL $c: $bad"; status=1; else echo "ok   $c ($(( (${#code}-2)/2 )) bytes)"; fi
done
exit $status
