import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PLAN_TRACE_TIMEOUT_MESSAGE, planTraceRequestSchema, validatePlanTraceResult } from "./planTrace.server.ts";

const sha = "a".repeat(64);
function scene() {
  return {
    schema: "xray.source-building/v1",
    source: { name: "plan.pdf", sha256: sha, pageCount: 2 },
    units: "m",
    coordinateSystem: "+X right, +Y up, +Z down",
    bounds: { min: [0, 0, 0], max: [2, 3, 4] },
    materials: { wall: { color: "#455b55" } },
    objects: [
      {
        id: "wall-1",
        category: "wall",
        label: "wall band",
        positions: [0, 0, 0, 2, 0, 0, 2, 3, 0, 0, 3, 0, 0, 0, 4, 2, 0, 4, 2, 3, 4, 0, 3, 4],
        indices: [0, 2, 1],
        material: "wall",
        sourceRefs: [
          {
            page: 2,
            region: [10, 20, 100, 120],
            evidenceState: "traced",
            note: "Measured source band.",
          },
        ],
        evidenceState: "traced",
        level: "ground",
      },
    ],
    assumptions: ["Display geometry only."],
    sourceSheets: [{ page: 2, title: "Page 2", width: 200, height: 150, role: "plan" }],
    summary: {
      wallRuns: 1,
      openings: 0,
      roofFaces: 0,
      objects: 1,
      visibleNamedRooms: 0,
      method: "automatic vector trace",
      status: "automatic-approximate",
      calibration: { mmPerPt: 1, value: "1:50", verified: true, source: "xray-engine" },
    },
  };
}
function output() {
  return {
    schema: "xray.plan-trace-result/v1",
    selection: { mode: "automatic", page: 2, checkedPages: 2, traceablePages: 1, failedPages: 1 },
    scene: scene(),
  };
}
const input = { pdfBase64: "JVBERi0=", sha256: sha, name: "plan.pdf" };

/** The one-wall scene twice, a floor above the other, the ground floor drawn on page 2 and the first floor on page 3. */
function stackedOutput(floors: number[] = [2, 3]) {
  const base = scene();
  const wall = base.objects[0]!;
  const floor = (index: number) => ({ ...wall, id: `floor${index + 1}-wall-1`, storey: `floor${index + 1}`, sourceRefs: [{ ...wall.sourceRefs[0]!, page: floors[index]! }] });
  return {
    schema: "xray.plan-trace-result/v1",
    selection: { mode: "stacked", page: floors[0]!, checkedPages: floors.length, traceablePages: floors.length, failedPages: 0, storeyPages: floors },
    scene: {
      ...base,
      source: { ...base.source, pageCount: 3 },
      storeys: floors.map((_, index) => ({ id: `floor${index + 1}`, label: index === 0 ? "Ground floor" : "First floor", elevation: index * 3 })),
      bounds: { min: [0, 0, 0], max: [2, 6, 4] },
      objects: floors.map((_, index) => floor(index)),
      sourceSheets: floors.map((page) => ({ page, title: `Page ${page}`, width: 200, height: 150, role: "plan" })),
      summary: { ...base.summary, wallRuns: floors.length, objects: floors.length, floors: floors.length },
    },
  };
}

test("a stacked result is accepted only for the floors that were asked for, each object linked to the sheet of its own floor", () => {
  const input = { pdfBase64: "JVBERi0=", sha256: sha, name: "plan.pdf", storeyPages: [2, 3] };
  assert.equal(validatePlanTraceResult(stackedOutput(), input).selection.mode, "stacked");
  assert.throws(() => validatePlanTraceResult(stackedOutput([2, 3]), { ...input, storeyPages: [3, 2] }), /does not match/, "the floors in another order are another request");
  assert.throws(() => validatePlanTraceResult(output(), input), /does not match/, "a single-sheet answer is not a stacked one");
  const swapped = stackedOutput();
  swapped.scene.objects[1]!.sourceRefs[0]!.page = 2;
  assert.throws(() => validatePlanTraceResult(swapped, input), /does not match/, "the first floor's wall must be linked to its own sheet");
  assert.throws(() => validatePlanTraceResult(stackedOutput(), { pdfBase64: "JVBERi0=", sha256: sha, name: "plan.pdf" }), /does not match/, "a stacked answer to a request that asked for none is refused");
});

