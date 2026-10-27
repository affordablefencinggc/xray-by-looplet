import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXPORT_BASIS, EXPORT_LOG_LIMIT, exportLogKey, exportStatus, readExportLog, recordExport, sha256OfBytes, type ExportEntry } from "./exportLog.ts";
import { defaultLayers, demonstration, emptyProject, newWall, removeEntity, revise, validateProject, type ArchitectProject } from "./architect/model.ts";
import { designQuantities } from "./architect/geometry.ts";
import { designSyncSummary, syncDesignMaterials } from "./architect/materialBridge.ts";
import { authoredSheets } from "./architect/authoredSheetSet.ts";
import { reviewIssueSet } from "./architect/issueSet.ts";
import { recordDrawingIssue } from "./architect/issueHistory.ts";
import { createProjectMaterials, type ProjectMaterials } from "./construction/projectMaterials.ts";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, type PriceImport } from "./pricing/priceBooks.ts";
import { issueQuote } from "./pricing/quotePdf.ts";
import { checkDesignAgainstRegister, checkIssuedDrawings, checkIssuedQuotes, type ConsistencySection } from "./consistency.ts";

// Q-07: an export records the revision it was made from, and is marked out of date once that revision has moved on.
const store = (initial: Record<string, string> = {}) => { const m = new Map(Object.entries(initial)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), dump: () => Object.fromEntries(m) }; };
const entry = (revision: number, basis: ExportEntry["basis"] = "project"): ExportEntry => ({ id: "x", kind: "takeoff-summary-csv", filename: "a.csv", at: "2026-10-24T00:00:00.000Z", basis, revision, sha256: "0".repeat(64), bytes: 1 });

test("a recorded export carries the revision and the SHA-256 of the exact bytes, newest first", async () => {
  const s = store();
  assert.equal(await recordExport(s, "job-1", { kind: "takeoff-summary-csv", filename: "a.csv", revision: 3, data: "a,b\n1,2\n" }), true);
  assert.equal(await recordExport(s, "job-1", { kind: "sheet-pdf", filename: "A-101.pdf", revision: 7, data: new Uint8Array([1, 2, 3]) }), true);
  const log = readExportLog(s, "job-1");
  assert.deepEqual(log.map(e => [e.kind, e.basis, e.revision]), [["sheet-pdf", "design", 7], ["takeoff-summary-csv", "project", 3]]);
  assert.equal(log[1].sha256, (await sha256OfBytes("a,b\n1,2\n")).sha256);
  assert.equal(log[0].bytes, 3);
  assert.deepEqual(readExportLog(s, "job-2"), [], "another project sees nothing");
});

test("status: current while the revision is unchanged, out of date once it moves on, unknown when it cannot be read or went backwards", () => {
  assert.equal(exportStatus(entry(3), { project: 3 }).state, "current");
  const stale = exportStatus(entry(3), { project: 5 });
  assert.equal(stale.state, "out-of-date");
  assert.match(stale.text, /^Out of date: made from project record revision 3; it is now revision 5\./);
  assert.equal(exportStatus(entry(3, "design"), { project: 5 }).state, "unknown", "a different basis is not judged by the project revision");
  assert.equal(exportStatus(entry(3), { project: null }).state, "unknown");
  assert.equal(exportStatus(entry(9), { project: 4 }).state, "unknown", "a restored older project is not called current");
  assert.equal(exportStatus(entry(4, "electrical-drafts"), { "electrical-drafts": 4 }).state, "current");
  assert.equal(exportStatus(entry(4, "electrical-drafts"), { "electrical-drafts": 6 }).state, "out-of-date");
});

test("every export kind has a basis, and the log is capped", async () => {
  assert.deepEqual(Object.values(EXPORT_BASIS).sort(), ["design", "design", "design", "design", "electrical-drafts", "electrical-drafts", "electrical-drafts", "electrical-drafts", "price-books", "project", "project", "project"]);
  const s = store();
  for (let i = 0; i < EXPORT_LOG_LIMIT + 5; i++) await recordExport(s, "job-1", { kind: "evidence-manifest", filename: "e.json", revision: i, data: "x" + i });
  const log = readExportLog(s, "job-1");
  assert.equal(log.length, EXPORT_LOG_LIMIT);
  assert.equal(log[0].revision, EXPORT_LOG_LIMIT + 4);
});

