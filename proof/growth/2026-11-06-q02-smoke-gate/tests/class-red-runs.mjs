// Q-02 expected-red runs, one per failure class the acceptance sentence names ("no uncaught runtime failures"): each is a one-line injection into the Visualise > Renders
// screen (or the assistant status route), the standing gate run against it at both sizes, the problems it reports compared with the ones predicted BEFORE the run, and the
// file restored byte for byte (blob hash equal, git status -- src clean).
//   node class-red-runs.mjs <base url> [<id> ...]
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const base = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const ids = process.argv.filter((a) => !a.startsWith("http") && !a.endsWith(".mjs") && a !== process.execPath);
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
const VPS = ["1280x800", "834x1112"];
const ANCHOR = "const renderMatches = renderScope !== null && latestRenderMatchesScope(latestRender, renderScope);";
const RENDER = "src/studio/RenderStudio.tsx";
const inject = (line) => ({ file: RENDER, from: ANCHOR, to: ANCHOR + "\n  " + line });
const SCREEN = "Visualise > Renders";

// match: the problem text each listed screen must contain (a regular expression source); screens: the ONLY screens allowed to have a problem.
const BREAKS = [
  { id: "uncaught-page-error", ...inject('useEffect(() => { const t = setTimeout(() => { throw new Error("q02 injected uncaught error"); }, 300); return () => clearTimeout(t); }, []);'),
    args: [], why: "a timer on the Renders screen throws after it has mounted", predict: { screens: [SCREEN], match: { [SCREEN]: /uncaught page error: q02 injected uncaught error/ } } },
  { id: "console-error", ...inject('useEffect(() => { console.error("q02 injected console error"); }, []);'),
    args: [], why: "the Renders screen writes a console error", predict: { screens: [SCREEN], match: { [SCREEN]: /console error: q02 injected console error/ } } },
  { id: "render-error", ...inject('if (s.pane === "render") throw new Error("q02 injected render failure");'),
    args: [], why: "the Renders screen throws while rendering", predict: { screens: null, match: { [SCREEN]: /q02 injected render failure|application error|something went wrong/i }, mustFail: true } },
  { id: "horizontal-overflow", ...inject('useEffect(() => { document.body.style.minWidth = "3000px"; return () => { document.body.style.minWidth = ""; }; }, []);'),
    args: [], why: "the Renders screen makes the page 3000 px wide", predict: { screens: [SCREEN], match: { [SCREEN]: /horizontal overflow of \d+px/ } } },
  { id: "http-500", file: "src/routes/api.minimax-ai.ts", from: "GET: async () => {", to: 'GET: async () => { throw new Error("q02 injected server failure");',
    args: ["--dialogs"], why: "the assistant status route answers 500", predict: { screens: null, match: { "dialog > Live assistant": /response 500 \/api\/minimax-ai/ }, mustFail: true } },
];

const gate = (vp, out, args) => new Promise((done) => {
  const child = spawn(process.execPath, [join(root, "scripts/smoke-all-screens.mjs"), "--url", base, "--out", out, "--states", "empty", "--viewports", vp, ...args], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  let text = ""; child.stdout.on("data", (d) => (text += d)); child.stderr.on("data", (d) => (text += d));
  child.on("close", (code) => done({ code, text }));
});

const results = [];
for (const b of BREAKS.filter((x) => !ids.length || ids.includes(x.id))) {
  const path = join(root, b.file), original = readFileSync(path), text = original.toString("utf8"), h0 = git("hash-object", path);
  const count = text.split(b.from).length - 1;
  if (count !== 1) { console.log(`NOT APPLIED ${b.id}: the anchor occurs ${count} times in ${b.file}`); results.push({ id: b.id, applied: false }); continue; }
  const record = { id: b.id, file: b.file, why: b.why, blobBefore: h0, predicted: { screens: b.predict.screens, match: Object.fromEntries(Object.entries(b.predict.match).map(([k, v]) => [k, String(v)])) }, viewports: {} };
  try {
    writeFileSync(path, text.replace(b.from, b.to));
    record.blobBroken = git("hash-object", path);
    await new Promise((r) => setTimeout(r, 3000));
    const runs = await Promise.all(VPS.map(async (vp) => { const out = mkdtempSync(join(tmpdir(), "xray-q02-red-")); const r = await gate(vp, out, b.args); return { vp, ...r, out }; }));
    for (const r of runs) {
      const file = join(r.out, "smoke-screens.json");
      const j = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
      const bad = j ? j.screens.filter((s) => s.problems.length) : [];
      const byScreen = Object.fromEntries(bad.map((s) => [s.path, s.problems]));
      const missing = Object.entries(b.predict.match).filter(([screen, re]) => !(byScreen[screen] ?? []).some((p) => re.test(p))).map(([screen]) => screen);
      const unexpected = b.predict.screens ? Object.keys(byScreen).filter((screen) => !b.predict.screens.includes(screen)) : [];
      record.viewports[r.vp] = { exitCode: r.code, screensVisited: j?.summary.screens ?? 0, screensWithProblems: Object.keys(byScreen), problems: byScreen, missing, unexpected, exact: r.code === 1 && !missing.length && !unexpected.length };
    }
  } finally {
    writeFileSync(path, original);
    record.blobAfter = git("hash-object", path);
    record.restoredByteForByte = record.blobAfter === h0 && Buffer.compare(readFileSync(path), original) === 0;
    record.gitStatusSrc = git("status", "--porcelain", "--", "src");
  }
  record.exact = record.restoredByteForByte && record.gitStatusSrc === "" && VPS.every((vp) => record.viewports[vp].exact);
  results.push(record);
  writeFileSync(join(import.meta.dirname, `class-red-${b.id}.json`), JSON.stringify(record, null, 2) + "\n");
  console.log(`${record.exact ? "EXACT" : "MISMATCH"}  ${b.id}  restored ${record.restoredByteForByte}, src clean ${record.gitStatusSrc === ""}`);
  for (const vp of VPS) { const v = record.viewports[vp]; console.log(`   ${vp}: gate exit ${v.exitCode}, ${v.screensVisited} screens, problems on: ${v.screensWithProblems.join(" | ") || "none"}${v.missing.length ? "; NOT RED (predicted): " + v.missing.join(", ") : ""}${v.unexpected.length ? "; UNPREDICTED: " + v.unexpected.join(", ") : ""}`); }
}
console.log(results.every((r) => r.exact) ? "EVERY CLASS WAS CAUGHT AS PREDICTED AND THE SOURCE IS RESTORED" : "SOME CLASS DID NOT MATCH ITS PREDICTION (see above)");
process.exit(results.every((r) => r.exact) ? 0 : 1);