test("a wall read at another angle is accepted with its angle and the count, and absurd ones are refused", () => {
  const withAngled = (angleDeg: number, angledWalls: number, angles: number[]) => {
    const result = output();
    result.scene.objects[0] = { ...result.scene.objects[0]!, angleDeg } as (typeof result.scene.objects)[number];
    result.scene.summary = { ...result.scene.summary, angledWalls, angles } as typeof result.scene.summary;
    return result;
  };
  const accepted = validatePlanTraceResult(withAngled(30, 1, [30]), input).scene;
  assert.equal(accepted.objects[0]!.angleDeg, 30);
  assert.deepEqual([accepted.summary.angledWalls, accepted.summary.angles], [1, [30]]);
  assert.throws(() => validatePlanTraceResult(withAngled(50, 1, [30]), input), "an angle past 45 degrees is not an angle this reader reports");
  assert.throws(() => validatePlanTraceResult(withAngled(30, 0, [30]), input), "a count of none is left out, not written as zero");
  assert.throws(() => validatePlanTraceResult(withAngled(30, 1, [30, 20, 10, 5]), input), "at most three angles are read");
  assert.equal(validatePlanTraceResult(output(), input).scene.summary.angledWalls, undefined, "an older result without them is still accepted");
});

test("sheets that were not checked are optional, kept when present, and refused when they make no sense", () => {
  const withCount = (notChecked: number) => {
    const result = output();
    result.selection = { ...result.selection, sheets: 20, withoutScale: 2, notChecked } as typeof result.selection;
    return result;
  };
  assert.equal(validatePlanTraceResult(withCount(5), input).selection.notChecked, 5);
  assert.throws(() => validatePlanTraceResult(withCount(0), input), "none is left out, not written as zero");
  assert.throws(() => validatePlanTraceResult(withCount(-1), input));
  assert.equal(validatePlanTraceResult(output(), input).selection.notChecked, undefined, "an older result without it is still accepted");
});

test("the timeout says what to do, and the tracer stops checking sheets well before the server gives up", () => {
  assert.match(PLAN_TRACE_TIMEOUT_MESSAGE, /drawing and takeoff were not changed/);
  assert.match(PLAN_TRACE_TIMEOUT_MESSAGE, /choose one plan sheet in Source page/);
  assert.match(PLAN_TRACE_TIMEOUT_MESSAGE, /measure it in Takeoff/);
  const python = readFileSync(new URL("../../engine/python/xray/plan_trace_protocol.py", import.meta.url), "utf8");
  const budget = Number(/^TRACE_BUDGET_SECONDS = ([\d.]+)/m.exec(python)?.[1]);
  const server = readFileSync(new URL("./planTrace.server.ts", import.meta.url), "utf8");
  const limit = Number(/PLAN_TRACE_TIMEOUT_MESSAGE,\s*504,\s*\),\s*\),\s*([\d_]+),/.exec(server)?.[1]?.replace(/_/g, ""));
  assert.ok(budget > 0 && limit > 0 && budget * 1000 <= limit / 1.5, `the sheet budget (${budget} s) leaves time to finish the sheet in hand before the server limit (${limit} ms)`);
});

test("openings found against the side of a crossing wall are counted in the tag summary, never as zero", () => {
  const withTags = (atWall: number) => {
    const result = output();
    result.scene.summary = { ...result.scene.summary, openingTags: { found: 3, matched: 3, recovered: 1, atWall, unmatchedWindows: 0, unmatchedDoors: 0, doorHeadMm: 2040 } } as typeof result.scene.summary;
    return result;
  };
  assert.equal(validatePlanTraceResult(withTags(1), input).scene.summary.openingTags?.atWall, 1);
  assert.throws(() => validatePlanTraceResult(withTags(0), input), "none is left out, not written as zero");
});