test("DXF, DWG and IFC exports are logged against the design revision and go out of date when the design moves on", async () => {
  const s = store();
  const dxf = "0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n", dwg = new Uint8Array([0x41, 0x43, 0x31, 0x30, 0x33, 0x32]), ifc = "ISO-10303-21;\nENDSEC;\n";
  assert.equal(await recordExport(s, "job-1", { kind: "architect-dxf", filename: "architect-design.dxf", revision: 4, data: dxf }), true);
  assert.equal(await recordExport(s, "job-1", { kind: "architect-dwg", filename: "architect-design.dwg", revision: 4, data: dwg }), true);
  assert.equal(await recordExport(s, "job-1", { kind: "architect-ifc", filename: "architect-design.ifc", revision: 4, data: ifc }), true);
  const log = readExportLog(s, "job-1");
  assert.deepEqual(log.map(e => [e.kind, e.basis, e.revision]), [["architect-ifc", "design", 4], ["architect-dwg", "design", 4], ["architect-dxf", "design", 4]], "all three survive the log reader");
  assert.equal(log[1].sha256, (await sha256OfBytes(dwg)).sha256, "the DWG hash is of the exact bytes");
  assert.equal(log[1].bytes, 6);
  for (const e of log) {
    assert.equal(exportStatus(e, { design: 4, project: 99 }).state, "current", e.kind + " is current while the design is at the revision it was made from");
    assert.equal(exportStatus(e, { design: 5 }).state, "out-of-date", e.kind + " is out of date after one more design edit");
    assert.equal(exportStatus(e, { design: null }).state, "unknown", e.kind + ": an unreadable design revision is not called current");
    assert.equal(exportStatus(e, { design: 2 }).state, "unknown", e.kind + ": a restored older design is not called current");
  }
});

test("electrical summary formats and its handover manifest entry are revision-bound to saved electrical drafts", async () => {
  const s = store();
  const formats = [
    ["electrical-summary-html", "electrical-summary.html", "<html>print page</html>"],
    ["electrical-summary-csv", "electrical-summary.csv", "record_type\r\nload-total\r\n"],
    ["electrical-summary-json", "electrical-summary.json", "{\"schema\":\"xray-electrical-summary/v1\"}"],
    ["electrical-summary-manifest", "xray-evidence.json", "{\"status\":\"draft-unverified\"}"],
  ] as const;
  for (const [kind, filename, data] of formats) assert.equal(await recordExport(s, "job-1", { kind, filename, revision: 7, data }), true);
  const log = readExportLog(s, "job-1");
  assert.deepEqual(log.map(item => [item.kind, item.basis, item.revision]), formats.map(([kind]) => [kind, "electrical-drafts", 7]).reverse());
  assert.ok(log.every(item => exportStatus(item, { "electrical-drafts": 7 }).state === "current"));
  assert.ok(log.every(item => exportStatus(item, { "electrical-drafts": 8 }).state === "out-of-date"));
});

test("hostile or foreign log bytes read as empty without writing, and are kept aside before a new entry replaces them; a failing store never throws", async () => {
  for (const bytes of ["not json", "[]", "null", JSON.stringify({ projectId: "other", entries: [entry(1)] }), JSON.stringify({ projectId: "job-1", entries: [{ kind: "nope" }] })]) {
    const s = store({ [exportLogKey("job-1")]: bytes });
    const before = s.dump();
    assert.deepEqual(readExportLog(s, "job-1"), []);
    assert.deepEqual(s.dump(), before, "reading writes nothing");
    assert.equal(await recordExport(s, "job-1", { kind: "takeoff-summary-csv", filename: "a.csv", revision: 1, data: "x" }), true);
    assert.ok(Object.entries(s.dump()).some(([k, v]) => k.startsWith(exportLogKey("job-1") + ":recovery:") && v === bytes), "unreadable bytes were kept aside: " + bytes);
  }
  const failing = { getItem: () => null, setItem: () => { throw Object.assign(new Error("quota"), { name: "QuotaExceededError" }); } };
  assert.equal(await recordExport(failing, "job-1", { kind: "evidence-manifest", filename: "e.json", revision: 1, data: "x" }), false);
  assert.equal(await recordExport(null, "job-1", { kind: "evidence-manifest", filename: "e.json", revision: 1, data: "x" }), false);
});

