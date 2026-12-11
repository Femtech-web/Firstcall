import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DOCS } from "../content";
import { DocsView } from "../DocsView";

export const dynamicParams = false;

export function generateStaticParams() {
  return DOCS.filter((d) => d.slug).map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const doc = DOCS.find((d) => d.slug === slug);
  return { title: doc ? `${doc.title} · Firstcall docs` : "Firstcall docs" };
}

export default async function DocsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = DOCS.find((d) => d.slug && d.slug === slug);
  if (!doc) notFound();
  return <DocsView doc={doc} />;
}
