// The operator CLI: `pnpm firstcall <command> [args…]`. Each command is one file under commands/ or scenarios/.
import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const list = (dir: string) => readdirSync(resolve(here, dir)).filter((f) => f.endsWith(".ts")).map((f) => f.slice(0, -3));
const groups = { commands: list("commands"), scenarios: list("scenarios") };
const name = process.argv[2];
const group = (Object.keys(groups) as (keyof typeof groups)[]).find((g) => groups[g].includes(name ?? ""));

if (!name || !group) {
  console.log("usage: pnpm firstcall <command> [args…]\n");
  console.log("campaign operations:\n  " + groups.commands.join("\n  "));
  console.log("\nrecorded live scenarios (evidence in docs/results/live):\n  " + groups.scenarios.join("\n  "));
  process.exit(name ? 1 : 0);
}
process.argv.splice(2, 1);
await import(`./${group}/${name}.ts`);
