import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { TakeoffModelPartAssociation } from "./domain.ts";
import type { PublishedSourceModel } from "./SourceModelPartsContext.tsx";
import { getModelPartAssociationState, modelPartExportReferences } from "./takeoffModelPartAssociation.ts";

const association: TakeoffModelPartAssociation = {
  id: "link-1",
  projectId: "project-a",
  documentId: "drawing-a",
  sourceSha256: "a".repeat(64),
  modelFingerprint: "b".repeat(64),
  modelKind: "plan-trace",
  entityType: "run",
  entityId: "run-1",
  modelPartId: "wall-1",
  modelPartLabel: "Wall 1",
  modelPartType: "wall",
  modelPartPage: 1,
  linkedAt: "2026-10-19T00:00:00.000Z",
};

const model: PublishedSourceModel = {
  projectId: "project-a",
  documentId: "drawing-a",
  sourceSha256: "a".repeat(64),
  fingerprint: "b".repeat(64),
  kind: "plan-trace",
  revision: "page-1",
  parts: [{ id: "wall-1", label: "Wall 1", type: "wall", page: 1 }],
};

const active = { projectId: "project-a", documentId: "drawing-a", sourceSha256: "a".repeat(64), ready: true };

describe("takeoff model-part association status", () => {
  it("accepts only an exact, currently verified model and part", () => {
    assert.equal(getModelPartAssociationState(association, model, active), "current");
  });

  it("never reports a link current when the active source is unverified", () => {
    assert.equal(getModelPartAssociationState(association, model, { ...active, ready: false }), "source-unverified");
    assert.equal(getModelPartAssociationState(association, model, { ...active, sourceSha256: null }), "source-unverified");
  });

  it("marks an association from another project or drawing revision stale", () => {
    assert.equal(getModelPartAssociationState(association, model, { ...active, projectId: "project-b" }), "source-stale");
    assert.equal(getModelPartAssociationState(association, model, { ...active, sourceSha256: "c".repeat(64) }), "source-stale");
  });

  it("requires the matching model snapshot to be loaded and the linked part to exist", () => {
    assert.equal(getModelPartAssociationState(association, null, active), "model-not-loaded");
    assert.equal(getModelPartAssociationState(association, { ...model, fingerprint: "d".repeat(64) }, active), "model-stale");
    assert.equal(getModelPartAssociationState(association, { ...model, kind: "framing" }, active), "model-stale");
    assert.equal(getModelPartAssociationState(association, { ...model, parts: [] }, active), "part-missing");
  });

  it("exports a part ID only while the exact active source and model are verified", () => {
    const measurements = [{ entityType: "run" as const, entityId: "run-1" }];
    const exact = modelPartExportReferences([association], measurements, model, active).get("run:run-1");
    assert.deepEqual(exact?.ids, ["wall-1"]);
    assert.match(exact?.status ?? "", /quantity unchanged/);

    const unverified = modelPartExportReferences([association], measurements, model, { ...active, ready: false }).get("run:run-1");
    assert.deepEqual(unverified?.ids, []);
    assert.equal(unverified?.status, "active drawing identity could not be verified");

    const oldRevision = modelPartExportReferences([association], measurements, model, {
      ...active,
      sourceSha256: "c".repeat(64),
    }).get("run:run-1");
    assert.deepEqual(oldRevision?.ids, []);
    assert.equal(oldRevision?.status, "saved link belongs to a different drawing revision");
  });

  it("omits stale links when a measurement has both current and obsolete model references", () => {
    const old = { ...association, id: "link-old", modelPartId: "wall-old", projectId: "project-old" };
    const refs = modelPartExportReferences([association, old], [{ entityType: "run", entityId: "run-1" }], model, active);
    assert.deepEqual(refs.get("run:run-1")?.ids, ["wall-1"]);
    assert.match(refs.get("run:run-1")?.status ?? "", /stale links omitted/);
  });
});
