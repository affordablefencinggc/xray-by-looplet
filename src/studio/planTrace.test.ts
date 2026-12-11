import assert from "node:assert/strict";
import test from "node:test";
import type { PlanBinary } from "./documentContract.ts";
import { parseSourceBuilding } from "./sourceBuilding.ts";
import { pdfTooBigForTracingText } from "./liveWireframe.ts";
import { generatePlanTrace, PlanTraceNeedsScale, PlanTraceNeedsWallThickness, sourceBuildingToPresentationModel, windOutward } from "./planTrace.ts";
import { SCALE_NEEDED_MESSAGE } from "./planTraceGate.ts";
import { planTraceProgressText, planTraceRequestPage } from "./planTraceDiscovery.ts";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const bytes = new TextEncoder().encode("%PDF-plan-trace-test");
const source: PlanBinary = {
  bytes,
  sizeBytes: bytes.length,
  sha256: createHash("sha256").update(bytes).digest("hex"),
  kind: "pdf",
  mimeType: "application/pdf",
  documentId: "plan-trace-test",
  name: "plan.pdf",
};

function sourceBuilding() {
  return parseSourceBuilding({
    schema: "xray.source-building/v1",
    source: { name: source.name, sha256: source.sha256, pageCount: 2 },
    units: "m",
    coordinateSystem: "+X right, +Y up, +Z down",
    bounds: { min: [0, 0, 0], max: [2, 3, 4] },
    materials: { wall: { color: "#455b55" }, roof: { color: "#8b9695" } },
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
            note: "Source wall band.",
          },
        ],
        evidenceState: "traced",
        level: "ground",
      },
      {
        id: "roof-estimated-main",
        category: "roof",
        label: "Estimated hip roof · 5:12 (22.6°)",
        positions: [0, 2, 0, 2, 2, 0, 1, 3, 2, 0, 2, 4, 2, 2, 4],
        indices: [0, 1, 2, 0, 2, 3, 1, 4, 2, 3, 2, 4],
        material: "roof",
        sourceRefs: [{
          page: 1,
          region: [0, 0, 200, 150],
          evidenceState: "inferred",
          note: "5:12 pitch assumed for display only; never used for quantities.",
        }],
        evidenceState: "inferred",
        level: "roof",
      },
    ],
    assumptions: ["Display geometry only; no quantity changes."],
    sourceSheets: [
      { page: 1, title: "Page 1", width: 200, height: 150, role: "roof-note" },
      { page: 2, title: "Page 2", width: 200, height: 150, role: "plan" },
    ],
    summary: {
      wallRuns: 1,
      openings: 0,
      roofFaces: 4,
      roofForm: "hip",
      roofFormEvidence: "inferred",
      roofPitchDeg: 22.6199,
      roofPitchRatio: "5:12",
      roofPitchEvidence: "inferred",
      objects: 2,
      visibleNamedRooms: 0,
      method: "test",
      status: "automatic-approximate",
      calibration: { mmPerPt: 1, value: "1:50", verified: true, source: "xray-engine" },
    },
  });
}

function response() {
  return {
    schema: "xray.plan-trace-result/v1",
    selection: { mode: "automatic", page: 2, checkedPages: 2, traceablePages: 1, failedPages: 1 },
    scene: sourceBuilding(),
  };
}

test("maps the tracer's Y-up source-building meshes to the interactive viewer's Z-up boxes", () => {
  const model = sourceBuildingToPresentationModel(sourceBuilding()!);
  // Page down (the tracer's z) is plan south, so a part that reaches z 4 on the page reaches y -4 in the viewer.
  assert.deepEqual(model.objects[0].box, [0, -4, 0, 2, 0, 3]);
  assert.deepEqual(model.bounds.min, [0, -4, 0]);
  assert.deepEqual(model.bounds.max, [2, 0, 3]);
  assert.equal(model.heightBasis, "assumed");
  assert.match(model.heightNote, /No geometry changes takeoff quantities/);
  assert.deepEqual(model.objects[1].mesh?.positions.slice(0, 3), [0, 0, 2]);
  assert.deepEqual(model.objects[1].mesh?.positions.slice(12, 15), [2, -4, 2]);
  assert.equal(model.objects[1].source.attributes.sourceLabel, "Estimated hip roof · 5:12 (22.6°)");
  assert.match(String(model.objects[1].source.attributes.note), /5:12 pitch assumed/);
});

