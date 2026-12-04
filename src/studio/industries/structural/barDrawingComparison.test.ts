import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { documentRevisionSchema, sourceDrawingRegisterSchema } from "../../domain.ts";
import { industryProjectRecordsFrom } from "../projectRecords.ts";
import { parseIndustryDraftLibrary, updateIndustryDraft } from "../draftStorage.ts";
import { createEmptyStructuralForm, structuralFormSchema } from "./structuralForm.ts";
import { barDrawingComparisonDraftSchema, compareBarDrawing, createEmptyBarDrawingComparisonDraft, createEmptyBarDrawingRow,
  selectBarDrawingIssue, type BarDrawingComparisonDraft, type BarDrawingContext } from "./barDrawingComparison.ts";

const fixtureRoot = new URL("../../../../proof/growth/2026-12-04-s13-bar-drawing/", import.meta.url);
const fixture = JSON.parse(readFileSync(new URL("fixture.json", fixtureRoot), "utf8"));
function working() {
  const form = structuralFormSchema.parse({ ...createEmptyStructuralForm(), bars: fixture.bars });
  const documents = documentRevisionSchema.array().parse(fixture.documents);
  const register = sourceDrawingRegisterSchema.parse(fixture.sourceDrawingRegister);
  const records = industryProjectRecordsFrom({ sourceDrawingRegister: register, documents });
  const sources = documents.map(doc => ({ id: doc.id, sha256: doc.sha256! }));
  const context = { projectId: String(fixture.projectId), structuralForm: form, projectRecords: records, projectSources: sources };
  return { draft: barDrawingComparisonDraftSchema.parse(fixture.draft), context };
}
function result(draft: BarDrawingComparisonDraft, context: BarDrawingContext) {
  const check = compareBarDrawing(draft, context);
  assert.ok(check.ok, check.ok ? "" : check.error);
  return check.record;
}
function refuses(draft: unknown, context: BarDrawingContext, reason: RegExp) {
  const check = compareBarDrawing(draft, context);
  assert.ok(!check.ok);
  assert.match(check.error, reason);
  assert.ok(!("record" in check));
}

