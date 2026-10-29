import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inspectDesktopPlanBatch,
  importPlanFiles,
  PlanImportBatchError,
  PlanImportCancelledError,
} from "./engine.ts";
import { MAX_PLAN_BATCH_BYTES, MAX_PLAN_BATCH_FILES, MAX_PLAN_BYTES } from "./documentContract.ts";

const encoder = new TextEncoder();

function syntheticPdf(pageSizes: readonly [number, number][]): Uint8Array {
  const pageObjects = pageSizes.map(([width, height], index) => {
    const id = index + 3;
    return `${id} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] >>\nendobj`;
  });
  const kids = pageSizes.map((_, index) => `${index + 3} 0 R`).join(" ");
  return encoder.encode([
    "%PDF-1.4",
    "1 0 obj",
    "<< /Type /Catalog /Pages 2 0 R >>",
    "endobj",
    "2 0 obj",
    `<< /Type /Pages /Kids [${kids}] /Count ${pageSizes.length} >>`,
    "endobj",
    ...pageObjects,
    "trailer",
    "<< /Root 1 0 R >>",
    "%%EOF",
  ].join("\n"));
}

function file(name: string, bytes: Uint8Array, type = "application/pdf"): File {
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new File([copy], name, { type });
}

function unreadableFile(name: string, size: number): File {
  return {
    name,
    size,
    arrayBuffer: async () => { throw new Error("Batch limits should stop before bytes are read."); },
  } as unknown as File;
}

function desktopPayload(
  name: string,
  kind: "pdf" | "dxf" | "svg",
  bytes: Uint8Array,
  takeoff: unknown | null = null,
) {
  const mimeType = kind === "pdf" ? "application/pdf" : kind === "dxf" ? "application/dxf" : "image/svg+xml";
  return {
    name,
    kind,
    mimeType,
    sizeBytes: bytes.byteLength,
    bytesBase64: Buffer.from(bytes).toString("base64"),
    takeoff,
  };
}

describe("multi-file source preflight", () => {
  it("retains selected file order, original bytes, page count and per-page MediaBox dimensions", async () => {
    const first = syntheticPdf([[595, 842], [842, 595]]);
    const second = syntheticPdf([[420, 297]]);
    const selected = [file("architectural-set.pdf", first), file("site-plan.pdf", second)];

    const plans = await importPlanFiles(selected);

    assert.deepEqual(plans.map((plan) => plan.revision.name), ["architectural-set.pdf", "site-plan.pdf"]);
    assert.deepEqual(plans.map((plan) => plan.revision.pageCount), [2, 1]);
    assert.equal(new TextDecoder().decode(plans[0].binary.bytes).includes("/MediaBox [0 0 595 842]"), true);
    assert.equal(new TextDecoder().decode(plans[0].binary.bytes).includes("/MediaBox [0 0 842 595]"), true);
    assert.equal(new TextDecoder().decode(plans[1].binary.bytes).includes("/MediaBox [0 0 420 297]"), true);
    assert.deepEqual(Buffer.from(plans[0].binary.bytes), Buffer.from(first));
    assert.deepEqual(Buffer.from(plans[1].binary.bytes), Buffer.from(second));
    assert.notEqual(plans[0].revision.id, plans[1].revision.id);
  });

  it("reports every invalid selected file together and returns no import candidates", async () => {
    const valid = file("valid.pdf", syntheticPdf([[612, 792]]));
    const invalidPdf = file("wrong-content.pdf", encoder.encode("<svg></svg>"));
    const invalidSvg = file("malformed.svg", encoder.encode("<html>not a drawing</html>"), "image/svg+xml");

    await assert.rejects(
      importPlanFiles([valid, invalidPdf, invalidSvg]),
      (error: unknown) => {
        assert.ok(error instanceof PlanImportBatchError);
        assert.equal(error.issues.length, 2);
        assert.deepEqual(error.issues.map((issue) => issue.fileName), ["wrong-content.pdf", "malformed.svg"]);
        assert.match(error.message, /No plans were imported/);
        return true;
      },
    );
  });

  it("says which file and step it is on, in order, for each selected drawing (U-08)", async () => {
    const steps: string[] = [];
    await importPlanFiles([file("a.pdf", syntheticPdf([[595, 842]])), file("b.pdf", syntheticPdf([[420, 297]]))], {
      onProgress: (p) => steps.push(`${p.index}/${p.count} ${p.fileName} ${p.step}`),
    });
    assert.deepEqual(steps, ["1/2 a.pdf reading", "2/2 b.pdf reading", "1/2 a.pdf preparing", "2/2 b.pdf preparing"]);
  });

  it("stops between files when asked, and returns nothing, so nothing can be saved (U-08)", async () => {
    const controller = new AbortController();
    const steps: string[] = [];
    await assert.rejects(
      importPlanFiles([file("a.pdf", syntheticPdf([[595, 842]])), file("b.pdf", syntheticPdf([[420, 297]]))], {
        signal: controller.signal,
        onProgress: (p) => { steps.push(`${p.fileName} ${p.step}`); if (p.fileName === "a.pdf") controller.abort(); },
      }),
      PlanImportCancelledError,
    );
    assert.deepEqual(steps, ["a.pdf reading"]);
    const already = new AbortController(); already.abort();
    await assert.rejects(importPlanFiles([file("a.pdf", syntheticPdf([[595, 842]]))], { signal: already.signal }), PlanImportCancelledError);
  });

  it("treats an empty selection as cancellation before any candidate is produced", async () => {
    await assert.rejects(importPlanFiles([]), PlanImportCancelledError);
  });

  it("rejects selections beyond shared count and byte caps before reading source bytes", async () => {
    const tooMany = Array.from({ length: MAX_PLAN_BATCH_FILES + 1 }, (_, index) => unreadableFile(`plan-${index}.pdf`, 1));
    const tooLarge = [
      unreadableFile("plan-a.pdf", MAX_PLAN_BYTES),
      unreadableFile("plan-b.pdf", MAX_PLAN_BYTES),
      unreadableFile("plan-c.pdf", MAX_PLAN_BATCH_BYTES - (MAX_PLAN_BYTES * 2) + 1),
    ];

    await assert.rejects(importPlanFiles(tooMany), (error: unknown) => {
      assert.ok(error instanceof PlanImportBatchError);
      assert.match(error.message, new RegExp(`no more than ${MAX_PLAN_BATCH_FILES}`));
      return true;
    });
    await assert.rejects(importPlanFiles(tooLarge), (error: unknown) => {
      assert.ok(error instanceof PlanImportBatchError);
      assert.match(error.message, /batch limit/);
      return true;
    });
  });
});

