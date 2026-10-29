import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { calculateHvacSchedules, createHvacPackage, hvacPackageCsv, hvacPackagePdf, issueHvacPackage, readHvacHistory, recordHvacPackage, reviewHvacPackage, saveHvacDraft, verifyHvacPackage } from "./hvacSchedules.ts";
const input = () => ({ reference: "M-102", evidence: "declared", occupancy: "residential", nodes: [
  { id: "AHU", zone: "West", kind: "equipment", x: 0, y: 3, z: 0, designAirflowLs: 100, equipmentTag: "=UNSAFE()" },
  { id: "D1", zone: "East", kind: "diffuser", x: 5, y: 3, z: 0, designAirflowLs: null, equipmentTag: "" }],
  edges: [{ id: "S1", from: "AHU", to: "D1", shape: "rectangular", widthM: .2, heightM: .1, insulationM: 0, availablePlenumM: null, airflowLs: 140, pressureAllowancePaPerM: 1.5 }], beams: [] });
test("airflow conversion and occupancy-specific project thresholds", () => { const n = input(); assert.ok(Math.abs(calculateHvacSchedules(n).airflow[0].velocityMs! - 7) < 1e-12); assert.equal(calculateHvacSchedules(n).airflow[0].velocityStatus, "review-noise"); n.occupancy = "commercial"; assert.equal(calculateHvacSchedules(n).airflow[0].velocityStatus, "within-project-threshold"); });
test("commissioning tolerance and unknowns never fabricate measured results", () => { const s = calculateHvacSchedules(input()); assert.equal(s.commissioning[0].minimumLs, 90); assert.ok(Math.abs(s.commissioning[0].maximumLs! - 110) < 1e-10); assert.equal(s.commissioning[1].minimumLs, null); assert.equal(s.commissioning[0].measuredLs, null); assert.equal(s.airflow[0].pressureAllowancePa, 7.5); });
test("missing airflow and pressure operands remain unknown", () => { const n = input(); const s = calculateHvacSchedules({ ...n, edges: [{ ...n.edges[0], airflowLs: null, pressureAllowancePaPerM: null }] }); assert.equal(s.airflow[0].velocityMs, null); assert.equal(s.airflow[0].pressureAllowancePa, null); });
test("sealed draft rejects tampered network, computed schedule and delivery identity", async () => { const p = await createHvacPackage(input(), "project-test", null); await verifyHvacPackage(p); assert.match(p.delivery.contentSha256, /^[a-f0-9]{64}$/); for (const mutate of [(x: typeof p) => { x.content.network.reference = "other"; }, (x: typeof p) => { x.content.schedules.commissioning[0].designLs = 1; }, (x: typeof p) => { x.delivery.projectId = "other"; }]) { const copy = structuredClone(p); mutate(copy); await assert.rejects(verifyHvacPackage(copy)); } });
test("CSV escapes formula prefixes, retains unknown and seal; PDF is readable", async () => { const p = await createHvacPackage(input(), "project-test", null); const csv = await hvacPackageCsv(p); assert.ok(csv.includes("'=UNSAFE()")); assert.ok(csv.includes('"unknown"')); assert.ok(csv.includes(p.delivery.contentSha256)); const pdf = await PDFDocument.load(await hvacPackagePdf(p)); assert.ok(pdf.getPageCount() > 0); });

