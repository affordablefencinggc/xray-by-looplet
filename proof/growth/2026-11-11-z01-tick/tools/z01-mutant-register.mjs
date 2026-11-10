// Registers z01-mutant-loader.mjs for the whole process. Pass it as a FILE URL (Windows refuses a C:\ path):
//   NODE_OPTIONS=--import=<file URL of this file> Z01_TICK_MUTANT=<name> node ...
// NODE_OPTIONS carries it into every child node process too (the round trip runs the real CLI as children).
import { register } from "node:module";
register("./z01-mutant-loader.mjs", import.meta.url);
