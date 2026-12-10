// Sanity-check the /developers merchant snippet's server setup without deploying anything.
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
const server = new x402ResourceServer(new HTTPFacilitatorClient({ url: "https://firstcall-two.vercel.app/api/facilitator" }))
  .register("eip155:44005", new ExactEvmScheme());
await server.initialize();
const reqs = await server.buildPaymentRequirements({
  scheme: "exact", network: "eip155:44005", payTo: "0x000000000000000000000000000000000000dEaD",
  price: { asset: "0x456569838f1d43009A91ebA4263147Afd7233483", amount: "10000", extra: { name: "tUSD8", version: "2" } },
});
console.log(JSON.stringify(reqs, null, 1));