const pipeInput = () => { const n = input(); return { ...n, nodes: n.nodes.map((node, i) => ({ ...node, kind: i === 0 ? "pump" : "pipe-terminal", designPipeFlowLs: i === 0 ? 2 : null })), edges: n.edges.map(edge => ({ ...edge, service: "pipe", shape: "round", widthM: .12, innerDiameterM: .1, pipeFlowLs: 2 })) }; };
test("pipe velocity uses bore and separate liquid flow, never inherited airflow or noise thresholds", () => {
  const s = calculateHvacSchedules(pipeInput()); assert.equal(s.airflow.length, 0); assert.equal(s.pipeFlow.length, 1);
  assert.ok(Math.abs(s.pipeFlow[0].velocityMs! - .002 / (Math.PI * .1 ** 2 / 4)) < 1e-12);
  assert.equal(s.pipeFlow[0].status, "no-pipe-design-limit"); assert.equal(s.commissioning[0].designLs, 2); assert.equal(s.commissioning[0].minimumLs, 1.8); assert.equal(s.commissioning[0].service, "pipe");
  assert.equal(s.commissioning[1].designLs, null); assert.equal(s.commissioning[0].measuredLs, null);
});
test("unknown pipe flow or bore withholds velocity even when legacy airflow is populated", () => {
  for (const field of ["pipeFlowLs", "innerDiameterM"] as const) { const n = pipeInput(); const s = calculateHvacSchedules({ ...n, edges: [{ ...n.edges[0], [field]: null }] }); assert.equal(s.pipeFlow[0].velocityMs, null); }
});
test("a declared measurement is judged against the plus or minus 10 percent range", () => {
  const within = { ...input(), nodes: input().nodes.map((node, index) => ({ ...node, measuredLs: index === 0 ? 100 : 0 })) };
  const inside = calculateHvacSchedules(within);
  assert.equal(inside.commissioning[0].status, "within-tolerance");
  assert.equal(inside.commissioning[0].measuredLs, 100);
  assert.equal(inside.commissioning[1].status, "unknown");
  const outside = { ...input(), nodes: input().nodes.map(node => ({ ...node, measuredLs: 120 })) };
  assert.equal(calculateHvacSchedules(outside).commissioning[0].status, "outside-tolerance");
  assert.equal(calculateHvacSchedules(input()).commissioning[0].status, "not-tested");
});
test("review and issue keep the same content seal and cannot skip a step", async () => {
  const draft = await createHvacPackage(input(), "project-test", null);
  await assert.rejects(reviewHvacPackage(draft, "2026-09-23T00:00:00.000Z"));
  const saved = await saveHvacDraft(draft);
  const reviewed = await reviewHvacPackage(saved, "2026-09-23T00:00:00.000Z");
  const issued = await issueHvacPackage(reviewed, "2026-09-23T01:00:00.000Z");
  assert.equal(saved.delivery.state, "saved-draft");
  assert.equal(reviewed.delivery.state, "reviewed-estimate");
  assert.equal(issued.delivery.state, "issued-deliverable");
  assert.equal(issued.delivery.contentSha256, draft.delivery.contentSha256);
  assert.equal(issued.delivery.reviewedAt, "2026-09-23T00:00:00.000Z");
  assert.equal(issued.delivery.issuedAt, "2026-09-23T01:00:00.000Z");
  await verifyHvacPackage(issued);
  const tampered = structuredClone(saved); tampered.content.network.reference = "changed";
  await assert.rejects(reviewHvacPackage(tampered, "2026-09-23T00:00:00.000Z"));
});
test("pipe CSV, sealed JSON and PDF retain service, both diameters and separate unknowns", async () => {
  const p = await createHvacPackage(pipeInput(), "pipe-project", null); await verifyHvacPackage(p);
  const csv = await hvacPackageCsv(p); for (const text of ["Pipe run", "Outside diameter m", "Inside diameter m", "Pipe flow L/s", '"pipe"', "no-pipe-design-limit"]) assert.ok(csv.includes(text));
  assert.ok((await PDFDocument.load(await hvacPackagePdf(p))).getPageCount() > 0);
  const tampered = structuredClone(p); tampered.content.network.edges[0].pipeFlowLs = 9; await assert.rejects(verifyHvacPackage(tampered));
});

test("saved HVAC delivery history survives serialization and freezes issues across revised networks", async () => {
  const draft = await createHvacPackage(input(), "history-project", null, "2026-09-23T00:00:00.000Z");
  const saved = await saveHvacDraft(draft), reviewed = await reviewHvacPackage(saved, "2026-09-23T01:00:00.000Z"), issued = await issueHvacPackage(reviewed, "2026-09-23T02:00:00.000Z");
  let raw = await recordHvacPackage(undefined, saved); raw = await recordHvacPackage(raw, reviewed); raw = await recordHvacPackage(raw, issued);
  assert.deepEqual(await readHvacHistory(raw, "history-project"), [issued]);
  await assert.rejects(recordHvacPackage(raw, reviewed), /frozen/);
  await assert.rejects(readHvacHistory(raw, "another-project"), /foreign/);
  const revised = await saveHvacDraft(await createHvacPackage({ ...input(), reference: "M-102 Rev B" }, "history-project", null));
  const updated = await recordHvacPackage(raw, revised); const records = await readHvacHistory(updated, "history-project");
  assert.equal(records.length, 2); assert.deepEqual(records[0], issued); assert.notEqual(records[1].delivery.contentSha256, issued.delivery.contentSha256);
  const tampered = structuredClone(issued); tampered.delivery.id = "hvac-forged"; await assert.rejects(verifyHvacPackage(tampered), /identity/);
  await assert.rejects(readHvacHistory(JSON.stringify([issued, issued]), "history-project"), /duplicate/);
});

