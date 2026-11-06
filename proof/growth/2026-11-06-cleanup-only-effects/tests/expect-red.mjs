// Breaks the fixes (and the harmless cleanups' safety nets) on purpose, one deliberate break at a time, runs src/studio/hideShowEffects.test.ts, and requires exactly the tests named for
// that break to fail. Each source file is restored byte for byte afterwards (SHA-256 compared) and `git diff -- <file>` must show no more than the committed fix.
//   node expect-red.mjs            writes red-mutations.txt and red-mutations.json next to this file
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const S = "src/studio/";
const T = {
  confirm: "a question open while the tree is hidden is not left on screen with a Confirm that can no longer confirm",
  takeoffHide: "a file still being read when the tree is hidden does not leave Reading file... on screen, and the parent's busy flag on, for good",
  takeoffControl: "control: a CSV chosen and read shows its preview; the panel stays busy (the person must apply or cancel) and Cancel import ends it",
  archiveHide: "an export under way when the tree is hidden does not leave the parent busy, and the Export and Import buttons disabled, for good",
  archiveAgain: "after that hide and show a new export works end to end",
  archiveIdle: "control: hiding and showing with no export under way tells the parent nothing",
  nccHide: "an uploaded page's link open when the tree is hidden is not left on screen pointing at an object URL that was released",
  nccLibrary: "control: a library page's link (a server URL, nothing to release) stays on screen across a hide and a show",
  reviewHide: "a review still being made when the tree is hidden is dropped, and the panel is not left busy: its other effect resets it when the tree is shown, and a new review works",
  guards: "the guards cleared in a cleanup without being set in the setup are exactly the classified ones (the C-13 pattern: `mounted.current = false` with nothing arming it)",
  classified: "the cleanup-only effects are exactly the classified ones, once per file",
};
const BREAKS = [
  { id: "confirm-no-close", file: S + "architect/useDesignConfirmation.tsx", from: "useEffect(() => () => { pending.current?.(false); setMessage(null); }, []);", to: "useEffect(() => () => { pending.current?.(false); }, []);", expect: [T.confirm], what: "the cleanup answers the open question but leaves its dialog on screen (the original code)" },
  { id: "takeoff-original-cleanup", file: S + "TakeoffTransferPanel.tsx", from: "useEffect(() => () => { leave.current(); }, []);", to: "useEffect(() => () => { generation.current++; }, []);", expect: [T.takeoffHide], what: "the cleanup only bumps the read ticket (the original code)" },
  { id: "takeoff-cancel-not-wired", file: S + "TakeoffTransferPanel.tsx", from: "  leave.current = cancel;\n", to: "", expect: [T.takeoffHide], what: "the cleanup runs a function that was never set to Cancel import's" },
  { id: "takeoff-cancel-keeps-parent-busy", file: S + "TakeoffTransferPanel.tsx", from: "setError(\"\"); onBusyChange(false); }\n  leave.current", to: "setError(\"\"); }\n  leave.current", expect: [T.takeoffHide, T.takeoffControl], what: "Cancel import no longer tells the parent it is not busy" },
  { id: "archive-original-cleanup", file: S + "persistence/ProjectPortableArchive.tsx", from: "useEffect(() => () => { scope.cancel(); if (flight.current) busyChange.current(false); }, [scope]);", to: "useEffect(() => () => { scope.cancel(); }, [scope]);", expect: [T.archiveHide, T.archiveAgain], what: "the cleanup cancels the operation and never lowers the busy flag it raised (the original code)" },
  { id: "archive-always-lowers-busy", file: S + "persistence/ProjectPortableArchive.tsx", from: "if (flight.current) busyChange.current(false);", to: "busyChange.current(false);", expect: [T.archiveIdle], what: "the cleanup tells the parent 'not busy' even when nothing was under way" },
  { id: "ncc-no-drop-on-show", file: S + "assistant/NccLibraryPanel.tsx", from: "    if (preview && released.current === preview.url) setPreview(null);\n", to: "", expect: [T.nccHide, T.classified], what: "the setup does not drop the link whose object URL the hide released (the original behaviour); the effect is cleanup-only again, so the classification table notices too" },
  { id: "ncc-drops-library-links", file: S + "assistant/NccLibraryPanel.tsx", from: "if (preview.url.startsWith(\"blob:\")) released.current = preview.url; ", to: "released.current = preview.url; ", expect: [T.nccLibrary], what: "a library page's link (a server address, nothing released) is dropped as if its URL had been" },
  { id: "review-sibling-no-reset", file: S + "BackupRestoreReview.tsx", from: "setReview(null); setError(\"\"); setBusy(false); }, [backup]);", to: "setReview(null); setError(\"\"); }, [backup]);", expect: [T.reviewHide], what: "the [backup] effect no longer resets busy on show: this is what keeps BackupRestoreReview's cleanup-only effect harmless" },
  { id: "c13-history-not-rearmed", file: S + "architect/AlterationIssueHistory.tsx", from: "    mounted.current = true; // armed again when a hidden tree is shown\n", to: "", expect: [T.guards, T.classified], what: "AlterationIssueHistory's mounted guard is cleared in the cleanup and nothing arms it (the C-13 defect): the scan finds it (and the effect is cleanup-only again, which the classification table notices too)" },
  { id: "classification-stale", file: S + "WorkspaceRails.tsx", from: "useEffect(() => () => cancelAnimationFrame(resizeFrame.current), []);", to: "useEffect(() => { cancelAnimationFrame(resizeFrame.current); }, []);", expect: [T.classified], what: "a classified cleanup-only effect changes shape: the table of classified effects no longer matches the source" },
];

