import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { authoredSheets, changeAuthoredSheets } from "./authoredSheetSet.ts";
import { demonstration, validateProject, type ArchitectProject } from "./model.ts";
import { recordDrawingIssue, issueRecordSchema } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { addReference } from "./sheetReferenceRules.ts";
import { issuedCallouts } from "./issuedCallouts.ts";
import { exportIssuedDrawingPdf } from "./issuedDrawingPdf.ts";
import { pdfAllTextRuns } from "./pdfTestReader.ts";

// D-12: an issue freezes the references and the places of its callouts, so a re-created earlier issue prints the callouts the issued sheet had, whatever the design has done since.
const here = dirname(fileURLToPath(import.meta.url));
let seq = 0;
const nid = () => `ic-${++seq}`;
const AT = () => "2026-10-30T00:00:00.000Z";

function twoSheets() {
  let p = demonstration("issued-callouts");
  p.address = "Issued address"; p.designRevision = "A";
  p = changeAuthoredSheets(p, { type: "add" }, nid);
  const [a, b] = authoredSheets(p).sheets;
  p = changeAuthoredSheets(p, { type: "select", sheetId: a.id }, nid);
  return { p, a, b };
}
/** A design with one live reference from the first sheet to the second, placed on the first. */
function withCallout() {
  const { p, a, b } = twoSheets();
  const refs = addReference([], { label: "Detail 3", fromSheetId: a.id, toSheetId: b.id, toIssueId: null }, () => "ref-1", AT);
  const design = validateProject({ ...p, sheetReferences: refs, calloutPlacements: [{ referenceId: "ref-1", x: 100, y: 80 }] });
  return { design, a, b };
}
const issue = (p: ArchitectProject, sheetIds: string[], id = "issue-1") => recordDrawingIssue(p, reviewIssueSet(p, sheetIds, "Tender"), new Date("2026-10-30T00:00:00Z"), () => id);

test("an issue freezes the references and the places of its callouts, as copies, and a design without them stores neither key", () => {
  const { design, a } = withCallout();
  const issued = issue(design, [a.id]);
  const snapshot = issued.issues![0].snapshot!;
  assert.deepEqual(snapshot.sheetReferences, design.sheetReferences);
  assert.deepEqual(snapshot.calloutPlacements, design.calloutPlacements);
  assert.notEqual(snapshot.sheetReferences, design.sheetReferences, "a copy, not the design's own list");
  const reread = issueRecordSchema.parse(JSON.parse(JSON.stringify(issued.issues![0])));
  assert.deepEqual(reread.snapshot?.sheetReferences, design.sheetReferences, "and it reads back as recorded");
  design.sheetReferences![0].label = "Renamed afterwards";
  design.calloutPlacements![0].x = 300;
  assert.equal(snapshot.sheetReferences![0].label, "Detail 3", "editing the design's own record does not reach into the issue");
  assert.equal(snapshot.calloutPlacements![0].x, 100);
  const plain = twoSheets();
  const none = issue(plain.p, [plain.a.id]).issues![0].snapshot!;
  assert.equal("sheetReferences" in none, false);
  assert.equal("calloutPlacements" in none, false);
  const emptied = issue({ ...plain.p, sheetReferences: [], calloutPlacements: [] }, [plain.a.id]).issues![0].snapshot!;
  assert.equal("sheetReferences" in emptied, false, "an empty list is not stored either");
  assert.equal("calloutPlacements" in emptied, false);
});

test("what the design does to its references and places afterwards does not change what the issue froze", () => {
  const { design, a } = withCallout();
  const issued = issue(design, [a.id]);
  const frozen = JSON.stringify(issued.issues![0].snapshot!.sheetReferences) + JSON.stringify(issued.issues![0].snapshot!.calloutPlacements);
  issued.sheetReferences = []; issued.calloutPlacements = [];
  assert.equal(JSON.stringify(issued.issues![0].snapshot!.sheetReferences) + JSON.stringify(issued.issues![0].snapshot!.calloutPlacements), frozen);
});

