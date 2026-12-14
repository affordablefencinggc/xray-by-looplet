import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { AUTHORED_EXPORT_SCALE_EVIDENCE, authoredExportScale, isAuthoredDesignExportName } from "./authoredExport.ts";
import { createDefaultJob, createReviewDecision, createRunSpecification, type FencingJob } from "./domain.ts";
import { emptyProject, newWall, validateProject } from "./architect/model.ts";
import { exportDxf } from "./architect/exchange.ts";
import { exportIfc } from "./architect/ifc.ts";
import { designImageName } from "./architect/designImage.ts";
import { issueFileName } from "./architect/issueSet.ts";
import { exportIssuedDrawingPdf } from "./architect/issuedDrawingPdf.ts";
import { authoredSheets } from "./architect/authoredSheetSet.ts";
import { recordDrawingIssue } from "./architect/issueHistory.ts";
import { reviewIssueSet } from "./architect/issueSet.ts";
import {
  emptyRegistry,
  parseRegistry,
  planProjectDuplicate,
  serializeRegistry,
  summarize,
  upsertEntry,
} from "./projectRegistry.ts";
import { captureProjectBackup, emptyBackupRecords, parseProjectBackup } from "./projectBackup.ts";
import { buildQuoteDraft, quoteDraftPdf } from "./pricing/quotePdf.ts";
import { handoverBaseName, quoteHandoverFiles } from "./pricing/quoteHandover.ts";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, type PriceImport } from "./pricing/priceBooks.ts";
import { checkReferencedFiles, missingFilesSentence } from "./referencedFiles.ts";
import { applySourceDrawingRegisterCommand, sourceRevisionEvidenceInventory } from "./sourceDrawingRegisterModel.ts";

const UNICODE_120_NAME =
  "Café Façade & Ārchitectural — 27 Ebden St / Claremont TAS [Lot 11:RP85864] · Coastal Mākaro Villa Build Stage 1234567890"
    .slice(0, 120);
assert.equal(UNICODE_120_NAME.length, 120);

const PURE_NON_LATIN_120 = "建築設計プロジェクト東京・横浜・大阪・京都・札幌・福岡・仙台・名古屋・広島・神戸".repeat(4).slice(0, 120);
assert.equal(PURE_NON_LATIN_120.length, 120);

