// Deliberate breaks for the refused-row title. Each break is applied to the working tree, its guard runs (the unit test file, or the
// browser journey with --expect-red), and the file is put back with git checkout; the source tree is checked clean before and after.
//   node breaks.mjs   (writes tests/breaks.json)
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), journey = "proof/growth/2026-10-29-assistant-refused-row-title/browser/refused-row-title.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const R = "src/studio/assistant/toolReceipt.ts", TEST = "src/studio/assistant/toolReceipt.test.ts";
const breaks = [
  { kind: "browser", tag: "done-title", what: "rows that have not completed keep the done title (the code before this change)", file: R,
    old: 'title: attempt, status: "failed"', neu: 'title, status: "failed"', also: [[R, 'title: attempt, status: "running"', 'title, status: "running"']] },
  { kind: "unit", what: "a refused row keeps the done title", file: R, old: 'title: attempt, status: "failed"', neu: 'title, status: "failed"', test: TEST },
  { kind: "unit", what: "a running row keeps the done title", file: R, old: 'title: attempt, status: "running"', neu: 'title, status: "running"', test: TEST },
  { kind: "unit", what: "a tool with a done title has no attempt title", file: R, old: '  import_price_book: "Import a price book",\n', neu: "", test: TEST },
  { kind: "unit", what: "the attempt words differ from the permission prompt's", file: R, old: '  capture_project_backup: "Save a workspace backup",', neu: '  capture_project_backup: "Back up the workspace",', test: TEST },
];
const results = [];
clean();
for (const b of breaks) {
  clean();
  const files = [b.file, ...(b.also ?? []).map(([f]) => f)];
  try {
    edit(b.file, b.old, b.neu);
    for (const [f, o, n] of b.also ?? []) edit(f, o, n);
    const r = b.kind === "unit"
      ? spawnSync(process.execPath, ["--experimental-strip-types", "--test", b.test], { cwd: root, encoding: "utf8" })
      : spawnSync(process.execPath, [journey, "--expect-red", "--tag=" + b.tag], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1800000 });
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    const red = b.kind === "unit" ? r.status !== 0 : r.status === 0;
    const said = b.kind === "unit" ? (out.match(/^\u2716 (?!failing tests)(.+?) \(\d/m)?.[1] ?? out.split("\n").find((l) => /Error/.test(l)) ?? "") : out.trim().split("\n").at(-1).slice(0, 500);
    results.push({ kind: b.kind, tag: b.tag ?? null, file: b.file, what: b.what, test: b.test ?? null, red, said });
    console.log((red ? "RED " : "NOT RED ") + b.kind + " " + (b.tag ?? "") + " " + b.what + " -> " + said.slice(0, 300));
  } finally { for (const f of new Set(files)) git("checkout", "--", f); }
  clean();
}
writeFileSync(join(here, "breaks.json"), JSON.stringify({ tip: git("rev-parse", "HEAD").stdout.trim(), results, summary: { breaks: results.length, red: results.filter((r) => r.red).length } }, null, 2) + "\n");
console.log(JSON.stringify({ breaks: results.length, red: results.filter((r) => r.red).length, notRed: results.filter((r) => !r.red).map((r) => r.what) }));
