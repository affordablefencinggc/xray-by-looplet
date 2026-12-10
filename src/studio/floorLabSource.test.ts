import assert from "node:assert/strict";
import test from "node:test";
import type { PlanBinary } from "./documentContract.ts";
import { floorLabBindingForRender, resolveFloorLabSource, sameFloorLabBinding, type FloorLabState } from "./floorLabSource.ts";

const bytes = new Uint8Array([37, 80, 68, 70]);
const binary: PlanBinary = {
  documentId: "drawing-a",
  name: "project-a.pdf",
  kind: "pdf",
  mimeType: "application/pdf",
  sizeBytes: bytes.length,
  sha256: "a".repeat(64),
  bytes,
};

function readyState(overrides: Partial<FloorLabState> = {}): FloorLabState {
  return {
    job: {
      id: "project-a",
      activeDocumentId: "drawing-a",
      documents: [{ id: "drawing-a", name: "project-a.pdf", source: "web", kind: "pdf", pageCount: 6, sha256: binary.sha256 }],
    },
    activePlanProjectId: "project-a",
    activePlanBinary: binary,
    sheet: 2,
    persistenceHydrated: true,
    hydrationStatus: "ready",
    persistenceRecoveryBlocked: false,
    projectWriteStale: false,
    assetReadiness: { document: { state: "ready" } },
    ...overrides,
  };
}

test("Floor Lab only accepts the hydrated active project’s exact ready PDF and selected page", () => {
  const result = resolveFloorLabSource(readyState());
  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;
  assert.equal(result.binding.projectId, "project-a");
  assert.equal(result.binding.documentId, "drawing-a");
  assert.equal(result.binding.sourceSha256, "a".repeat(64));
  assert.equal(result.binding.page, 3);
});

test("Floor Lab refuses sample, stale, mismatched, and unready sources without a fallback model", () => {
  const sample = readyState({
    job: { ...readyState().job, documents: [{ ...readyState().job.documents[0]!, source: "sample" }] },
  });
  const staleProject = readyState({ activePlanProjectId: "another-project" });
  const wrongDocument = readyState({ activePlanBinary: { ...binary, documentId: "drawing-b" } });
  const wrongHash = readyState({ activePlanBinary: { ...binary, sha256: "b".repeat(64) } });
  const notReady = readyState({ assetReadiness: { document: { state: "loading" } } });
  const staleWrite = readyState({ projectWriteStale: true });
  const blockedRecovery = readyState({ persistenceRecoveryBlocked: true });
  for (const candidate of [sample, staleProject, wrongDocument, wrongHash, notReady, staleWrite, blockedRecovery])
    assert.notEqual(resolveFloorLabSource(candidate).status, "ready");
});

test("Floor Lab waits for project hydration and rejects unsupported or out-of-range sheets", () => {
  assert.equal(resolveFloorLabSource(readyState({ persistenceHydrated: false })).status, "restoring");
  assert.equal(resolveFloorLabSource(readyState({ job: { ...readyState().job, documents: [{ ...readyState().job.documents[0]!, kind: "ifc" }] } })).status, "unsupported");
  assert.equal(resolveFloorLabSource(readyState({ sheet: 100 })).status, "unsupported");
  assert.equal(
    resolveFloorLabSource(
      readyState({
        sheet: 119,
        job: { ...readyState().job, documents: [{ ...readyState().job.documents[0]!, pageCount: 120 }] },
      }),
    ).status,
    "ready",
  );
  assert.equal(
    resolveFloorLabSource(
      readyState({
        sheet: 2000,
        job: { ...readyState().job, documents: [{ ...readyState().job.documents[0]!, pageCount: 2500 }] },
      }),
    ).status,
    "unsupported",
  );
  assert.equal(resolveFloorLabSource(readyState({ activePlanBinary: { ...binary, sizeBytes: binary.sizeBytes + 1 } })).status, "unavailable");
  const oversizedBytes = new Uint8Array(30 * 1024 * 1024 + 1);
  const oversized = resolveFloorLabSource(readyState({ activePlanBinary: { ...binary, bytes: oversizedBytes, sizeBytes: oversizedBytes.byteLength } }));
  assert.equal(oversized.status, "unsupported");
  assert.match(oversized.message ?? "", /^This PDF is 30 MB, and automatic 3D tracing reads PDFs up to 30 MB\. .* The active source remains selected; no sample model was substituted\.$/);
});

test("model scopes cannot leak across projects, drawings, or sheets", () => {
  const first = resolveFloorLabSource(readyState());
  const nextPage = resolveFloorLabSource(readyState({ sheet: 3 }));
  const otherProjectBinary = { ...binary, documentId: "drawing-b", name: "project-b.pdf" };
  const otherProject = resolveFloorLabSource(readyState({
    job: {
      id: "project-b",
      activeDocumentId: "drawing-b",
      documents: [{ ...readyState().job.documents[0]!, id: "drawing-b", name: "project-b.pdf" }],
    },
    activePlanProjectId: "project-b",
    activePlanBinary: otherProjectBinary,
  }));
  assert.equal(first.status, "ready");
  assert.equal(nextPage.status, "ready");
  assert.equal(otherProject.status, "ready");
  if (first.status === "ready" && nextPage.status === "ready" && otherProject.status === "ready") {
    assert.equal(sameFloorLabBinding(first.binding, nextPage.binding), false);
    assert.equal(sameFloorLabBinding(first.binding, otherProject.binding), false);
  }
});

test("Floor Lab suppresses the outgoing project study until the incoming source binding is admitted", () => {
  const projectA = resolveFloorLabSource(readyState());
  const projectBBinary = { ...binary, documentId: "drawing-b", name: "project-b.pdf" };
  const projectB = resolveFloorLabSource(readyState({
    job: {
      id: "project-b",
      activeDocumentId: "drawing-b",
      documents: [{ ...readyState().job.documents[0]!, id: "drawing-b", name: "project-b.pdf" }],
    },
    activePlanProjectId: "project-b",
    activePlanBinary: projectBBinary,
  }));
  assert.equal(projectA.status, "ready");
  assert.equal(projectB.status, "ready");
  if (projectA.status !== "ready" || projectB.status !== "ready") return;

  assert.equal(floorLabBindingForRender(projectA.binding, projectA.binding), projectA.binding);
  assert.equal(
    floorLabBindingForRender(projectB.binding, projectA.binding),
    null,
    "Project B must not render Project A's admitted source while its own source is still being checked",
  );
  assert.equal(floorLabBindingForRender(null, projectA.binding), null);
  assert.equal(floorLabBindingForRender(projectB.binding, projectB.binding), projectB.binding);
});