test("marks sized by an opening schedule are counted in the tag summary, never as zero", () => {
  const withSchedule = (fromSchedule: number) => {
    const result = output();
    result.scene.summary = { ...result.scene.summary, openingTags: { found: 4, matched: 0, recovered: 0, fromSchedule, unmatchedWindows: 0, unmatchedDoors: 4, doorHeadMm: 2040 } } as typeof result.scene.summary;
    return result;
  };
  assert.equal(validatePlanTraceResult(withSchedule(4), input).scene.summary.openingTags?.fromSchedule, 4);
  assert.throws(() => validatePlanTraceResult(withSchedule(0), input), "none is left out, not written as zero");
});

test("windows read only from their glazing are counted in the summary, never as zero, and an older result without the count is still accepted", () => {
  const withGlazing = (glazingWindows: number) => {
    const result = output();
    result.scene.summary = { ...result.scene.summary, windows: 2, glazingWindows } as typeof result.scene.summary;
    return result;
  };
  assert.equal(validatePlanTraceResult(withGlazing(2), input).scene.summary.glazingWindows, 2);
  assert.throws(() => validatePlanTraceResult(withGlazing(0), input), "none is left out, not written as zero");
  assert.throws(() => validatePlanTraceResult(withGlazing(-1), input));
  assert.equal(validatePlanTraceResult(output(), input).scene.summary.glazingWindows, undefined, "an older result without it is still accepted");
});

test("shorthand tags are counted in the tag summary, never as zero", () => {
  const withShorthand = (shorthand: number) => {
    const result = output();
    result.scene.summary = { ...result.scene.summary, openingTags: { found: 3, matched: 2, recovered: 0, shorthand, unmatchedWindows: 0, unmatchedDoors: 1, doorHeadMm: null } } as typeof result.scene.summary;
    return result;
  };
  assert.equal(validatePlanTraceResult(withShorthand(3), input).scene.summary.openingTags?.shorthand, 3);
  assert.throws(() => validatePlanTraceResult(withShorthand(0), input), "none is left out, not written as zero");
  assert.equal(validatePlanTraceResult(output(), input).scene.summary.openingTags?.shorthand, undefined, "an older result without it is still accepted");
});

test("tags beside an opening of another width are counted by kind in the tag summary, never as zero", () => {
  const withBeside = (besideDoors: number) => {
    const result = output();
    result.scene.summary = { ...result.scene.summary, openingTags: { found: 3, matched: 0, recovered: 0, unmatchedWindows: 1, unmatchedDoors: 2, besideWindows: 1, besideDoors, doorHeadMm: null } } as typeof result.scene.summary;
    return result;
  };
  assert.equal(validatePlanTraceResult(withBeside(2), input).scene.summary.openingTags?.besideDoors, 2);
  assert.throws(() => validatePlanTraceResult(withBeside(0), input), "none is left out, not written as zero");
  assert.equal(validatePlanTraceResult(output(), input).scene.summary.openingTags?.besideDoors, undefined, "an older result without it is still accepted");
});

test("the floors in a request are two to four different pages", () => {
  const base = { pdfBase64: "JVBERi0=", sha256: sha, name: "plan.pdf" };
  assert.equal(planTraceRequestSchema.safeParse({ ...base, storeyPages: [2, 3] }).success, true);
  for (const storeyPages of [[2], [2, 2], [1, 2, 3, 4, 5], [0, 1], [2, 3.5]]) assert.equal(planTraceRequestSchema.safeParse({ ...base, storeyPages }).success, false, JSON.stringify(storeyPages));
});

test("the sheet counts are optional, kept when present, and refused when they make no sense", () => {
  const withCounts = output();
  withCounts.selection = { ...withCounts.selection, sheets: 14, withoutScale: 4 } as typeof withCounts.selection;
  assert.deepEqual(validatePlanTraceResult(withCounts, input).selection, { mode: "automatic", page: 2, checkedPages: 2, traceablePages: 1, failedPages: 1, sheets: 14, withoutScale: 4 });
  assert.equal(validatePlanTraceResult(output(), input).selection.sheets, undefined, "an older result without them is still accepted");
  const absurd = output();
  absurd.selection = { ...absurd.selection, sheets: 3, withoutScale: -1 } as typeof absurd.selection;
  assert.throws(() => validatePlanTraceResult(absurd, input));
});

