import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { sourceGeometry, geometryRequestSchema } from "./sourceGeometry.server.ts";

test("wireframe output is explicit and unknown output modes are refused", () => {
  const input = { pdfBase64: "JVBERg==", sha256: "a".repeat(64), page: 1 };
  assert.equal(geometryRequestSchema.parse(input).output, undefined);
  assert.equal(geometryRequestSchema.parse({ ...input, output: "wireframe" }).output, "wireframe");
  assert.equal(geometryRequestSchema.safeParse({ ...input, output: "invented" }).success, false);
});

test("real Python bridge emits source-bound paths, preserves assistant mode and closes a cancelled worker before replacement", { skip: process.env.XRAY_SOURCE_ENGINE_TESTS !== "1" }, async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 200]).drawLine({ start: { x: 10, y: 20 }, end: { x: 100, y: 80 }, thickness: 1 });
  const bytes = await pdf.save();
  const request = { pdfBase64: Buffer.from(bytes).toString("base64"), sha256: createHash("sha256").update(bytes).digest("hex"), page: 1 };
  const result = await sourceGeometry({ ...request, output: "wireframe" }) as { schema: string; source: { sha256: string }; pages: Array<{ pathCount: number }> };
  assert.equal(result.schema, "xray.source-wireframe/v1");
  assert.equal(result.source.sha256, request.sha256);
  assert.equal(result.pages[0].pathCount, 1);
  const oldContract = await sourceGeometry(request);
  assert.equal(oldContract.schema, "xray.assistant-source-geometry/v1");
  assert.equal(oldContract.sourceSha256, request.sha256);

  const controller = new AbortController();
  const cancelled = sourceGeometry({ ...request, output: "wireframe" }, controller.signal);
  const rejection = assert.rejects(cancelled);
  controller.abort();
  await rejection;
  const replacement = await sourceGeometry({ ...request, output: "wireframe" });
  assert.equal(replacement.schema, "xray.source-wireframe/v1");
  await assert.rejects(sourceGeometry({ ...request, output: "wireframe", sha256: "0".repeat(64) }), /extraction failed/);
});