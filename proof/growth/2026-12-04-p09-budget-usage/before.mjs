import { execFileSync } from "node:child_process";
import { registerHooks, stripTypeScriptTypes } from "node:module";

const shortWindow = new URL(import.meta.url).searchParams.has("short-window");
const tree = shortWindow ? "7ac4fc66dfa037648da9b5b489db39fa7906cc27" : "6ae68c433d4eb65a391cab323fa947c93484a74d";
const paths = ["src/lib/pricingResearchBudget.server.ts"];
if (shortWindow) paths.push("src/lib/pricingResearchUsage.server.ts");
const modules = new Map(paths.map(path => [new URL("../../../" + path, import.meta.url).href,
  execFileSync("git", ["show", tree + ":" + path], { encoding: "utf8" })]));
registerHooks({ load(url, context, next) {
  return modules.has(url) ? { format: "module", source: stripTypeScriptTypes(modules.get(url)), shortCircuit: true } : next(url, context);
} });
