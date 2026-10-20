import assert from "node:assert/strict";
import test from "node:test";
import { activePlanForCurrentProject, type ActivePlanScopeState } from "./activePlanScope.ts";

const sharedDocumentId = "synthetic-shared-source";
const sharedSha256 = "a".repeat(64);
const binary = {
  documentId: sharedDocumentId,
  name: "Synthetic shared plan.pdf",
  kind: "pdf" as const,
  mimeType: "application/pdf",
  sizeBytes: 1,
  sha256: sharedSha256,
  bytes: new Uint8Array([0]),
};

function state(overrides: Partial<ActivePlanScopeState> = {}): ActivePlanScopeState {
  return {
    job: {
      id: "synthetic-project-a",
      activeDocumentId: sharedDocumentId,
      documents: [{ id: sharedDocumentId, sha256: sharedSha256 }],
    },
    activePlanProjectId: "synthetic-project-a",
    activePlanBinary: binary,
    ...overrides,
  };
}

test("active plan scope accepts the exact owner, document and source", () => {
  assert.equal(activePlanForCurrentProject(state()), binary);
});
test("active plan scope fails closed for a copied project transition", () => {
  const projectB = {
    ...state(),
    job: {
      id: "synthetic-project-b",
      activeDocumentId: sharedDocumentId,
      documents: [{ id: sharedDocumentId, sha256: sharedSha256 }],
    },
  };
  assert.equal(activePlanForCurrentProject(projectB), null);
  assert.equal(
    activePlanForCurrentProject({ ...projectB, activePlanProjectId: "synthetic-project-b" }),
    binary,
  );
});

test("active plan scope rejects a stale document or source revision", () => {
  assert.equal(
    activePlanForCurrentProject({ ...state(), activePlanBinary: { ...binary, documentId: "other" } }),
    null,
  );
  assert.equal(
    activePlanForCurrentProject({ ...state(), activePlanBinary: { ...binary, sha256: "b".repeat(64) } }),
    null,
  );
  assert.equal(
    activePlanForCurrentProject({
      ...state(),
      job: {
        ...state().job,
        documents: [{ id: sharedDocumentId, sha256: "b".repeat(64) }],
      },
    }),
    null,
  );
});