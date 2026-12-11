"use client";

import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import { injectedWallet, metaMaskWallet, rabbyWallet, walletConnectWallet } from "@rainbow-me/rainbowkit/wallets";
import { createConfig, http } from "wagmi";
import { AEVUM_RPC, aevum } from "@firstcall/sdk";

// WalletConnect (phone wallets by QR) needs a project id; without one, only browser wallets are offered.
const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";

const connectors = connectorsForWallets(
  [{ groupName: "Wallets", wallets: projectId ? [metaMaskWallet, rabbyWallet, injectedWallet, walletConnectWallet] : [injectedWallet, rabbyWallet] }],
  { appName: "Firstcall", projectId: projectId || "unset" },
);

export const wagmiConfig = createConfig({
  chains: [aevum],
  connectors,
  transports: { [aevum.id]: http(AEVUM_RPC, { retryCount: 1, timeout: 30_000 }) },
  ssr: true,
});