// H-14: an as-tested result is tied to the equipment revision it was taken on.
const tested = (installedRevision: string | undefined, testedRevision: string | undefined, measuredLs = 100) => ({ ...input(), nodes: input().nodes.map((node, index) => index === 0
  ? { ...node, measuredLs, ...(installedRevision === undefined ? {} : { installedRevision }), ...(testedRevision === undefined ? {} : { testedRevision, testedAt: "2026-10-20", testReference: "QA synthetic balancing sheet 3" }) }
  : node) });
test("a measurement taken on the installed revision is linked to it", () => {
  const row = calculateHvacSchedules(tested("B", "B")).commissioning[0];
  assert.equal(row.revisionLink, "linked");
  assert.equal(row.status, "within-tolerance");
  assert.equal(row.installedRevision, "B");
  assert.equal(row.testedRevision, "B");
  assert.equal(row.testedAt, "2026-10-20");
  assert.equal(row.testReference, "QA synthetic balancing sheet 3");
});
test("a measurement taken on another revision does not pass the installed equipment", () => {
  const row = calculateHvacSchedules(tested("B", "A")).commissioning[0];
  assert.equal(row.revisionLink, "other-revision");
  assert.equal(row.status, "tested-other-revision");
  const issues = calculateHvacSchedules(tested("B", "A")).commissioningIssues;
  assert.deepEqual(issues, [{ code: "tested-other-revision", target: "AHU", message: "Measured on revision A but revision B is installed; retest the installed equipment." }]);
});
test("a measurement with no stated revision is shown as not linked, and an untested node stays untested", () => {
  assert.equal(calculateHvacSchedules(tested(undefined, "A")).commissioning[0].revisionLink, "not-stated");
  assert.equal(calculateHvacSchedules(tested("B", undefined)).commissioning[0].revisionLink, "not-stated");
  assert.equal(calculateHvacSchedules(tested("B", "B")).commissioning[1].revisionLink, "not-tested");
  assert.deepEqual(calculateHvacSchedules(tested("B", "B")).commissioningIssues, []);
});
test("the revision link travels in the sealed package and its CSV, and tampering with it is refused", async () => {
  const p = await createHvacPackage(tested("B", "A"), "project-test", null);
  const csv = await hvacPackageCsv(p);
  assert.ok(csv.includes('"Installed revision","Tested revision","Tested at","Test reference","Revision link"'), "the CSV header names the revision columns");
  assert.ok(csv.includes('"tested-other-revision","B","A","2026-10-20","QA synthetic balancing sheet 3","other-revision"'), "the CSV row carries the revision link");
  const copy = structuredClone(p); copy.content.network.nodes[0].testedRevision = "B";
  await assert.rejects(verifyHvacPackage(copy));
});