function runSuite() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "src/studio/hideShowEffects.test.ts"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  const text = (r.stdout ?? "") + (r.stderr ?? "");
  // The test runner marks a failed test with U+2716 and its totals with U+2139 (built from code points so this file stays ASCII).
  const CROSS = String.fromCharCode(0x2716), INFO = String.fromCharCode(0x2139);
  const failed = [...text.matchAll(new RegExp("^ {2}" + CROSS + " (.+?) \\(\\d+(?:\\.\\d+)?ms\\)$", "gm"))].map((m) => m[1]);
  const count = (label) => Number((text.match(new RegExp("^" + INFO + " " + label + " (\\d+)", "m")) ?? [])[1] ?? NaN);
  return { failed, tests: count("tests"), pass: count("pass"), fail: count("fail"), text };
}

const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const baseline = runSuite();
const results = [{ id: "baseline", what: "no break", failed: baseline.failed, tests: baseline.tests, pass: baseline.pass, ok: baseline.fail === 0 && baseline.tests > 0 }];
let allOk = results[0].ok;
for (const b of BREAKS) {
  const path = join(root, b.file), original = readFileSync(path), before = sha(original);
  // The sources use CRLF line endings: a break that spans lines is written with the file's own ending.
  const text = original.toString("utf8"), eol = (value) => (text.includes("\r\n") ? value.replaceAll("\n", "\r\n") : value);
  const from = eol(b.from), to = eol(b.to);
  if (text.split(from).length !== 2) { results.push({ id: b.id, what: b.what, ok: false, error: `the text to break was found ${text.split(from).length - 1} times in ${b.file}` }); allOk = false; continue; }
  let outcome;
  try {
    writeFileSync(path, text.replace(from, () => to));
    outcome = runSuite();
  } finally {
    writeFileSync(path, original);
  }
  const restored = sha(readFileSync(path)) === before;
  const exact = outcome.failed.length === b.expect.length && b.expect.every((name) => outcome.failed.includes(name));
  results.push({ id: b.id, file: b.file, what: b.what, expected: b.expect, failed: outcome.failed, tests: outcome.tests, pass: outcome.pass, restoredByteForByte: restored, ok: exact && restored });
  if (!(exact && restored)) allOk = false;
}
const after = runSuite();
const final = { head, ranAt: new Date().toISOString(), baselineGreen: baseline.fail === 0, greenAfterAllBreaksRestored: after.fail === 0 && after.tests === baseline.tests, allOk: allOk && after.fail === 0, results };
writeFileSync(join(import.meta.dirname, "red-mutations.json"), JSON.stringify(final, null, 2) + "\n");
const lines = [`expect-red on ${head}: ${results.length - 1} deliberate breaks, one at a time; each must fail exactly the tests named, and the file is restored byte for byte`, ""];
for (const r of results) lines.push(`${r.ok ? "CAUGHT" : "NOT CAUGHT"}  ${r.id}: ${r.what}${r.failed?.length ? `\n    failed: ${r.failed.join(" | ")}` : r.id === "baseline" ? ` (${r.pass} of ${r.tests} pass)` : ""}${r.error ? `\n    ${r.error}` : ""}${r.restoredByteForByte === false ? "\n    NOT RESTORED" : ""}`);
lines.push("", `green again after every file was restored: ${final.greenAfterAllBreaksRestored} (${after.pass} of ${after.tests})`, `RESULT: ${final.allOk ? "every break caught" : "FAILED"}`);
writeFileSync(join(import.meta.dirname, "red-mutations.txt"), lines.join("\n") + "\n");
console.log(lines.join("\n"));
process.exitCode = final.allOk ? 0 : 1;