test("server accepts only source-matched automatic plan scenes", () => {
  assert.equal(validatePlanTraceResult(output(), input).selection.page, 2);
  const mismatch = output();
  mismatch.scene.source.sha256 = "b".repeat(64);
  assert.throws(() => validatePlanTraceResult(mismatch, input), /does not match/);
  const wrongPage = output();
  wrongPage.selection.page = 1;
  assert.throws(() => validatePlanTraceResult(wrongPage, input), /does not match/);
});

test("a roof whose pitch note is on another declared sheet is accepted; an undeclared or leading other-sheet reference is not", () => {
  // The tracer reads a roof pitch from a notes sheet (page 3 here) and cites it beside the plan sheet the roof sits on.
  const withNote = () => {
    const out = output();
    out.scene.source.pageCount = 3;
    out.scene.summary.objects = 2;
    out.scene.summary.roofFaces = 1;
    out.scene.sourceSheets.push({ page: 3, title: "Page 3", width: 200, height: 150, role: "roof-note" });
    out.scene.objects.push({
      id: "roof-estimated-main", category: "roof", label: "Estimated hip roof", positions: out.scene.objects[0]!.positions, indices: [0, 2, 1], material: "wall",
      sourceRefs: [
        { page: 2, region: [10, 20, 100, 120], evidenceState: "inferred", note: "Estimated roof envelope over the traced wall extents." },
        { page: 3, region: [0, 0, 200, 150], evidenceState: "dimensioned", note: "Pitch read from source sheet 3." },
      ],
      evidenceState: "inferred", level: "ground",
    } as never);
    return out;
  };
  assert.equal(validatePlanTraceResult(withNote(), input).scene.objects.length, 2);
  const undeclared = withNote();
  undeclared.scene.sourceSheets = undeclared.scene.sourceSheets.filter((sheet) => sheet.page !== 3);
  assert.throws(() => validatePlanTraceResult(undeclared, input), /does not match|source/i);
  const leadsElsewhere = withNote();
  (leadsElsewhere.scene.objects[1] as { sourceRefs: unknown[] }).sourceRefs.reverse();
  assert.throws(() => validatePlanTraceResult(leadsElsewhere, input), /does not match/);
});

test("selected-page requests cannot accept an automatic or different-sheet response", () => {
  assert.throws(() => validatePlanTraceResult(output(), { ...input, page: 1 }), /does not match/);
  const selected = output();
  selected.selection.mode = "selected";
  assert.equal(validatePlanTraceResult(selected, { ...input, page: 2 }).selection.mode, "selected");
});

test("the request accepts locked scales and refuses anything else in them", () => {
  const base = { pdfBase64: "JVBERi0=", sha256: "a".repeat(64), name: "plan.pdf" };
  const withScale = (scale: unknown) => planTraceRequestSchema.safeParse({ ...base, scales: [scale] }).success;
  assert.equal(planTraceRequestSchema.safeParse(base).success, true);
  assert.equal(withScale({ page: 9, mmPerPt: 8.82, value: "locked in Takeoff" }), true);
  assert.equal(withScale({ page: 9, mmPerPt: 8.82 }), true);
  assert.equal(withScale({ page: 9, mmPerPt: 0 }), false);
  assert.equal(withScale({ page: 9, mmPerPt: 1e9 }), false);
  assert.equal(withScale({ page: 0, mmPerPt: 8 }), false);
  assert.equal(withScale({ page: 9, mmPerPt: 8, verified: true }), false);
  assert.equal(planTraceRequestSchema.safeParse({ ...base, scales: Array(2001).fill({ page: 1, mmPerPt: 8 }) }).success, false);
});

test("the request accepts a wall thickness the reader can use and nothing else", () => {
  const base = { pdfBase64: "JVBERi0=", sha256: "a".repeat(64), name: "plan.pdf" };
  const withThickness = (value: unknown) => planTraceRequestSchema.safeParse({ ...base, wallThicknessMm: value }).success;
  assert.equal(withThickness(60), true);
  assert.equal(withThickness(212.5), true);
  assert.equal(withThickness(400), true);
  for (const bad of [59.9, 400.1, 0, -1, "212", null, Number.NaN]) assert.equal(withThickness(bad), false, String(bad));
  assert.equal(planTraceRequestSchema.safeParse(base).success, true);
});
