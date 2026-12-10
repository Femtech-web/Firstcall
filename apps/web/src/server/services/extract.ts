import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'", mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTITIES[e.toLowerCase()] ?? m),
  );
const inline = (s: string) =>
  decode(
    s
      .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, text) => `[${text.replace(/<[^>]+>/g, "").trim()}](${href})`)
      .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
      .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, "_$2_")
      .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+/g, " ")
    .trim();

/** Small HTML → Markdown conversion: headings, paragraphs, lists, quotes, code blocks, links, emphasis. */
function toMarkdown(html: string): string {
  const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  const main = body.match(/<(main|article)\b[^>]*>([\s\S]*?)<\/\1>/i)?.[2] ?? body;
  const blocks: string[] = [];
  const re = /<(h[1-6]|p|li|blockquote|pre|td|th)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  for (const m of main.matchAll(re)) {
    const tag = m[1].toLowerCase();
    const text = tag === "pre" ? decode(m[2].replace(/<[^>]+>/g, "")) : inline(m[2]);
    if (!text) continue;
    if (tag[0] === "h") blocks.push(`${"#".repeat(Number(tag[1]))} ${text}`);
    else if (tag === "li") blocks.push(`- ${text}`);
    else if (tag === "blockquote") blocks.push(`> ${text}`);
    else if (tag === "pre") blocks.push("```\n" + text.trim() + "\n```");
    else blocks.push(text);
  }
  if (blocks.length === 0) return inline(main);
  return blocks.join("\n\n").replace(/\n{3,}/g, "\n\n");
}

const MAX_BYTES = 2_000_000;
const MAX_MARKDOWN = 20_000;

export class ServiceError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function isPrivate(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    return v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v === "::" || v.startsWith("::ffff:127.");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Rejects anything but public http(s) hosts, so the service can't be pointed at internal networks. */
export async function checkTarget(raw: string | null): Promise<URL> {
  if (!raw || raw.length > 2048) throw new ServiceError(400, "pass ?url=https://… (max 2048 characters)");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ServiceError(400, "not a valid URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new ServiceError(400, "only http and https URLs");
  if (url.username || url.password) throw new ServiceError(400, "URLs with credentials are not allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new ServiceError(400, "private host");
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((r) => r.address);
  if (addresses.length === 0) throw new ServiceError(400, "host does not resolve");
  if (addresses.some(isPrivate)) throw new ServiceError(400, "private host");
  return url;
}

const pick = (html: string, re: RegExp) => html.match(re)?.[1]?.replace(/\s+/g, " ").trim();

export async function extractPage(raw: string | null) {
  let target = await checkTarget(raw);
  const deadline = AbortSignal.timeout(20_000);
  let res: Response | undefined;
  // Follow up to three redirects, checking every hop, so a redirect cannot lead into a private network.
  for (let hop = 0; hop <= 3; hop++) {
    res = await fetch(target, {
      redirect: "manual",
      signal: deadline,
      headers: { "user-agent": "FirstcallPageExtract/0.1 (+https://github.com/Femtech-web)", accept: "text/html,text/plain;q=0.9" },
    }).catch(() => {
      throw new ServiceError(502, "could not reach the page");
    });
    if (res.status < 300 || res.status >= 400) break;
    const next = res.headers.get("location");
    if (!next || hop === 3) throw new ServiceError(422, "too many redirects");
    target = await checkTarget(new URL(next, target).toString());
  }
  if (!res || !res.ok) throw new ServiceError(502, `page answered ${res?.status}`);
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("text/html") && !type.includes("text/plain")) throw new ServiceError(415, `unsupported content type ${type}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.byteLength > MAX_BYTES) throw new ServiceError(413, "page larger than 2 MB");
  const html = new TextDecoder().decode(buf);

  const title = pick(html, /<title[^>]*>([\s\S]*?)<\/title>/i) ?? null;
  const description =
    pick(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ??
    pick(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i) ??
    null;
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "");
  const markdown = type.includes("text/plain") ? html : toMarkdown(cleaned);
  const outline = markdown
    .split("\n")
    .filter((l) => /^#{1,3}\s/.test(l))
    .map((l) => l.trim())
    .slice(0, 25);
  const words = markdown.replace(/[#*_>`\[\]()-]/g, " ").split(/\s+/).filter(Boolean).length;

  return {
    url: target.toString(),
    title,
    description,
    wordCount: words,
    outline,
    markdown: markdown.length > MAX_MARKDOWN ? markdown.slice(0, MAX_MARKDOWN) + "\n\n…(truncated)" : markdown,
    fetchedAt: new Date().toISOString(),
  };
}
