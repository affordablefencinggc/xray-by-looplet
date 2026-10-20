import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_APPEARANCE,
  LEGACY_APPEARANCE_KEY,
  PROJECT_APPEARANCE_SCHEMA,
  appearanceForCurrentProject,
  appearanceSessionIsCurrent,
  loadAppearance,
  presetAppearance,
  projectAppearanceKey,
  saveAppearance,
} from "./buildingAppearance.ts";

function storageFixture() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

test("Project B never inherits Project A's saved model appearance or the legacy global record", () => {
  const storage = storageFixture();
  const legacy = JSON.stringify({ ...presetAppearance("gold"), environment: "storm" });
  storage.setItem(LEGACY_APPEARANCE_KEY, legacy);
  const projectA = "synthetic-project-a";
  const projectB = "synthetic-project-b";
  const projectAAppearance = {
    ...presetAppearance("gold"),
    modelPalette: "cobalt",
    modelColor: "#3E6BAA",
    environment: "storm" as const,
    animateWeather: false,
    weatherIntensity: 0.9,
    lighting: 1.7,
    shadows: false,
  };

  saveAppearance(storage, projectA, projectAAppearance);

  assert.deepEqual(loadAppearance(storage, projectA), projectAAppearance);
  assert.deepEqual(
    loadAppearance(storage, projectB),
    DEFAULT_APPEARANCE,
    "Project B starts neutral until Project B itself saves a visual preference",
  );
  assert.notEqual(projectAppearanceKey(projectA), projectAppearanceKey(projectB));
  assert.equal(storage.getItem(LEGACY_APPEARANCE_KEY), legacy, "v1 stays preserved as an inert backup");
});

test("a copied Project A appearance record fails closed when placed at Project B's address", () => {
  const storage = storageFixture();
  const projectA = "synthetic-project-a";
  const projectB = "synthetic-project-b";
  const foreign = JSON.stringify({
    schema: PROJECT_APPEARANCE_SCHEMA,
    projectId: projectA,
    appearance: presetAppearance("midnight"),
  });
  const projectBKey = projectAppearanceKey(projectB);
  storage.setItem(projectBKey, foreign);

  assert.deepEqual(loadAppearance(storage, projectB), DEFAULT_APPEARANCE);
  assert.equal(storage.getItem(projectBKey), foreign, "a mismatched record is not rewritten during the handoff");
});

test("the render-time session guard returns a neutral appearance until the incoming project loads", () => {
  const projectAAppearance = { ...presetAppearance("gold"), environment: "sunset" as const };
  const outgoing = { projectId: "synthetic-project-a", value: projectAAppearance, loaded: true };

  assert.deepEqual(appearanceForCurrentProject(outgoing, "synthetic-project-a"), projectAAppearance);
  assert.equal(appearanceSessionIsCurrent(outgoing, "synthetic-project-a"), true);
  assert.deepEqual(appearanceForCurrentProject(outgoing, "synthetic-project-b"), DEFAULT_APPEARANCE);
  assert.equal(appearanceSessionIsCurrent(outgoing, "synthetic-project-b"), false);
});

test("the source viewer loads, renders and saves appearance with the active project identity", () => {
  const source = readFileSync(join(process.cwd(), "src", "studio", "SourceBuildingViewer.tsx"), "utf8");
  assert.match(
    source,
    /const appearance = appearanceForCurrentProject\(appearanceSession, job\.id\);/,
    "the Project B render must be guarded before effects run",
  );
  assert.match(source, /loadAppearance\(window\.localStorage, projectId\)/);
  assert.match(source, /saveAppearance\(window\.localStorage, projectId, appearanceSession\.value\)/);
  assert.match(
    source,
    /appearanceSession\.projectId !== job\.id/,
    "a stale Project A session must not save while Project B is active",
  );
});
