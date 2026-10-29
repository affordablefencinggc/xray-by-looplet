// Deliberate breaks for the I-10 bytes fix. Each break is applied to the working tree, its guard runs (the unit test file, or the
// browser journey with --expect-red), and the file is put back with git checkout; the source tree is checked clean before and after.
//   node breaks.mjs   (writes tests/breaks.json)
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), journey = "proof/growth/2026-10-29-exchange-i10-bytes/browser/i10-bytes-replaced.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const R = "src/studio/referencedFiles.ts", TEST = "src/studio/referencedFiles.test.ts";
const breaks = [
  { kind: "browser", tag: "bytes-trusted", what: "a plan's stored bytes are not hashed (the code before this fix)", file: R,
    old: "          || !(await bytesMatch(content.bytes, content.sha256, doc.sha256))", neu: "" },
  { kind: "unit", what: "a plan's stored bytes are not hashed", file: R, old: "          || !(await bytesMatch(content.bytes, content.sha256, doc.sha256))", neu: "", test: TEST },
  { kind: "unit", what: "a photo's stored bytes are not hashed", file: R, old: " || !(await bytesMatch(content.bytes, content.sha256, photo.sha256))", neu: "", test: TEST },
  { kind: "unit", what: "the digest is compared with the project's hash only, not the stored record's", file: R, old: "return actual === stored && (recorded === null || actual === recorded);", neu: "return recorded === null || actual === recorded;", test: TEST },
  { kind: "unit", what: "without secure hashing the bytes are taken as matching", file: R, old: "const actual = await sha256Hex(bytes);", neu: "const actual = await sha256Hex(bytes).catch(() => stored);", test: TEST },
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
