import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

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
  ["/developers", "Developers", "Docs"],
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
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
              <a href={REPO} className="hidden rounded-md px-3 py-1.5 hover:bg-panel hover:text-text md:block">Source</a>
            </nav>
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
      </body>
    </html>
  );
}