const FORBIDDEN_FILENAME_CHARS = /[<>:"/\\|?*\x00-\x1f]/;

describe("Item #14: 120-character & Unicode project naming, export filename sanitization, and takeoff drawing-deletion warnings", () => {
  it("preserves 120-character Unicode names in projectRegistry, duplicate planning, and projectBackup", async () => {
    const job = createDefaultJob("2026-12-14T00:00:00.000Z");
    job.name = UNICODE_120_NAME;

    const summary = summarize(job);
    assert.equal(summary.name, UNICODE_120_NAME);
    assert.equal(summary.name.length, 120);

    const reg = upsertEntry(emptyRegistry(), job);
    const roundTrippedReg = parseRegistry(serializeRegistry(reg));
    assert.equal(roundTrippedReg.entries[0]?.name, UNICODE_120_NAME);

    const dup = planProjectDuplicate(
      job,
      {
        id: "job-dup-unicode-120",
        name: UNICODE_120_NAME,
        createdAt: "2026-12-14T01:00:00.000Z",
        createPhotoId: () => "photo-dup-1",
      },
      roundTrippedReg,
    );
    assert.equal(dup.target.name, UNICODE_120_NAME);

    const backup = await captureProjectBackup(job, UNICODE_120_NAME, {
      records: async () => emptyBackupRecords(),
      currentJob: () => job,
      plan: async () => null,
      photo: async () => null,
    });
    const parsedBackup = await parseProjectBackup(JSON.stringify(backup));
    assert.equal(parsedBackup.name, UNICODE_120_NAME);
    assert.equal(parsedBackup.job.name, UNICODE_120_NAME);
  });

  it("sanitizes 120-character and Unicode project names cleanly across DXF, IFC, PDF, image, and Quote handover filenames", async () => {
    // 1. Design 3D image & PDF issue filenames
    const imgName = designImageName(UNICODE_120_NAME);
    assert.ok(!FORBIDDEN_FILENAME_CHARS.test(imgName));
    assert.ok(imgName.endsWith("-3d-view.png"));
    assert.ok(imgName.length <= 72);
    assert.equal(designImageName(PURE_NON_LATIN_120), "design-3d-view.png");

    const issuedName = issueFileName(
      {
        projectId: "p-14",
        projectName: UNICODE_120_NAME,
        designRevision: 7,
        sheets: [],
        missing: [],
        ready: true,
        summary: "ok",
      } as never,
      new Date("2026-12-14T00:00:00.000Z"),
    );
    assert.ok(!FORBIDDEN_FILENAME_CHARS.test(issuedName));
    assert.match(issuedName, /REV 7 2026-12-14\.pdf$/);
    assert.ok(issuedName.length <= 70);

    const fallbackIssuedName = issueFileName(
      {
        projectId: "p-14-jp",
        projectName: PURE_NON_LATIN_120,
        designRevision: 3,
        sheets: [],
        missing: [],
        ready: true,
        summary: "ok",
      } as never,
      new Date("2026-12-14T00:00:00.000Z"),
    );
    assert.equal(fallbackIssuedName, "design REV 3 2026-12-14.pdf");

    // 2. DXF & IFC4 export payloads accept 120-char Unicode project names cleanly
    const base = emptyProject("proj-naming-14");
    base.name = UNICODE_120_NAME;
    base.walls.push(newWall(base, base.levels[0]!.id, [0, 0], [4000, 0]));
    const project = validateProject(base);

    const dxf = await exportDxf(project);
    assert.match(dxf, /SECTION/);
    assert.match(dxf, /EOF\s*$/);

    const ifc = exportIfc(project);
    assert.match(ifc, /IFCPROJECT\(/);
    assert.match(ifc, /\\X2\\00E9\\X0\\/); // é encoded as IFC STEP extended hex

    // 3. Historical issued drawing PDF filename sanitization + valid PDF bytes
    const sheetId = authoredSheets(project).activeId;
    const issuedProject = recordDrawingIssue(
      project,
      reviewIssueSet(project, [sheetId], "Tender"),
      new Date("2026-12-14T02:00:00.000Z"),
      () => "issue-14",
    );
    const issuedPdf = await exportIssuedDrawingPdf(issuedProject.issues![0]!, sheetId);
    assert.ok(!FORBIDDEN_FILENAME_CHARS.test(issuedPdf.filename));
    assert.match(issuedPdf.filename, /\.pdf$/);
    assert.equal(new TextDecoder().decode(issuedPdf.bytes.slice(0, 5)), "%PDF-");

    // 4. Quote PDF & handover filenames sanitize 120-char Unicode references cleanly
    const rates: PriceImport = {
      metadata: {
        supplier: "Bunnings Trade",
        currency: "AUD",
        amountDecimals: 2,
        taxBasis: "exclusive",
        taxPercent: 10,
        effectiveDate: "2026-12-14",
        sourceReference: "Q4",
      },
      source: {
        fileName: "rates.csv",
        sizeBytes: 100,
        sha256: "a".repeat(64),
        delimiter: ",",
        headers: ["Code", "Description", "Unit", "Rate"],
        mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 },
      },
      rows: [
        { sourceLine: 2, stockCode: "CB-1800", description: "Colorbond 1.8m Fence Supply & Install", unit: "m", rate: 120 },
      ],
    };
    const bookId = "00000000-0000-4000-8000-000000000014";
    const lineId = "00000000-0000-4000-8000-000000000015" as `${string}-${string}-${string}-${string}-${string}`;
    const baseLib = appendPriceBookRevision(
      emptyPriceBookLibrary("proj-naming-14"),
      rates,
      "Supplier Sheet",
      null,
      () => bookId,
      "2026-12-14T00:00:00.000Z",
    );
    const lib = addPricedLine(baseLib, bookId, 1, 2, "25", () => lineId, "2026-12-14T00:00:00.000Z");
    const draft = buildQuoteDraft(
      lib,
      {
        from: UNICODE_120_NAME,
        customer: UNICODE_120_NAME,
        siteAddress: UNICODE_120_NAME,
        reference: UNICODE_120_NAME.slice(0, 60),
        validDays: 30,
        notes: UNICODE_120_NAME,
      },
      null,
      new Date("2026-12-14T00:00:00.000Z"),
    );
    const pdfBytes = await quoteDraftPdf(draft);
    assert.equal(new TextDecoder().decode(pdfBytes.slice(0, 5)), "%PDF-");

    const handoverBase = handoverBaseName(draft);
    assert.ok(!FORBIDDEN_FILENAME_CHARS.test(handoverBase));
    assert.ok(handoverBase.length <= 80);
    const files = quoteHandoverFiles(draft, pdfBytes);
    assert.ok(files.every((f) => !FORBIDDEN_FILENAME_CHARS.test(f.name) && f.name.length <= 100));

    // 5. Authored export naming & scale invariants
    assert.equal(isAuthoredDesignExportName("Authored design revision 12.pdf"), true);
    assert.equal(isAuthoredDesignExportName("Reviewed alteration revision 4 basis 27 Ebden.pdf"), true);
    assert.equal(isAuthoredDesignExportName("../evil.pdf"), false);
    assert.equal(authoredExportScale(100), 100);
    assert.equal(authoredExportScale(0), null);
    assert.match(AUTHORED_EXPORT_SCALE_EVIDENCE(100), /1:100/);
  });

  it("warns clearly when a drawing referenced by takeoff is deleted or missing", async () => {
    const planBytes = new TextEncoder().encode("<svg>measured plan</svg>");
    const sha = createHash("sha256").update(planBytes).digest("hex");

    const job = structuredClone(createDefaultJob("2026-12-14T00:00:00.000Z")) as FencingJob;
    job.name = UNICODE_120_NAME;
    job.documents = [
      {
        id: "doc-takeoff-1",
        name: "Ground-Plan-Rev-A.pdf",
        kind: "pdf",
        importedAt: "2026-12-14T00:00:00.000Z",
        pageCount: 1,
        sha256: sha,
        source: "web",
      },
    ];
    job.activeDocumentId = "doc-takeoff-1";
    job.runs = [
      {
        id: "run-1",
        revision: 1,
        label: "North boundary fence",
        sheet: 0,
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
        lengthM: 25,
        grossLengthM: 25,
        gateDeductionM: 0,
        netLengthM: 25,
        specification: createRunSpecification(),
        review: createReviewDecision(),
        sourceRef: { documentId: "doc-takeoff-1", sourceSha256: sha },
        photoIds: [],
      },
    ];
    job.takeoffItems = [{ id: "item-1", name: "Colorbond Fence", kind: "length", wastePercent: 5, note: "" }];
    job.takeoffAssignments = [{ entityType: "run", entityId: "run-1", itemId: "item-1" }];

    const registeredJob = applySourceDrawingRegisterCommand(
      job,
      {
        type: "register-document",
        documentId: "doc-takeoff-1",
        title: "Ground Floor Takeoff Plan",
        drawingNumber: "A-101",
        discipline: "Architectural",
        revisionLabel: "A",
        issueDateText: "2026-12-14",
      },
      "2026-12-14T00:00:00.000Z",
    );

    // 1. Present state: sourceRevisionEvidenceInventory links takeoff runs & assigned measurements
    const drawingId = registeredJob.sourceDrawingRegister!.drawings[0]!.id;
    const presentInv = sourceRevisionEvidenceInventory(registeredJob, drawingId, "doc-takeoff-1");
    assert.equal(presentInv.sourceState, "exact");
    assert.equal(presentInv.counts.measuredRuns, 1);
    assert.equal(presentInv.counts.assignedMeasurements, 1);

    // 2. Deleted/missing plan bytes: checkReferencedFiles & missingFilesSentence warn clearly naming takeoff dependents
    const report = await checkReferencedFiles(registeredJob, {
      plan: async () => null,
      photo: async () => null,
    });
    assert.equal(report.missing.length, 1);
    assert.ok(report.entries[0]!.usedBy.includes("1 measured run"));
    assert.ok(report.entries[0]!.usedBy.includes("the open drawing"));
    const warning = missingFilesSentence(report);
    assert.match(warning, /Ground-Plan-Rev-A\.pdf is missing/);
    assert.match(warning, /Restore it from a backup.*or remove what depends on/i);

    // 3. Removing the document record from job.documents flags sourceState="missing" and workspaceState="source-unverified"
    const withoutDoc: FencingJob = { ...registeredJob, documents: [] };
    const deletedInv = sourceRevisionEvidenceInventory(withoutDoc, drawingId, "doc-takeoff-1");
    assert.equal(deletedInv.sourceState, "missing");
    assert.equal(deletedInv.workspaceState, "source-unverified");
  });
});
