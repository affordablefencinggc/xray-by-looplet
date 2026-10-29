// X-12 deliberate breaks. Each break is applied to the working tree, the guard runs (the unit test file, or the browser journey with
// --expect-red), and the file is put back with git checkout; the tree is checked clean before and after. Writes tests/breaks.json.
//   node breaks.mjs [--unit-only]
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), journey = "proof/growth/2026-10-29-assistant-x12/browser/x12-rejection-recorded.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const R = "src/studio/assistant/rejectionJournal.ts", C = "src/studio/assistant/useAssistantChat.ts";
const breaks = [
  { kind: "browser", tag: "not-journalled", what: "the rejection is not recorded in the task journal (the code before this row)", file: C, old: "const journalled = await recordRejectionInJournal(jobId, applied, { fromRevision: applied.designRevision, toRevision: toRevision as number, at, chatEntryId: entryId }).catch(() => null);", neu: "const journalled = null as Awaited<ReturnType<typeof recordRejectionInJournal>>;" },
  { kind: "browser", tag: "stale-task-copy", what: "the chat keeps its old copy of the task record after the journal grows", file: C, old: "workPacket: journalled && value.workPacket?.id === journalled.id ? journalled : value.workPacket,", neu: "workPacket: value.workPacket," },
  { kind: "unit", what: "a failed tool result is taken as the change", file: R, old: "if (!r || r.isError) return null;", neu: "if (!r) return null;" },
  { kind: "unit", what: "the design revision is not compared", file: R, old: "&& receiptRevision((event.payload as { result?: unknown }).result) === change.designRevision", neu: "&& receiptRevision((event.payload as { result?: unknown }).result) !== null" },
  { kind: "unit", what: "the tool is not compared", file: R, old: "(event.payload as { tool?: unknown })?.tool === change.tool\n", neu: "true\n" },
  { kind: "unit", what: "the event does not carry the revisions", file: R, old: "fromDesignRevision: rejection.fromRevision, toDesignRevision: rejection.toRevision,", neu: "" },
  { kind: "unit", what: "the chat does not journal the rejection", file: C, old: "const journalled = await recordRejectionInJournal(jobId, applied, { fromRevision: applied.designRevision, toRevision: toRevision as number, at, chatEntryId: entryId }).catch(() => null);", neu: "const journalled = null as Awaited<ReturnType<typeof recordRejectionInJournal>>;" },
  { kind: "unit", what: "the receipt does not say where it is recorded", file: "src/studio/assistant/ConversationView.tsx", old: "entry.rejected.recordedInTask === true ? ' Recorded in the task record.'", neu: "entry.rejected.recordedInTask === true ? ''" },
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
      ? spawnSync(process.execPath, ["--experimental-strip-types", "--test", "src/studio/assistant/rejectionJournal.test.ts"], { cwd: root, encoding: "utf8" })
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
