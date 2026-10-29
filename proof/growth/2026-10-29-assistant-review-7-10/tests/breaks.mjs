// Deliberate breaks for review findings 10 (X-11) and 7 (X-12). Each break is applied to the working tree, its guard runs (a unit test
// file, or a browser journey with --expect-red), and the file is put back with git checkout; the source tree is checked clean before
// and after.   node breaks.mjs [--unit-only]   (writes tests/breaks.json)
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", "..");
const X11 = "proof/growth/2026-10-29-assistant-review-7-10/browser/x11-input-bound.mjs", X12 = "proof/growth/2026-10-29-assistant-review-7-10/browser/x12-journal-conflict.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const RUNTIME = "src/studio/assistant/workPacketRuntime.ts", USAGE = "src/studio/assistant/usageCost.ts", GEMINI = "src/lib/assistantAi.server.ts", JOURNAL = "src/studio/assistant/rejectionJournal.ts";
const CAP_TEST = "src/studio/assistant/capBound.test.ts", GEMINI_TEST = "src/lib/assistantAi.server.test.ts", JOURNAL_TEST = "src/studio/assistant/rejectionJournal.test.ts";
const breaks = [
  { kind: "browser", journey: X11, tag: "estimate-bound", what: "the capped request's input is the app's estimate again (the code before finding 10)", file: RUNTIME,
    old: "const inputBound = utf8InputBound({ contents, declarations: request.declarations }, ASSISTANT_SYSTEM_INSTRUCTION);",
    neu: "const inputBound = { basis: 'utf8-bytes' as const, inputTokens: estimatedInputTokens(contents), images: 0, guaranteed: true };" },
  { kind: "browser", journey: X12, tag: "one-save", what: "one journal save, no retry (the code before finding 7, with its new wording)", file: JOURNAL,
    old: "export const JOURNAL_ATTEMPTS = 3;", neu: "export const JOURNAL_ATTEMPTS = 1;" },
  { kind: "unit", what: "the byte bound is the old estimate (characters / 4)", file: USAGE,
    old: "  const inputTokens = utf8Bytes(JSON.stringify({ contents: request.contents, declarations: request.declarations }))", neu: "  const inputTokens = Math.ceil(JSON.stringify({ contents: request.contents, declarations: request.declarations }).length / 4)", test: CAP_TEST },
  { kind: "unit", what: "the declarations are not counted a second time", file: USAGE, old: " + utf8Bytes(JSON.stringify(request.declarations))", neu: "", test: CAP_TEST },
  { kind: "unit", what: "no framing allowance", file: USAGE, old: "export const FRAMING_ALLOWANCE_TOKENS = 1024;", neu: "export const FRAMING_ALLOWANCE_TOKENS = 0;", test: CAP_TEST },
  { kind: "unit", what: "Gemini's count is not asked for", file: GEMINI, old: "const count = await call(\"countTokens\"", neu: "const count = null && await call(\"countTokens\"", test: GEMINI_TEST },
  { kind: "unit", what: "the limit sentence is not counted on top of Gemini's count", file: GEMINI, old: "inputTokens: (count as number) + sentence,", neu: "inputTokens: (count as number),", test: GEMINI_TEST },
  { kind: "unit", what: "the retry keeps the stale task instead of reading it again", file: JOURNAL, old: "      packet = fresh;", neu: "", test: JOURNAL_TEST },
  { kind: "unit", what: "a rejection another window recorded is recorded again", file: JOURNAL, old: "      if (rejectionOf(await io.readWorkEvents(fresh.id), rejection.chatEntryId)) return { status: 'recorded', packet: fresh, attempts: attempt };", neu: "", test: JOURNAL_TEST },
  { kind: "unit", what: "records that cannot be read are reported as no task", file: JOURNAL, old: "  } catch (error) { return { status: 'unreadable', reason: reasonOf(error) }; }", neu: "  } catch { return { status: 'no-task' }; }", test: JOURNAL_TEST },
  { kind: "unit", what: "the found-but-not-recorded case says the task is not on this device", file: JOURNAL,
    old: "    case 'not-recorded': return 'The task that made it was found, but the rejection could not be recorded in its task record (it kept changing in another action or window); the rejection is recorded in this chat.';",
    neu: "    case 'not-recorded': return \"Recorded in this chat only: the task that made it is not in this device's task records.\";", test: JOURNAL_TEST },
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
      ? spawnSync(process.execPath, ["--experimental-strip-types", "--test", b.test], { cwd: root, encoding: "utf8" })
      : spawnSync(process.execPath, [b.journey, "--expect-red", "--tag=" + b.tag], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1800000 });
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    const red = b.kind === "unit" ? r.status !== 0 : r.status === 0;
    const said = b.kind === "unit" ? (out.match(/^\u2716 (?!failing tests)(.+?) \(\d/m)?.[1] ?? out.split("\n").find((l) => /Error/.test(l)) ?? "") : out.trim().split("\n").at(-1).slice(0, 600);
    results.push({ kind: b.kind, tag: b.tag ?? null, file: b.file, what: b.what, test: b.test ?? b.journey, red, said });
    console.log((red ? "RED " : "NOT RED ") + b.kind + " " + (b.tag ?? "") + " " + b.what + " -> " + said.slice(0, 300));
  } finally { git("checkout", "--", b.file); }
  clean();
}
writeFileSync(join(here, unitOnly ? "breaks-unit.json" : "breaks.json"), JSON.stringify({ tip: git("rev-parse", "HEAD").stdout.trim(), results, summary: { breaks: results.length, red: results.filter((r) => r.red).length } }, null, 2) + "\n");
console.log(JSON.stringify({ breaks: results.length, red: results.filter((r) => r.red).length, notRed: results.filter((r) => !r.red).map((r) => r.what) }));
