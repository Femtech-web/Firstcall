// Loaded with `node --import tsx --import ./register.mjs`: runs the repo's own TypeScript unmodified.
import { register } from "node:module";
register("./hooks.mjs", import.meta.url);
