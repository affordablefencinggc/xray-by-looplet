// Summarises a folder of blob-diagnostic runs (each <folder>/<run>/browser-results.json) into <folder>/summary.json: per run, T-09's result, the failed blob:
// requests, the console errors, the blob: URLs created and revoked, and the images removed from the page before they had finished loading; for every failed URL,
// its timeline (milliseconds after the URL was created). Usage: node summarise.mjs <folder> "<what was run>"
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const [folder, what = ""] = process.argv.slice(2);
const runs = readdirSync(folder, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(folder, d.name, "browser-results.json"))).map((d) => d.name).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
const rows = runs.map((name) => {
  const j = JSON.parse(readFileSync(join(folder, name, "browser-results.json"), "utf8"));
  const log = j.blobLog ?? [], ops = (op) => log.filter((e) => e.op === op);
  const failed = new Set((j.failedBlobs ?? []).map((f) => f.url));
  const timelines = [...failed].map((url) => {
    const entries = log.filter((e) => e.url === url), t0 = entries.find((e) => e.op === "create")?.t ?? entries[0]?.t ?? 0;
    // One line per event; the observer reports an image's src once per mutation record, so repeats are dropped.
    const seen = new Set();
    return entries.filter((e) => { const k = `${e.op}:${Math.round(e.t)}`; if (seen.has(k)) return false; seen.add(k); return true; })
      .map((e) => ({ op: e.op, ms: Math.round(e.t - t0), ...(e.connected !== undefined ? { inPage: e.connected } : {}), ...(e.complete !== undefined ? { finished: e.complete } : {}), ...(e.imgsUsing !== undefined ? { imagesInPageShowingIt: e.imgsUsing } : {}), ...(e.op === "create" || e.op === "revoke" ? { by: (e.stack ?? "").split(" | ").find((s) => /DocumentPreview/.test(s)) ?? (e.stack ?? "").split(" | ")[1] ?? "" } : {}) }));
  });
  return { run: name, result: j.result, assertions: (j.assertions ?? []).length, failedBlobRequests: failed.size, consoleErrors: (j.consoleErrors ?? []).length,
    blobUrlsCreated: ops("create").length, blobUrlsRevoked: ops("revoke").length, imagesRemovedStillLoading: ops("img-removed").filter((e) => !e.complete).length, timelines };
});
const total = (key) => rows.reduce((sum, row) => sum + row[key], 0);
const summary = { what, runs: rows.length, pass: rows.filter((r) => r.result === "PASS").length, runsWithAFailedBlobRequest: rows.filter((r) => r.failedBlobRequests > 0).length,
  failedBlobRequests: total("failedBlobRequests"), runsWithAnImageRemovedStillLoading: rows.filter((r) => r.imagesRemovedStillLoading > 0).length, rows };
writeFileSync(join(folder, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify({ ...summary, rows: undefined }));
