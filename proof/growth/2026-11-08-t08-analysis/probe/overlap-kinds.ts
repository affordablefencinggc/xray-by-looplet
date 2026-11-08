// T-08 analysis (2026-11-08): the parts wk-t05's probe (t08-probe.ts, runs only) did not measure. For AREAS: how far apart can the same room be traced twice and still be held, and what the share rule does with other shapes of
// "the same". For MARKERS: which distances are held, and what the held distance means in metres at each plan scale. For all three kinds: what "before totaling" does (the totals the screen shows, the quantity the pricing offers carry),
// through the decisions, and what a changed outline does to a saved decision. Store level, the app's own totals and its own pricing offers; node only, no browser.
//
//   node --experimental-strip-types --no-warnings overlap-kinds.ts      writes overlap-kinds.out.txt next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createTwoPointCalibrationCandidate, lockCalibration, createUnverifiedCalibration } from "../../../../src/studio/calibration.ts";
import { createDefaultJob, sourceAnnotationSchema } from "../../../../src/studio/domain.ts";
import { useStudio } from "../../../../src/studio/store.ts";
import { verifiedPlanRuntime } from "../../../../src/studio/testPlanRuntime.ts";
import { MARKER_DUPLICATE_DISTANCE, areaCoverShare, computeTakeoffTotals, listTakeoffMeasurements } from "../../../../src/studio/takeoffItems.ts";
import { takeoffQuantityOffers } from "../../../../src/studio/pricing/takeoffQuantities.ts";

type Point = { x: number; y: number };
const SHA = "a".repeat(64);
const out: string[] = [], say = (line = "") => { out.push(line); console.log(line); };
const r = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const rect = (x: number, y: number, w: number, h: number): Point[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const totalsOf = () => { const job = useStudio.getState().job; return computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true })); };

// ---- areas: the job of takeoffAreaDuplicates.test.ts (100 source units = 10 m, so one unit is 0.1 m and a 100 x 100 outline is 100 m2) ------------------------------------------------------------------
function areasWith(rings: Point[][], itemOf: (index: number) => number = () => 0, itemNames = ["Slabs"]) {
  const job = createDefaultJob("2026-11-08T00:00:00.000Z");
  job.documents = [{ id: "area-source", name: "Area source.svg", kind: "svg", importedAt: job.createdAt, pageCount: 2, sha256: SHA, source: "web" }];
  job.activeDocumentId = "area-source";
  const candidate = createTwoPointCalibrationCandidate({
    id: "area-scale", source: "manual", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], distance: { value: 10, unit: "m" }, transform: job.calibrations[0].transform, confidence: 1,
    provenance: { method: "two-point", evidence: "Source dimension 10 metres", documentId: "area-source", sourceSha256: SHA },
  });
  job.calibrations = [lockCalibration({ ...job.calibrations[0], coordinateSpace: "source-page-v1", candidates: [candidate] })];
  job.annotations = rings.map((ring, index) => sourceAnnotationSchema.parse({
    id: `area-${index + 1}`, kind: "area", label: `Slab ${index + 1}`, value: 0, unit: "cached", sheet: 0, points: ring,
    documentId: "area-source", sourceSha256: SHA, coordinateSpace: "source-page-v1", measurement: { entityType: "room-area", revision: 1, holes: [], roofSlope: null },
  }));
  useStudio.setState({ job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1, calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null, pending: [], markups: [], selectedRunId: null, tool: "none", projectWriteStale: false, persistenceRecoveryBlocked: false });
  const items = itemNames.map((name) => useStudio.getState().addTakeoffItem({ name, kind: "area" })!);
  for (const [index, annotation] of (useStudio.getState().job.annotations ?? []).entries()) useStudio.getState().assignTakeoffItem("area", annotation.id, items[itemOf(index)]);
  return items;
}
const shape = (label: string, a: Point[], b: Point[], items: (index: number) => number = () => 0, names = ["Slabs"]) => {
  areasWith([a, b], items, names);
  const t = totalsOf(), total = t.items.map((i) => `${i.item.name} ${r(i.quantity, 1)} m2`).join(", ");
  say(`  ${label.padEnd(66)} share ${String(r(areaCoverShare(a, b), 3)).padEnd(6)} held pairs ${t.overlapPairs.length}   shown total ${total}${t.items.some((i) => i.overlapHeld) ? " (held " + r(t.items.reduce((s, i) => s + i.overlapHeldQuantity, 0), 1) + " m2 withheld)" : ""}`);
  return t;
};

