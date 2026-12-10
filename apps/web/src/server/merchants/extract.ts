import { lookup as dnsLookup } from "node:dns";
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import zlib from "node:zlib";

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

function privateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 0) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19))
  );
}

function v6Words(ip: string): number[] | null {
  let s = ip.toLowerCase().split("%")[0];
  const dotted = s.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number);
    s = s.slice(0, -dotted[0].length) + ((a << 8) | b).toString(16) + ":" + ((c << 8) | d).toString(16);
  }
  const [head, tail] = s.split("::");
  const h = head ? head.split(":") : [];
  const words = tail === undefined ? h : [...h, ...Array(8 - h.length - (tail ? tail.split(":").length : 0)).fill("0"), ...(tail ? tail.split(":") : [])];
  return words.length === 8 ? words.map((w) => parseInt(w, 16)) : null;
}

const v4Of = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;

/** True for loopback, private, link-local, reserved and multicast ranges, including IPv4 embedded in IPv6 (mapped, compatible, NAT64, 6to4). */
export function isPrivate(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const w = v6Words(ip);
  if (!w || w.some((x) => Number.isNaN(x))) return true;
  const zeros = (n: number) => w.slice(0, n).every((x) => x === 0);
  if (zeros(5) && (w[5] === 0xffff || w[5] === 0)) return privateV4(v4Of(w[6], w[7]));
  if (w[0] === 0x64 && w[1] === 0xff9b) return w[2] !== 0 || privateV4(v4Of(w[6], w[7]));
  if (w[0] === 0x2002) return privateV4(v4Of(w[1], w[2]));
  if (w[0] === 0x2001 && w[1] === 0) return true;
  return (w[0] & 0xfe00) === 0xfc00 || (w[0] & 0xffc0) === 0xfe80 || (w[0] & 0xffc0) === 0xfec0 || (w[0] & 0xff00) === 0xff00;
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

// Resolves and checks in the same step the connection uses, so DNS cannot answer differently between check and connect.
const pinnedLookup: LookupFunction = (hostname, options, cb) => {
  dnsLookup(hostname, { all: true, family: options.family }, (err, addrs) => {
    if (err) return cb(err, "", 4);
    if (addrs.length === 0 || addrs.some((a) => isPrivate(a.address))) return cb(Object.assign(new Error("private host"), { code: "EPRIVATE" }), "", 4);
    if (options.all) (cb as unknown as (e: null, a: typeof addrs) => void)(null, addrs);
    else cb(null, addrs[0].address, addrs[0].family);
  });
};

type Fetched = { status: number; location?: string; type: string; body: Buffer };

function get(url: URL, signal: AbortSignal): Promise<Fetched> {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).request(
      url,
      {
        lookup: pinnedLookup,
        signal,
        headers: { "user-agent": "FirstcallPageExtract/0.1 (+https://github.com/Femtech-web)", accept: "text/html,text/plain;q=0.9", "accept-encoding": "gzip, deflate, br" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const type = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location, type, body: Buffer.alloc(0) });
        }
        if (status < 200 || status >= 300) {
          res.resume();
          return reject(new ServiceError(502, `page answered ${status}`));
        }
        if (!type.includes("text/html") && !type.includes("text/plain")) {
          res.destroy();
          return reject(new ServiceError(415, `unsupported content type ${type}`));
        }
        if (Number(res.headers["content-length"] ?? 0) > MAX_BYTES) {
          res.destroy();
          return reject(new ServiceError(413, "page larger than 2 MB"));
        }
        const enc = String(res.headers["content-encoding"] ?? "");
        const stream =
          enc === "gzip" ? res.pipe(zlib.createGunzip()) : enc === "br" ? res.pipe(zlib.createBrotliDecompress()) : enc === "deflate" ? res.pipe(zlib.createInflate()) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            res.destroy();
            stream.destroy();
            reject(new ServiceError(413, "page larger than 2 MB"));
          } else chunks.push(c);
        });
        stream.on("end", () => resolve({ status, type, body: Buffer.concat(chunks) }));
        stream.on("error", () => reject(new ServiceError(502, "could not read the page")));
      },
    );
    req.on("error", (e: NodeJS.ErrnoException & { errors?: { code?: string }[] }) => {
      const blocked = e.code === "EPRIVATE" || e.errors?.some((x) => x.code === "EPRIVATE");
      reject(blocked ? new ServiceError(400, "private host") : signal.aborted ? new ServiceError(504, "the page took too long") : new ServiceError(502, "could not reach the page"));
    });
    req.end();
  });
}

export async function extractPage(raw: string | null) {
  let target = await checkTarget(raw);
  const deadline = AbortSignal.timeout(20_000);
  let res: Fetched | undefined;
  // Follow up to three redirects, checking every hop, so a redirect cannot lead into a private network.
  for (let hop = 0; hop <= 3; hop++) {
    res = await get(target, deadline);
    if (res.status < 300 || res.status >= 400) break;
    if (!res.location || hop === 3) throw new ServiceError(422, "too many redirects");
    target = await checkTarget(new URL(res.location, target).toString());
  }
  if (!res || res.status >= 300) throw new ServiceError(502, `page answered ${res?.status}`);
  const type = res.type;
  const buf = res.body;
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
