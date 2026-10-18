import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { createDefaultJob, fencingJobSchema, type DocumentRevision, type FencingJob } from "./domain.ts";
import {
  applySupportingDocumentRegisterCommand,
  getSupportingDocumentRequirementStatus,
} from "./supportingDocumentRegisterModel.ts";

const NOW = "2026-10-18T00:00:00.000Z";

function syntheticDocument(id: string, content: string): DocumentRevision {
  return {
    id,
    name: `${id}.pdf`,
    kind: "pdf",
    importedAt: NOW,
    pageCount: 1,
    sha256: createHash("sha256").update(content).digest("hex"),
    source: "web",
  };
}

function jobWithDocuments(...documents: DocumentRevision[]): FencingJob {
  const job = createDefaultJob(NOW);
  job.id = "synthetic-project";
  job.documents = [job.documents[0]!, ...documents];
  job.activeDocumentId = documents[0]?.id ?? job.documents[0]!.id;
  return fencingJobSchema.parse(job);
}

function withDrawing(job: FencingJob, document: DocumentRevision): FencingJob {
  return fencingJobSchema.parse({
    ...job,
    sourceDrawingRegister: {
      schemaVersion: 1,
      drawings: [{
        id: "synthetic-drawing-a101",
        title: "Synthetic architectural plan",
        drawingNumber: "A-101",
        discipline: "Architectural",
        revisions: [{
          documentId: document.id,
          sourceSha256: document.sha256!,
          revisionLabel: "P1",
          issueDateText: "2026-01-02",
          metadataConfirmed: true,
          supersedesDocumentId: null,
        }],
        currentDocumentId: document.id,
      }],
    },
  });
}

