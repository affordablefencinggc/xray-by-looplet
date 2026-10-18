import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "./domain.ts";
import { useStudio } from "./store.ts";
import { demonstration } from "./architect/model.ts";
import { buildDesignedScene } from "./architect/designedScene.ts";
import { appTools, readCatalogSourceBuilding } from "./assistant/appTools.ts";

test("switching projects clears the prior drawing bytes and designed scene", async () => {
  const before = useStudio.getState();
  try {
    const job = createDefaultJob(), other = createDefaultJob();
    const document = { ...job.documents[0], id: "plan-one", name: "Plan one.pdf", source: "web" as const, sha256: "a".repeat(64) };
    job.documents = [document];
    job.activeDocumentId = document.id;
    const binary = { documentId: document.id, name: document.name, kind: "pdf" as const, mimeType: "application/pdf", sizeBytes: 1, sha256: document.sha256!, bytes: new Uint8Array([1]) };
    useStudio.setState({ job, activePlanBinary: binary, activePlanProjectId: job.id, persistenceHydrated: true, hydrationStatus: "ready", persistenceRecoveryBlocked: false, persistenceError: null, pending: [] });
    const scene = buildDesignedScene(demonstration(job.id));
    useStudio.getState().setDesignedBuilding(scene);
    assert.deepEqual(useStudio.getState().designedBuildingScope, { jobId: job.id, documentId: job.activeDocumentId, sha256: binary.sha256 });
    await readCatalogSourceBuilding({ expectedJobId: job.id, building: "designed" });
    useStudio.setState({ job: other });
    await assert.rejects(readCatalogSourceBuilding({ expectedJobId: other.id, building: "designed" }), /No designed model/);
    await appTools.find(tool => tool.name === "hide_designed_model")!.execute({ expectedJobId: other.id });
    assert.equal(useStudio.getState().designedBuilding, null);
    assert.equal(useStudio.getState().activePlanBinary, null);
    assert.equal(useStudio.getState().activePlanProjectId, null);
    assert.equal(useStudio.getState().designedBuilding, null);
    assert.equal(useStudio.getState().designedBuildingScope, null);
    useStudio.setState({ job });
    useStudio.setState({ activePlanBinary: binary, activePlanProjectId: job.id });
    useStudio.getState().setDesignedBuilding(buildDesignedScene(demonstration(job.id)));
    await readCatalogSourceBuilding({ expectedJobId: job.id, building: "designed" });
    const result = await appTools.find(tool => tool.name === "hide_designed_model")!.execute({ expectedJobId: job.id });
    assert.equal(result.isError, undefined);
    assert.equal(useStudio.getState().designedBuilding, null);
  } finally { useStudio.setState(before); }
});
