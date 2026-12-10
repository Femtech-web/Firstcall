.PHONY: install build test check-shanghai verify agent dev

install:
	pnpm install
	cd contracts && forge install --no-git foundry-rs/forge-std@v1.9.6 OpenZeppelin/openzeppelin-contracts@v5.1.0 2>/dev/null || true

build:
	cd contracts && forge build

test:
	cd contracts && forge test

check-shanghai: build
	scripts/ops/check-shanghai.sh

# Rebuild the demo campaign's accounting from Aevum (no keys needed).
verify:
	pnpm verify demo

# Run the counterparty-brief agent with a fresh, unfunded key against the live deployment.
agent:
	cd packages/agent && npx tsx src/cli.ts --base https://firstcall-two.vercel.app --invite firstcall-demo --fresh \
	  --address 0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b --url https://www.x402.org/

dev:
	cd apps/web && npx next dev
