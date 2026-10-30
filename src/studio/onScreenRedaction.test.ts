// Z-08 (on screen): error and status text that can quote a refused file's name or a thrown message goes through safeErrorText before it
// is shown, like the Diagnostics Status tab. Found in the support-report browser run: the "Plan source needs attention" banner printed
// "plans api_key=PlantedFileKey0123456789abcdef.pdf" as given. Names the app stored for the person (project, drawing, photo and backup names)
// are shown as stored; only failure and status text is cleaned.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { safeErrorText } from "../lib/credentialShapes.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("a refused file's name with a key-shaped piece is cleaned in an import error; ordinary file names and sentences are left alone", () => {
  const refusal = "No plans were imported. 1 selected file needs attention:\n• Quokka plans api_key=PlantedFileKey0123456789abcdef.pdf: The PDF has no complete end marker.";
  const shown = safeErrorText(refusal, "");
  assert.ok(!shown.includes("PlantedFileKey0123456789abcdef"));
  assert.match(shown, /Quokka plans api_key=\[redacted\]/);
  assert.match(shown, /The PDF has no complete end marker\./);
  const plain = "No plans were imported. 1 selected file needs attention:\n• Ground floor plan rev B.pdf: The PDF has no complete end marker.";
  assert.equal(safeErrorText(plain, ""), plain);
  assert.equal(safeErrorText(null, "Restoring the project"), "Restoring the project");
});

// Each render site: the file, and the exact cleaned form that must be there. A site that shows the raw text again fails here.
const SITES: Array<[string, string, RegExp[]]> = [
  ["Studio.tsx: every notice (Plan source, Source, Calibration, Trace, Project storage, Quantity state)", "./Studio.tsx", [
    /<span>\{safeErrorText\(message, ""\)\}<\/span>/, /\{safeErrorText\(s\.photoError, "Full captions, links, hashes and ordering are managed in Proof\."\)\}/, /import \{ safeErrorText \} from "\.\.\/lib\/credentialShapes"/]],
  ["Run specification panel", "./SpecificationPanel.tsx", [/<span>\{safeErrorText\(error, ""\)\}<\/span>/]],
  ["Photo evidence panel", "./PhotoEvidencePanel.tsx", [/<span>\{safeErrorText\(visibleError, ""\)\}<\/span>/]],
  ["Building viewer: the model's own error and the document error, in the header line and the error box", "./SourceBuildingViewer.tsx", [
    /\{safeErrorText\(documentError, ""\) \|\| \(blocked/,/\{safeErrorText\(error \|\| documentError, ""\)\}/]],
  ["Assistant: the chat's failure line, the retry notice and the status line", "./assistant/ConversationView.tsx", [/\{safeErrorText\(notice, ""\)\}/, /\{safeErrorText\(error, ""\)\}/]],
  ["Assistant: the attachment status line (\"Saving <file name>\")", "./LiveAssistant.tsx", [/\{safeErrorText\(message, ""\)\}/]],
  ["Assistant: the NCC library status and error", "./assistant/NccLibraryPanel.tsx", [/\{safeErrorText\(status, ""\)\}/, /\{safeErrorText\(error, ""\)\}/]],
  ["Project > Backups: the notice and the error", "./ProjectBackups.tsx", [/\{safeErrorText\(message, ""\)\}/, /\{safeErrorText\(error, ""\)\}/]],
  ["Project > Archive: the notice and the error", "./persistence/ProjectPortableArchive.tsx", [/\{safeErrorText\(visibleNotice, ""\)\}/, /\{safeErrorText\(visibleError, ""\)\}/]],
  ["Project recovery notices", "./ProjectRecoveryNotice.tsx", [/\{safeErrorText\(error, "Project storage could not be restored safely\."\)\}/, /\{safeErrorText\(downloadError, ""\)\}/, /<p role="alert">\{safeErrorText\(error, ""\)\}<\/p>/]],
  ["Calibration actions", "./CadViewScaleAction.tsx", [/\{safeErrorText\(error, ""\)\}/]],
  ["Calibration actions (printed scale)", "./PrintedScaleAction.tsx", [/\{safeErrorText\(error, ""\)\}/]],
  ["Area editor", "./SourceAreaEditor.tsx", [/\{safeErrorText\(error, ""\)\}/]],
];
for (const [label, path, patterns] of SITES) {
  test(`on screen: ${label} shows its text through safeErrorText`, () => {
    const source = read(path);
    assert.match(source, /import \{[^}]*\bsafeErrorText\b[^}]*\} from "\.\.?\/(?:\.\.\/)?lib\/credentialShapes"/, `${path} imports safeErrorText`);
    for (const pattern of patterns) assert.match(source, pattern, `${path} must contain ${pattern}`);
  });
}

test("the notices in Studio.tsx never print their message raw", () => {
  const source = read("./Studio.tsx");
  const notice = source.slice(source.indexOf("function IntegrityNotice"), source.indexOf("function Stat"));
  assert.ok(!/<span>\{message\}<\/span>/.test(notice), "IntegrityNotice prints message raw");
});
