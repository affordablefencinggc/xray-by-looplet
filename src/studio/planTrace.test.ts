import assert from "node:assert/strict";
import test from "node:test";
import type { PlanBinary } from "./documentContract.ts";
import { parseSourceBuilding } from "./sourceBuilding.ts";
import { pdfTooBigForTracingText } from "./liveWireframe.ts";
import { generatePlanTrace, PlanTraceNeedsScale, PlanTraceNeedsWallThickness, sourceBuildingToPresentationModel } from "./planTrace.ts";
import { SCALE_NEEDED_MESSAGE } from "./planTraceGate.ts";
import { createHash } from "node:crypto";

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
  assert.deepEqual(model.objects[0].box, [0, 0, 0, 2, 4, 3]);
  assert.deepEqual(model.bounds.max, [2, 4, 3]);
  assert.equal(model.heightBasis, "assumed");
  assert.match(model.heightNote, /No geometry changes takeoff quantities/);
  assert.deepEqual(model.objects[1].mesh?.indices.slice(0, 3), [0, 2, 1]);
  assert.deepEqual(model.objects[1].mesh?.positions.slice(0, 3), [0, 0, 2]);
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
