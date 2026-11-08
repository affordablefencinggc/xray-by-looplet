// Registers mutant-loader.mjs for the whole process: node --experimental-strip-types --no-warnings --import ./mutant-register.mjs invariants.ts
import { register } from "node:module";
register("./mutant-loader.mjs", import.meta.url);
