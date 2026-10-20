import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assistantReviewForProject,
  assistantProjectUiStorageKey,
  assistantProjectScopeMatches,
  assistantUiForStoredProject,
  assistantUiForProject,
  readAssistantProjectUi,
  reviewMatchesSource,
  writeAssistantProjectUi,
  type AssistantUiStorage,
  type AssistantReviewRequest,
  type LiveAssistantUiState,
} from "./liveAssistantState.ts";
import type { NccMatch } from "./assistant/nccReferences.ts";

const request: AssistantReviewRequest = { id: "request-1", projectId: "project-a", documentId: "plan-a", sha256: "a".repeat(64), page: 3, focus: "Check visible materials" };
const source = { documentId: request.documentId, sha256: request.sha256 };
test("assistant preserves the selected sheet only for the matching original document", () => {
  assert.equal(reviewMatchesSource(request, source, 3, "project-a"), true);
  assert.equal(reviewMatchesSource(request, { ...source, documentId: "plan-b" }, 3, "project-a"), false);
  assert.equal(reviewMatchesSource(request, { ...source, sha256: "b".repeat(64) }, 3, "project-a"), false);
});
test("assistant rejects missing sources and pages outside the actual document", () => {
  assert.equal(reviewMatchesSource(request, null, 3, "project-a"), false);
  assert.equal(reviewMatchesSource(request, source, 2, "project-a"), false);
  for (const page of [0, -1, 1.5, NaN, Infinity]) assert.equal(reviewMatchesSource({ ...request, page }, source, 3, "project-a"), false);
});

test("assistant review requests fail closed for a different project with the same document and source hash", () => {
  assert.equal(reviewMatchesSource(request, source, 3, "project-b"), false);
  assert.equal(assistantReviewForProject(request, "project-b"), null);
  assert.equal(assistantReviewForProject({ ...request, projectId: "" }, "project-a"), null);
});

const ncc: NccMatch = {
  id: "ncc-a", documentId: "ncc-doc", documentName: "NCC sample.pdf", edition: "2025",
  sha256: "c".repeat(64), page: 7, section: "B1", text: "Synthetic scope test only.", score: 1,
};
const projectUi: Pick<LiveAssistantUiState, "draft" | "draftProjectId" | "nccReferences"> = {
  draft: "Project A unfinished request", draftProjectId: "project-a", nccReferences: [ncc],
};

function memoryStorage(): AssistantUiStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test("assistant draft and NCC references fail closed when projects share a source", () => {
  assert.deepEqual(assistantUiForProject(projectUi, "project-a"), {
    draft: "Project A unfinished request", nccReferences: [ncc],
  });
  const projectB = assistantUiForProject(projectUi, "project-b");
  assert.equal(projectB.draft, "");
  assert.equal(projectB.nccReferences.length, 0);
  // The fail-closed return is not shared mutable state that a renderer could contaminate later.
  projectB.nccReferences.push(ncc);
  assert.deepEqual(assistantUiForProject(projectUi, "project-b"), { draft: "", nccReferences: [] });
});

test("legacy assistant session state with no project identity fails closed", () => {
  assert.deepEqual(assistantUiForProject({ ...projectUi, draftProjectId: null }, "project-a"), {
    draft: "", nccReferences: [],
  });
});

test("assistant composer keeps each project’s own unfinished state through a copied-plan switch", () => {
  const storage = memoryStorage();
  writeAssistantProjectUi("project-a", { draft: "A’s retained draft", nccReferences: [ncc] }, storage);
  const liveA = { draft: "A’s retained draft", draftProjectId: "project-a", nccReferences: [ncc] };

  // Project B has the same drawing identity outside this UI state, but cannot read A’s composer.
  assert.deepEqual(assistantUiForStoredProject(liveA, "project-b", storage), { draft: "", nccReferences: [] });
  writeAssistantProjectUi("project-b", { draft: "B’s own draft", nccReferences: [] }, storage);
  assert.deepEqual(assistantUiForStoredProject(liveA, "project-b", storage), { draft: "B’s own draft", nccReferences: [] });

  // Returning to A uses A’s project-keyed record even though the global live view is now B.
  const liveB = { draft: "B’s own draft", draftProjectId: "project-b", nccReferences: [] };
  assert.deepEqual(assistantUiForStoredProject(liveB, "project-a", storage), {
    draft: "A’s retained draft", nccReferences: [ncc],
  });
});

test("assistant project storage rejects malformed, missing and oversized identities", () => {
  const storage = memoryStorage();
  assert.equal(assistantProjectUiStorageKey(""), null);
  assert.equal(assistantProjectUiStorageKey("x".repeat(201)), null);
  assert.deepEqual(readAssistantProjectUi("project-a", storage), { draft: "", nccReferences: [] });
  storage.setItem(assistantProjectUiStorageKey("project-a")!, "not json");
  assert.deepEqual(readAssistantProjectUi("project-a", storage), { draft: "", nccReferences: [] });
  storage.setItem(assistantProjectUiStorageKey("project-a")!, JSON.stringify({ draft: "x".repeat(100001), nccReferences: [ncc] }));
  assert.deepEqual(readAssistantProjectUi("project-a", storage), { draft: "", nccReferences: [ncc] });
});

test("assistant async actions refuse to write after the project that started them changes", () => {
  assert.equal(assistantProjectScopeMatches({ job: { id: "project-a" } }, "project-a"), true);
  assert.equal(assistantProjectScopeMatches({ job: { id: "project-b" } }, "project-a"), false);
  assert.equal(assistantProjectScopeMatches({ job: { id: "project-b" } }, ""), false);
});
