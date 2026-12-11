"use client";

import "@rainbow-me/rainbowkit/styles.css";
import { ConnectButton, RainbowKitProvider, darkTheme, useConnectModal } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/wagmi";
import { connectModalClosed, setConnectModal } from "@/lib/wallet";

/** Lets connectWallet() open RainbowKit's dialog from any button and hear when it closes. */
function ConnectModalBridge() {
  const { openConnectModal, connectModalOpen } = useConnectModal();
  const wasOpen = useRef(false);
  useEffect(() => setConnectModal(openConnectModal), [openConnectModal]);
  useEffect(() => {
    if (wasOpen.current && !connectModalOpen) connectModalClosed();
    wasOpen.current = connectModalOpen;
  }, [connectModalOpen]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={darkTheme({ accentColor: "#f6b24e", accentColorForeground: "#0a0b0f", borderRadius: "medium" })} modalSize="compact">
          <ConnectModalBridge />
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

export function WalletButton() {
  return <ConnectButton showBalance={false} chainStatus="icon" accountStatus={{ smallScreen: "avatar", largeScreen: "address" }} label="Connect" />;
}
