#!/usr/bin/env bash
# Usage: source scripts/keys/keys.sh; addr <role>; pk <role>   (reads .secrets/wallets.jsonl, never prints keys)
W="$(git rev-parse --show-toplevel)/.secrets/wallets.jsonl"
addr() { python3 -I -c "import json,sys; [print(w['address']) for w in map(json.loads, open(sys.argv[1])) if w['role']==sys.argv[2]]" "$W" "$1"; }
pk() { python3 -I -c "import json,sys; [print(w['privateKey']) for w in map(json.loads, open(sys.argv[1])) if w['role']==sys.argv[2]]" "$W" "$1"; }
export AEVUM_RPC=https://rpc-test.qday.info
export TUSD8=0x456569838f1d43009A91ebA4263147Afd7233483
