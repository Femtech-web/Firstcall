"use client";

import { createPublicClient, createWalletClient, custom, http, type Address, type EIP1193Provider, type WalletClient } from "viem";
import { AEVUM_RPC, aevum } from "@firstcall/sdk";

export const publicClient = createPublicClient({ chain: aevum, batch: { multicall: true }, transport: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) });

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

export class WalletError extends Error {}

/** Connects the browser wallet and makes sure it is on Aevum testnet (adding the network if needed). */
export async function connectWallet(): Promise<{ client: WalletClient; account: Address }> {
  const provider = typeof window !== "undefined" ? window.ethereum : undefined;
  if (!provider) throw new WalletError("No browser wallet found. Install MetaMask or Rabby, then reload.");
  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as Address[];
  if (!accounts?.length) throw new WalletError("The wallet did not share an account.");
  const chainId = (await provider.request({ method: "eth_chainId" })) as string;
  if (parseInt(chainId, 16) !== aevum.id) {
    try {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0xabe5" }] });
    } catch (e) {
      if ((e as { code?: number }).code !== 4902) throw new WalletError("Please switch your wallet to QDay Aevum testnet.");
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: "0xabe5",
            chainName: "QDay Aevum Testnet",
            nativeCurrency: { name: "tQDAY", symbol: "tQDAY", decimals: 18 },
            rpcUrls: [AEVUM_RPC],
            blockExplorerUrls: ["https://explorer-test.qday.info"],
          },
        ],
      });
    }
  }
  return { client: createWalletClient({ account: accounts[0], chain: aevum, transport: custom(provider) }), account: accounts[0] };
}

/** Turns wallet and RPC errors into one sentence a person can act on. */
export function explain(e: unknown): string {
  const err = e as { shortMessage?: string; message?: string; code?: number; details?: string };
  if (err?.code === 4001 || /user rejected|denied/i.test(err?.message ?? "")) return "You cancelled the request in your wallet.";
  const msg = err?.shortMessage ?? err?.message ?? String(e);
  const named = msg.match(/reverted with the following reason:\s*(.+)|Error: (\w+)\(\)/);
  if (/insufficient funds/i.test(msg)) return "Not enough tQDAY for gas. Get some from the QDay faucet first.";
  if (/HomeMustBeIndependent/.test(msg)) return "The home address must be different from your wallet (it receives unused funds if your wallet key is ever compromised).";
  if (/BadPQSignature|BadPQKey/.test(msg)) return "This campaign is protected by a post-quantum key: this action also needs the sponsor's ML-DSA-65 signature (see Developers → Hybrid actions).";
  if (/NotOwner/.test(msg)) return "Only the campaign owner's wallet can do this.";
  return named?.[1] ?? named?.[2] ?? msg.split("\n")[0];
}
