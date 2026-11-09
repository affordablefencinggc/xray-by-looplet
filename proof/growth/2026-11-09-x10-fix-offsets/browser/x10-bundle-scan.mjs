// X-10 "Provider keys ... never reach browser code": a scan of a real production build made WITH four synthetic provider keys in the build environment (wk-b12, 2026-11-09).
// The build is `node scripts/with-app-env.mjs vite build` run with MINIMAX_API_KEY, GEMINI_API_KEY, FIRECRAWL_API_KEY and GOOGLE_API_KEY set to invented values (the values are below and in the build log;
// none resembles a real credential). The scan walks .vercel/output/static (what a browser downloads) and .vercel/output/functions (the server bundle) and looks for each value in five spellings
// (plain, URL-encoded, JSON-escaped, base64 padded and unpadded, hex), in text and as bytes. The build output is NOT committed (it is 11 MB of static assets plus the server bundle); the scan result is.
// A positive control plants a key value in a temporary copy of one client asset and checks the scan finds it, so "found nothing" cannot mean "the scan is blind".
//   node x10-bundle-scan.mjs <repo root of the build>
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const resultPath = join(import.meta.dirname, "x10-bundle-scan.json");
const KEYS = { MINIMAX_API_KEY: "SYNTH-x10d/build+minimax=61c0aa-not-real", GEMINI_API_KEY: "SYNTH-x10d/build+gemini=72d1bb-not-real", FIRECRAWL_API_KEY: "SYNTH-x10d/build+firecrawl=83e2cc-not-real", GOOGLE_API_KEY: "SYNTH-x10d/build+google=94f3dd-not-real" };
const spellings = (k) => [k, encodeURIComponent(k), JSON.stringify(k).slice(1, -1), Buffer.from(k).toString("base64"), Buffer.from(k).toString("base64").replace(/=+$/, ""), Buffer.from(k).toString("hex")];
const FORMS = Object.entries(KEYS).flatMap(([name, k]) => spellings(k).map((form) => ({ name, form })));
const NAMES = Object.keys(KEYS);

function walk(dir, out = []) { for (const n of readdirSync(dir)) { const f = join(dir, n), st = statSync(f); if (st.isDirectory()) walk(f, out); else out.push({ f, size: st.size }); } return out; }
function scan(root) {
  const files = walk(root), hits = [], nameHits = {}; let bytes = 0;
  for (const { f, size } of files) { const buf = readFileSync(f); bytes += size; const text = buf.toString("latin1");
    for (const { name, form } of FORMS) if (text.includes(form)) hits.push({ file: relative(root, f).replace(/\\/g, "/"), name, form: form.slice(0, 20) + "..." });
    for (const n of NAMES) { const c = text.split(n).length - 1; if (c) (nameHits[n] ??= []).push({ file: relative(root, f).replace(/\\/g, "/"), count: c }); } }
  return { files: files.length, bytes, hits, nameHits };
}
const evidence = { schema: "xray.x10.bundle-scan/v1", startedAt: new Date().toISOString(), node: process.version, source: { commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(), srcChanges: execFileSync("git", ["status", "--porcelain", "--", "src"], { cwd: repoRoot, encoding: "utf8" }).trim() }, checks: [], gaps: [], observed: [] };
const check = (id, pass, detail = {}) => { evidence.checks.push({ id, pass: Boolean(pass), ...detail }); console.log(`${pass ? "ok   " : "FAIL "}${id}${pass ? "" : " " + JSON.stringify(detail).slice(0, 300)}`); };
const observe = (id, value) => { evidence.observed.push({ id, value }); console.log("obs  " + id + " = " + JSON.stringify(value).slice(0, 400)); };

const staticRoot = join(repoRoot, ".vercel/output/static"), funcRoot = join(repoRoot, ".vercel/output/functions");
const client = scan(staticRoot), server = scan(funcRoot);
observe("client-files-scanned", { files: client.files, bytes: client.bytes });
observe("server-files-scanned", { files: server.files, bytes: server.bytes });
check("no-key-value-in-any-spelling-in-the-client-assets", client.hits.length === 0, { hits: client.hits });
check("no-key-value-in-any-spelling-in-the-server-bundle", server.hits.length === 0, { hits: server.hits });
observe("key-variable-names-in-the-client-assets", client.nameHits);
observe("key-variable-names-in-the-server-bundle", Object.fromEntries(Object.entries(server.nameHits).map(([n, l]) => [n, { files: l.length, occurrences: l.reduce((a, x) => a + x.count, 0) }])));
// positive control: plant a value in a temporary copy of one client asset
const tmp = mkdtempSync(join(tmpdir(), "xray-x10-scan-"));
try {
  const asset = walk(staticRoot).find((x) => /\.js$/.test(x.f) && x.size > 2000 && x.size < 400000)?.f;
  if (!asset) throw new Error("no client script found to plant a control value in");
  const copy = join(tmp, "planted.js"); cpSync(asset, copy); writeFileSync(copy, readFileSync(copy, "latin1") + "\nvar leak=\"" + KEYS.MINIMAX_API_KEY + "\";", "latin1");
  const planted = scan(tmp);
  check("control-the-scan-finds-a-key-value-planted-in-a-copy-of-a-client-asset", planted.hits.some((h) => h.name === "MINIMAX_API_KEY"), { hits: planted.hits.length });
  const base64Planted = join(tmp, "planted2.js"); writeFileSync(base64Planted, "var x='" + Buffer.from(KEYS.GEMINI_API_KEY).toString("base64") + "';");
  check("control-the-scan-finds-a-base64-spelling", scan(tmp).hits.some((h) => h.name === "GEMINI_API_KEY"), {});
} finally { rmSync(tmp, { recursive: true, force: true }); }
check("control-the-build-has-the-expected-shape", client.files > 20 && server.files > 5, { client: client.files, server: server.files });
evidence.counts = { checks: evidence.checks.length, passed: evidence.checks.filter((c) => c.pass).length };
const failed = evidence.checks.filter((c) => !c.pass).map((c) => c.id);
evidence.failedChecks = failed; evidence.result = failed.length ? "FAIL" : "PASS"; evidence.finishedAt = new Date().toISOString();
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
console.log(`X-10 bundle scan ${evidence.result} ${JSON.stringify(evidence.counts)}`);
process.exit(failed.length ? 1 : 0);