describe("supporting document register", () => {
  it("keeps legacy project records valid and does not invent required-document checks", () => {
    const report = syntheticDocument("synthetic-report", "synthetic report bytes");
    const job = jobWithDocuments(report);

    assert.equal(fencingJobSchema.parse(job).supportingDocumentRegister, undefined);
    assert.deepEqual(getSupportingDocumentRequirementStatus(job), []);
  });

  it("tracks explicit missing, review-needed, current, and superseded requirement states", () => {
    const plan = syntheticDocument("synthetic-plan", "synthetic plan bytes");
    const report = syntheticDocument("synthetic-geotech", "synthetic geotechnical report bytes");
    const job = withDrawing(jobWithDocuments(plan, report), plan);
    const scope = { kind: "drawings" as const, drawingIds: ["synthetic-drawing-a101"] };
    const drawingReferences = [{ drawingId: "synthetic-drawing-a101", sourceDocumentId: plan.id, sourceSha256: plan.sha256! }];
    const required = applySupportingDocumentRegisterCommand(job, {
      type: "require-supporting-document",
      documentType: "geotechnical-report",
      label: "Geotechnical report before foundation design",
      scope,
    }, NOW);
    const [missing] = getSupportingDocumentRequirementStatus(required);
    assert.equal(missing?.status, "missing");

    const registered = applySupportingDocumentRegisterCommand(required, {
      type: "register-supporting-document",
      documentId: report.id,
      documentType: "geotechnical-report",
      title: "Synthetic site investigation report",
      scope,
      drawingReferences,
      note: "Source identity and drawing relationship are manually confirmed.",
    }, NOW);
    const entry = registered.supportingDocumentRegister?.entries[0]!;
    const [reviewNeeded] = getSupportingDocumentRequirementStatus(registered);
    assert.equal(entry.reviewState, "needs-review");
    assert.equal(reviewNeeded?.status, "missing", "matching type and scope alone must not satisfy a requirement without an explicit evidence link");
    assert.deepEqual(reviewNeeded?.targets.map((target) => target.drawingId), ["synthetic-drawing-a101"]);

    const linked = applySupportingDocumentRegisterCommand(registered, {
      type: "link-supporting-document-evidence",
      requirementId: registered.supportingDocumentRegister!.requirements[0]!.id,
      evidenceEntryIds: [entry.id],
    }, NOW);
    const [linkedReviewNeeded] = getSupportingDocumentRequirementStatus(linked);
    assert.equal(linkedReviewNeeded?.status, "needs-review");
    assert.deepEqual(linkedReviewNeeded?.evidenceDocumentIds, [report.id]);

    const confirmed = applySupportingDocumentRegisterCommand(linked, {
      type: "update-supporting-document",
      entryId: entry.id,
      documentType: entry.type,
      title: entry.title,
      reviewState: "confirmed-current",
      scope: entry.scope,
      drawingReferences: entry.drawingReferences,
      note: entry.note,
    }, NOW);
    assert.equal(getSupportingDocumentRequirementStatus(confirmed)[0]?.status, "satisfied");

    const laterPlan = syntheticDocument("synthetic-plan-p2", "synthetic plan P2 bytes");
    const changedPlan = fencingJobSchema.parse({
      ...confirmed,
      documents: [...confirmed.documents, laterPlan],
      sourceDrawingRegister: {
        ...confirmed.sourceDrawingRegister!,
        drawings: confirmed.sourceDrawingRegister!.drawings.map((drawing) => ({
          ...drawing,
          revisions: [...drawing.revisions, {
            documentId: laterPlan.id,
            sourceSha256: laterPlan.sha256!,
            revisionLabel: "P2",
            issueDateText: "2026-02-03",
            metadataConfirmed: true,
            supersedesDocumentId: plan.id,
          }],
          currentDocumentId: laterPlan.id,
        })),
      },
    });
    assert.equal(getSupportingDocumentRequirementStatus(changedPlan)[0]?.status, "superseded", "a report tied to an older exact plan issue cannot silently satisfy a requirement for the new issue");

    const superseded = applySupportingDocumentRegisterCommand(confirmed, {
      type: "update-supporting-document",
      entryId: entry.id,
      documentType: entry.type,
      title: entry.title,
      reviewState: "superseded",
      scope: entry.scope,
      drawingReferences: entry.drawingReferences,
      note: entry.note,
    }, NOW);
    assert.equal(getSupportingDocumentRequirementStatus(superseded)[0]?.status, "superseded");
  });

  it("reports the uncovered drawing when linked evidence for another drawing goes out of date", () => {
    const planA = syntheticDocument("synthetic-plan-a", "synthetic plan A P1 bytes");
    const planB = syntheticDocument("synthetic-plan-b", "synthetic plan B P1 bytes");
    const report = syntheticDocument("synthetic-geotech-a", "synthetic geotechnical report for plan A");
    const base = jobWithDocuments(planA, planB, report);
    const job = fencingJobSchema.parse({
      ...base,
      sourceDrawingRegister: {
        schemaVersion: 1,
        drawings: [
          {
            id: "synthetic-drawing-a101",
            title: "Synthetic plan A",
            drawingNumber: "A-101",
            discipline: "Architectural",
            revisions: [{ documentId: planA.id, sourceSha256: planA.sha256!, revisionLabel: "P1", issueDateText: "", metadataConfirmed: true, supersedesDocumentId: null }],
            currentDocumentId: planA.id,
          },
          {
            id: "synthetic-drawing-a102",
            title: "Synthetic plan B",
            drawingNumber: "A-102",
            discipline: "Architectural",
            revisions: [{ documentId: planB.id, sourceSha256: planB.sha256!, revisionLabel: "P1", issueDateText: "", metadataConfirmed: true, supersedesDocumentId: null }],
            currentDocumentId: planB.id,
          },
        ],
      },
    });
    const requirementScope = { kind: "drawings" as const, drawingIds: ["synthetic-drawing-a101", "synthetic-drawing-a102"] };
    const entryScope = { kind: "drawings" as const, drawingIds: ["synthetic-drawing-a101"] };
    const required = applySupportingDocumentRegisterCommand(job, {
      type: "require-supporting-document",
      documentType: "geotechnical-report",
      label: "Geotechnical evidence for both synthetic plans",
      scope: requirementScope,
    }, NOW);
    const registered = applySupportingDocumentRegisterCommand(required, {
      type: "register-supporting-document",
      documentId: report.id,
      documentType: "geotechnical-report",
      title: "Synthetic plan A site report",
      scope: entryScope,
      drawingReferences: [{ drawingId: "synthetic-drawing-a101", sourceDocumentId: planA.id, sourceSha256: planA.sha256! }],
      note: "Synthetic per-drawing evidence fixture.",
    }, NOW);
    const entry = registered.supportingDocumentRegister!.entries[0]!;
    const linked = applySupportingDocumentRegisterCommand(registered, {
      type: "link-supporting-document-evidence",
      requirementId: registered.supportingDocumentRegister!.requirements[0]!.id,
      evidenceEntryIds: [entry.id],
    }, NOW);
    const confirmed = applySupportingDocumentRegisterCommand(linked, {
      type: "update-supporting-document",
      entryId: entry.id,
      documentType: entry.type,
      title: entry.title,
      reviewState: "confirmed-current",
      scope: entry.scope,
      drawingReferences: entry.drawingReferences,
      note: entry.note,
    }, NOW);
    const p2 = syntheticDocument("synthetic-plan-a-p2", "synthetic plan A P2 bytes");
    const changed = fencingJobSchema.parse({
      ...confirmed,
      documents: [...confirmed.documents, p2],
      sourceDrawingRegister: {
        ...confirmed.sourceDrawingRegister!,
        drawings: confirmed.sourceDrawingRegister!.drawings.map((drawing) => drawing.id === "synthetic-drawing-a101"
          ? {
              ...drawing,
              revisions: [...drawing.revisions, { documentId: p2.id, sourceSha256: p2.sha256!, revisionLabel: "P2", issueDateText: "", metadataConfirmed: true, supersedesDocumentId: planA.id }],
              currentDocumentId: p2.id,
            }
          : drawing),
      },
    });
    const [result] = getSupportingDocumentRequirementStatus(changed);
    assert.deepEqual(result?.targets.map((target) => target.status), ["superseded", "missing"]);
    assert.equal(result?.status, "missing", "a missing target stays the headline when another target has outdated evidence");
  });

  it("requires explicit project or registered-drawing scope and blocks sample and cross-project sources", () => {
    const plan = syntheticDocument("synthetic-plan", "synthetic plan bytes");
    const report = syntheticDocument("synthetic-report", "synthetic report bytes");
    const job = withDrawing(jobWithDocuments(plan, report), plan);
    const anotherProject = jobWithDocuments(syntheticDocument(report.id, "different project bytes"));

    assert.throws(() => applySupportingDocumentRegisterCommand(job, {
      type: "register-supporting-document",
      documentId: "missing-document-from-another-project",
      documentType: "survey",
      title: "Synthetic survey",
      scope: { kind: "project" },
      drawingReferences: [],
      note: "",
    }), /imported source from this project/i);
    assert.throws(() => applySupportingDocumentRegisterCommand(job, {
      type: "register-supporting-document",
      documentId: job.documents[0]!.id,
      documentType: "survey",
      title: "Synthetic survey",
      scope: { kind: "project" },
      drawingReferences: [],
      note: "",
    }), /imported source from this project/i);
    assert.throws(() => applySupportingDocumentRegisterCommand(anotherProject, {
      type: "register-supporting-document",
      documentId: "missing-document-from-another-project",
      documentType: "survey",
      title: "Synthetic survey",
      scope: { kind: "project" },
      drawingReferences: [],
      note: "",
    }), /imported source from this project/i);
    assert.throws(() => applySupportingDocumentRegisterCommand(job, {
      type: "register-supporting-document",
      documentId: report.id,
      documentType: "survey",
      title: "Synthetic survey",
      scope: { kind: "drawings", drawingIds: ["unknown-drawing"] },
      drawingReferences: [{ drawingId: "unknown-drawing", sourceDocumentId: plan.id, sourceSha256: plan.sha256! }],
      note: "",
    }), /drawings registered in this project/i);
  });

  it("binds repeated source IDs to the bytes imported into each project", () => {
    const sourceA = syntheticDocument("shared-synthetic-document", "Synthetic project A survey bytes");
    const sourceB = syntheticDocument("shared-synthetic-document", "Synthetic project B survey bytes");
    const projectA = fencingJobSchema.parse({ ...jobWithDocuments(sourceA), id: "synthetic-project-a" });
    const projectB = fencingJobSchema.parse({ ...jobWithDocuments(sourceB), id: "synthetic-project-b" });
    assert.notEqual(sourceA.sha256, sourceB.sha256);

    const registeredA = applySupportingDocumentRegisterCommand(projectA, {
      type: "register-supporting-document",
      documentId: sourceA.id,
      documentType: "survey",
      title: "Synthetic project A survey",
      scope: { kind: "project" },
      drawingReferences: [],
      note: "Synthetic project isolation regression.",
    }, NOW);
    const entryA = registeredA.supportingDocumentRegister!.entries[0]!;
    assert.equal(entryA.sourceSha256, sourceA.sha256);
    assert.throws(() => fencingJobSchema.parse({
      ...projectB,
      supportingDocumentRegister: registeredA.supportingDocumentRegister,
    }), /hash must match the exact imported source/i);
    assert.throws(() => applySupportingDocumentRegisterCommand(projectB, {
      type: "remove-supporting-document",
      entryId: entryA.id,
    }, NOW), /no longer in this project register/i);
  });

  it("rejects stale source hashes, unregistered drawing links, and duplicate source records", () => {
    const plan = syntheticDocument("synthetic-plan", "synthetic plan bytes");
    const report = syntheticDocument("synthetic-report", "synthetic report bytes");
    const job = withDrawing(jobWithDocuments(plan, report), plan);

    assert.throws(() => fencingJobSchema.parse({
      ...job,
      supportingDocumentRegister: {
        schemaVersion: 1,
        entries: [{
          id: "synthetic-entry",
          documentId: report.id,
          sourceSha256: "f".repeat(64),
          type: "survey",
          title: "Synthetic survey",
          reviewState: "confirmed-current",
          scope: { kind: "drawings", drawingIds: ["not-registered"] },
          drawingReferences: [{ drawingId: "not-registered", sourceDocumentId: plan.id, sourceSha256: plan.sha256! }],
          note: "",
        }],
        requirements: [],
      },
    }), /hash must match|not registered/i);

    const matchingEntry = {
      id: "synthetic-entry",
      documentId: report.id,
      sourceSha256: report.sha256!,
      type: "survey" as const,
      title: "Synthetic survey",
      reviewState: "confirmed-current" as const,
      scope: { kind: "project" as const },
      drawingReferences: [],
      note: "",
    };
    assert.throws(() => fencingJobSchema.parse({
      ...job,
      supportingDocumentRegister: {
        schemaVersion: 1,
        entries: [matchingEntry, { ...matchingEntry, id: "synthetic-entry-2" }],
        requirements: [],
      },
    }), /already listed in the supporting-document register/i);
  });
});
