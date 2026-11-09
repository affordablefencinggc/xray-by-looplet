// X-10 "Provider keys are read only in server modules and never reach browser code": a static census of where the four provider key variables are named and what imports the server modules (wk-b12, 2026-11-09).
// Node only. It walks src/, scripts/, src-tauri/src and the two vite configs and checks:
//   1  every src file that names a provider key variable is a *.server.ts module, a test, or src/lib/secretBoundary.ts (the module that lists the names);
//   2  no source names a browser-exposed variable (VITE_ prefix) for a key, secret, token or password;
//   3  neither vite config defines or exposes a key variable (no `define`, no `envPrefix` that matches one);
//   4  the files that import a *.server module are themselves server modules, tests, routes or API handlers: recorded as a list (a client component importing one would put key-reading code in the bundle);
//   5  observation: the desktop (Tauri) Rust sources and the launcher script that name the variables (not run here).
//   node x10-key-reads-census.mjs [--expect-red=<break>]
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
const redArg = (args.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = redArg !== "";
const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const resultPath = join(import.meta.dirname, `x10-key-reads-census${red ? "-red-" + redArg : ""}.json`);
const NAMES = ["GEMINI_API_KEY", "GOOGLE_API_KEY", "MINIMAX_API_KEY", "FIRECRAWL_API_KEY"];

// ---- PREDICTIONS (committed before any red run)
const BREAKS = {
  "client-reads-key": { file: "src/studio/sourceIdentityLabel.ts", from: "    VITE_XRAY_SOURCE_COMMIT: import.meta.env.VITE_XRAY_SOURCE_COMMIT,",
    to: "    VITE_XRAY_SOURCE_COMMIT: import.meta.env.VITE_XRAY_SOURCE_COMMIT, probe: import.meta.env.MINIMAX_API_KEY,",
    why: "a browser-side module names a provider key variable (an import.meta.env read; Vite would leave it undefined in the bundle, but the census is about what the source names)",
    red: ["only-server-modules-tests-and-the-boundary-name-a-provider-key"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "target" || name === "dist") continue;
    const full = join(dir, name), st = statSync(full);
    if (st.isDirectory()) walk(full, out); else if (/\.(ts|tsx|mjs|js|rs|ps1|json)$/.test(name)) out.push(full);
  }
  return out;
}
const rel = (f) => relative(repoRoot, f).replace(/\\/g, "/");
const src = walk(join(repoRoot, "src")), others = [...walk(join(repoRoot, "scripts")), ...walk(join(repoRoot, "src-tauri", "src"))];
const read = (f) => readFileSync(f, "utf8");
const isTest = (p) => /\.test\.(ts|tsx|mjs)$/.test(p);
const isServer = (p) => /\.server\.ts$/.test(p);

const evidence = { schema: "xray.x10.key-reads-census/v1", mode: red ? "red:" + redArg : "green", startedAt: new Date().toISOString(), node: process.version, break: redArg || null, breakWhy: brk?.why ?? null, predictedRed: brk?.red ?? [],
  source: { commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim() }, checks: [], gaps: [], observed: [] };
const check = (id, pass, detail = {}) => { evidence.checks.push({ id, pass: Boolean(pass), ...detail }); console.log(`${pass ? "ok   " : "FAIL "}${id}${pass ? "" : " " + JSON.stringify(detail).slice(0, 300)}`); };
const observe = (id, value) => { evidence.observed.push({ id, value }); console.log("obs  " + id + " = " + JSON.stringify(value).slice(0, 300)); };

const namingFiles = src.filter((f) => NAMES.some((n) => read(f).includes(n))).map(rel);
const offenders = namingFiles.filter((p) => !isServer(p) && !isTest(p) && p !== "src/lib/secretBoundary.ts");
check("only-server-modules-tests-and-the-boundary-name-a-provider-key", offenders.length === 0, { offenders });
observe("src-files-naming-a-provider-key", { total: namingFiles.length, server: namingFiles.filter(isServer).length, tests: namingFiles.filter(isTest).length, boundary: namingFiles.filter((p) => p === "src/lib/secretBoundary.ts").length });
const viteKey = src.concat(others).filter((f) => /VITE_[A-Z0-9_]*(KEY|SECRET|TOKEN|PASSWORD)/.test(read(f))).map(rel);
check("no-source-names-a-browser-exposed-key-secret-token-or-password", viteKey.filter((p) => !isTest(p)).length === 0, { files: viteKey });
for (const cfg of ["vite.config.ts", "vite.config.spa.ts"]) { const text = read(join(repoRoot, cfg)); check("vite-config-does-not-define-or-expose-a-key-" + cfg, !/define\s*:/.test(text) && !/envPrefix/.test(text) && !NAMES.some((n) => text.includes(n)), { define: /define\s*:/.test(text), envPrefix: /envPrefix/.test(text) }); }
const importers = src.filter((f) => !isServer(rel(f)) && !isTest(rel(f)) && /from\s+["'][^"']*\.server(\.ts)?["']|import\(["'][^"']*\.server(\.ts)?["']\)/.test(read(f))).map(rel);
observe("non-server-non-test-files-importing-a-server-module", importers);
// src/routes/*: the API handlers. src/lib/auth/middleware.ts and server.ts are dual client/server files (TanStack Start) that import `*.server` modules only inside a `.server(...)` callback; their own comment
// says so. That is a statement in a comment, not a measurement: whether the client bundle really excludes them is what the bundle scan (x10-bundle-scan.mjs) measures.
const dual = importers.filter((p) => !p.startsWith("src/routes/"));
check("every-importer-of-a-server-module-is-a-route-or-one-of-the-two-auth-files", dual.every((p) => p === "src/lib/auth/middleware.ts" || p === "src/lib/auth/server.ts"), { dual });
observe("importers-that-are-not-routes", dual);
observe("desktop-and-launcher-files-naming-a-provider-key", others.filter((f) => NAMES.some((n) => read(f).includes(n))).map(rel));

evidence.counts = { checks: evidence.checks.length, passed: evidence.checks.filter((c) => c.pass).length, gaps: evidence.gaps.length };
const failed = evidence.checks.filter((c) => !c.pass).map((c) => c.id).sort();
evidence.failedChecks = failed;
const ok = !brk ? failed.length === 0 : JSON.stringify(failed) === JSON.stringify([...brk.red].sort());
evidence.finishedAt = new Date().toISOString();
if (original) {
  writeFileSync(original.path, original.bytes);
  const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
  evidence.restored = { [brk.file]: restored };
  evidence.result = ok && restored ? "RED AS EXPECTED" : "UNEXPECTED";
  if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
} else evidence.result = ok ? "PASS" : "FAIL";
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
console.log(`X-10 key-reads census ${red ? "(red " + redArg + ") " : ""}${evidence.result} ${JSON.stringify(evidence.counts)}` + (ok ? "" : " failed " + JSON.stringify(failed)));
process.exit(evidence.result === "PASS" || evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1);
