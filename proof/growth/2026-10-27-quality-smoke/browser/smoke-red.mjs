// Q-02 red runs: break something only a data-bearing state or a dialog renders, show that the old reach of the gate (empty project and one drawing, no dialogs)
// stays GREEN, and that the new reach turns RED. Each red run edits one source file, runs the pipeline wrapper twice (it starts and stops its own dev server on
// the port it is given), and restores the file with git checkout. Real clicks in headless Chromium at both sizes (the gate itself).
//   node smoke-red.mjs <tag> --port 8125
//   tags: history-card (a drawing set that has been issued renders), command-palette (the Commands dialog renders)
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), packageDir = resolve(here, ".."), repoRoot = resolve(packageDir, "..", "..", "..");
const tag = process.argv[2], port = process.argv[process.argv.indexOf("--port") + 1] ?? "8125";
const REDS = {
  "history-card": {
    file: "src/studio/architect/ArchitectSheets.tsx",
    from: "              {issues.map((issue) => {\n                const isSelected = issue.id === selectedHistoricalIssueId;",
    to: "              {issues.map((issue) => {\n                if (issues.length) throw new Error(\"q02 injected render failure in the issue history card\");\n                const isSelected = issue.id === selectedHistoricalIssueId;",
    what: "the card for an issued drawing set throws when it renders (it only renders once a set has been issued)",
    oldReach: { states: "empty,drawing", dialogs: false },
    newReach: { states: "design", dialogs: false },
  },
  "command-palette": {
    file: "src/studio/CommandPalette.tsx",
    from: "  const [query, setQuery] = useState(\"\");\n  const [active, setActive] = useState(0);",
    to: "  if (typeof window !== \"undefined\") throw new Error(\"q02 injected render failure in the command palette\");\n  const [query, setQuery] = useState(\"\");\n  const [active, setActive] = useState(0);",
    what: "the Commands dialog throws when it opens (it only renders when someone opens it)",
    oldReach: { states: "empty,drawing", dialogs: false },
    newReach: { states: "empty", dialogs: true },
  },
};
const red = REDS[tag];
if (!red) { console.error("unknown tag; use one of " + Object.keys(REDS).join(", ")); process.exit(2); }

const target = join(repoRoot, red.file), original = readFileSync(target, "utf8");
if (!original.includes(red.from)) { console.error("anchor not found in " + red.file); process.exit(2); }
const outRoot = join(packageDir, `runs-red-${tag}`);
rmSync(outRoot, { recursive: true, force: true });
mkdirSync(outRoot, { recursive: true });
const scratch = join(outRoot, "_scratch");
const result = { schema: "xray.q02.red/v1", tag, file: red.file, what: red.what, startedAt: new Date().toISOString(), runs: [], restored: false };
try {
  writeFileSync(target, original.replace(red.from, red.to));
  for (const [name, reach] of [["old-reach", red.oldReach], ["new-reach", red.newReach]]) {
    const out = join(scratch, name);
    const args = [join(repoRoot, "scripts", "smoke-screens-run.mjs"), "--port", port, "--out", out, "--states", reach.states, ...(reach.dialogs ? [] : ["--no-dialogs"])];
    const run = spawnSync(process.execPath, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 27, timeout: 2_400_000 });
    let json = null;
    try { json = JSON.parse(readFileSync(join(out, "smoke-screens.json"), "utf8")); } catch { /* the gate wrote no result */ }
    result.runs.push({ name, states: reach.states, dialogs: reach.dialogs, exit: run.status, screens: json?.summary.screens ?? null, problems: json?.summary.problems.slice(0, 12) ?? [`no result written: ${String(run.stderr ?? "").slice(-300)}`], byState: json?.byState ?? null });
    // Keep the captures of the screens that failed, at both sizes, and the result file; the other captures stay in the scratch folder, which is removed.
    mkdirSync(join(outRoot, name), { recursive: true });
    if (json) {
      writeFileSync(join(outRoot, name, "smoke-screens.json"), JSON.stringify({ states: json.states, dialogs: json.dialogs, byState: json.byState, summary: json.summary, screens: json.screens.map(({ viewport, state, path, bodyChars, problems }) => ({ viewport, state, path, bodyChars, problems })) }, null, 2) + "\n");
      for (const screen of json.screens.filter((s) => s.problems.length).slice(0, 4)) { const dest = join(outRoot, name, screen.screenshot.replace(/\//g, "__")); copyFileSync(join(out, screen.screenshot), dest); }
    }
  }
} finally {
  execFileSync("git", ["checkout", "--", red.file], { cwd: repoRoot });
  result.restored = readFileSync(target, "utf8") === original;
  rmSync(scratch, { recursive: true, force: true });
}
result.finishedAt = new Date().toISOString();
const [oldRun, newRun] = result.runs;
result.verdict = oldRun.exit === 0 && newRun.exit === 1 ? "old reach green, new reach red, as expected" : "UNEXPECTED";
writeFileSync(join(here, `smoke-red-${tag}.json`), JSON.stringify(result, null, 2) + "\n");
console.log(`${tag}: old reach exit ${oldRun.exit} (${oldRun.screens} screens), new reach exit ${newRun.exit} (${newRun.screens} screens, ${newRun.problems.length} problems shown); file restored: ${result.restored}`);
process.exitCode = result.verdict.startsWith("old reach green") ? 0 : 1;
