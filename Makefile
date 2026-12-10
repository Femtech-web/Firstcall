# Firstcall: sponsored first purchases for AI agents on QDay Aevum, with the sponsor's rules enforced on-chain.
#   make build           compile the contracts (Foundry, solc 0.8.28, evm_version shanghai: Aevum has no Cancun opcodes)
#   make test            contract suites (38) and every TypeScript package (SDK, web)
#   make check-shanghai  fail if any built contract uses an opcode Aevum lacks (MCOPY, TSTORE, …)
#   make match-bytecode  the deployed contracts on Aevum are byte-identical to this source tree
#   make check-live      every public claim, read live from Aevum and the deployment (no keys, nothing to install)
#   make verify          rebuild the demo campaign's accounting from raw chain data (no keys)
#   make agent           run the counterparty-brief agent with a fresh, unfunded key against the live deployment
#   make web             the web app at http://localhost:3000 (needs apps/web/.env.local: scripts/deploy/web-env.sh)
#   make hooks           enable the pre-commit secret scan
# Operator commands (campaigns, owner actions, invites, recorded scenarios): pnpm firstcall

SHELL := /bin/bash
EVM := contracts/evm
LIVE ?= https://firstcall-two.vercel.app

.PHONY: install build test ts-test check-shanghai match-bytecode check-live verify agent web hooks clean

install:
	pnpm install

build:
	cd $(EVM) && forge build

test: ts-test
	cd $(EVM) && forge test

ts-test:
	pnpm -r typecheck && pnpm -r --if-present test

check-shanghai: build
	scripts/validation/check-shanghai.sh

match-bytecode: build
	node scripts/validation/match-bytecode.mjs

check-live:
	node scripts/check-live.mjs $(LIVE)

verify:
	pnpm verify demo

agent:
	cd packages/agent && npx tsx src/cli.ts --base $(LIVE) --invite firstcall-demo --fresh \
	  --address 0x2CFB5d20168AbaAc353DaC67Bb47A105fe191E8b --url https://www.x402.org/

web:
	pnpm --filter @firstcall/web dev

hooks:
	git config core.hooksPath .githooks

clean:
	cd $(EVM) && forge clean
