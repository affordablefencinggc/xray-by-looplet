// Z-08 (on screen): the restore review's error, conflict, row and compatibility text quotes drawing and photo names ("Current original plan
// "<name>" is missing ...") and thrown messages; it is shown through safeErrorText like the other failure text (onScreenRedaction.test.ts).
// The review's own labels for stored records ("Original plan: <name>") and the project names are shown as stored.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { safeErrorText } from "../lib/credentialShapes.ts";

const source = readFileSync(new URL("./BackupRestoreReview.tsx", import.meta.url), "utf8");

test("a conflict sentence that quotes a drawing named with a key-shaped piece is cleaned and stays readable", () => {
  const conflict = "Current original plan “Quokka plans api_key=PlantedFileKey0123456789abcdef.svg” is missing; a complete before-restore backup cannot yet be made.";
  const shown = safeErrorText(conflict, "");
  assert.ok(!shown.includes("PlantedFileKey0123456789abcdef"));
  assert.ok(shown.includes("Quokka plans api_key=[redacted]” is missing; a complete before-restore backup cannot yet be made."));
  const plain = "Current original plan “Ground floor plan rev B.svg” is missing; a complete before-restore backup cannot yet be made.";
  assert.equal(safeErrorText(plain, ""), plain);
});

test("the review shows its error, conflicts, row messages and notes through safeErrorText, never raw", () => {
  assert.match(source, /import \{ safeErrorText \} from "\.\.\/lib\/credentialShapes"/);
  assert.match(source, /\{error && <p role="alert">\{safeErrorText\(error, ""\)\}<\/p>\}/, "the error line");
  assert.match(source, /review\.blockingIssues\.map\(\(item, index\) => <li key=\{index\}>\{safeErrorText\(item, ""\)\}<\/li>\)/, "the conflict list");
  assert.match(source, /<p>\{safeErrorText\(row\.message, ""\)\}<\/p>/, "each impact row's message");
  assert.match(source, /review\.warnings\.map\(\(warning, index\) => <li key=\{index\}>\{safeErrorText\(warning, ""\)\}<\/li>\)/, "the scope and compatibility notes");
  assert.doesNotMatch(source, /\{error\}<\/p>|<li key=\{index\}>\{item\}<\/li>|<p>\{row\.message\}<\/p>|<li key=\{index\}>\{warning\}<\/li>/, "no raw render is left");
});
