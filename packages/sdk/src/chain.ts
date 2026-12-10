import { defineChain, type Address, type Chain } from "viem";

export const AEVUM_CHAIN_ID = 44005;
export const AEVUM_NETWORK = "eip155:44005" as const;
export const AEVUM_RPC = "https://rpc-test.qday.info";
export const AEVUM_EXPLORER = "https://explorer-test.qday.info";
export const TUSD8: Address = "0x456569838f1d43009A91ebA4263147Afd7233483";
export const TUSD8_DECIMALS = 6;
export const TUSD8_DOMAIN = { name: "tUSD8", version: "2" } as const;
/** The ML-DSA-65 verifier adapter a campaign registers to require post-quantum signatures for power-granting actions. */
export const PQ_VERIFIER: Address = "0xbbc2b6e9cd9f9e557a6d9bcb4ac6aaf70d8b8415";

// Typed as Chain so declaration files do not inline viem internals that change between viem versions.
export const aevum: Chain = defineChain({
  id: AEVUM_CHAIN_ID,
  name: "QDay Aevum Testnet",
  nativeCurrency: { name: "tQDAY", symbol: "tQDAY", decimals: 18 },
  rpcUrls: { default: { http: [AEVUM_RPC] } },
  blockExplorers: { default: { name: "Aevum Explorer", url: AEVUM_EXPLORER } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
  testnet: true,
});

export const txUrl = (hash: string) => `${AEVUM_EXPLORER}/tx/${hash}`;
export const addressUrl = (address: string) => `${AEVUM_EXPLORER}/address/${address}`;