// H-05: the selected unit's ratings, from a cited source, reconciled with the specified duty.
const selected = (extra: Record<string, unknown>) => ({ ...input(), nodes: input().nodes.map((node, index) => index === 0 ? { ...node, ...extra } : node) });
const unit = { selectedManufacturer: "QA Synthetic Air", selectedModel: "AHU-100", selectionReference: "QA synthetic selection sheet, revision A" };
test("a selected unit that meets every specified duty is reconciled, with its margin", () => {
  const s = calculateHvacSchedules(selected({ ...unit, specifiedPressurePa: 250, specifiedCoolingKw: 10, ratedFlowLs: 110, ratedPressurePa: 250, ratedCoolingKw: 12.5 }));
  const row = s.selections[0];
  assert.equal(row.id, "AHU");
  assert.equal(row.unit, "QA Synthetic Air AHU-100");
  assert.equal(row.status, "reconciled");
  assert.deepEqual(row.parameters.map(p => [p.parameter, p.specified, p.rated, p.status]), [
    ["flow-ls", 100, 110, "meets"], ["pressure-pa", 250, 250, "meets"], ["cooling-kw", 10, 12.5, "meets"]]);
  assert.equal(row.parameters[0].marginPercent, 10);
  assert.equal(row.parameters[2].marginPercent, 25);
  assert.deepEqual(s.selectionIssues, []);
});
test("a rating below the specified duty is short, with the shortfall, and the unit is not reconciled", () => {
  const s = calculateHvacSchedules(selected({ ...unit, specifiedCoolingKw: 10, ratedFlowLs: 110, ratedCoolingKw: 8 }));
  assert.equal(s.selections[0].status, "short");
  const cooling = s.selections[0].parameters.find(p => p.parameter === "cooling-kw")!;
  assert.equal(cooling.status, "short");
  assert.equal(cooling.marginPercent, -20);
  assert.deepEqual(s.selectionIssues, [{ code: "selection-short", target: "AHU", message: "QA Synthetic Air AHU-100 is rated 8 kW cooling against 10 kW specified (20% short)." }]);
});
test("a specified duty with no rating is incomplete, never met", () => {
  const s = calculateHvacSchedules(selected({ ...unit, specifiedHeatingKw: 6, ratedFlowLs: 110 }));
  assert.equal(s.selections[0].status, "incomplete");
  assert.equal(s.selections[0].parameters.find(p => p.parameter === "heating-kw")!.status, "rating-not-stated");
});
test("ratings with no source are not used, and equipment with no selection is listed", () => {
  const s = calculateHvacSchedules(selected({ selectedManufacturer: "QA Synthetic Air", selectedModel: "AHU-100", ratedFlowLs: 110 }));
  assert.equal(s.selections[0].status, "incomplete");
  assert.equal(s.selections[0].parameters[0].status, "rating-not-stated");
  assert.deepEqual(s.selectionIssues, [{ code: "selection-unsourced", target: "AHU", message: "Ratings for QA Synthetic Air AHU-100 have no source reference, so they are not used." }]);
  const none = calculateHvacSchedules(input());
  assert.equal(none.selections[0].status, "no-selection");
  assert.deepEqual(none.selections[0].parameters, []);
});
test("the selection travels in the sealed package and its CSV, and tampering with a rating is refused", async () => {
  const p = await createHvacPackage(selected({ ...unit, specifiedCoolingKw: 10, ratedFlowLs: 110, ratedCoolingKw: 8 }), "project-test", null);
  const csv = await hvacPackageCsv(p);
  assert.ok(csv.includes('"Equipment selection","Selected unit","Parameter","Specified","Rated","Margin %","Result","Source"'));
  assert.ok(csv.includes('"AHU","QA Synthetic Air AHU-100","cooling-kw","10","8","-20","short","QA synthetic selection sheet, revision A"'));
  const copy = structuredClone(p); copy.content.network.nodes[0].ratedCoolingKw = 12;
  await assert.rejects(verifyHvacPackage(copy));
});

// ---- the HVAC PDF is drawn in Liberation Sans (2026-10-29) ---------------------------------------------------------------------------------------------------------------------------------
import { pdfAttachments, pdfFontNames, pdfTexts } from "../../architect/pdfTestReader.ts";
import { setPdfFontLoader } from "../../architect/pdfFonts.ts";
const TICK = String.fromCharCode(0x2713), A_MACRON = String.fromCharCode(0x101), O_MACRON = String.fromCharCode(0x14c), HAN = String.fromCharCode(0x56fe);
const zoned = () => { const n = input(); n.nodes[0].zone = `W${A_MACRON}est ${TICK}`; n.nodes[1].zone = `${O_MACRON}tara ${HAN}`; return n; };
test("PDF font: a zone with macron letters and a tick prints as typed in the HVAC PDF, a character neither font has is a question mark, and the JSON attachment keeps the original text", async () => {
  const p = await createHvacPackage(zoned(), "project-font", null), bytes = await hvacPackagePdf(p), text = (await pdfTexts(bytes)).join("\n");
  assert.ok(text.includes(`| W${A_MACRON}est ${TICK} |`), "the first zone as typed: " + text.slice(0, 600));
  assert.ok(text.includes(`| ${O_MACRON}tara ? |`), "the second zone, with the Han character a question mark");
  const fonts = await pdfFontNames(bytes);
  assert.ok(fonts.some((name) => /^[A-Z]{6}\+LiberationSans$/.test(name)) && fonts.includes("ZapfDingbats"), fonts.join(", "));
  const attached = JSON.parse(new TextDecoder().decode((await pdfAttachments(bytes))["hvac-draft-package.json"]));
  assert.equal(attached.content.schedules.commissioning[1].zone, `${O_MACRON}tara ${HAN}`, "the original text, Han character included, is in the attachment");
});
test("PDF font: when the TrueType file cannot be loaded the HVAC PDF is still made, in Helvetica, and prints the old character set", async () => {
  setPdfFontLoader(async () => { throw Error("offline"); });
  try {
    const bytes = await hvacPackagePdf(await createHvacPackage(zoned(), "project-font", null)), text = (await pdfTexts(bytes)).join("\n");
    assert.deepEqual(await pdfFontNames(bytes), ["Helvetica"]);
    assert.ok(text.includes("| W?est ? |") && text.includes("| ?tara ? |"), text.slice(0, 600));
  } finally {
    setPdfFontLoader(null);
  }
});
