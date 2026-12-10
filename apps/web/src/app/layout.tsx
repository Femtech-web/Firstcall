import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Firstcall",
  description: "Customer acquisition for agent commerce on QDay: sponsors pay for a new agent's first purchases, with the rules enforced on-chain.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
