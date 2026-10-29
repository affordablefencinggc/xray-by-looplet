// Re-run, unchanged, the harnesses of the rows whose register text lists a file X-14 changed (useAssistantChat.ts): X-12 (its
// 2026-10-29 and 2026-10-27 journeys) and X-11 (its 2026-10-29 journey; the cap scenario of its 2026-10-27 journey is superseded,
// see proof/growth/2026-10-29-assistant-x11/README.md). Each harness writes into its own package; what it changed is copied into
// proof/growth/2026-10-29-assistant-reprove-X-11-X-12/<package>/ and the package is put back, so no tracked evidence is overwritten.
//   node reprove.mjs
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { startApp } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), out = join(root, "proof/growth/2026-10-29-assistant-reprove-X-11-X-12");
const runs = [
  { row: "X-12", pkg: "proof/growth/2026-10-29-assistant-x12", harness: "browser/x12-rejection-recorded.mjs" },
  { row: "X-12", pkg: "proof/growth/2026-10-27-assistant-boundaries", harness: "browser/x12-human-review.mjs" },
  { row: "X-11", pkg: "proof/growth/2026-10-29-assistant-x11", harness: "browser/x11-cap-bounds-request.mjs" },
];
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout.trim();
const lines = (t) => t.split(/\r?\n/).filter(Boolean);
if (git("status", "--porcelain", "--", "src")) throw Error("source tree not clean");
const results = [];
const app = await startApp({ repoRoot: root });
try {
  for (const { row, pkg, harness } of runs) {
    const untrackedBefore = new Set(lines(git("ls-files", "--others", "--exclude-standard", "--", pkg)));
    const r = spawnSync(process.execPath, [pkg + "/" + harness, "--base=" + app.baseUrl], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1800000 });
    const modified = lines(git("diff", "--name-only", "--", pkg)), created = lines(git("ls-files", "--others", "--exclude-standard", "--", pkg)).filter((f) => !untrackedBefore.has(f));
    for (const file of [...modified, ...created]) { const to = join(out, file.slice("proof/growth/".length)); mkdirSync(dirname(to), { recursive: true }); cpSync(join(root, file), to); }
    if (modified.length) git("checkout", "--", ...modified);
    for (const file of created) rmSync(join(root, file), { force: true });
    const result = { row, harness: pkg + "/" + harness, tip: git("rev-parse", "HEAD"), exit: r.status, last: lines((r.stdout ?? "") + (r.stderr ?? "")).slice(-1).join("").slice(0, 600), copied: [...modified, ...created] };
    results.push(result);
    console.log(JSON.stringify({ row, harness, exit: r.status, last: result.last }));
  }
} finally { app.stop(); }
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "reprove.json"), JSON.stringify({ results }, null, 2) + "\n");
