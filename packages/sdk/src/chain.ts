import { defineChain, type Address } from "viem";

export const AEVUM_CHAIN_ID = 44005;
export const AEVUM_NETWORK = "eip155:44005" as const;
export const AEVUM_RPC = "https://rpc-test.qday.info";
export const AEVUM_EXPLORER = "https://explorer-test.qday.info";
export const TUSD8: Address = "0x456569838f1d43009A91ebA4263147Afd7233483";
export const TUSD8_DECIMALS = 6;
export const TUSD8_DOMAIN = { name: "tUSD8", version: "2" } as const;

export const aevum = defineChain({
  id: AEVUM_CHAIN_ID,
  name: "QDay Aevum Testnet",
  nativeCurrency: { name: "tQDAY", symbol: "tQDAY", decimals: 18 },
  rpcUrls: { default: { http: [AEVUM_RPC] } },
  blockExplorers: { default: { name: "Aevum Explorer", url: AEVUM_EXPLORER } },
  testnet: true,
});

export const txUrl = (hash: string) => `${AEVUM_EXPLORER}/tx/${hash}`;
export const addressUrl = (address: string) => `${AEVUM_EXPLORER}/address/${address}`;