describe("S-13 issued reinforcement drawing comparison", () => {
  it("recovers the independently known four mark outcomes from the fingerprinted PDF fixture", () => {
    const { draft, context } = working();
    const pdf = readFileSync(new URL("SYN-S13-R2.pdf", fixtureRoot));
    assert.equal(createHash("sha256").update(pdf).digest("hex"), context.projectSources[0].sha256);
    const r = result(draft, context);
    assert.deepEqual([r.issue.drawingId, r.issue.documentId, r.issue.revisionLabel, r.issue.sha256], ["SYN-S13-DRAWING", "SYN-S13-R2-DOC", "R2", context.projectSources[0].sha256]);
    assert.equal(r.allMatch, false);
    assert.deepEqual([r.scheduleQuantity, r.drawingQuantity], [12, 12]); // Equal totals conceal two unmatched marks.
    assert.deepEqual(r.rows.map(row => [row.mark, row.status]), [["B01", "matching"], ["B02", "different"], ["B03", "schedule only"], ["B04", "drawing only"]]);
    assert.deepEqual(r.rows[0].schedule, { count: 4, diameterMm: 16, cutLengthMm: "1005", locator: "SYN schedule A / row 1" });
    assert.equal(r.rows[0].drawing?.locator, "Sheet 1 / Table R1 / row 1");
    assert.deepEqual(r.rows[1].changes.map(d => [d.field, d.delta, d.unit]), [["quantity", "-1", "bars"], ["diameter", "4", "mm"], ["cut length", "-15", "mm"]]);
    assert.equal(r.rows[2].drawing, null);
    assert.equal(r.rows[3].schedule, null);
  });

  it("uses exact millimetres, including equal, submillimetre and maximum supported dimensions", () => {
    const { draft, context } = working(), rows = draft.transcriptions[0].rows;
    context.structuralForm.bars = context.structuralForm.bars.slice(0, 1);
    draft.transcriptions[0].rows = rows.slice(0, 1);
    assert.ok(result(draft, context).allMatch); // 1.005 m is exactly 1005 mm.
    context.structuralForm.bars[0].count = "000000000004";
    context.structuralForm.bars[0].cutLength.value = "00000000001.00500";
    assert.ok(result(draft, context).allMatch);
    rows[0].cutLengthMm = "1005.001";
    assert.deepEqual(result(draft, context).rows[0].changes, [{ field: "cut length", delta: "0.001", unit: "mm" }]);
    context.structuralForm.bars[0].cutLength.value = "100000";
    rows[0].cutLengthMm = "100000000";
    assert.ok(result(draft, context).allMatch);
  });

  it("compares exact trimmed marks independent of row order, including case-sensitive marks", () => {
    const { draft, context } = working();
    draft.transcriptions[0].rows.reverse();
    draft.transcriptions[0].rows.find(row => row.mark === "B01")!.mark = " B01 ";
    assert.equal(result(draft, context).rows[0].status, "matching");
    context.structuralForm.bars[0].mark = "b01";
    const items = result(draft, context).rows;
    assert.equal(items.find(row => row.mark === "b01")?.status, "schedule only");
    assert.equal(items.find(row => row.mark === "B01")?.status, "drawing only");
  });

  it("rejects ambiguous marks on either side and any partly filled row", () => {
    for (const side of ["schedule", "drawing"]) {
      const { draft, context } = working();
      if (side === "schedule") context.structuralForm.bars.push({ ...context.structuralForm.bars[0], mark: " B01 " });
      else draft.transcriptions[0].rows.push({ ...draft.transcriptions[0].rows[0] });
      refuses(draft, context, new RegExp("Duplicate mark B01 in the " + side));
    }
    const { draft, context } = working();
    draft.transcriptions[0].rows.push(createEmptyBarDrawingRow());
    assert.equal(result(draft, context).rows.length, 4);
    draft.transcriptions[0].rows.at(-1)!.locator = "Unfinished";
    refuses(draft, context, /mark for drawing row/);
    context.structuralForm.bars[0].cutLength.sourceReference = "";
    refuses(draft, context, /source location for schedule row/);
  });

  it("refuses missing sources, row evidence and invalid units or ranges without a partial total", () => {
    for (const field of ["scheduleReference", "scheduleRevision"] as const) {
      const { draft, context } = working();
      draft[field] = "";
      refuses(draft, context, /schedule/);
    }
    for (const [key, bad] of [["count", "0"], ["count", "1.5"], ["diameterMm", "201"], ["cutLengthMm", "2.1 m"], ["cutLengthMm", "1005.0001"], ["locator", " "]] as const) {
      const { draft, context } = working();
      draft.transcriptions[0].rows[0][key] = bad;
      refuses(draft, context, /row|location/);
    }
    const { draft, context } = working();
    context.structuralForm.bars = [];
    refuses(draft, context, /complete schedule row/);
    context.structuralForm.bars = working().context.structuralForm.bars;
    draft.transcriptions[0].rows = [];
    refuses(draft, context, /complete drawing row/);
  });

  it("requires the pinned active project, unique document, matching bytes and named current revision", () => {
    const { draft, context } = working();
    refuses(draft, { ...context, projectId: "Different" }, /different project/);
    refuses(draft, { ...context, projectRecords: undefined }, /exactly one/);
    refuses(draft, { ...context, projectSources: [] }, /SHA-256/);
    refuses(draft, { ...context, projectSources: [...context.projectSources, ...context.projectSources] }, /SHA-256/);
    const drawing = context.projectRecords.drawings[0], revision = drawing.revisions[0];
    context.projectSources[0].sha256 = "0".repeat(64);
    refuses(draft, context, /SHA-256/);
    context.projectSources[0].sha256 = revision.sha256;
    revision.status = "superseded";
    refuses(draft, context, /no longer confirmed current/);
    revision.status = "needs-review";
    refuses(draft, context, /no longer confirmed current/);
    revision.status = "current";
    drawing.currentDocumentId = null;
    refuses(draft, context, /no longer confirmed current/);
    drawing.currentDocumentId = revision.documentId;
    revision.revisionLabel = "";
    refuses(draft, context, /must name/);
    revision.revisionLabel = "R2";
    drawing.revisions.push({ ...revision });
    refuses(draft, context, /exactly one revision/);
  });

  it("reselects the same issue and keeps each changed or replacement issue's transcription separate", () => {
    const { draft, context } = working(), issue = draft.transcriptions[0].issue, id = issue.documentId;
    const same = selectBarDrawingIssue(draft, id, context);
    assert.ok(same.ok);
    assert.equal(same.value.activeIndex, 0);
    assert.equal(same.value.calculated, false);
    const revision = context.projectRecords.drawings[0].revisions[0];
    revision.sha256 = context.projectSources[0].sha256 = "a".repeat(64);
    revision.revisionLabel = "R3";
    refuses(draft, context, /identity, revision or fingerprint/);
    const fresh = selectBarDrawingIssue(draft, id, context);
    assert.ok(fresh.ok);
    assert.equal(fresh.value.activeIndex, 1);
    assert.equal(fresh.value.transcriptions[0].rows[0].mark, "B01");
    assert.deepEqual(fresh.value.transcriptions[1].rows, [createEmptyBarDrawingRow()]);
    refuses(fresh.value, context, /complete drawing row/);
    revision.sha256 = context.projectSources[0].sha256 = issue.sha256;
    revision.revisionLabel = issue.revisionLabel;
    const restored = selectBarDrawingIssue(fresh.value, id, context);
    assert.ok(restored.ok);
    assert.deepEqual(result(restored.value, context).rows, result(draft, context).rows);
  });

  it("reopens complete independent schedule and drawing sources in the normal project slot", () => {
    const { draft, context } = working(), p = context.projectId;
    const serialized = JSON.stringify(updateIndustryDraft(null, p, "structural", 0, { ...context.structuralForm, barDrawingComparison: draft }));
    const stored = parseIndustryDraftLibrary(serialized, p).drafts.structural!.form;
    const { barDrawingComparison, ...base } = stored;
    const read = barDrawingComparisonDraftSchema.parse(barDrawingComparison);
    const sheet = structuralFormSchema.parse(base);
    assert.deepEqual(read, draft);
    assert.deepEqual(result(read, { ...context, structuralForm: sheet }), result(draft, context));
    sheet.bars[0].count = "5";
    assert.equal(result(read, { ...context, structuralForm: sheet }).rows[0].changes[0].delta, "-1");
    assert.throws(() => parseIndustryDraftLibrary(serialized, "other"), /another project/);
  });

  it("preserves unfinished independent drafts and refuses corrupt selections and foreign pins", () => {
    const { draft, context } = working(), a = createEmptyBarDrawingComparisonDraft(), b = createEmptyBarDrawingComparisonDraft();
    a.transcriptions.push(draft.transcriptions[0]);
    assert.deepEqual(b.transcriptions, []);
    assert.ok(barDrawingComparisonDraftSchema.safeParse(a).success);
    refuses({ ...draft, activeIndex: 10 }, context, /Select/);
    refuses({ ...draft, activeIndex: -1 }, context, /could not be read/);
    refuses({ ...draft, field: "bad" }, context, /could not be read/);
    refuses({ ...draft, transcriptions: [...draft.transcriptions, ...draft.transcriptions] }, context, /Multiple transcriptions/);
    draft.transcriptions[0].issue.drawingId = "unrelated";
    refuses(draft, context, /identity/);
  });
});
