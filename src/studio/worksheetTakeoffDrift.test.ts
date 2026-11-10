import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyPriceBookLibrary } from "./pricing/priceBooks.ts";
import { addTypedPricedLine } from "./pricing/typedRate.ts";
import { type TakeoffQuantityOffer, withModelWallOffers } from "./pricing/takeoffQuantities.ts";
import { EXPORT_BASIS } from "./exportLog.ts";
import { createDefaultJob } from "./domain.ts";
import {
  WORKSHEET_EXPORT_KINDS, consistencyHeadline, takeoffOffersWhenReady, worksheetConsistencySection, worksheetDriftNote, worksheetTakeoffDrift,
} from "./worksheetTakeoffDrift.ts";

// Q-07 (fix A, chief GO 2026-11-10 after the Q-07 analysis, proof/growth/2026-11-10-q07-analysis): a priced worksheet line remembers the takeoff item its quantity came from, and the worksheet screen and the quote already say when the takeoff has moved. The
// Exports list judged a worksheet export only by the price-book revision, and the "Drawing, model and quantity check" panel did not look at the worksheet, so after a run was shortened both said everything was fine. These tests pin the pure rules (what counts as behind,
// what cannot be checked and must SAY so, the words) and that the two panels use them as a note only: the export's own Current or Out of date state is never changed.
const ids = () => { let n = 0; return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` as ReturnType<typeof crypto.randomUUID>; };
const opts = () => ({ today: "2026-11-10", now: "2026-11-10T01:00:00.000Z", makeId: ids() });
const offer = (itemId: string, label: string, unit: "m" | "m2" | "each", quantity: string): TakeoffQuantityOffer => ({ itemId, label, unit, quantity, basis: "as measured" });
async function library(...lines: { description: string; unit: string; quantity: string; takeoff?: { itemId: string; label: string; unit: string; quantity: string } }[]) {
  const o = opts();
  let current = emptyPriceBookLibrary("job");
  for (const line of lines) current = (await addTypedPricedLine(current, { description: line.description, unit: line.unit, rate: "20", quantity: line.quantity, ...(line.takeoff ? { takeoff: line.takeoff } : {}) }, o)).library;
  return current;
}
const wallA = { description: "Measured wall A", unit: "m", quantity: "5", takeoff: { itemId: "run-a", label: "Measured wall A", unit: "m", quantity: "5" } };
const wallB = { description: "Measured wall B", unit: "m", quantity: "4", takeoff: { itemId: "run-b", label: "Measured wall B", unit: "m", quantity: "4" } };
const model = { description: "Walls (3D model)", unit: "m", quantity: "9.8", takeoff: { itemId: "model:walls", label: "Walls (3D model)", unit: "m", quantity: "9.8" } };
const part = (type: string, label: string) => ({ type, label });
const wallModel = (...labels: string[]) => ({ kind: "plan-trace", parts: labels.map(label => part("wall", label)) });

test("no library, an empty worksheet and lines with no takeoff link have nothing to compare, with or without the takeoff", async () => {
  assert.deepEqual(worksheetTakeoffDrift(null, [offer("run-a", "Measured wall A", "m", "5")]), { state: "no-links" });
  assert.deepEqual(worksheetTakeoffDrift(await library(), []), { state: "no-links" });
  const typed = await library({ description: "Lining", unit: "m2", quantity: "4" });
  assert.deepEqual(worksheetTakeoffDrift(typed, []), { state: "no-links" });
  assert.deepEqual(worksheetTakeoffDrift(typed, null), { state: "no-links" }, "nothing is linked, so it does not matter that the takeoff is unavailable");
});

test("a linked line that still matches the takeoff is current", async () => {
  const drift = worksheetTakeoffDrift(await library(wallA, wallB), [offer("run-a", "Measured wall A", "m", "5"), offer("run-b", "Measured wall B", "m", "4")]);
  assert.deepEqual(drift, { state: "current", linked: 2 });
});

test("a linked line whose takeoff quantity moved is behind, with what it was priced at and what the takeoff says now", async () => {
  const drift = worksheetTakeoffDrift(await library(wallA, wallB), [offer("run-a", "Measured wall A", "m", "4"), offer("run-b", "Measured wall B", "m", "4")]);
  assert.equal(drift.state, "behind");
  if (drift.state !== "behind") return;
  assert.equal(drift.linked, 2);
  assert.equal(drift.unchecked, 0);
  assert.deepEqual(drift.behind.map(l => [l.label, l.was, l.now, l.unit, l.why]), [["Measured wall A", "5", "4", "m", "changed"]]);
});

test("a changed unit is behind too, and so is an item the takeoff no longer counts or holds for overlap review", async () => {
  const lib = await library(wallA, wallB);
  const unit = worksheetTakeoffDrift(lib, [offer("run-a", "Measured wall A", "m2", "5"), offer("run-b", "Measured wall B", "m", "4")]);
  assert.equal(unit.state, "behind");
  const gone = worksheetTakeoffDrift(lib, [offer("run-b", "Measured wall B", "m", "4")]);
  assert.equal(gone.state, "behind");
  if (gone.state !== "behind") return;
  assert.deepEqual(gone.behind.map(l => [l.label, l.why, l.now]), [["Measured wall A", "missing", null]]);
  assert.match(gone.behind[0].sentence, /The takeoff has no counted quantity for Measured wall A any more\./);
});

test("a line priced from the 3D model while the model is not open cannot be checked: it says so in words and is never called current", async () => {
  const lib = await library(wallA, model);
  const offers = [offer("run-a", "Measured wall A", "m", "5")];
  const closed = worksheetTakeoffDrift(lib, withModelWallOffers(offers, null));
  assert.equal(closed.state, "cannot-check");
  if (closed.state !== "cannot-check") return;
  assert.equal(closed.reason, "model-closed");
  assert.equal(closed.checked, 1, "the other linked line was checked and matches");
  const words = worksheetDriftNote(closed, { kind: "priced-worksheet-csv" }, "current") ?? "";
  assert.match(words, /Cannot check/);
  assert.match(words, /3D model/);
  assert.match(words, /open Visualise/i);
  // the sentence about the other, checked line may say it matches; the sentence about the unchecked line may not
  const aboutUnchecked = words.replace(/ The other .*$/, "");
  assert.match(words, /The other 1 linked line was checked and matches the takeoff\./);
  assert.doesNotMatch(aboutUnchecked, /match|current|up to date|still the same/i, "an unchecked line is never reported as fine");
  const section = worksheetConsistencySection(closed);
  assert.equal(section.status, "unknown");
  assert.doesNotMatch(section.summary, /agree|match|current|up to date/i);
  assert.doesNotMatch(section.findings.map(f => f.message).join(" ").replace(/ The other .*$/, ""), /agree|match|current|up to date/i);
  // with the model open and the same wall length it is current; with another length it is behind
  assert.equal(worksheetTakeoffDrift(lib, withModelWallOffers(offers, wallModel("5000 mm wall", "4800 mm wall"))).state, "current");
  const moved = worksheetTakeoffDrift(lib, withModelWallOffers(offers, wallModel("5000 mm wall", "3000 mm wall")));
  assert.equal(moved.state, "behind");
});

test("when the takeoff itself cannot be read (the drawing is not open and verified) a linked worksheet cannot be checked", async () => {
  const drift = worksheetTakeoffDrift(await library(wallA), null);
  assert.deepEqual(drift, { state: "cannot-check", linked: 1, reason: "takeoff-unavailable", checked: 0 });
  const words = worksheetDriftNote(drift, { kind: "priced-worksheet-xlsx" }, "current") ?? "";
  assert.match(words, /Cannot check this worksheet against the takeoff/);
  assert.match(words, /not open and verified/);
  assert.doesNotMatch(words, /match|current|up to date/i);
});

test("behind and unchecked together: the note says both", async () => {
  const lib = await library(wallA, model);
  const drift = worksheetTakeoffDrift(lib, [offer("run-a", "Measured wall A", "m", "4")]);
  assert.equal(drift.state, "behind");
  if (drift.state !== "behind") return;
  assert.equal(drift.unchecked, 1);
  const words = worksheetDriftNote(drift, { kind: "priced-worksheet-csv" }, "current") ?? "";
  assert.match(words, /1 of 2 linked lines is out of date/);
  assert.match(words, /Cannot check 1 line priced from the 3D model/);
});

test("the export note: wording for one line and for many, names capped at three, in the unit the person reads", async () => {
  const names = ["A", "B", "C", "D", "E"].map((n, i) => ({ description: "Wall " + n, unit: "m", quantity: String(10 + i), takeoff: { itemId: "run-" + n, label: "Wall " + n, unit: "m", quantity: String(10 + i) } }));
  const lib = await library(...names);
  const all = worksheetTakeoffDrift(lib, names.map((n, i) => offer(n.takeoff.itemId, n.takeoff.label, "m", String(20 + i))));
  const words = worksheetDriftNote(all, { kind: "priced-worksheet-csv" }, "current") ?? "";
  assert.match(words, /5 of 5 linked lines are out of date/);
  assert.match(words, /Wall A is priced at 10 m; the takeoff now says 20 m\./);
  assert.match(words, /Wall C is priced at 12 m; the takeoff now says 22 m\./);
  assert.doesNotMatch(words, /Wall D/, "only the first three are named");
  assert.match(words, /2 more lines not named here\./);
  assert.match(words, /Open Estimate > Priced worksheet to update them\. This file holds the old quantities\./);
  const one = worksheetDriftNote(worksheetTakeoffDrift(await library(wallA), [offer("run-a", "Measured wall A", "m", "4")]), { kind: "priced-worksheet-csv" }, "current") ?? "";
  assert.equal(one, "The takeoff has changed since this worksheet was priced: 1 of 1 linked line is out of date. Measured wall A is priced at 5 m; the takeoff now says 4 m. Open Estimate > Priced worksheet to update it. This file holds the old quantity.");
  const feet = worksheetDriftNote(worksheetTakeoffDrift(await library(wallA), [offer("run-a", "Measured wall A", "m", "4")]), { kind: "priced-worksheet-csv" }, "current", (quantity, unit) => `${(Number(quantity) * 3.28084).toFixed(2)} ${unit === "m" ? "ft" : unit}`) ?? "";
  assert.match(feet, /priced at 16\.40 ft; the takeoff now says 13\.12 ft/);
});

test("the note belongs to worksheet exports that are Current, nothing else: other kinds, Out of date and Cannot tell entries get none", async () => {
  const behind = worksheetTakeoffDrift(await library(wallA), [offer("run-a", "Measured wall A", "m", "4")]);
  for (const kind of ["priced-worksheet-csv", "priced-worksheet-xlsx"]) assert.ok(worksheetDriftNote(behind, { kind }, "current"), kind);
  assert.equal(worksheetDriftNote(behind, { kind: "priced-worksheet-csv" }, "out-of-date"), null, "an Out of date file is already marked; the new note is about a file that holds the worksheet as it is now");
  assert.equal(worksheetDriftNote(behind, { kind: "priced-worksheet-csv" }, "unknown"), null);
  for (const kind of ["takeoff-summary-csv", "takeoff-evidence-csv", "evidence-manifest", "sheet-pdf", "architect-dxf", "electrical-summary-csv"]) assert.equal(worksheetDriftNote(behind, { kind }, "current"), null, kind);
  const current = worksheetTakeoffDrift(await library(wallA), [offer("run-a", "Measured wall A", "m", "5")]);
  assert.equal(worksheetDriftNote(current, { kind: "priced-worksheet-csv" }, "current"), null, "nothing to say when the worksheet matches the takeoff");
  assert.equal(worksheetDriftNote({ state: "no-links" }, { kind: "priced-worksheet-csv" }, "current"), null);
});

test("the set of worksheet export kinds is exactly the kinds judged by the price-book revision, so a new one cannot be forgotten", () => {
  const priced = Object.entries(EXPORT_BASIS).filter(([, basis]) => basis === "price-books").map(([kind]) => kind).sort();
  assert.deepEqual([...WORKSHEET_EXPORT_KINDS].sort(), priced);
});

test("the consistency section: one finding per line that is behind, an agree section when all match, none when nothing is linked", async () => {
  const lib = await library(wallA, wallB);
  const behind = worksheetConsistencySection(worksheetTakeoffDrift(lib, [offer("run-a", "Measured wall A", "m", "4"), offer("run-b", "Measured wall B", "m", "3")]));
  assert.equal(behind.status, "differ");
  assert.deepEqual(behind.findings.map(f => [f.code, f.state]), [["worksheet-behind-takeoff", "differ"], ["worksheet-behind-takeoff", "differ"]]);
  assert.match(behind.summary, /2 of 2 priced lines are out of date with the takeoff/);
  assert.match(behind.findings[0].message, /Measured wall A is priced at 5 m; the takeoff now says 4 m\./);
  const agree = worksheetConsistencySection(worksheetTakeoffDrift(lib, [offer("run-a", "Measured wall A", "m", "5"), offer("run-b", "Measured wall B", "m", "4")]));
  assert.equal(agree.status, "agree");
  assert.match(agree.summary, /Each of the 2 worksheet lines priced from the takeoff still matches it\./);
  assert.deepEqual(agree.findings, []);
  const none = worksheetConsistencySection({ state: "no-links" });
  assert.equal(none.status, "none");
  assert.match(none.summary, /No worksheet line is priced from the takeoff/);
});

test("the headline counts the worksheet's lines as disagreements, keeps the old sentence when nothing is wrong, and names a part that could not be checked", async () => {
  const lib = await library(wallA, wallB);
  const current = worksheetTakeoffDrift(lib, [offer("run-a", "Measured wall A", "m", "5"), offer("run-b", "Measured wall B", "m", "4")]);
  assert.equal(consistencyHeadline(0, current), "Nothing found out of step between the saved records.", "unchanged for a project with nothing wrong, as the older journeys assert");
  assert.equal(consistencyHeadline(0, { state: "no-links" }), "Nothing found out of step between the saved records.");
  const behind = worksheetTakeoffDrift(lib, [offer("run-a", "Measured wall A", "m", "4"), offer("run-b", "Measured wall B", "m", "3")]);
  assert.equal(consistencyHeadline(0, behind), "2 disagreements found between the saved records.");
  assert.equal(consistencyHeadline(1, behind), "3 disagreements found between the saved records.");
  assert.equal(consistencyHeadline(1, current), "1 disagreement found between the saved records.");
  const unchecked = worksheetTakeoffDrift(await library(wallA), null);
  assert.equal(consistencyHeadline(0, unchecked), "Nothing found out of step between the saved records, but the priced worksheet could not be checked against the takeoff.");
  assert.equal(consistencyHeadline(2, unchecked), "2 disagreements found between the saved records, and the priced worksheet could not be checked against the takeoff.");
});

test("the takeoff is read only when the drawing is open and verified, as Studio does for the priced worksheet", () => {
  const now = "2026-11-10T00:00:00.000Z";
  const base = createDefaultJob(now);
  const doc = { id: "doc-1", name: "Plan.svg", kind: "svg" as const, importedAt: now, pageCount: 1, sha256: "a".repeat(64), source: "web" as const };
  const job = { ...base, id: "job-1", documents: [doc], activeDocumentId: doc.id };
  const ready = { persistenceHydrated: true, activePlanProjectId: "job-1", activePlanBinary: { documentId: "doc-1", sha256: "a".repeat(64) }, documentState: "ready" };
  assert.ok(Array.isArray(takeoffOffersWhenReady(job, ready)), "a verified open drawing gives the offers (an empty takeoff gives an empty list, not null)");
  assert.equal(takeoffOffersWhenReady(job, { ...ready, persistenceHydrated: false }), null);
  assert.equal(takeoffOffersWhenReady(job, { ...ready, activePlanProjectId: "another" }), null);
  assert.equal(takeoffOffersWhenReady(job, { ...ready, activePlanBinary: null }), null);
  assert.equal(takeoffOffersWhenReady(job, { ...ready, activePlanBinary: { documentId: "doc-2", sha256: "a".repeat(64) } }), null);
  assert.equal(takeoffOffersWhenReady(job, { ...ready, activePlanBinary: { documentId: "doc-1", sha256: "b".repeat(64) } }), null);
  assert.equal(takeoffOffersWhenReady(job, { ...ready, documentState: "loading" }), null);
  assert.equal(takeoffOffersWhenReady({ ...job, activeDocumentId: "none" }, ready), null);
  const sample = { ...job, documents: [{ ...doc, source: "sample" as const, sha256: null }] };
  assert.ok(Array.isArray(takeoffOffersWhenReady(sample, { ...ready, activePlanBinary: null, documentState: "loading" })), "a sample drawing needs no file");
});

test("the readiness rule is the one Studio.tsx uses for the priced worksheet (a change there shows up here)", () => {
  const studio = readFileSync(new URL("./Studio.tsx", import.meta.url), "utf8");
  const at = studio.indexOf("const takeoffOffers = useMemo(() => {");
  assert.ok(at > 0, "Studio computes the takeoff offers for the worksheet");
  const block = studio.slice(at, studio.indexOf("[s.job, s.persistenceHydrated", at));
  for (const term of ["s.persistenceHydrated", 'document.source === "sample"', "document.sha256", "s.activePlanProjectId === s.job.id", "s.activePlanBinary?.documentId === document.id", "s.activePlanBinary.sha256 === document.sha256", 's.assetReadiness.document.state === "ready"', "takeoffQuantityOffers(computeTakeoffTotals(s.job, listTakeoffMeasurements(s.job, { sourceReady: true })))"])
    assert.ok(block.includes(term), "Studio's guard still holds: " + term);
});

// The panels: a note only. The export's own state is never changed by it, and the old text of the consistency headline is kept.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("ExportLogPanel adds the note under a Current worksheet export and leaves the entry's own state alone", () => {
  const panel = read("./ExportLogPanel.tsx");
  assert.match(panel, /from "\.\/worksheetTakeoffDrift/, "uses the module");
  assert.match(panel, /worksheetDriftNote\(/);
  assert.match(panel, /data-export-takeoff-drift/);
  assert.match(panel, /data-export-state=\{status\.state\}/, "the entry's data-export-state is still the export's own status");
  assert.doesNotMatch(panel, /data-export-state=\{(?!status\.state)/, "nothing else sets the entry's state");
  assert.match(panel, /useSourceModelParts\(\)/, "the 3D model's offers are added the way the worksheet screen adds them, so a model-linked line is checked while the model is open");
  assert.doesNotMatch(panel, /recordExport|logExport|saveSignOff\([^)]*drift/i, "display only: the panel writes nothing because of the note");
});

test("ConsistencyPanel adds a worksheet section and keeps the headline's old sentences", () => {
  const panel = read("./ConsistencyPanel.tsx");
  assert.match(panel, /from "\.\/worksheetTakeoffDrift/);
  assert.match(panel, /data-consistency-section="worksheet"/);
  assert.match(panel, /consistencyHeadline\(/);
  assert.match(panel, /This compares the design, its material register lines, the latest issued drawing set and issued quotes with each other\./, "the panel's existing sentence is kept");
  assert.match(panel, /priced worksheet with the takeoff/, "and says it now also compares the worksheet");
  assert.doesNotMatch(panel, /\.setItem\(|\.removeItem\(|recordExport|logExport|saveSignOff|updateLineFromTakeoff|unlinkTakeoffLine/, "display only: the panel writes nothing and changes no worksheet line");
});

test("the note's style sheet is imported by the Exports list and uses only colours the list already has", () => {
  assert.match(read("./ExportLogPanel.tsx"), /import "\.\/worksheetTakeoffDrift\.css";/);
  const css = read("./worksheetTakeoffDrift.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const known = read("./exportLog.css");
  for (const color of css.match(/#[0-9a-fA-F]{6}/g) ?? []) assert.ok(known.includes(color), `${color} is a colour the Exports list already uses`);
});
