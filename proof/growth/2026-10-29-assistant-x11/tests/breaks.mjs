// X-11 deliberate breaks. Each break is applied to the working tree, the guard runs (the unit test file, or the browser journey with
// --expect-red), and the file is put back with git checkout; the tree is checked clean before and after. Writes tests/breaks.json.
//   node breaks.mjs [--unit-only]
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), journey = "proof/growth/2026-10-29-assistant-x11/browser/x11-cap-bounds-request.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const R = "src/studio/assistant/usageCost.ts", W = "src/studio/assistant/workPacketRuntime.ts", C = "src/studio/assistant/useAssistantChat.ts", M = "src/lib/minimaxAi.server.ts";
const breaks = [
  { kind: "browser", tag: "no-bound", what: "the request is not bounded to the cap (the code before this row)", file: C, old: "const prepared = await governed!.prepare(request, readReportedTokenCap(localStorage));", neu: "const prepared = await governed!.prepare(request);" },
  { kind: "browser", tag: "limit-not-sent", what: "the bound is worked out but not sent with the request", file: W, old: "return { ...request, contents: told, execution: boundedExecution };", neu: "return { ...request, contents: told };" },
  { kind: "unit", what: "the tokens already reported are not subtracted", file: R, old: "const room = cap - reported - estimatedInput;", neu: "const room = cap - estimatedInput;" },
  { kind: "unit", what: "the estimated input is not subtracted", file: R, old: "const room = cap - reported - estimatedInput;", neu: "const room = cap - reported;" },
  { kind: "unit", what: "a request that leaves too little is sent anyway", file: R, old: "if (room < MIN_CAPPED_OUTPUT_TOKENS) {", neu: "if (room < 0) {" },
  { kind: "unit", what: "the runtime does not bound the request", file: W, old: "const bound = boundOutputToCap({ cap: cap ?? null,", neu: "const bound = boundOutputToCap({ cap: null," },
  { kind: "unit", what: "the bound is not saved in the task record", file: W, old: "await write('usage-cap-bound',", neu: "void ('usage-cap-bound'," },
  { kind: "unit", what: "the MiniMax route ignores the request's output limit", file: M, old: "max_tokens: budget.maxOutputTokens,", neu: "max_tokens: 32768,", test: "src/lib/minimaxAi.server.test.ts" },
];
const unitOnly = process.argv.includes("--unit-only");
const results = [];
clean();
for (const b of breaks) {
  if (unitOnly && b.kind === "browser") continue;
  clean();
  try {
    edit(b.file, b.old, b.neu);
    const r = b.kind === "unit"
      ? spawnSync(process.execPath, ["--experimental-strip-types", "--test", b.test ?? "src/studio/assistant/capBound.test.ts"], { cwd: root, encoding: "utf8" })
      : spawnSync(process.execPath, [journey, "--expect-red", "--tag=" + b.tag], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1500000 });
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    const red = b.kind === "unit" ? r.status !== 0 : r.status === 0;
    const said = b.kind === "unit" ? (out.match(/^\u2716 (?!failing tests)(.+?) \(\d/m)?.[1] ?? "") : out.trim().split("\n").at(-1).slice(0, 500);
    results.push({ kind: b.kind, tag: b.tag ?? null, file: b.file, what: b.what, red, said });
    console.log((red ? "RED " : "NOT RED ") + b.kind + " " + (b.tag ?? "") + " " + b.what + " -> " + said.slice(0, 300));
  } finally { git("checkout", "--", b.file); }
  clean();
}
writeFileSync(join(here, unitOnly ? "breaks-unit.json" : "breaks.json"), JSON.stringify({ tip: git("rev-parse", "HEAD").stdout.trim(), results, summary: { breaks: results.length, red: results.filter((r) => r.red).length } }, null, 2) + "\n");
console.log(JSON.stringify({ breaks: results.length, red: results.filter((r) => r.red).length, notRed: results.filter((r) => !r.red).map((r) => r.what) }));
