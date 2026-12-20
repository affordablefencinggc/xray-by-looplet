import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXPORT_BASIS, EXPORT_LOG_LIMIT, exportLogKey, exportStatus, readExportLog, readSignOff, recordExport, saveSignOff, sha256OfBytes, signOffStatus, type ExportEntry } from "./exportLog.ts";
import { normaliseExportSignOff, validSignOff } from "./exportSignOff.ts";
import { defaultLayers, demonstration, emptyProject, newWall, removeEntity, revise, validateProject, type ArchitectProject } from "./architect/model.ts";
import { designQuantities } from "./architect/geometry.ts";
import { designSyncSummary, syncDesignMaterials } from "./architect/materialBridge.ts";
import { authoredSheets } from "./architect/authoredSheetSet.ts";
import { normaliseSignOff, reviewIssueSet, SIGN_OFF_CHECKER_MAX, SIGN_OFF_LIMITATIONS_MAX } from "./architect/issueSet.ts";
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
  assert.deepEqual(Object.values(EXPORT_BASIS).sort(), ["design", "design", "design", "design", "design", "design", "design", "electrical-drafts", "electrical-drafts", "electrical-drafts", "electrical-drafts", "price-books", "price-books", "project", "project", "project", "project", "project"]);
  const s = store();
  for (let i = 0; i < EXPORT_LOG_LIMIT + 5; i++) await recordExport(s, "job-1", { kind: "evidence-manifest", filename: "e.json", revision: i, data: "x" + i });
  const log = readExportLog(s, "job-1");
  assert.equal(log.length, EXPORT_LOG_LIMIT);
  assert.equal(log[0].revision, EXPORT_LOG_LIMIT + 4);
});

test("XLSX downloads record their exact bytes under the worksheet or project revision", async () => {
  const s = store(), workbookBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]);
  const data = workbookBytes.buffer as ArrayBuffer;
  assert.equal(await recordExport(s, "job-1", { kind: "takeoff-summary-xlsx", filename: "takeoff.xlsx", revision: 9, data }), true);
  assert.equal(await recordExport(s, "job-1", { kind: "takeoff-evidence-xlsx", filename: "evidence.xlsx", revision: 9, data }), true);
  assert.equal(await recordExport(s, "job-1", { kind: "priced-worksheet-xlsx", filename: "priced.xlsx", revision: 4, data }), true);
  const log = readExportLog(s, "job-1");
  assert.deepEqual(log.map(item => [item.kind, item.basis, item.revision]), [
    ["priced-worksheet-xlsx", "price-books", 4], ["takeoff-evidence-xlsx", "project", 9], ["takeoff-summary-xlsx", "project", 9],
  ]);
  const digest = await sha256OfBytes(data);
  assert.ok(log.every(item => item.sha256 === digest.sha256 && item.bytes === workbookBytes.length));
});