say("1. AREAS traced twice (each 100 x 100 source units = 100 m2; one unit = 0.1 m): the rule holds a pair when the shared area is at least half of the smaller (AREA_DUPLICATE_SHARE 0.5)");
for (const dx of [0.5, 1, 5, 10, 30, 49, 50, 51, 60]) shape(`the same room traced again, ${dx} units (${r(dx * 0.1, 2)} m) to the side`, rect(0, 0, 100, 100), rect(dx, 0, 100, 100));
shape("a smaller room (80 x 80) inside the first", rect(0, 0, 100, 100), rect(10, 10, 80, 80));
shape("the same outline drawn in the opposite direction", rect(0, 0, 100, 100), [...rect(0, 0, 100, 100)].reverse());
shape("the same outline with an extra corner in the middle of an edge", rect(0, 0, 100, 100), [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]);
shape("the same square turned 45 degrees about its centre", rect(0, 0, 100, 100), [{ x: 50, y: -20.71 }, { x: 120.71, y: 50 }, { x: 50, y: 120.71 }, { x: -20.71, y: 50 }]);
shape("two neighbouring rooms sharing a wall (edge to edge)", rect(0, 0, 100, 100), rect(100, 0, 100, 100));
shape("the same outline in TWO items (a floor and a ceiling)", rect(0, 0, 100, 100), rect(0, 0, 100, 100), (i) => i, ["Floor", "Ceiling"]);

