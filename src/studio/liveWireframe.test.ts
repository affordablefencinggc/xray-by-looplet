import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { PlanBinary } from "./documentContract.ts";
import { currentModelKind, generateLiveWireframe, MAX_LIVE_TRACE_SOURCE_BYTES, parseLiveWireframe, pathData, pdfTooBigForOutlineText, pdfTooBigForTracingText, supportsLiveTraceSource } from "./liveWireframe.ts";

const bytes = new TextEncoder().encode("%PDF-live-source");
const source: PlanBinary = { bytes, sizeBytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), kind: "pdf", mimeType: "application/pdf", documentId: "trace-fixture-document", name: "plan.pdf" };
function fixture() {
  return { schema: "xray.source-wireframe/v1", kind: "pdf-path-outlines", authority: "presentation-only-not-quantities-or-building-reconstruction",
    source: { sha256: source.sha256, bytes: source.sizeBytes, pageCount: 3 }, status: "partial",
    pages: [{ page: 2, widthPt: 600, heightPt: 400, coordinateSystem: "display-page-top-left-points", status: "partial", pathCount: 1,
      counts: { objects: 3, paths: 1, segments: 5 }, omissions: { text: 2 }, paths: [{ id: "p2/0", commands: [["M", 0, 0], ["L", 10, 0], ["C", 12, 0, 12, 4, 10, 4], ["Z"]] }] }] };
}
test("the active drawing opens its live trace by default, including when a prepared reconstruction exists", () => {
  assert.equal(currentModelKind(source, source.documentId, ["0".repeat(64)], false), "live");
  assert.equal(currentModelKind(source, source.documentId, [source.sha256], false), "live");
  assert.equal(currentModelKind(source, source.documentId, [], true), "live");
  assert.equal(currentModelKind(source, source.documentId, [source.sha256], false, "live"), "live");
  assert.equal(currentModelKind(source, "other-document", [source.sha256], false), "waiting");
  assert.equal(currentModelKind(null, null, [], false), "waiting");
});
test("the live build action is offered only for intact PDFs within the local engine limit", () => {
  assert.equal(supportsLiveTraceSource(source, true), true);
  assert.equal(supportsLiveTraceSource(source, false), false, "the live Python route is development-only");
  assert.equal(supportsLiveTraceSource({ ...source, kind: "svg" }, true), false);
  assert.equal(supportsLiveTraceSource({ ...source, bytes: new Uint8Array() }, true), false);
  assert.equal(supportsLiveTraceSource({ ...source, sizeBytes: source.sizeBytes + 1 }, true), false);
  assert.equal(supportsLiveTraceSource({ ...source, bytes: new Uint8Array(MAX_LIVE_TRACE_SOURCE_BYTES + 1), sizeBytes: MAX_LIVE_TRACE_SOURCE_BYTES + 1 }, true), false);
  assert.equal(supportsLiveTraceSource(null, true), false);
});
test("prepared and authored results are explicit alternatives; live remains reachable for either", () => {
  assert.equal(currentModelKind(source, source.documentId, [source.sha256], false, "catalog"), "catalog");
  assert.equal(currentModelKind(source, source.documentId, [source.sha256], true, "live"), "live");
  assert.equal(currentModelKind(source, source.documentId, [source.sha256], true, "catalog"), "catalog");
  assert.equal(currentModelKind(source, source.documentId, [], true, "designed"), "designed");
  assert.equal(currentModelKind(source, source.documentId, [], false, "catalog"), "live");
  assert.equal(currentModelKind(source, source.documentId, [], false, "designed"), "live");
  assert.equal(currentModelKind(source, "other-document", [source.sha256], true, "catalog"), "waiting");
});
test("live request sends actual bytes/page and renders source curves without invented heights", async () => {
  const result = await generateLiveWireframe(source, 2, undefined, async (url, init) => {
    assert.equal(url, "/api/source-geometry");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.output, "wireframe"); assert.equal(body.page, 2); assert.equal(body.sha256, source.sha256);
    assert.equal(atob(body.pdfBase64), new TextDecoder().decode(bytes));
    return Response.json(fixture());
  });
  assert.equal(pathData(result.pages[0].paths[0]), "M0 0 L10 0 C12 0 12 4 10 4 Z");
  assert.match(result.authority, /not-quantities/);
});
test("mismatched bytes stop before request; unavailable engine never substitutes a model", async () => {
  let calls = 0;
  await assert.rejects(generateLiveWireframe({ ...source, sha256: "0".repeat(64) }, 2, undefined, async () => { calls++; return Response.json(fixture()); }), /identity/);
  assert.equal(calls, 0);
  await assert.rejects(generateLiveWireframe(source, 2, undefined, async () => Response.json({ error: "Python unavailable" }, { status: 503 })), /drawing lines could not be read/);
  // #255: an answer that names the engine or a library is replaced by plain words; a credential never reaches the screen either way.
  await assert.rejects(generateLiveWireframe(source, 2, undefined, async () => Response.json({ error: "Python failed: api_key=PlantedEngineKey0123456789abcdef" }, { status: 500 })),
    (e: unknown) => e instanceof Error && e.message === "This sheet's drawing lines could not be read. The drawing itself still opens in Drawings.");
});
test("result rejects other source/page, count mismatches, invalid commands and nonfinite geometry", () => {
  const badSource = fixture(); badSource.source.sha256 = "0".repeat(64);
  assert.throws(() => parseLiveWireframe(badSource, source, 2), /active source/);
  assert.throws(() => parseLiveWireframe(fixture(), source, 1), /active source/);
  const badCount = fixture(); badCount.pages[0].pathCount = 2;
  assert.throws(() => parseLiveWireframe(badCount, source, 2), /count/i);
  const badPath = fixture(); badPath.pages[0].paths[0].commands[1] = ["script", 0, 0];
  assert.throws(() => parseLiveWireframe(badPath, source, 2));
  const badNumber = fixture(); badNumber.pages[0].widthPt = Infinity;
  assert.throws(() => parseLiveWireframe(badNumber, source, 2));
});
test("a PDF over the tracing limit is told its size, the limit and what to do, never that its format is not connected", async () => {
  assert.equal(pdfTooBigForTracingText(74303706), "This PDF is 71 MB, and automatic 3D tracing reads PDFs up to 30 MB. To see it in 3D, print or export just the plan sheets you need as a smaller PDF and open that one. The drawing itself still opens in Drawings and can be measured in Takeoff.");
  assert.equal(pdfTooBigForOutlineText(74303706), "This PDF is 71 MB, and the 2D source lines read PDFs up to 30 MB too.");
  assert.match(pdfTooBigForTracingText(31 * 1024 * 1024 + 1), /^This PDF is 31 MB, and/);
  assert.match(pdfTooBigForTracingText(30 * 1024 * 1024 + 1), /^This PDF is 30 MB, and/);
  const big = { ...source, bytes: new Uint8Array(MAX_LIVE_TRACE_SOURCE_BYTES + 1), sizeBytes: MAX_LIVE_TRACE_SOURCE_BYTES + 1 };
  await assert.rejects(generateLiveWireframe(big, 1, undefined, async () => Response.json(fixture())), /^Error: This PDF is 30 MB, and the 2D source lines read PDFs up to 30 MB too\.$/);
  await assert.rejects(generateLiveWireframe({ ...source, kind: "svg" }, 1, undefined, async () => Response.json(fixture())), /^Error: The 2D source lines read PDF drawings only\.$/);
});
test("the viewer says how big the PDF is when that is why there is no live model", async () => {
  const { readFileSync } = await import("node:fs");
  const viewer = readFileSync(new URL("./SourceBuildingViewer.tsx", import.meta.url), "utf8");
  assert.equal(viewer.split("pdfTooBigForTracingText(binary.sizeBytes)").length - 1, 2, "both places that say there is no live model");
});
test("a thinned outline keeps its page honest: the count is of what is sent and the page says how many were left out", () => {
  const thinned = fixture();
  (thinned.pages[0] as Record<string, unknown>).thinned = { pathsKept: 1, pathsDropped: 22760, largestDroppedPt: 0.6 };
  const parsed = parseLiveWireframe(thinned, source, 2);
  assert.deepEqual(parsed.pages[0].thinned, { pathsKept: 1, pathsDropped: 22760, largestDroppedPt: 0.6 });
  assert.equal(parseLiveWireframe(fixture(), source, 2).pages[0].thinned, undefined, "an outline that fitted says nothing");
  for (const bad of [{ pathsKept: 1, pathsDropped: -1, largestDroppedPt: 0.6 }, { pathsKept: 1, pathsDropped: 5, largestDroppedPt: Infinity }, { pathsKept: 1, pathsDropped: 5, largestDroppedPt: 1, extra: true }]) {
    const broken = fixture();
    (broken.pages[0] as Record<string, unknown>).thinned = bad;
    assert.throws(() => parseLiveWireframe(broken, source, 2), JSON.stringify(bad));
  }
});
test("cancellation prevents a late previous-document result, even if the transport ignores abort", async () => {
  const controller = new AbortController();
  await assert.rejects(generateLiveWireframe(source, 2, controller.signal, async () => {
    controller.abort(); return Response.json(fixture());
  }), { name: "AbortError" });
});
test("#190: sheet 120 parses cleanly and schema failures return plain-English errors without raw Zod JSON", async () => {
  const sheet120 = fixture();
  sheet120.source.pageCount = 120;
  sheet120.pages[0].page = 120;
  const parsed = parseLiveWireframe(sheet120, source, 120);
  assert.equal(parsed.pages[0].page, 120);
  assert.equal(parsed.source.pageCount, 120);

  const generated = await generateLiveWireframe(source, 120, undefined, async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.page, 120);
    return Response.json(sheet120);
  });
  assert.equal(generated.pages[0].page, 120);

  const overCap = fixture();
  overCap.source.pageCount = 2001;
  overCap.pages[0].page = 2001;
  assert.throws(
    () => parseLiveWireframe(overCap, source, 2001),
    (err: unknown) => err instanceof Error && /supported range \(1–2000\)/i.test(err.message) && !err.message.includes('[{"'),
  );

  const badShape = { ...fixture(), status: "bogus" };
  assert.throws(
    () => parseLiveWireframe(badShape, source, 2),
    (err: unknown) => err instanceof Error && /unreadable outline/i.test(err.message) && !err.message.includes('[{"'),
  );
});
