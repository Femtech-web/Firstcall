"use client";

import { createPublicClient, http, type Address, type WalletClient } from "viem";
import { getAccount, getWalletClient, switchChain, watchAccount } from "wagmi/actions";
import { AEVUM_RPC, aevum } from "@firstcall/sdk";
import { wagmiConfig } from "./wagmi";

export const publicClient = createPublicClient({ chain: aevum, batch: { multicall: true }, transport: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) });

export class WalletError extends Error {}

let openConnectModal: (() => void) | undefined;
let onModalClosed: (() => void) | undefined;
export const setConnectModal = (open: (() => void) | undefined) => {
  openConnectModal = open;
};
export const connectModalClosed = () => onModalClosed?.();

/** Asks for a wallet through RainbowKit's dialog (if none is connected), then makes sure it is on Aevum testnet. */
export async function connectWallet(): Promise<{ client: WalletClient; account: Address }> {
  if (!getAccount(wagmiConfig).isConnected) {
    if (!openConnectModal) throw new WalletError("The wallet dialog is still loading. Try again in a moment.");
    await new Promise<void>((resolve, reject) => {
      const stop = watchAccount(wagmiConfig, {
        onChange(a) {
          if (a.isConnected) finish(true);
        },
      });
      const finish = (connected: boolean) => {
        stop();
        onModalClosed = undefined;
        if (connected) resolve();
        else reject(new WalletError("No wallet was connected."));
      };
      // The dialog closes right after a successful connection too, so check the account a moment later.
      onModalClosed = () => setTimeout(() => finish(getAccount(wagmiConfig).isConnected), 400);
      openConnectModal!();
    });
  }
  if (getAccount(wagmiConfig).chainId !== aevum.id) {
    try {
      await switchChain(wagmiConfig, { chainId: aevum.id });
    } catch (e) {
      if (/user rejected|denied/i.test((e as Error)?.message ?? "")) throw e;
      throw new WalletError("Please switch your wallet to QDay Aevum testnet.");
    }
  }
  const client = await getWalletClient(wagmiConfig, { chainId: aevum.id });
  return { client, account: client.account.address };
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