test("the callouts of a re-created issued sheet are the ones it was issued with: its own sheet's, with the target's printed number", () => {
  const { design, a, b } = withCallout();
  const issued = issue(design, [a.id]);
  const mine = issuedCallouts(issued.issues![0], a.id, issued);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].label, "Detail 3");
  assert.equal(mine[0].sheetNumber, (authoredSheets(issued).sheets.find((s) => s.id === b.id)!.layout.number));
  assert.equal(mine[0].state, "ok");
  assert.deepEqual(issuedCallouts(issued.issues![0], b.id, issued), [], "a callout belongs to the sheet it was made on (and sheet two is not in this issue)");
  // The design drops the reference and the place: the earlier issue still prints it.
  const later = { ...issued, sheetReferences: [], calloutPlacements: [] };
  assert.equal(issuedCallouts(issued.issues![0], a.id, later).length, 1);
  // An issue made before callouts were frozen has none to print.
  const old = structuredClone(issued.issues![0]); delete old.snapshot!.sheetReferences; delete old.snapshot!.calloutPlacements;
  assert.deepEqual(issuedCallouts(old, a.id, issued), []);
});

test("a re-created callout says when its target has been replaced since", () => {
  const { design, a, b } = withCallout();
  const pinnedRefs = addReference([], { label: "Detail 3", fromSheetId: a.id, toSheetId: b.id, toIssueId: null }, () => "ref-1", AT);
  const first = issue({ ...design, sheetReferences: pinnedRefs }, [a.id, b.id], "issue-1");
  // The reference points at the issued revision of sheet two; a second issue of sheet two supersedes it.
  const pinned = validateProject({ ...first, sheetReferences: [{ ...pinnedRefs[0], toIssueId: "issue-1" }], calloutPlacements: [{ referenceId: "ref-1", x: 100, y: 80 }] });
  const issuedWithPin = issue(pinned, [a.id], "issue-2");
  const reissued = issue(issuedWithPin, [b.id], "issue-3");
  const [callout] = issuedCallouts(reissued.issues!.find((i) => i.id === "issue-2")!, a.id, reissued);
  assert.equal(callout.state, "superseded", "judged against the design as it stands now");
  assert.ok(callout.caption.includes("SUPERSEDED"));
});

test("the re-created sheet's PDF prints its callouts, and without them prints none", async () => {
  const { design, a } = withCallout();
  const issued = issue(design, [a.id]);
  const withCallouts = await exportIssuedDrawingPdf(issued.issues![0], a.id, { callouts: issuedCallouts(issued.issues![0], a.id, issued) });
  const runs = (await pdfAllTextRuns(withCallouts.bytes)).map((r) => r.text);
  assert.ok(runs.some((t) => t.startsWith("Detail 3")), "the callout's label is on the sheet");
  const without = (await pdfAllTextRuns((await exportIssuedDrawingPdf(issued.issues![0], a.id)).bytes)).map((r) => r.text);
  assert.ok(!without.some((t) => t.startsWith("Detail 3")), "no callouts are given, none are printed");
});

test("the sheets panel shows the frozen callouts on an opened earlier issue and exports them", () => {
  const sheets = readFileSync(join(here, "ArchitectSheets.tsx"), "utf8");
  assert.match(sheets, /import \{ issuedCallouts \} from "\.\/issuedCallouts";/);
  assert.match(sheets, /inspectingSheet \? issuedCallouts\(inspectingIssue!, inspectingSheet\.sheetId, p\) : activeSheetCallouts\(p, calloutData\)/);
  assert.match(sheets, /const callouts = issuedCallouts\(issueSnapshot, sheetId, projectSnapshot\);\s+const report = issuedDrawingPdfReport\(issueSnapshot, sheetId, callouts\);\s+const result = await exportIssuedDrawingPdf\(issueSnapshot, sheetId, \{ callouts \}\);/);
  assert.match(sheets, /issuedDrawingPdfReport\(inspectingIssue, inspectingSheet\.sheetId, previewCallouts\)/);
});
