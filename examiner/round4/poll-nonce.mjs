import { createPublicClient, http, parseAbi } from "viem";
const [envelope, nonce, secs = "180"] = process.argv.slice(2);
const c = createPublicClient({ transport: http("https://rpc-test.qday.info", { timeout: 60000 }) });
const abi = parseAbi(["function authorizationState(address,bytes32) view returns (bool)"]);
const end = Date.now() + Number(secs) * 1000;
while (Date.now() < end) {
  const s = Date.now();
  try {
    const used = await c.readContract({ address: "0x456569838f1d43009A91ebA4263147Afd7233483", abi, functionName: "authorizationState", args: [envelope, nonce] });
    const b = await c.getBlockNumber();
    console.log(new Date().toISOString().slice(11, 19), "used", used, "block", b, "rpc", Date.now() - s, "ms");
    if (used) break;
  } catch (e) { console.log(new Date().toISOString().slice(11, 19), "rpc error", e.shortMessage ?? e.message); }
  await new Promise((r) => setTimeout(r, 20000));
}