test("automatically discovers a calibrated page and binds the result to the uploaded bytes", async () => {
  const result = await generatePlanTrace(source, null, undefined, async (url, init) => {
    assert.equal(url, "/api/plan-trace");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.page, undefined);
    assert.equal(body.sha256, source.sha256);
    assert.equal(body.name, source.name);
    assert.equal(atob(body.pdfBase64), new TextDecoder().decode(bytes));
    return Response.json(response());
  });
  assert.equal(result.selection.page, 2);
  assert.equal(result.model.objects[0].source.attributes.page, 2);
  assert.equal(result.model.objects[1].source.attributes.page, 1);
  assert.match(String(result.model.objects[1].source.attributes.note), /Sheet 1:/);
});

test("rejects mismatched source/page results before returning a model", async () => {
  const wrongPage = response();
  wrongPage.selection.page = 3;
  await assert.rejects(
    generatePlanTrace(source, null, undefined, async () => Response.json(wrongPage)),
    /does not belong/,
  );
  await assert.rejects(
    generatePlanTrace({ ...source, sha256: "0".repeat(64) }, null, undefined, async () =>
      Response.json(response()),
    ),
    /identity/,
  );
});

test("sends the scale locked in Takeoff with the request, and nothing when none is locked", async () => {
  let sent: Record<string, unknown> = {};
  await generatePlanTrace(
    source,
    2,
    undefined,
    async (_url, init) => {
      sent = JSON.parse(String(init?.body));
      const selected = response();
      selected.selection.mode = "selected";
      return Response.json(selected);
    },
    [{ page: 2, mmPerPt: 8.82, value: "locked in Takeoff" }],
  );
  assert.deepEqual(sent.scales, [{ page: 2, mmPerPt: 8.82, value: "locked in Takeoff" }]);
  await generatePlanTrace(source, null, undefined, async (_url, init) => {
    sent = JSON.parse(String(init?.body));
    return Response.json(response());
  });
  assert.equal("scales" in sent, false);
});

test("a needs-scale answer is an ordinary state, not a failure, and carries the guidance", async () => {
  await assert.rejects(
    generatePlanTrace(source, null, undefined, async () =>
      Response.json({ schema: "xray.plan-trace-needs-scale/v1", message: "No page has a verified drawing scale." }),
    ),
    (error: unknown) =>
      error instanceof PlanTraceNeedsScale && error.message === SCALE_NEEDED_MESSAGE,
  );
  // A real refusal is still an error with its own words.
  await assert.rejects(
    generatePlanTrace(source, null, undefined, async () => Response.json({ error: "Plan tracing failed." }, { status: 422 })),
    (error: unknown) => !(error instanceof PlanTraceNeedsScale) && /Plan tracing failed/.test(String((error as Error).message)),
  );
  // Z-08: the engine's own words are shown, with any credential-shaped piece in them replaced.
  await assert.rejects(
    generatePlanTrace(source, null, undefined, async () => Response.json({ error: "Plan tracing failed: api_key=PlantedEngineKey0123456789abcdef" }, { status: 500 })),
    (error: unknown) => error instanceof Error && error.message === "Plan tracing failed: api_key=[redacted]",
  );
});

