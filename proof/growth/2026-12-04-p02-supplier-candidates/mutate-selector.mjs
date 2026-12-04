// Use only as a Node test preload. The replacement affects one module in this process.
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";

const changes = {
  "ignore-filter": ["if (scoped) {", "if (false) {"],
  "early-limit": ["for (const hit of hits) {", "for (const hit of hits.slice(0, request.limit)) {"],
};
const target = new URL("../../../src/studio/procurement/supplierCandidateScope.ts", import.meta.url).href;
const change = changes[process.env.P02_TEST_MUTANT];
if (!change) throw Error("Set P02_TEST_MUTANT to ignore-filter or early-limit for this test process.");

registerHooks({ load(url, context, load) {
  const result = load(url, context);
  if (url !== target) return result;
  const source = readFileSync(new URL(url), "utf8");
  if (source.split(change[0]).length !== 2) throw Error("Expected one supplier selection mutation site.");
  return { ...result, source: source.replace(change[0], change[1]) };
} });
