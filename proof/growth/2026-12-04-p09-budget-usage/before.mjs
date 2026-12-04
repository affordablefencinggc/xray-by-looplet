import { execFileSync } from "node:child_process";
import { registerHooks, stripTypeScriptTypes } from "node:module";

const path = "src/lib/pricingResearchBudget.server.ts";
const host = new URL("../../../" + path, import.meta.url).href;
const before = execFileSync("git", ["show", "6ae68c433d4eb65a391cab323fa947c93484a74d:" + path], { encoding: "utf8" });
registerHooks({ load(url, context, next) {
  return url === host ? { format: "module", source: stripTypeScriptTypes(before), shortCircuit: true } : next(url, context);
} });