test("a typed wall thickness is sent with the request only when there is one, and a thickness the reader cannot use never leaves the browser", async () => {
  let sent: Record<string, unknown> = {};
  const answer = async (_url: unknown, init?: RequestInit) => { sent = JSON.parse(String(init?.body)); return Response.json(response()); };
  await generatePlanTrace(source, null, undefined, answer, [], 212);
  assert.equal(sent.wallThicknessMm, 212);
  await generatePlanTrace(source, null, undefined, answer, []);
  assert.equal("wallThicknessMm" in sent, false);
  for (const bad of [0, 59.9, 400.1, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
    await assert.rejects(generatePlanTrace(source, null, undefined, async () => { throw Error("the request must not be made"); }, [], bad), /wall thickness must be between 60 and 400 mm/);
  }
});

test("the floors the person chose are sent with the request, only when there are at least two, and a stacked answer must be the floors that were asked for", async () => {
  let sent: Record<string, unknown> = {};
  const stacked = (floors: number[]) => ({ ...response(), selection: { mode: "stacked", page: floors[0], checkedPages: floors.length, traceablePages: floors.length, failedPages: 0, storeyPages: floors } });
  const answer = (floors: number[]) => async (_url: unknown, init?: RequestInit) => { sent = JSON.parse(String(init?.body)); return Response.json(stacked(floors)); };
  const result = await generatePlanTrace(source, null, undefined, answer([2, 1]), [], undefined, [2, 1]);
  assert.deepEqual(sent.storeyPages, [2, 1]);
  assert.equal(result.selection.mode, "stacked");
  await generatePlanTrace(source, null, undefined, async (_url, init) => { sent = JSON.parse(String(init?.body)); return Response.json(response()); }, [], undefined, [2]);
  assert.equal("storeyPages" in sent, false, "one floor is no stack");
  await assert.rejects(generatePlanTrace(source, null, undefined, answer([1, 2]), [], undefined, [2, 1]), /does not belong/, "the floors in another order are another request");
  await assert.rejects(generatePlanTrace(source, null, undefined, async () => Response.json(response()), [], undefined, [2, 1]), /does not belong/, "a one-sheet answer is not a stacked one");
});

test("a needs-wall-thickness answer is an ordinary state carrying the figures, a real refusal is still an error", async () => {
  await assert.rejects(
    generatePlanTrace(source, null, undefined, async () => Response.json({ schema: "xray.plan-trace-needs-wall-thickness/v1", message: "This sheet draws its walls as single lines.", strokedLines: 8, suggestedThicknessMm: 212 })),
    (error: unknown) => error instanceof PlanTraceNeedsWallThickness && error.strokedLines === 8 && error.suggestedThicknessMm === 212 && /single lines/.test(error.message),
  );
  await assert.rejects(
    generatePlanTrace(source, null, undefined, async () => Response.json({ schema: "xray.plan-trace-needs-wall-thickness/v1", message: "Hairlines.", strokedLines: 8, suggestedThicknessMm: null })),
    (error: unknown) => error instanceof PlanTraceNeedsWallThickness && error.suggestedThicknessMm === null,
  );
  await assert.rejects(
    generatePlanTrace(source, null, undefined, async () => Response.json({ error: "Plan tracing failed." }, { status: 422 })),
    (error: unknown) => !(error instanceof PlanTraceNeedsWallThickness) && /Plan tracing failed/.test(String((error as Error).message)),
  );
});

test("a scene read from single lines, tinted fills or walls over 400 mm reports that read mode and still parses; an unknown one does not", () => {
  const scene = JSON.parse(JSON.stringify(sourceBuilding()));
  for (const mode of ["poche", "outline", "shape", "stroke", "tinted", "thick"]) {
    scene.summary.readMode = mode;
    assert.equal(parseSourceBuilding(scene).summary.readMode, mode);
  }
  scene.summary.readMode = "guess";
  assert.throws(() => parseSourceBuilding(scene));
});

test("a PDF over 30 MB is refused before anything is sent, with its size and what to do; a file that is not a PDF is told so", async () => {
  const big = { ...source, bytes: new Uint8Array(30 * 1024 * 1024 + 1), sizeBytes: 30 * 1024 * 1024 + 1 };
  let calls = 0;
  await assert.rejects(generatePlanTrace(big, null, undefined, async () => { calls++; return Response.json({}); }), (error: unknown) => error instanceof Error && error.message === pdfTooBigForTracingText(big.sizeBytes));
  await assert.rejects(generatePlanTrace({ ...source, kind: "svg" }, null, undefined, async () => { calls++; return Response.json({}); }), /^Error: Automatic 3D plan tracing reads PDF drawings only\.$/);
  assert.equal(calls, 0);
});

const ENGINE_BOX_INDICES = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];

/** The tracer's box: four corners at the bottom, then four at the top, as [x, height, z] (z runs down the page). */
function engineBox(x0: number, x1: number, z0: number, z1: number, bottom: number, top: number): number[] {
  const corners: number[] = [];
  for (const height of [bottom, top]) for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) corners.push(x, height, z);
  return corners;
}

/** The normal of every triangle, with the vector from `inside` to the triangle's centre. */
function facings(positions: readonly number[], indices: readonly number[], inside: readonly number[]) {
  const result: { normal: number[]; away: number }[] = [];
  for (let at = 0; at < indices.length; at += 3) {
    const [a, b, c] = [indices[at]! * 3, indices[at + 1]! * 3, indices[at + 2]! * 3];
    const u = [0, 1, 2].map((axis) => positions[b + axis]! - positions[a + axis]!), v = [0, 1, 2].map((axis) => positions[c + axis]! - positions[a + axis]!);
    const normal = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const centre = [0, 1, 2].map((axis) => (positions[a + axis]! + positions[b + axis]! + positions[c + axis]!) / 3);
    result.push({ normal, away: [0, 1, 2].reduce((sum, axis) => sum + normal[axis]! * (centre[axis]! - inside[axis]!), 0) });
  }
  return result;
}

const HIP_ROOF_FACES = [[[0, 0, 3], [10, 0, 3], [8, 4, 5], [2, 4, 5]], [[0, 8, 3], [10, 8, 3], [8, 4, 5], [2, 4, 5]], [[0, 0, 3], [0, 8, 3], [2, 4, 5]], [[10, 0, 3], [10, 8, 3], [8, 4, 5]]];

