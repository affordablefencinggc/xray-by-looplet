import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_PROJECT_WORKSPACE_SETTINGS,
  projectWorkspaceSettingsKey,
  readProjectWorkspaceSettings,
  saveProjectWorkspaceSettings,
} from "./projectWorkspaceSettings.ts";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem(key: string) { return values.get(key) ?? null; },
    setItem(key: string, value: string) { values.set(key, value); },
  };
}

test("workspace drawing preferences are keyed and payload-bound to one project", () => {
  const storage = memoryStorage();
  const projectA = "project A / source";
  const projectB = "project B / source";
  const a = { skin: "navy" as const, snappingEnabled: false, showSrc: false, showMan: true };
  const b = { skin: "paper" as const, snappingEnabled: true, showSrc: true, showMan: false };

  saveProjectWorkspaceSettings(projectA, a, storage);
  saveProjectWorkspaceSettings(projectB, b, storage);

  assert.notEqual(projectWorkspaceSettingsKey(projectA), projectWorkspaceSettingsKey(projectB));
  assert.deepEqual(readProjectWorkspaceSettings(projectA, storage), a);
  assert.deepEqual(readProjectWorkspaceSettings(projectB, storage), b);
});

test("malformed, unavailable or mismatched workspace settings fail closed to neutral project defaults", () => {
  const storage = memoryStorage();
  storage.setItem(
    projectWorkspaceSettingsKey("project-b"),
    JSON.stringify({ projectId: "project-a", skin: "navy", snappingEnabled: false, showSrc: false, showMan: false }),
  );
  assert.deepEqual(readProjectWorkspaceSettings("project-b", storage), DEFAULT_PROJECT_WORKSPACE_SETTINGS);

  storage.setItem(projectWorkspaceSettingsKey("project-b"), "not-json");
  assert.deepEqual(readProjectWorkspaceSettings("project-b", storage), DEFAULT_PROJECT_WORKSPACE_SETTINGS);
  assert.deepEqual(readProjectWorkspaceSettings("project-b", null), DEFAULT_PROJECT_WORKSPACE_SETTINGS);
  assert.throws(() => saveProjectWorkspaceSettings("project-b", { ...DEFAULT_PROJECT_WORKSPACE_SETTINGS }, null), /unavailable/);
});
