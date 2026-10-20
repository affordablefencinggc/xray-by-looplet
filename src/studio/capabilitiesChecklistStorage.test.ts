import test from "node:test";
import assert from "node:assert/strict";
import {
  capabilitiesChecklistForProject,
  capabilitiesChecklistStorageKey,
  readCapabilitiesChecklist,
  saveCapabilitiesChecklist,
} from "./capabilitiesChecklistStorage.ts";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

test("a project switch hides the previous project's checks until the new project loads", () => {
  const storage = memoryStorage();
  storage.setItem(capabilitiesChecklistStorageKey("project-a"), JSON.stringify({ framing: true }));
  storage.setItem(capabilitiesChecklistStorageKey("project-b"), JSON.stringify({ slab: true }));

  const loadedA = readCapabilitiesChecklist("project-a", storage);
  assert.deepEqual(capabilitiesChecklistForProject("project-a", loadedA), {
    ready: true,
    checks: { framing: true },
    error: "",
  });

  assert.deepEqual(capabilitiesChecklistForProject("project-b", loadedA), {
    ready: false,
    checks: {},
    error: "",
  });
  assert.equal(saveCapabilitiesChecklist("project-b", loadedA.projectId, { framing: true }, storage), false);
  assert.deepEqual(readCapabilitiesChecklist("project-b", storage).checks, { slab: true });
});

test("the checklist becomes interactive only with the matching project's saved state", () => {
  const storage = memoryStorage();
  const unloaded = capabilitiesChecklistForProject("project-b", null);
  assert.equal(unloaded.ready, false);

  assert.equal(saveCapabilitiesChecklist("project-b", "project-b", { underSlab: true }, storage), true);
  const loadedB = readCapabilitiesChecklist("project-b", storage);
  assert.deepEqual(capabilitiesChecklistForProject("project-b", loadedB), {
    ready: true,
    checks: { underSlab: true },
    error: "",
  });
  assert.deepEqual(readCapabilitiesChecklist("project-a", storage).checks, {});
});

test("malformed checklist data stays local to its project and fails closed", () => {
  const storage = memoryStorage();
  storage.setItem(capabilitiesChecklistStorageKey("project-a"), "[]");

  assert.deepEqual(capabilitiesChecklistForProject("project-a", readCapabilitiesChecklist("project-a", storage)), {
    ready: true,
    checks: {},
    error: "Saved checklist could not be read. Your drawing data is unaffected.",
  });
  assert.deepEqual(capabilitiesChecklistForProject("project-b", readCapabilitiesChecklist("project-a", storage)), {
    ready: false,
    checks: {},
    error: "",
  });
});