function twoWallScene(roofFaces: number[][][] = HIP_ROOF_FACES) {
  const base = JSON.parse(JSON.stringify(sourceBuilding()));
  const wall = (id: string, z0: number, z1: number) => ({
    ...base.objects[0], id, label: id, positions: engineBox(0, 10, z0, z1, 0, 3), indices: ENGINE_BOX_INDICES,
    sourceRefs: [{ page: 2, region: [10, z0 * 10, 100, z1 * 10], evidenceState: "traced", note: "Source wall band." }],
  });
  // A hip roof as the tracer writes it: the two long slopes are wound opposite ways, as are the two ends.
  const roofPositions: number[] = [], roofIndices: number[] = [];
  for (const face of roofFaces) {
    const start = roofPositions.length / 3;
    for (const [x, z, height] of face) roofPositions.push(x!, height!, z!);
    for (let corner = 1; corner < face.length - 1; corner++) roofIndices.push(start, start + corner, start + corner + 1);
  }
  base.objects = [wall("wall-top-of-page", 0, 0.2), wall("wall-foot-of-page", 7.8, 8), { ...base.objects[1], positions: roofPositions, indices: roofIndices }];
  base.bounds = { min: [0, 0, 0], max: [10, 5, 8] };
  base.summary.wallRuns = 2;
  base.summary.objects = 3;
  return parseSourceBuilding(base)!;
}

test("page down is plan south: the wall at the top of the page is the northern one in the viewer, and the plan view is not a mirror of the drawing", () => {
  const model = sourceBuildingToPresentationModel(twoWallScene());
  const [top, foot] = [model.objects[0]!, model.objects[1]!];
  assert.ok(top.box[1] > foot.box[4], "the wall drawn at the top of the page lies further north (larger y) than the one at the foot");
  assert.deepEqual(top.box, [0, -0.2, 0, 10, 0, 3]);
  assert.deepEqual(foot.box, [0, -8, 0, 10, -7.8, 3]);
  assert.deepEqual(model.bounds.min, [0, -8, 0]);
  assert.deepEqual(model.bounds.max, [10, 0, 5]);
  // The x axis is not turned: left on the page stays left.
  assert.deepEqual(top.mesh?.positions.slice(0, 3), [0, 0, 0]);
  assert.deepEqual(top.mesh?.positions.slice(3, 6), [10, 0, 0]);
});

test("every part is wound outward in the viewer's axes: a box away from its own centre, each roof slope up, whichever way the tracer wrote it", () => {
  const model = sourceBuildingToPresentationModel(twoWallScene());
  for (const wall of model.objects.slice(0, 2)) {
    const centre = [(wall.box[0] + wall.box[3]) / 2, (wall.box[1] + wall.box[4]) / 2, (wall.box[2] + wall.box[5]) / 2];
    const faces = facings(wall.mesh!.positions, wall.mesh!.indices, centre);
    assert.equal(faces.length, 12);
    assert.ok(faces.every((face) => face.away > 0), `${wall.nodeId}: every triangle of a wall box faces away from its centre`);
  }
  const roof = model.objects[2]!;
  const slopes = facings(roof.mesh!.positions, roof.mesh!.indices, [5, -4, -10]);
  assert.equal(slopes.length, 6);
  assert.ok(slopes.every((face) => face.away > 0), "every roof triangle faces away from below the roof");
  assert.ok(slopes.slice(0, 4).every((face) => face.normal[2]! > 0), "the four triangles of the two long slopes face up");
  assert.deepEqual(model.objects[0]!.mesh?.indices.length, 36);
});

test("a roof of one plane is judged from below as well: its own centre lies in its plane, so a slope wound downward must still come out facing up", () => {
  // One slope, falling to the south, wound so that its normal points down (the tracer writes some slopes that way).
  const shed = [[[0, 0, 5], [0, 8, 3], [10, 8, 3], [10, 0, 5]]];
  const model = sourceBuildingToPresentationModel(twoWallScene(shed));
  const roof = model.objects[2]!;
  const slope = facings(roof.mesh!.positions, roof.mesh!.indices, [5, -4, -10]);
  assert.equal(slope.length, 2);
  assert.ok(slope.every((face) => face.normal[2]! > 0), "both triangles of the single slope face up");
});

