import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { withFakeIndexedDb } from "./persistence/indexedDbFake.ts";
import { movementVector } from "./navigationMovement.ts";
import { classifyPbrSurface } from "./pbrTextures.ts";
import {
  PRESENT_SCENES_DB,
  PRESENT_SCENES_STORE,
  PRESENT_TIME_PRESETS,
  buildPresentShareHash,
  createPresentScene,
  getPresentTimePreset,
  interpolateCameraPose,
  loadProjectPresentScenes,
  saveProjectPresentScenes,
  sunOffsetFromPreset,
} from "./presentMode.ts";

describe("Present Mode, PBR classification, and unified navigation", () => {
  it("supports Arrow keys alongside WASD in movementVector", () => {
    const forwardW = movementVector(new Set(["KeyW"]), 0, 0, "walk");
    const forwardArrow = movementVector(new Set(["ArrowUp"]), 0, 0, "walk");
    assert.deepEqual(forwardArrow, forwardW);

    const rightD = movementVector(new Set(["KeyD"]), 0, 0, "walk");
    const rightArrow = movementVector(new Set(["ArrowRight"]), 0, 0, "walk");
    assert.deepEqual(rightArrow, rightD);
  });

  it("classifies architectural surfaces cleanly into procedural PBR material families", () => {
    assert.equal(classifyPbrSurface("brick", "wall"), "brick");
    assert.equal(classifyPbrSurface("timber", "soffit"), "timber");
    assert.equal(classifyPbrSurface("glass", "window"), "glass");
    assert.equal(classifyPbrSurface("mullion", "frame"), "dark-frame");
    assert.equal(classifyPbrSurface("colorbond", "fence"), "fluted");
    assert.equal(classifyPbrSurface("roof", "roof"), "metal-roof");
    assert.equal(classifyPbrSurface("concrete", "slab"), "concrete");
    assert.equal(classifyPbrSurface("plaster", "wall"), "render");
  });

  it("computes sun offsets and smooth camera glide poses across time-of-day presets", () => {
    assert.equal(PRESENT_TIME_PRESETS.length, 4);
    const morning = getPresentTimePreset("morning");
    const dusk = getPresentTimePreset("dusk");
    const sunMorning = sunOffsetFromPreset(morning, 20);
    const sunDusk = sunOffsetFromPreset(dusk, 20);
    assert.ok(sunMorning[1] > sunDusk[1], "morning sun should sit higher than dusk sun");

    const a = { position: [0, 2, 10] as [number, number, number], target: [0, 1, 0] as [number, number, number], fov: 36 };
    const b = { position: [10, 4, 0] as [number, number, number], target: [2, 2, 0] as [number, number, number], fov: 44 };
    const mid = interpolateCameraPose(a, b, 0.5);
    assert.deepEqual(mid.position, [5, 3, 5]);
    assert.deepEqual(mid.target, [1, 1.5, 0]);
    assert.equal(mid.fov, 40);

    const share = buildPresentShareHash("Front Hero", "morning", a);
    assert.match(share, /present=1/);
    assert.match(share, /time=morning/);
    assert.match(share, /cam=0\.00%2C2\.00%2C10\.00/);
  });

  it("persists and recovers Present Mode saved scenes in IndexedDB safely against hostile bytes", async () => {
    await withFakeIndexedDb(async (fake) => {
      const s1 = createPresentScene("Front Street Elevation", "morning", {
        position: [12, 3.2, 16],
        target: [0, 2.2, 0],
        fov: 34,
      });
      const s2 = createPresentScene("Evening Terrace", "dusk", {
        position: [-9, 2.4, 11],
        target: [0, 1.8, 0],
        fov: 40,
      });
      const saved = await saveProjectPresentScenes("job-present-1", [s1, s2]);
      assert.equal(saved.ok, true);

      const loaded = await loadProjectPresentScenes("job-present-1");
      assert.equal(loaded.error, null);
      assert.equal(loaded.scenes.length, 2);
      assert.equal(loaded.scenes[0]!.name, "Front Street Elevation");
      assert.equal(loaded.scenes[1]!.timePreset, "dusk");

      // Hostile / corrupted bytes never throw and leave bytes untouched
      fake.put(PRESENT_SCENES_DB, PRESENT_SCENES_STORE, "{broken-json", "job-hostile");
      const bad = await loadProjectPresentScenes("job-hostile");
      assert.equal(bad.scenes.length, 0);
      assert.ok(bad.error && bad.error.length > 0);
      assert.equal(
        fake.rows(PRESENT_SCENES_DB, PRESENT_SCENES_STORE).find((r) => r.key === "job-hostile")?.value,
        "{broken-json",
      );

      // Foreign project ID under key is rejected
      fake.put(
        PRESENT_SCENES_DB,
        PRESENT_SCENES_STORE,
        JSON.stringify({
          schema: "xray.present-scenes/v1",
          projectId: "other-job",
          scenes: [s1],
          updatedAt: new Date().toISOString(),
        }),
        "job-foreign",
      );
      const foreign = await loadProjectPresentScenes("job-foreign");
      assert.equal(foreign.scenes.length, 0);
      assert.ok(foreign.error);
    });
  });
});