test("DXF, DWG, IFC, GeoJSON and LandXML exports are logged against the design revision and go out of date when the design moves on", async () => {
  const s = store();
  const dxf = "0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n", dwg = new Uint8Array([0x41, 0x43, 0x31, 0x30, 0x33, 0x32]), ifc = "ISO-10303-21;\nENDSEC;\n", geojson = '{"type":"FeatureCollection","features":[]}', landxml = '<LandXML version="1.2" />';
  assert.equal(await recordExport(s, "job-1", { kind: "architect-dxf", filename: "architect-design.dxf", revision: 4, data: dxf }), true);
  assert.equal(await recordExport(s, "job-1", { kind: "architect-dwg", filename: "architect-design.dwg", revision: 4, data: dwg }), true);
  assert.equal(await recordExport(s, "job-1", { kind: "architect-ifc", filename: "architect-design.ifc", revision: 4, data: ifc }), true);
  assert.equal(await recordExport(s, "job-1", { kind: "architect-geojson", filename: "architect-reference-lines.geojson", revision: 4, data: geojson }), true);
  assert.equal(await recordExport(s, "job-1", { kind: "architect-landxml", filename: "architect-civil.landxml", revision: 4, data: landxml }), true);
  const log = readExportLog(s, "job-1");
  assert.deepEqual(log.map(e => [e.kind, e.basis, e.revision]), [["architect-landxml", "design", 4], ["architect-geojson", "design", 4], ["architect-ifc", "design", 4], ["architect-dwg", "design", 4], ["architect-dxf", "design", 4]], "all five survive the log reader");
  assert.equal(log[0].sha256, (await sha256OfBytes(landxml)).sha256, "the LandXML hash is of the exact download text");
  assert.equal(log[0].bytes, new TextEncoder().encode(landxml).byteLength);
  assert.equal(log[3].sha256, (await sha256OfBytes(dwg)).sha256, "the DWG hash is of the exact bytes");
  assert.equal(log[3].bytes, 6);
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
  assert.match(read("./TakeoffItemsPanel.tsx"), /logExport\("takeoff-summary-xlsx"/);
  assert.match(read("./TakeoffItemsPanel.tsx"), /logExport\("takeoff-evidence-csv"/);
  assert.match(read("./TakeoffItemsPanel.tsx"), /logExport\("takeoff-evidence-xlsx"/);
  assert.match(read("./Studio.tsx"), /logExport\("evidence-manifest"/);
  assert.match(read("./Studio.tsx"), /<ExportLogPanel \/>/);
  assert.match(read("./Studio.tsx"), /handover: \{ electrical: electricalHandover \}/);
  assert.match(read("./architect/ArchitectSheets.tsx"), /logExport\("sheet-pdf"/);
  for (const kind of ["architect-dxf", "architect-dwg", "architect-ifc", "architect-geojson", "architect-landxml"]) assert.match(read("./architect/ArchitectCadExchange.tsx"), new RegExp(`logExport\\("${kind}"`));
  assert.match(read("./pricing/PriceBookPanel.tsx"), /logExport\("priced-worksheet-csv"/);
  assert.match(read("./pricing/PriceBookPanel.tsx"), /logExport\("priced-worksheet-xlsx"/);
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

// ---------------------------------------------------------------------------------------------------------------------------------
// Q-10 (second slice): the declared checker and limitations are frozen into every logged export, and say when the source moved on afterwards.
// ---------------------------------------------------------------------------------------------------------------------------------
const REVS = { project: 3, design: 2, "price-books": 1 };
const NOW = new Date("2026-10-27T03:00:00Z");

test("the export sign-off follows the same rules as the drawing issue sign-off: both or neither, tidied, limited in length", () => {
  const table: Array<[string, string]> = [["", ""], ["  ", " "], ["A. Checker", ""], ["", "Geometry only"], ["  A.  Checker ", " Geometry   only "], ["x".repeat(120), "y"], ["x".repeat(121), "y"], ["x", "y".repeat(500)], ["x", "y".repeat(501)]];
  for (const [checker, limitations] of table) {
    let issue: ReturnType<typeof normaliseSignOff> | "refused", mine: ReturnType<typeof normaliseExportSignOff> | "refused";
    try { issue = normaliseSignOff(checker, limitations); } catch { issue = "refused"; }
    try { mine = normaliseExportSignOff(checker, limitations); } catch { mine = "refused"; }
    assert.deepEqual(mine, issue, JSON.stringify([checker.slice(0, 12), limitations.slice(0, 12)]));
  }
  assert.throws(() => normaliseExportSignOff("A. Checker", ""), /State what this check does not cover, or clear the checker name\./);
  assert.throws(() => normaliseExportSignOff("", "Geometry only"), /Name who checked, or clear the declared limitations\./);
  assert.equal(SIGN_OFF_CHECKER_MAX, 120);
  assert.equal(SIGN_OFF_LIMITATIONS_MAX, 500);
});

test("a saved sign-off is read back per project; blank clears it; one half is refused and nothing changes; hostile bytes read as none", () => {
  const s = store();
  assert.equal(readSignOff(s, "job-1"), null);
  const refused = saveSignOff(s, "job-1", "A. Checker", "", REVS, NOW);
  assert.deepEqual(refused, { ok: false, error: "State what this check does not cover, or clear the checker name." });
  assert.equal(readSignOff(s, "job-1"), null, "nothing was written");
  const saved = saveSignOff(s, "job-1", "  A.  Checker ", " Geometry only; not structural ", REVS, NOW);
  assert.equal(saved.ok, true);
  assert.deepEqual(readSignOff(s, "job-1"), { checker: "A. Checker", limitations: "Geometry only; not structural", signedAt: "2026-10-27T03:00:00.000Z", revisions: REVS });
  assert.equal(readSignOff(s, "job-2"), null, "another project has none");
  assert.deepEqual(saveSignOff(s, "job-1", "", "", REVS, NOW), { ok: true, signOff: null });
  assert.equal(readSignOff(s, "job-1"), null, "blank clears it");
  const hostile = store({ [exportLogKey("job-1")]: "{not json" }), foreign = store({ [exportLogKey("job-1")]: JSON.stringify({ projectId: "job-9", entries: [], signOff: { checker: "x", limitations: "y", signedAt: NOW.toISOString(), revisions: {} } }) });
  assert.equal(readSignOff(hostile, "job-1"), null);
  assert.equal(readSignOff(foreign, "job-1"), null, "a sign-off recorded for another project is not used");
  assert.equal(saveSignOff(hostile, "job-1", "A. Checker", "Geometry only", REVS, NOW).ok, true, "a sign-off can be saved over unreadable log bytes");
  assert.ok(Object.keys(hostile.dump()).some(k => k.startsWith(exportLogKey("job-1") + ":recovery:")), "the unreadable bytes were kept aside first");
  assert.equal(readSignOff(hostile, "job-1")?.checker, "A. Checker");
  const full = { getItem: () => null, setItem: () => { throw Error("QuotaExceededError"); } };
  const failed = saveSignOff(full, "job-1", "A. Checker", "Geometry only", REVS, NOW);
  assert.equal(failed.ok, false);
  assert.match(failed.ok ? "" : failed.error, /The sign-off was not saved: this browser's storage is full or unavailable/);
});

test("an export freezes the sign-off in force when it was made; changing the sign-off later does not rewrite earlier entries", async () => {
  const s = store();
  await recordExport(s, "job-1", { kind: "takeoff-summary-csv", filename: "a.csv", revision: 3, data: "a" });
  saveSignOff(s, "job-1", "A. Checker", "Geometry only", REVS, NOW);
  await recordExport(s, "job-1", { kind: "architect-dxf", filename: "d.dxf", revision: 2, data: "b" });
  saveSignOff(s, "job-1", "B. Reviewer", "Quantities only", { ...REVS, design: 4 }, new Date("2026-10-28T03:00:00Z"));
  await recordExport(s, "job-1", { kind: "architect-dxf", filename: "d.dxf", revision: 4, data: "c" });
  const log = readExportLog(s, "job-1");
  assert.deepEqual(log.map(e => e.signOff?.checker ?? null), ["B. Reviewer", "A. Checker", null], "newest first: the unsigned export stays unsigned");
  assert.equal(log[1].signOff?.limitations, "Geometry only");
  saveSignOff(s, "job-1", "", "", REVS, NOW);
  await recordExport(s, "job-1", { kind: "sheet-pdf", filename: "A-101.pdf", revision: 4, data: "d" });
  assert.equal("signOff" in readExportLog(s, "job-1")[0], false, "a cleared sign-off leaves no key on the new entry");
  assert.equal(readExportLog(s, "job-1")[1].signOff?.checker, "B. Reviewer", "earlier entries keep what they were made with");
});

test("an entry with a malformed sign-off is not trusted: the log keeps the raw bytes aside before it replaces them", async () => {
  const good = { id: "x", kind: "sheet-pdf", filename: "a.pdf", at: "2026-10-24T00:00:00.000Z", basis: "design", revision: 1, sha256: "a".repeat(64), bytes: 1 };
  const s = store({ [exportLogKey("job-1")]: JSON.stringify({ projectId: "job-1", entries: [{ ...good, signOff: { checker: 7, limitations: "y" } }] }) });
  assert.deepEqual(readExportLog(s, "job-1"), []);
  assert.equal(await recordExport(s, "job-1", { kind: "sheet-pdf", filename: "b.pdf", revision: 1, data: "z" }), true);
  assert.equal(readExportLog(s, "job-1").length, 1);
});

test("the sign-off status says signed, signed but the source moved on, signed with no revision recorded, or not signed", () => {
  const base = { id: "x", kind: "architect-dxf" as const, filename: "d.dxf", at: "2026-10-27T03:00:00.000Z", basis: "design" as const, sha256: "a".repeat(64), bytes: 1 };
  const signOff = { checker: "A. Checker", limitations: "Geometry only", signedAt: "2026-10-27T03:00:00.000Z", revisions: { design: 2 } };
  assert.deepEqual(signOffStatus({ ...base, revision: 2 }), { state: "unsigned", text: "No professional sign-off recorded for this export." });
  assert.deepEqual(signOffStatus({ ...base, revision: 2, signOff }), { state: "signed", text: "Checked by A. Checker (typed, not verified), signed 2026-10-27 at architectural design revision 2. Declared limitations: Geometry only" });
  assert.deepEqual(signOffStatus({ ...base, revision: 5, signOff }), { state: "signed-earlier", text: "Checked by A. Checker (typed, not verified), signed 2026-10-27 at architectural design revision 2, but this export was made from revision 5: the sign-off may not cover the changes since. Declared limitations: Geometry only" });
  const priced: ExportEntry = { ...base, basis: "price-books", kind: "priced-worksheet-csv", revision: 1, signOff };
  assert.equal(signOffStatus(priced).state, "signed-unknown");
  assert.match(signOffStatus(priced).text, /the price books revision it covers was not recorded/);
});

test("Evidence & exports lists the sign-off with each export and has the form to set it", () => {
  const panel = readFileSync(new URL("./ExportLogPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /aria-label="Sign-off for exports"/);
  assert.match(panel, /signOffStatus\(entry\)/);
  assert.match(panel, /saveSignOff\(/);
});

test("a sign-off record is trusted only when every field is sound", () => {
  const sound = { checker: "A. Checker", limitations: "Geometry only", signedAt: "2026-10-27T03:00:00.000Z", revisions: { design: 2 } };
  assert.equal(validSignOff(sound), true);
  const bad: Array<[string, unknown]> = [
    ["a checker that is not text", { ...sound, checker: 7 }], ["a blank checker", { ...sound, checker: "  " }], ["a checker over 120 characters", { ...sound, checker: "x".repeat(121) }],
    ["limitations that are not text", { ...sound, limitations: null }], ["blank limitations", { ...sound, limitations: "" }], ["limitations over 500 characters", { ...sound, limitations: "y".repeat(501) }],
    ["a date that is not a date", { ...sound, signedAt: "yesterday" }], ["revisions that are not an object", { ...sound, revisions: [2] }], ["a revision for a basis that does not exist", { ...sound, revisions: { nonsense: 2 } }],
    ["a revision that is not a whole number", { ...sound, revisions: { design: 2.5 } }], ["a negative revision", { ...sound, revisions: { design: -1 } }], ["nothing at all", null],
  ];
  for (const [what, value] of bad) assert.equal(validSignOff(value), false, what);
});

test("the sign-off lives in the export log record: saving it keeps the entries, recording an export keeps it, and no key of its own is written", async () => {
  const s = store();
  await recordExport(s, "job-1", { kind: "takeoff-summary-csv", filename: "a.csv", revision: 3, data: "a" });
  assert.equal(saveSignOff(s, "job-1", "A. Checker", "Geometry only", REVS, NOW).ok, true);
  assert.equal(readExportLog(s, "job-1").length, 1, "saving a sign-off did not drop the entry");
  await recordExport(s, "job-1", { kind: "sheet-pdf", filename: "A-101.pdf", revision: 2, data: "b" });
  assert.equal(readSignOff(s, "job-1")?.checker, "A. Checker", "recording an export did not drop the sign-off");
  assert.deepEqual(Object.keys(s.dump()), [exportLogKey("job-1")], "one key, the export log record");
});

test("only revisions that could be read are stored with a sign-off; an unreadable one is left out, never guessed", () => {
  const s = store();
  assert.equal(saveSignOff(s, "job-1", "A. Checker", "Geometry only", { project: 3, design: null, "price-books": Number.NaN, "electrical-drafts": -1 }, NOW).ok, true);
  assert.deepEqual(readSignOff(s, "job-1")?.revisions, { project: 3 });
  assert.equal(saveSignOff(s, "job-1", "A. Checker", "Geometry only", { project: 2.5, design: 0 }, NOW).ok, true);
  assert.deepEqual(readSignOff(s, "job-1")?.revisions, { design: 0 }, "a fraction is dropped, zero is a real revision");
});