// ---- markers: the job of takeoffMarkerDuplicates.test.ts (a locked calibration of 0.5 m per source unit) --------------------------------------------------------------------------------------------
function freshMarkerStore() {
  const job = createDefaultJob("2026-11-08T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 2, source: "web", sha256: SHA };
  job.activeDocumentId = "doc-test";
  job.calibrations = [0, 1].map((sheet) => ({ ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1" as const }));
  useStudio.setState({ job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1, calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null, pending: [], markups: [], selectedRunId: null, tool: "none", projectWriteStale: false, persistenceRecoveryBlocked: false });
  useStudio.getState().ingestCalibrationCandidate({ id: "declared", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance: { method: "test", evidence: "probe", documentId: "doc-test", sourceSha256: SHA } });
  useStudio.getState().lockCurrentCalibration();
}
const markers = () => (useStudio.getState().job.annotations ?? []).filter((a) => a.kind === "marker");
function markersAt(distance: number) {
  freshMarkerStore();
  for (const x of [100, 100 + distance]) { useStudio.getState().setTool("marker"); useStudio.getState().addPoint({ x, y: 100 }); }
  const item = useStudio.getState().addTakeoffItem({ name: "Posts", kind: "count" })!;
  for (const m of markers()) useStudio.getState().assignTakeoffItem("marker", m.id, item);
  const t = totalsOf(), total = t.items[0];
  return { placed: markers().length, pairs: t.overlapPairs.length, quantity: total.quantity, held: total.overlapHeld };
}
say("");
say(`2. MARKERS: the Marker tool refuses a second click under 0.5 units from a marker; the review holds a pair under MARKER_DUPLICATE_DISTANCE = ${MARKER_DUPLICATE_DISTANCE} source units (page units: the same on paper whatever the plan scale)`);
for (const d of [0.3, 0.5, 1, 4.9, 5, 5.1, 10, 100]) { const m = markersAt(d); say(`  second marker ${String(d).padStart(5)} units from the first: placed ${m.placed} of 2, held pairs ${m.pairs}, counted ${m.quantity}, held ${m.held}`); }
say(`  the held distance in metres at each plan scale (5 units = 5 points = ${r((5 * 25.4) / 72, 2)} mm on paper): ` + [50, 100, 200, 500, 1000, 2000].map((n) => `1:${n} ${r(((5 * 25.4) / 72 / 1000) * n, 2)} m`).join(", "));
say(`  so on a 1:100 plan markers closer than 0.18 m on the ground are held (the tool refuses closer than ${r(0.5 * 25.4 / 72 / 1000 * 100, 3)} m), and objects 2.4 m apart on the ground (posts) are held as possible duplicates from about 1:${Math.round(2.4 / ((5 * 25.4) / 72 / 1000))} up`);

// ---- before totaling: what the totals and the pricing offers carry, through the decisions ----------------------------------------------------------------------------------------------------------------
function describe(label: string, kind: "area" | "marker", decision?: "exclude-left" | "exclude-right" | "include-both" | null, setup?: () => void) {
  const t = totalsOf(), item = t.items[0];
  const offers = takeoffQuantityOffers(t), offered = offers.find((o) => o.itemId === item.item.id);
  say(`  ${label.padEnd(44)} counted ${String(r(item.quantity, 1)).padStart(6)} (${item.countedMeasurements} measurement(s)), held ${item.overlapHeld} (${r(item.overlapHeldQuantity, 1)}), excluded ${item.overlapExcluded} (${r(item.overlapExcludedQuantity, 1)}), order quantity ${r(item.orderQuantity, 1)}, offered for pricing: ${offered ? offered.quantity + " " + offered.unit : "no"}`);
  return t;
}
say("");
say("3. BEFORE TOTALING, through the decisions (two identical 100 m2 slabs, then two markers 1 unit apart; a third distinct one in each case)");
for (const kind of ["area", "marker"] as const) {
  if (kind === "area") areasWith([rect(0, 0, 100, 100), rect(0, 0, 100, 100), rect(300, 0, 100, 100)]);
  else { freshMarkerStore(); for (const x of [100, 101, 300]) { useStudio.getState().setTool("marker"); useStudio.getState().addPoint({ x, y: 100 }); } const item = useStudio.getState().addTakeoffItem({ name: "Posts", kind: "count" })!; for (const m of markers()) useStudio.getState().assignTakeoffItem("marker", m.id, item); }
  say(` ${kind}s:`);
  let t = describe("a pair is held, nothing decided", kind);
  const pairId = t.overlapPairs[0].id;
  for (const decision of ["exclude-left", "exclude-right", "include-both", null] as const) {
    useStudio.getState().reviewTakeoffOverlap(pairId, decision);
    describe(decision === null ? "reopened (decision removed)" : decision, kind);
  }
}

// ---- a decision is bound to both outlines --------------------------------------------------------------------------------------------------------------------------------------------------------------------
say("");
say("4. A SAVED DECISION is bound to both outlines: exclude one of two identical slabs, then move one corner of the excluded slab by 1 unit");
areasWith([rect(0, 0, 100, 100), rect(0, 0, 100, 100)]);
{
  const t = totalsOf(); useStudio.getState().reviewTakeoffOverlap(t.overlapPairs[0].id, "exclude-right");
  describe("excluded right (the decision applies)", "area");
  const job = useStudio.getState().job;
  useStudio.setState({ job: { ...job, annotations: job.annotations!.map((a) => (a.id === "area-2" ? { ...a, points: a.points.map((p, i) => (i === 2 ? { x: p.x + 1, y: p.y } : p)) } : a)) } });
  const t2 = describe("after one corner of the excluded slab moved 1 unit", "area");
  say(`  pairs now ${t2.overlapPairs.length}, their decision ${JSON.stringify(t2.overlapPairs.map((p) => p.decision))}, share carried ${JSON.stringify(t2.overlapPairs.map((p) => p.share ?? null))}`);
}
writeFileSync(join(import.meta.dirname, "overlap-kinds.out.txt"), out.join("\n").replace(/[^\x00-\x7F]/g, "?") + "\n");
