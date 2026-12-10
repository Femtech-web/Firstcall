import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Firstcall: the first call is on us",
  description:
    "Customer acquisition for agent commerce on QDay. A sponsor pays for a new agent's first purchases from standard x402 merchants; the sponsor's rules are enforced on-chain.",
};

const REPO = process.env.NEXT_PUBLIC_REPO_URL ?? "https://github.com/Femtech-web/firstcall";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <header className="sticky top-0 z-20 border-b border-line bg-ink/85 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-amber text-[13px] font-bold text-ink">1</span>
              <span className="text-[15px] font-semibold tracking-tight">Firstcall</span>
            </Link>
            <nav className="flex items-center gap-1 text-sm text-muted">
              <Link href="/try" className="rounded-md px-3 py-1.5 hover:bg-panel hover:text-text">Try it</Link>
              <Link href="/campaign" className="rounded-md px-3 py-1.5 hover:bg-panel hover:text-text">Campaign</Link>
              <a href={REPO} className="hidden rounded-md px-3 py-1.5 hover:bg-panel hover:text-text sm:block">Source</a>
            </nav>
          </div>
        </header>
        {children}
        <footer className="mt-24 border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-xs text-faint sm:flex-row sm:justify-between sm:px-6">
            <span>Built for the QDay Aevum Builder Challenge #1. Aevum testnet (chain 44005), test tokens only, not audited.</span>
            <span>The two merchants here are demonstration services run by the Firstcall team.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
