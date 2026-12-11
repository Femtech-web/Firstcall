import Link from "next/link";
import { DOCS, render, type Doc } from "./content";

const href = (d: Doc) => (d.slug ? `/docs/${d.slug}` : "/docs");

export function DocsView({ doc }: { doc: Doc }) {
  const i = DOCS.indexOf(doc);
  const prev = DOCS[i - 1];
  const next = DOCS[i + 1];
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 pb-10 pt-8 sm:px-6 md:grid-cols-[200px_minmax(0,1fr)] md:gap-12 md:pt-12">
      <nav aria-label="Documentation" className="md:sticky md:top-20 md:self-start">
        <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-faint">Documentation</p>
        <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0">
          {DOCS.map((d) => (
            <li key={d.slug} className="shrink-0">
              <Link
                href={href(d)}
                aria-current={d === doc ? "page" : undefined}
                className={`block whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${d === doc ? "bg-panel-2 text-text" : "text-muted hover:bg-panel hover:text-text"}`}
              >
                {d.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <article className="min-w-0">
        <div className="doc" dangerouslySetInnerHTML={{ __html: render(doc) }} />
        <div className="mt-14 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
          {prev ? (
            <Link href={href(prev)} className="rounded-lg border border-line px-4 py-3 hover:bg-panel">
              <span className="block text-xs text-faint">Previous</span>
              <span className="text-sm">← {prev.title}</span>
            </Link>
          ) : <span />}
          {next && (
            <Link href={href(next)} className="rounded-lg border border-line px-4 py-3 text-right hover:bg-panel">
              <span className="block text-xs text-faint">Next</span>
              <span className="text-sm">{next.title} →</span>
            </Link>
          )}
        </div>
      </article>
    </main>
  );
}
