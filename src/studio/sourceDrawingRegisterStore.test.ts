import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDefaultJob } from "./domain.ts";
import { useStudio } from "./store.ts";

describe("source drawing register store guard", () => {
  it("refuses commands opened for another project, a stale revision, or an untrusted save state", () => {
    const previous = useStudio.getState();
    try {
      const job = createDefaultJob("2026-10-18T00:00:00.000Z");
      const source = {
        ...job.documents[0]!,
        id: "synthetic-source-plan",
        name: "Synthetic source plan.svg",
        kind: "svg" as const,
        source: "web" as const,
        sha256: "a".repeat(64),
      };
      job.documents = [source];
      job.activeDocumentId = source.id;
      useStudio.setState({
        job,
        persistenceHydrated: true,
        persistenceRecoveryBlocked: false,
        projectWriteStale: false,
      });

      const command = {
        type: "register-document" as const,
        documentId: source.id,
        title: "Synthetic plan",
        drawingNumber: "A-101",
        discipline: "Architectural",
        revisionLabel: "P1",
        issueDateText: "2026-01-02",
      };
      const untouched = JSON.stringify(useStudio.getState().job);

      const wrongProject = useStudio.getState().updateSourceDrawingRegister(command, "another-project", job.revision);
      assert.equal(wrongProject.ok, false);
      assert.match(wrongProject.error ?? "", /project changed/i);

      const oldRevision = useStudio.getState().updateSourceDrawingRegister(command, job.id, job.revision - 1);
      assert.equal(oldRevision.ok, false);
      assert.match(oldRevision.error ?? "", /project changed/i);

      useStudio.setState({ projectWriteStale: true });
      const staleStorage = useStudio.getState().updateSourceDrawingRegister(command, job.id, job.revision);
      assert.equal(staleStorage.ok, false);
      assert.match(staleStorage.error ?? "", /newer project revision/i);

      useStudio.setState({ projectWriteStale: false, persistenceRecoveryBlocked: true });
      const blockedRecovery = useStudio.getState().updateSourceDrawingRegister(command, job.id, job.revision);
      assert.equal(blockedRecovery.ok, false);
      assert.match(blockedRecovery.error ?? "", /restoring or needs recovery/i);
      assert.equal(JSON.stringify(useStudio.getState().job), untouched, "refused writes must not mutate the project");
    } finally {
      useStudio.setState(previous);
    }
  });
});
