// Compares two evidence JSON files of the same harness after dropping what changes between runs: record ids (uuid-shaped), times, host, node, server port,
// paths, commits and image hashes and byte sizes. Prints the check count per size for both files and every remaining difference.
//   node compare-with-previous.mjs <previous.json> <current.json>
import { readFileSync } from "node:fs";
const [prevPath, curPath] = process.argv.slice(2);
const load = (p) => JSON.parse(readFileSync(p, "utf8"));
const DROP_KEYS = new Set(["startedAt", "finishedAt", "host", "node", "baseUrl", "port", "source", "commit", "headCommit", "head", "srcChanges", "profile", "profileDir", "capturedAt", "generatedAt", "elapsedMs", "durationMs"]);
const normString = (s) => s
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
  .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?/g, "<time>")
  .replace(/127\.0\.0\.1:\d+/g, "<server>")
  .replace(/[A-Za-z]:[\\/][^"\s]*/g, "<path>")
  .replace(/xray-[a-z0-9]+-profile-[A-Za-z0-9]+/g, "<profile>");
function norm(v, key = "") {
  if (Array.isArray(v)) return v.map((x) => norm(x, key));
  if (v && typeof v === "object") {
    const out = {};
    for (const k of Object.keys(v).sort()) {
      if (DROP_KEYS.has(k)) continue;
      if ((k === "sha256" || k === "bytes") && "file" in v) continue;           // a capture's hash and size
      if (k === "screenshots" && Array.isArray(v[k])) { out[k] = v[k].map((s) => (typeof s === "string" ? normString(s) : norm({ ...s, sha256: undefined, bytes: undefined, path: undefined }, k))); continue; }
      out[k] = norm(v[k], k);
    }
    return out;
  }
  if (typeof v === "string") return normString(v);
  return v;
}
const flat = (v, path = "") => { const out = {}; if (Array.isArray(v)) v.forEach((x, i) => Object.assign(out, flat(x, `${path}[${i}]`))); else if (v && typeof v === "object") for (const k of Object.keys(v)) Object.assign(out, flat(v[k], `${path}.${k}`)); else out[path] = JSON.stringify(v); return out; };
const a = load(prevPath), b = load(curPath);
const counts = (j) => (j.runs ?? j.perViewport ?? []).map((r) => `${r.name ?? r.viewport}: ${(r.checks ?? []).length} checks${r.screenshots ? ", " + r.screenshots.length + " captures" : ""}${(r.checks ?? []).some((c) => c.pass === false) ? " (FAIL)" : ""}`);
console.log("previous:", counts(a).join(" | "), "| result", a.result ?? "(none)", "| browser errors", (a.browserErrors ?? []).length);
console.log("current :", counts(b).join(" | "), "| result", b.result ?? "(none)", "| browser errors", (b.browserErrors ?? []).length);
const fa = flat(norm(a)), fb = flat(norm(b)), keys = [...new Set([...Object.keys(fa), ...Object.keys(fb)])].sort();
const diffs = keys.filter((k) => fa[k] !== fb[k]);
console.log("fields compared:", keys.length, "| differences after normalising ids, times, host, port, paths, commits and capture hashes:", diffs.length);
for (const k of diffs.slice(0, 40)) console.log("  " + k + ": previous " + String(fa[k]).slice(0, 110) + "  |  current " + String(fb[k]).slice(0, 110));
process.exitCode = diffs.length ? 1 : 0;