describe("desktop multi-file source preflight", () => {
  it("adapts ordered native payloads, preserves source and takeoff, then attaches DXF sheet view", async () => {
    const pdfBytes = syntheticPdf([[595, 842], [842, 595]]);
    const dxfBytes = encoder.encode("0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n");
    const takeoff = { schema: "xray.takeoff/v1", quantities: [{ id: "synthetic-q1", value: 3 }] };
    const cadCalls: { name: string; sha256: string; bytes: Uint8Array }[] = [];

    const plans = await inspectDesktopPlanBatch([
      desktopPayload("floor-set.pdf", "pdf", pdfBytes, takeoff),
      desktopPayload("site.dxf", "dxf", dxfBytes),
    ], async (bytes, sha256) => {
      cadCalls.push({ name: "site.dxf", sha256, bytes: bytes.slice() });
      throw new Error("Synthetic CAD view unavailable");
    });

    assert.deepEqual(plans.map((plan) => plan.revision.name), ["floor-set.pdf", "site.dxf"]);
    assert.deepEqual(plans.map((plan) => plan.revision.source), ["desktop", "desktop"]);
    assert.deepEqual(plans.map((plan) => plan.revision.pageCount), [2, 1]);
    assert.deepEqual(Buffer.from(plans[0].binary.bytes), Buffer.from(pdfBytes));
    assert.deepEqual(Buffer.from(plans[1].binary.bytes), Buffer.from(dxfBytes));
    assert.deepEqual(plans[0].takeoff, takeoff, "native takeoff survives inspection");
    assert.equal(plans[1].takeoff, null);
    assert.equal(cadCalls.length, 1, "DXF is enriched after the selected batch is inspected");
    assert.equal(cadCalls[0].sha256, plans[1].binary.sha256);
    assert.deepEqual(Buffer.from(cadCalls[0].bytes), Buffer.from(dxfBytes));
    assert.match(plans[1].note, /CAD sheet view unavailable/);
  });

  it("treats native cancellation and an empty selection as cancellation", async () => {
    await assert.rejects(inspectDesktopPlanBatch(null), PlanImportCancelledError);
    await assert.rejects(inspectDesktopPlanBatch([]), PlanImportCancelledError);
  });

  it("checks shared count and byte caps before base64 validation or decoding", async () => {
    const unreadPayload = (name: string, sizeBytes: number) => ({
      name,
      kind: "pdf" as const,
      mimeType: "application/pdf",
      sizeBytes,
      bytesBase64: "",
      takeoff: null,
    });
    const tooMany = Array.from({ length: MAX_PLAN_BATCH_FILES + 1 }, (_, index) => unreadPayload(`plan-${index}.pdf`, 1));
    await assert.rejects(inspectDesktopPlanBatch(tooMany), (error: unknown) => {
      assert.ok(error instanceof PlanImportBatchError);
      assert.match(error.message, new RegExp(`no more than ${MAX_PLAN_BATCH_FILES}`));
      return true;
    });

    const tooLarge = [
      unreadPayload("plan-a.pdf", MAX_PLAN_BYTES),
      unreadPayload("plan-b.pdf", MAX_PLAN_BYTES),
      unreadPayload("plan-c.pdf", MAX_PLAN_BATCH_BYTES - MAX_PLAN_BYTES * 2 + 1),
    ];
    await assert.rejects(inspectDesktopPlanBatch(tooLarge), (error: unknown) => {
      assert.ok(error instanceof PlanImportBatchError);
      assert.match(error.message, /batch limit/);
      return true;
    });
  });
});

import { importStatusText } from "./importProgress.ts";
describe("the import status line (U-08)", () => {
  it("names the file, its place in the batch, its size and the step, and says nothing is saved yet", () => {
    assert.equal(importStatusText({ phase: "working", stop: () => {}, progress: { fileName: "big.pdf", index: 1, count: 2, sizeBytes: 47185920, step: "reading" } }),
      "Opening big.pdf (1 of 2, 45.0 MB): reading and checking the file. Nothing is saved until every file is checked.");
    assert.equal(importStatusText({ phase: "working", stop: () => {}, progress: { fileName: "plan.dxf", index: 1, count: 1, sizeBytes: 2048, step: "preparing" } }),
      "Opening plan.dxf (2 KB): preparing its sheets. Nothing is saved until every file is checked.");
  });
  it("says saving cannot be stopped part way, says a stop added nothing, and says nothing when idle", () => {
    assert.match(importStatusText({ phase: "saving", fileNames: ["a.pdf", "b.pdf"] })!, /^Saving a\.pdf, b\.pdf to this project\. This cannot be stopped part way/);
    assert.equal(importStatusText({ phase: "stopped" }), "Opening stopped. Nothing was added to this project.");
    assert.equal(importStatusText(null), null);
  });
});
