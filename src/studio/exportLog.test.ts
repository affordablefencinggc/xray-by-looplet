import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXPORT_BASIS, EXPORT_LOG_LIMIT, exportLogKey, exportStatus, readExportLog, recordExport, sha256OfBytes, type ExportEntry } from "./exportLog.ts";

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
