import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "./domain.ts";
import { useStudio } from "./store.ts";
import { demonstration } from "./architect/model.ts";
import { buildDesignedScene } from "./architect/designedScene.ts";
import { appTools, readCatalogSourceBuilding } from "./assistant/appTools.ts";

test("designed model reads and hide refuse another job without destroying the retained scene", async () => {
  const before = useStudio.getState();
  try {
    const job = createDefaultJob(), other = createDefaultJob();
    useStudio.setState({ job, activePlanBinary: null, persistenceHydrated: true, hydrationStatus: "ready", persistenceRecoveryBlocked: false, persistenceError: null, pending: [] });
    const scene = buildDesignedScene(demonstration(job.id));
    useStudio.getState().setDesignedBuilding(scene);
    assert.deepEqual(useStudio.getState().designedBuildingScope, { jobId: job.id, documentId: job.activeDocumentId, sha256: null });
    await readCatalogSourceBuilding({ expectedJobId: job.id, building: "designed" });
    useStudio.setState({ job: other });
    await assert.rejects(readCatalogSourceBuilding({ expectedJobId: other.id, building: "designed" }), /No designed model/);
    const hidden = await appTools.find(tool => tool.name === "hide_designed_model")!.execute({ expectedJobId: other.id });
    assert.equal(hidden.isError, true);
    assert.equal(useStudio.getState().designedBuilding, scene);
    useStudio.setState({ job });
    await readCatalogSourceBuilding({ expectedJobId: job.id, building: "designed" });
    const result = await appTools.find(tool => tool.name === "hide_designed_model")!.execute({ expectedJobId: job.id });
    assert.equal(result.isError, undefined);
    assert.equal(useStudio.getState().designedBuilding, null);
  } finally { useStudio.setState(before); }
});