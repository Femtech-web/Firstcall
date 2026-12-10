// Resolve hooks for the round-5 harness.
// 1. `@firstcall/sdk` -> sdk-shim.mjs: the real SDK, with AEVUM_RPC / AEVUM_EXPLORER pointed at the
//    harness's fault-injecting RPC proxy and fake explorer (the only two constants facilitator.ts and
//    paid.ts take from it). Product files are imported unmodified.
// 2. Bare imports from harness files resolve as if from apps/web (viem, next, @x402/* live there).
const ROUND5 = new URL("../", import.meta.url).href;
const WEB = new URL("../../../apps/web/package.json", import.meta.url).href;
const SHIM = new URL("./sdk-shim.mjs", import.meta.url).href;
const bare = (s) => !s.startsWith(".") && !s.startsWith("/") && !s.startsWith("file:") && !s.startsWith("node:") && !s.startsWith("data:");
export async function resolve(specifier, context, next) {
  if (specifier === "@firstcall/sdk") return { url: SHIM, shortCircuit: true, format: "module" };
  if (bare(specifier) && context.parentURL?.startsWith(ROUND5)) return next(specifier, { ...context, parentURL: WEB });
  return next(specifier, context);
}
