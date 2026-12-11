import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { Providers, WalletButton } from "./providers";

export const metadata: Metadata = {
  title: "Firstcall: the first call is on us",
  description:
    "Customer acquisition for agent commerce on QDay. A sponsor pays for a new agent's first purchases from standard x402 merchants; the sponsor's rules are enforced on-chain.",
};

const REPO = process.env.NEXT_PUBLIC_REPO_URL ?? "https://github.com/Femtech-web/firstcall";
// [href, label, short label for phones]
const nav = [
  ["/sponsor", "Launch", "Launch"],
  ["/campaign", "Campaigns", "Campaigns"],
  ["/try", "Try as agent", "Try it"],
  ["/verify", "Verify", "Verify"],
  ["/developers", "Developers", "Build"],
  ["/docs", "Docs", "Docs"],
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <Providers>
        <a href="#main" className="sr-only rounded bg-amber px-3 py-2 text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50">Skip to content</a>
        <header className="sticky top-0 z-20 border-b border-line bg-ink/85 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5 py-0.5">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-amber text-[13px] font-bold text-ink">1</span>
              <span className="text-[15px] font-semibold tracking-tight">Firstcall</span>
            </Link>
            <nav className="-mx-2 flex items-center text-sm text-muted sm:mx-0">
              {nav.map(([href, label, short]) => (
                <Link key={href} href={href} className="whitespace-nowrap rounded-md px-2 py-1.5 hover:bg-panel hover:text-text sm:px-3">
                  <span className="sm:hidden">{short}</span>
                  <span className="hidden sm:inline">{label}</span>
                </Link>
              ))}
            </nav>
            <div className="flex items-center gap-2">
              <a href={REPO} aria-label="Source on GitHub" title="Source on GitHub" className="rounded-md p-1.5 text-muted hover:bg-panel hover:text-text">
                <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                </svg>
              </a>
              <WalletButton />
            </div>
          </div>
        </header>
        <div id="main">{children}</div>
        <footer className="mt-24 border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-xs text-faint sm:flex-row sm:justify-between sm:px-6">
            <span>Built for the QDay Aevum Builder Challenge #1. Aevum testnet (chain 44005), test tokens only, not audited.</span>
            <span>
              The two merchants here are demonstration services run by the Firstcall team. <a href={REPO} className="text-amber hover:underline">Source on GitHub</a>
            </span>
          </div>
        </footer>
        </Providers>
      </body>
    </html>
  );
}