test("windOutward turns a triangle that faces the inside round, leaves one that faces out, and keeps a triangle with no area as it was", () => {
  const triangle = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  assert.deepEqual(windOutward(triangle, [0, 1, 2], [0, 0, -5]), [0, 1, 2], "its normal is +z and the inside is below it");
  assert.deepEqual(windOutward(triangle, [0, 1, 2], [0, 0, 5]), [0, 2, 1], "the inside is above it, so it is turned round");
  assert.deepEqual(windOutward([0, 0, 0, 1, 0, 0, 2, 0, 0], [0, 1, 2], [0, 0, 5]), [0, 1, 2], "three points in a line have no facing");
  assert.deepEqual(windOutward(triangle, [], [0, 0, 0]), []);
});


test("a scene carries the sheet's dimension check only in its exact shape, and a scene without one parses as before", () => {
  const scene = JSON.parse(JSON.stringify(sourceBuilding()));
  assert.equal(parseSourceBuilding(scene).summary.dimensionCheck, undefined);
  const agree = { axis: "width", modelMm: 22579, sheetMm: 22580, text: "22580" };
  scene.summary.dimensionCheck = { page: 2, checked: 5, agree: [agree] };
  assert.deepEqual(parseSourceBuilding(scene).summary.dimensionCheck, { page: 2, checked: 5, agree: [agree] });
  scene.summary.dimensionCheck = { page: 2, checked: 5, agree: [] };
  assert.deepEqual(parseSourceBuilding(scene).summary.dimensionCheck?.agree, []);
  for (const bad of [
    { page: 2, checked: 0, agree: [] },
    { page: 2, checked: 5, agree: [agree, agree, agree] },
    { page: 2, checked: 5, agree: [{ ...agree, axis: "height" }] },
    { page: 2, checked: 5, agree: [{ ...agree, modelMm: 0 }] },
    { page: 2, checked: 5, agree: [], extra: true },
    { page: 2, checked: 5 },
  ]) {
    scene.summary.dimensionCheck = bad;
    assert.throws(() => parseSourceBuilding(scene), /./, JSON.stringify(bad));
  }
});

test("the 3D trace asks for the plan to be found only on the first sheet of a drawing not traced yet here; a sheet the person chose is traced as it is", () => {
  // A newly opened PDF lands on its first sheet, usually a cover: the calibrated sheets are checked and the plan chosen.
  assert.equal(planTraceRequestPage(1, false, false), null);
  // Ruffles page 20: the person went to page 20 and asked to see it in 3D. It is traced, not replaced by the sheet with the most walls (page 9).
  assert.equal(planTraceRequestPage(20, false, false), 20);
  assert.equal(planTraceRequestPage(2, false, false), 2);
  // Once this drawing has been traced here, every page is the person's choice, page 1 included.
  assert.equal(planTraceRequestPage(1, true, false), 1);
  assert.equal(planTraceRequestPage(9, true, false), 9);
  // Stacked floors name their own pages.
  assert.equal(planTraceRequestPage(20, false, true), null);
  assert.equal(planTraceRequestPage(1, true, true), null);
});

test("while it traces, the view says whether it is checking every calibrated sheet or tracing the sheet that was asked for", () => {
  assert.match(planTraceProgressText(null, false).status, /^Checking drawing scales and tracing plan sheets/);
  assert.match(planTraceProgressText(null, false).detail, /finding a calibrated plan sheet/);
  assert.equal(planTraceProgressText(20, false).status, "Tracing sheet 20 with the local tracing engine…");
  assert.equal(planTraceProgressText(20, false).detail, "The tracing engine is tracing the wall geometry of sheet 20.");
  assert.match(planTraceProgressText(null, true).status, /floors you chose/);
});

test("the live viewer asks for the page planTraceRequestPage gives, says so while it works, and counts any answered trace, so a later page 1 is not replaced either", () => {
  const viewer = readFileSync(new URL("./LiveWireframeViewer.tsx", import.meta.url), "utf8");
  assert.match(viewer, /const requestPage = planTraceRequestPage\(page, autoDiscoveryForSource\.current === source\.sha256, Boolean\(floors\)\);/);
  assert.match(viewer, /await generatePlanTrace\(\s*source,\s*requestPage,/);
  assert.match(viewer, /const markDiscovered = \(\) => \{\s*if \(!controller\.signal\.aborted\) autoDiscoveryForSource\.current = source\.sha256;/);
  assert.match(viewer, /planTraceProgressText\(requestedPage, Boolean\(floors\)\)\.status/);
  assert.match(viewer, /planTraceProgressText\(requestedPage, Boolean\(floors\)\)\.detail/);
  assert.doesNotMatch(viewer, /discover \|\| floors \? null : page/, "the old request checked every sheet on the first trace whatever page was open");
});
