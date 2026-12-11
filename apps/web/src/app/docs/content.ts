import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { marked } from "marked";

export const DOCS = [
  { slug: "", title: "Overview", file: "01-overview.md" },
  { slug: "how-it-works", title: "How it works", file: "02-how-it-works.md" },
  { slug: "sponsors", title: "For sponsors", file: "03-sponsors.md" },
  { slug: "merchants", title: "For merchants", file: "04-merchants.md" },
  { slug: "agents", title: "For agents (SDK)", file: "05-agents.md" },
  { slug: "cli", title: "CLI", file: "06-cli.md" },
  { slug: "security", title: "Security model", file: "07-security.md" },
  { slug: "verification", title: "Verification", file: "08-verification.md" },
  { slug: "reference", title: "Reference", file: "09-reference.md" },
  { slug: "limits", title: "Limits and FAQ", file: "10-limits.md" },
];

export type Doc = (typeof DOCS)[number];

// Read at build time: every docs page is prerendered. The build runs from apps/web or from the repository root.
const DIR = [join(process.cwd(), "src/content/docs"), join(process.cwd(), "apps/web/src/content/docs")].find((d) => existsSync(d)) ?? "";

export function render(doc: Doc) {
  const source = readFileSync(join(DIR, doc.file), "utf8");
  return marked.parse(source, { async: false, gfm: true }) as string;
}