test("the export sites log through the shared helper, and Evidence & exports lists them", () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(read("./TakeoffItemsPanel.tsx"), /logExport\("takeoff-summary-csv"/);
  assert.match(read("./TakeoffItemsPanel.tsx"), /logExport\("takeoff-evidence-csv"/);
  assert.match(read("./Studio.tsx"), /logExport\("evidence-manifest"/);
  assert.match(read("./Studio.tsx"), /<ExportLogPanel \/>/);
  assert.match(read("./Studio.tsx"), /handover: \{ electrical: electricalHandover \}/);
  assert.match(read("./architect/ArchitectSheets.tsx"), /logExport\("sheet-pdf"/);
  for (const kind of ["architect-dxf", "architect-dwg", "architect-ifc"]) assert.match(read("./architect/ArchitectCadExchange.tsx"), new RegExp(`logExport\\("${kind}"`));
  assert.match(read("./pricing/PriceBookPanel.tsx"), /logExport\("priced-worksheet-csv"/);
  for (const kind of ["electrical-summary-html", "electrical-summary-csv", "electrical-summary-json"]) assert.match(read("./industries/electrical/ElectricalSummaryExport.tsx"), new RegExp(`download\\("${kind}"`));
  assert.match(read("./Studio.tsx"), /logExport\("electrical-summary-manifest"/);
  assert.match(read("./industries/electrical/ElectricalSummaryExport.tsx"), /Print electrical summary/);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Q-07 (second slice): the drawing, the model and the quantities are compared, in numbers, and say so when they disagree.
// ---------------------------------------------------------------------------------------------------------------------------------
const oneWall = (height = 2700) => {
  const p = emptyProject("job-q07"), w = newWall(p, p.levels[0].id, [0, 0], [5000, 0], defaultLayers().slice(0, 1));
  w.height = height;
  return validateProject({ ...p, walls: [w] });
};
const twoWalls = (p = oneWall()) => {
  const second = newWall(p, p.levels[0].id, [0, 3000], [5000, 3000], defaultLayers().slice(0, 1));
  return revise(p, { ...p, walls: [...p.walls, second] });
};
const SOURCE = { sha256: "a".repeat(64), name: "Authored design.pdf", pageCount: 2, discipline: "Architectural" as const };
const synced = (p: ArchitectProject, register = createProjectMaterials(p.id)) => syncDesignMaterials(p, register, SOURCE);
const heightened = (p: ArchitectProject, height: number) => { const q = structuredClone(p); q.walls[0].height = height; return revise(p, q); };
const setQuantity = (r: ProjectMaterials, index: number, quantity: number | null): ProjectMaterials => ({ ...r, materials: r.materials.map((m, i) => (i === index ? { ...m, stock: { ...m.stock, quantity } } : m)) });
const differing = (s: ConsistencySection) => s.findings.filter(f => f.state === "differ");

test("a design that was never synced says so and claims nothing; a design that is synced agrees to the cent", () => {
  const p = oneWall();
  const never = checkDesignAgainstRegister(p, createProjectMaterials(p.id));
  assert.equal(never.status, "none");
  assert.match(never.summary, /None of the design's 1 quantity line \(13\.50 m2\) is in the material register yet/);
  assert.deepEqual(never.findings, []);
  const ok = checkDesignAgainstRegister(p, synced(p));
  assert.equal(ok.status, "agree");
  assert.match(ok.summary, /Design revision 1 and the material register agree: 1 line, 13\.50 m2 in the design and 13\.50 m2 in the register\./);
  assert.deepEqual([ok.numbers?.lines, ok.numbers?.designM2, ok.numbers?.registerM2], [1, 13.5, 13.5]);
  assert.equal(checkDesignAgainstRegister(null, null).status, "none");
  assert.equal(checkDesignAgainstRegister(p, null).status, "unknown", "an unreadable register is not compared and is not called matching");
});

test("after the design changes the register line is behind, with both numbers and the revision it was synced from", () => {
  const p = oneWall(), reg = synced(p), next = heightened(p, 3000);
  const section = checkDesignAgainstRegister(next, reg);
  assert.equal(section.status, "differ");
  const [f] = differing(section);
  assert.equal(f.code, "register-behind");
  assert.match(f.message, /Register line "Wall 1 \/ Brickwork" holds 13\.50 m2 from design revision 1; the design is now revision 2 and computes 15\.00 m2 for it \(1\.50 m2 more\)\. Sync the register again before pricing from it\./);
  assert.deepEqual([f.numbers?.registerM2, f.numbers?.designM2], [13.5, 15]);
  assert.equal(checkDesignAgainstRegister(next, synced(next, reg)).status, "agree", "after the sync it agrees again");
});

test("a quantity typed over by hand at the current revision is found, though the app's own sync calls the register matching", () => {
  const p = oneWall(), edited = setQuantity(synced(p), 0, 15);
  assert.deepEqual(designSyncSummary(p, edited), { add: 0, update: 0, retire: 0 }, "the sync sees nothing to update: its test is the revision text, not the number");
  const section = checkDesignAgainstRegister(p, edited);
  assert.equal(section.status, "differ");
  const [f] = differing(section);
  assert.equal(f.code, "register-edited");
  assert.match(f.message, /Register line "Wall 1 \/ Brickwork" says 15\.00 m2, but its own calculation records 13\.50 m2 from design revision 1 and the design still computes 13\.50 m2: the quantity was edited by hand after the sync\./);
  assert.match(f.message, /Syncing will not correct it/);
  assert.deepEqual([f.numbers?.registerM2, f.numbers?.recordedM2, f.numbers?.designM2], [15, 13.5, 13.5]);
});

test("a design line missing from the register, a register line the design no longer has, and a changed unit are each named", () => {
  const p = oneWall(), reg = synced(p), grown = twoWalls(p);
  const missing = differing(checkDesignAgainstRegister(grown, reg));
  assert.deepEqual(missing.map(f => f.code), ["register-missing-line"]);
  assert.match(missing[0].message, /Design line "Wall 2 \/ Brickwork" \(13\.50 m2\) is not in the material register\./);
  const two = synced(grown), shrunk = removeEntity(grown, grown.walls[1].id);
  const orphan = differing(checkDesignAgainstRegister(shrunk, two));
  assert.deepEqual(orphan.map(f => f.code), ["register-orphan-line"]);
  assert.match(orphan[0].message, /Register line "Wall 2 \/ Brickwork" still holds 13\.50 m2 but the design no longer has that line\. Sync to retire it\./);
  assert.equal(checkDesignAgainstRegister(shrunk, synced(shrunk, two)).status, "agree", "once retired to zero it is only an audit record");
  const unit = { ...reg, materials: reg.materials.map(m => ({ ...m, stock: { ...m.stock, unit: "m" as const } })) };
  assert.deepEqual(differing(checkDesignAgainstRegister(p, unit)).map(f => f.code), ["register-unit"]);
});

test("a revision that moves with no change to any quantity is a note, not a disagreement; a classified design is not compared at all", () => {
  const p = oneWall(), reg = synced(p), renamed = revise(p, { ...p, name: "Renamed" });
  const section = checkDesignAgainstRegister(renamed, reg);
  assert.equal(section.status, "agree");
  assert.deepEqual(section.findings.map(f => [f.code, f.state]), [["register-revision-only", "note"]]);
  assert.match(section.findings[0].message, /1 register line was synced from design revision 1 and the design is now revision 2, but its quantity is unchanged \(13\.50 m2\)/);
  const classified = validateProject({ ...p, walls: p.walls.map(w => ({ ...w, lifecycle: { status: "existing" as const, reference: "survey" } })) });
  const c = checkDesignAgainstRegister(classified, reg);
  assert.equal(c.status, "none");
  assert.match(c.summary, /classified for alteration work/);
});

test("a drawing set issued from the model is current until the model changes, and then says what changed in numbers", () => {
  const p = validateProject(demonstration("job-q07-issue")), review = reviewIssueSet(p, authoredSheets(p).sheets.map(s => s.id), "For tender");
  const issued = recordDrawingIssue(p, review, new Date("2026-10-24T01:00:00Z"));
  assert.equal(checkIssuedDrawings(null).status, "none");
  assert.equal(checkIssuedDrawings(p).status, "none");
  assert.match(checkIssuedDrawings(p).summary, /No drawing set has been issued/);
  const now = checkIssuedDrawings(issued);
  assert.equal(now.status, "agree");
  assert.match(now.summary, /Issue "For tender" \(design revision A, issued 2026-10-24\) was made from the model as it is now \(revision 1\)\./);
  const edited = heightened(issued, 3000);
  const behind = checkIssuedDrawings(edited);
  assert.equal(behind.status, "differ");
  const [f] = differing(behind);
  assert.equal(f.code, "issue-behind-model");
  const total = (q: ArchitectProject) => designQuantities(q).rows.reduce((s, r) => s + r.areaM2, 0);
  assert.match(f.message, /^Issue "For tender" \(design revision A, model revision 1, issued 2026-10-24\) does not match the model any more \(now revision 2\)\./);
  assert.match(f.message, new RegExp(`The sheets show ${total(p).toFixed(2).replace(".", "\\.")} m2 of quantity lines; the model now has ${total(edited).toFixed(2).replace(".", "\\.")} m2`));
  assert.match(f.message, /1 element changed, 0 added, 0 removed\./);
  assert.match(f.message, /Issue a new drawing set before sending these sheets\./);
  assert.equal(f.numbers?.changedElements, 1);
  assert.ok(Math.abs((f.numbers?.nowM2 ?? 0) - (f.numbers?.thenM2 ?? 0) - (total(edited) - total(p))) < 1e-9);
  assert.equal(checkIssuedDrawings(recordDrawingIssue(edited, reviewIssueSet(edited, authoredSheets(edited).sheets.map(s => s.id), "Reissue"), new Date("2026-10-25T01:00:00Z"))).status, "agree", "a new issue brings it back in step");
});

test("a revision that changes no geometry, and an issue with no frozen geometry, are notes", () => {
  const p = validateProject(demonstration("job-q07-note")), issued = recordDrawingIssue(p, reviewIssueSet(p, authoredSheets(p).sheets.map(s => s.id), "For tender"), new Date("2026-10-24T01:00:00Z"));
  const renamed = checkIssuedDrawings(revise(issued, { ...issued, name: "Renamed design" }));
  assert.equal(renamed.status, "agree");
  assert.deepEqual(renamed.findings.map(f => f.code), ["issue-revision-only"]);
  const bare = { ...issued, revision: 2, issues: issued.issues!.map(i => { const { snapshot: _snapshot, ...rest } = i; return rest; }) } as ArchitectProject;
  const unmeasured = checkIssuedDrawings(bare);
  assert.equal(unmeasured.status, "unknown", "nothing is claimed when the difference cannot be measured");
  assert.deepEqual(unmeasured.findings.map(f => [f.code, f.state]), [["issue-unmeasured", "note"]]);
  assert.match(unmeasured.findings[0].message, /made at model revision 1; the model is now revision 2\. This issue holds no frozen geometry, so the difference cannot be measured/);
});

const bookId = "00000000-0000-4000-8000-000000000001";
let nextId = 90;
const makeId = () => `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const rates = (effectiveDate: string, rate: number): PriceImport => ({
  metadata: { supplier: "Synthetic supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate, sourceReference: "Fixture" },
  source: { fileName: "rates.csv", sizeBytes: 100, sha256: "c".repeat(64), delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
  rows: [{ sourceLine: 2, stockCode: "SYN-1", description: "Synthetic post", unit: "ea", rate }],
});

test("an issued quote is current until a newer revision of a price book it used appears, then it says which and when", () => {
  const details = { from: "Synthetic Builder", customer: "Synthetic customer", siteAddress: "1 Synthetic Street", reference: "Q-SYN-1", validDays: 30, notes: "" };
  const now = "2026-09-23T10:00:00.000Z";
  let library = appendPriceBookRevision(emptyPriceBookLibrary("job-q07-quote"), rates("2026-09-23", 18.5), "Synthetic rates", null, () => bookId, now);
  assert.equal(checkIssuedQuotes(null).status, "none");
  assert.equal(checkIssuedQuotes(library).status, "none");
  assert.match(checkIssuedQuotes(library).summary, /No quote has been issued/);
  library = addPricedLine(library, bookId, 1, 2, "10", makeId, now);
  library = issueQuote(library, details, null, new Date(now), makeId);
  const current = checkIssuedQuotes(library);
  assert.equal(current.status, "agree");
  assert.match(current.summary, /1 issued quote was priced from the latest revision of every price book it used\./);
  library = appendPriceBookRevision(library, rates("2026-10-01", 21), "Synthetic rates", bookId, makeId, "2026-10-01T10:00:00.000Z");
  const behind = checkIssuedQuotes(library);
  assert.equal(behind.status, "differ");
  assert.equal(behind.findings[0].code, "quote-price-book-newer");
  assert.match(behind.findings[0].message, /Quote "Q-SYN-1" \(issued 2026-09-23\) was priced from "Synthetic rates" revision 1; revision 2 now exists \(effective 2026-10-01\)\. Check whether the rates changed before sending the quote again\./);
  assert.deepEqual([behind.findings[0].numbers?.usedRevision, behind.findings[0].numbers?.latestRevision], [1, 2]);
});

test("Evidence & exports shows the check beside the export list", () => {
  const panel = readFileSync(new URL("./ExportLogPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /<ConsistencyPanel \/>/);
  assert.match(readFileSync(new URL("./ConsistencyPanel.tsx", import.meta.url), "utf8"), /aria-label="Drawing, model and quantity check"/);
});
