import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDefaultJob } from "./domain.ts";
import { useStudio } from "./store.ts";

describe("supporting-document register store guard", () => {
  it("requires the hydrated active project revision before saving explicit document links", () => {
    const previous = useStudio.getState();
    try {
      const job = createDefaultJob("2026-10-18T00:00:00.000Z");
      const source = {
        ...job.documents[0]!,
        id: "synthetic-geotechnical-report",
        name: "Synthetic geotechnical report.pdf",
        kind: "pdf" as const,
        source: "web" as const,
        sha256: "a".repeat(64),
      };
      job.documents = [...job.documents, source];
      useStudio.setState({
        job,
        persistenceHydrated: true,
        persistenceRecoveryBlocked: false,
        projectWriteStale: false,
      });

      const command = {
        type: "register-supporting-document" as const,
        documentId: source.id,
        documentType: "geotechnical-report" as const,
        title: "Synthetic geotechnical report",
        scope: { kind: "project" as const },
        drawingReferences: [],
        note: "Synthetic store guard test.",
      };
      const untouched = JSON.stringify(useStudio.getState().job);

      assert.equal(useStudio.getState().updateSupportingDocumentRegister(command, "another-project", job.revision).ok, false);
      assert.equal(useStudio.getState().updateSupportingDocumentRegister(command, job.id, job.revision - 1).ok, false);
      useStudio.setState({ projectWriteStale: true });
      assert.equal(useStudio.getState().updateSupportingDocumentRegister(command, job.id, job.revision).ok, false);
      useStudio.setState({ projectWriteStale: false, persistenceRecoveryBlocked: true });
      assert.equal(useStudio.getState().updateSupportingDocumentRegister(command, job.id, job.revision).ok, false);
      assert.equal(JSON.stringify(useStudio.getState().job), untouched, "refused writes must not mutate the project");

      useStudio.setState({ persistenceRecoveryBlocked: false });
      const saved = useStudio.getState().updateSupportingDocumentRegister(command, job.id, job.revision);
      assert.equal(saved.ok, true, saved.error);
      assert.equal(useStudio.getState().job.revision, job.revision + 1);
      assert.equal(useStudio.getState().job.supportingDocumentRegister?.entries[0]?.documentId, source.id);
    } finally {
      useStudio.setState(previous);
    }
  });
});
