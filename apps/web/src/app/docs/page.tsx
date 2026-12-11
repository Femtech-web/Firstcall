import type { Metadata } from "next";
import { DOCS } from "./content";
import { DocsView } from "./DocsView";

export const metadata: Metadata = { title: "Docs · Firstcall" };

export default function DocsHome() {
  return <DocsView doc={DOCS[0]} />;
}
