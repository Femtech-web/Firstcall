#!/usr/bin/env bash
# Writes apps/web/.env.local from .secrets (gitignored). Usage: scripts/deploy/web-env.sh <campaign-name> [invite codes]
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
source scripts/keys/keys.sh
campaign="${1:-smoke}"
treasury=$(python3 -I -c "import json,sys; print(json.load(open(sys.argv[1]))['treasury'])" "deployments/campaigns/$campaign.json")
umask 077
cat > apps/web/.env.local <<ENV
FACILITATOR_PRIVATE_KEY=$(pk facilitator)
ISSUER_PRIVATE_KEY=$(pk issuer)
MERCHANT_EXTRACT_PRIVATE_KEY=$(pk merchant-extract)
MERCHANT_AEVUM_PRIVATE_KEY=$(pk merchant-aevum)
FIRSTCALL_TREASURY=$treasury
INVITE_CODES=${2:-firstcall-demo}
ENV
echo "wrote apps/web/.env.local for campaign $campaign ($treasury)"
