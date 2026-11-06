// Prints, for every arm result in this folder, the nearly-full rows per free-character step and the project record's full-storage checks.
//   node summarize-arms.mjs            (from this folder; writes summary.txt and summary.json beside it)
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = import.meta.dirname;
const files = readdirSync(dir).filter((f) => /^[uf]\d-(desktop|tablet)\.json$/.test(f)).sort();
const lines = [], out = {};
for (const f of files) {
  const j = JSON.parse(readFileSync(join(dir, f), "utf8"));
  const arm = f.replace(".json", "");
  lines.push("=== " + arm + "  commit " + j.source.commit.slice(0, 9) + "  src changes " + JSON.stringify(j.source.changes) + "  harness " + j.harness.sha256.slice(0, 10) + "  result " + j.result + "  browser errors " + j.browserErrors.length);
  const rows = j.knownGaps.map((r) => ({
    freeChars: r.freeChars, measuredFree: r.measuredFree, previousRecordUnchanged: r.previousRecordUnchanged, saysNotSaved: j.checks.find((c) => c.module === r.tag && c.name.endsWith("says-it-was-not-saved"))?.ok ?? null,
    rawTail: r.raw, retryButtonShown: r.retryButtonShown, inFlightMessage: r.inFlightMessage, retryStored: r.retryStored, appOpensAfterReload: r.afterReloadReady, editSurvivesReload: r.afterReloadHasEdit2,
    pageAfterReload: (r.afterReloadPageText || "").slice(0, 90), aborted: r.aborted ?? null,
  }));
  for (const r of rows) lines.push("  free " + String(r.freeChars).padStart(4) + " (measured " + r.measuredFree + "): unchanged " + r.previousRecordUnchanged + " | not-saved sentence " + r.saysNotSaved + " | raw tail " + r.rawTail + " | retry button " + r.retryButtonShown + " | 'already in flight' " + r.inFlightMessage + " | retry stored " + r.retryStored + " | app opens after reload " + r.appOpensAfterReload + " | edit survives reload " + r.editSurvivesReload + (r.appOpensAfterReload ? "" : " | page: " + r.pageAfterReload) + (r.aborted ? " | ABORTED " + r.aborted : ""));
  const pr = j.checks.filter((c) => c.module === "project-record").map((c) => (c.ok ? "+" : c.known ? "g" : "-") + c.name.replace("project-record-", ""));
  lines.push("  project record, storage completely full: " + pr.join(" "));
  out[arm] = { commit: j.source.commit, rows, projectRecordFullStorage: pr };
}
writeFileSync(join(dir, "summary.txt"), lines.join("\n") + "\n");
writeFileSync(join(dir, "summary.json"), JSON.stringify(out, null, 2) + "\n");
console.log(lines.join("\n"));
