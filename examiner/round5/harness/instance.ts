// One "server instance": the REAL apps/web paid route and facilitator (unmodified), served over HTTP.
// Env: PORT, R5_NAME, R5_RPC (this instance's RPC proxy), R5_EXPLORER, FACILITATOR_PRIVATE_KEY,
// MERCHANT_EXTRACT_PRIVATE_KEY, R5_MAX_DURATION_MS (emulates Vercel maxDuration: answer 504 and kill
// the process, abandoning whatever the request was doing).
import http from "node:http";
import { NextRequest } from "next/server";
import { paidRoute } from "../../../apps/web/src/server/paid.ts";
import { localFacilitatorClient } from "../../../apps/web/src/server/facilitator.ts";

const name = process.env.R5_NAME ?? "inst";
const log = (...a: unknown[]) => console.log(`[${name} ${new Date().toISOString().slice(11, 23)}]`, ...a);
let serviceRuns = 0;
const extract = paidRoute("extract", async (req) => {
  serviceRuns++;
  const u = new URL(req.url);
  log("service ran for", u.search, "run", serviceRuns);
  return { q: u.searchParams.get("q"), instance: name, run: serviceRuns };
});
const MAX = Number(process.env.R5_MAX_DURATION_MS ?? 0);

http
  .createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = Buffer.concat(chunks);
    const url = new URL(req.url!, "http://merchant.test");
    if (url.pathname === "/__stats") return void res.end(JSON.stringify({ serviceRuns }));
    if (url.pathname === "/__settle") {
      const { payload, requirements } = JSON.parse(body.toString());
      const r = await localFacilitatorClient.settle(payload, requirements);
      return void res.end(JSON.stringify(r));
    }
    let timer: NodeJS.Timeout | undefined;
    if (MAX)
      timer = setTimeout(() => {
        log(`maxDuration ${MAX} ms reached: 504 and process killed`);
        res.writeHead(504);
        res.end("FUNCTION_INVOCATION_TIMEOUT");
        setTimeout(() => process.exit(3), 50);
      }, MAX);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
    const nreq = new NextRequest(url, { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : body });
    try {
      const out = await extract(nreq);
      clearTimeout(timer);
      if (res.headersSent) return;
      const h: Record<string, string> = {};
      out.headers.forEach((v, k) => (h[k] = v));
      res.writeHead(out.status, h);
      res.end(Buffer.from(await out.arrayBuffer()));
      log("answered", out.status, url.search, out.headers.get("x-firstcall-replay") ?? "", out.headers.get("server-timing") ?? "");
    } catch (e) {
      clearTimeout(timer);
      log("handler threw", e);
      if (!res.headersSent) {
        res.writeHead(500);
        res.end(String(e));
      }
    }
  })
  .listen(Number(process.env.PORT), () => log("listening", process.env.PORT, "rpc", process.env.R5_RPC));
