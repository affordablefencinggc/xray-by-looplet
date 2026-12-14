import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_FRAME_FINISH,
  DEFAULT_GLASS_STYLE,
  FRAME_FINISHES,
  GLASS_STYLES,
  PRIVACY_SCREENS,
  frameFinishFromMaterialKey,
  frameMaterialKeyForFinish,
  getFrameFinish,
  getGlassStyle,
  glassMaterialKeyForStyle,
  glassStyleFromMaterialKey,
  isFrameFinishId,
  isGlassStyleId,
  isPrivacyScreenId,
} from "./architecturalGlass.ts";
import { DEFAULT_APPEARANCE, effectiveFrameFinish, effectiveGlassStyle, parseBuildingAppearance } from "./buildingAppearance.ts";
import { demonstration, validateProject } from "./architect/model.ts";
import { buildDesignedScene, DESIGNED_MATERIALS } from "./architect/designedScene.ts";
import { prepareArchitectEdits } from "./assistant/architectBridge.ts";

describe("Slice 9: 5-preset architectural glass, recessed frames, privacy battens & assistant controls", () => {
  it("defines 5 glass styles, 5 frame finishes, and 3 privacy screen modes with Coastal Smoked Low-E + Monument Black defaults", () => {
    assert.equal(GLASS_STYLES.length, 5);
    assert.equal(FRAME_FINISHES.length, 5);
    assert.equal(PRIVACY_SCREENS.length, 3);
    assert.equal(DEFAULT_GLASS_STYLE, "coastal-smoked");
    assert.equal(DEFAULT_FRAME_FINISH, "monument-black");
    assert.equal(getGlassStyle(null).id, "coastal-smoked");
    assert.equal(getFrameFinish(undefined).id, "monument-black");
    for (const g of GLASS_STYLES) {
      assert.equal(isGlassStyleId(g.id), true);
      const key = glassMaterialKeyForStyle(g.id);
      assert.equal(glassStyleFromMaterialKey(key), g.id);
      assert.ok(Object.hasOwn(DESIGNED_MATERIALS, key), `DESIGNED_MATERIALS has ${key}`);
    }
    for (const f of FRAME_FINISHES) {
      assert.equal(isFrameFinishId(f.id), true);
      const key = frameMaterialKeyForFinish(f.id);
      assert.equal(frameFinishFromMaterialKey(key), f.id);
      assert.ok(Object.hasOwn(DESIGNED_MATERIALS, key), `DESIGNED_MATERIALS has ${key}`);
    }
    for (const s of PRIVACY_SCREENS) {
      assert.equal(isPrivacyScreenId(s.id), true);
    }
  });

  it("preserves BuildingAppearance backward compatibility while validating glassStyle and frameFinish", () => {
    assert.equal(effectiveGlassStyle(DEFAULT_APPEARANCE), "coastal-smoked");
    assert.equal(effectiveFrameFinish(DEFAULT_APPEARANCE), "monument-black");
    const parsed = parseBuildingAppearance({ ...DEFAULT_APPEARANCE, glassStyle: "twilight-glow", frameFinish: "spotted-gum" });
    assert.equal(effectiveGlassStyle(parsed), "twilight-glow");
    assert.equal(effectiveFrameFinish(parsed), "spotted-gum");
    assert.throws(() => parseBuildingAppearance({ ...DEFAULT_APPEARANCE, glassStyle: "invalid-glass" }));
    assert.throws(() => parseBuildingAppearance({ ...DEFAULT_APPEARANCE, frameFinish: "neon-pink" }));
  });

  it("lets the Live Assistant edit glassStyle, frameFinish, privacyScreen, and wall bulgeMm directly and renders them into Designed 3D", () => {
    const base = demonstration("proj-glass-ai");
    const win = base.openings.find((o) => o.kind === "window")!;
    const wall = base.walls[0]!;

    const edited = prepareArchitectEdits(base, {
      expectedJobId: base.id,
      expectedRevision: base.revision,
      operations: [
        {
          kind: "set-opening",
          id: win.id,
          glassStyle: "warm-bronze",
          frameFinish: "spotted-gum",
          privacyScreen: "vertical-black-battens",
        },
        {
          kind: "set-wall",
          id: wall.id,
          bulgeMm: -1600,
        },
      ],
    });

    const updatedWin = edited.draft.openings.find((o) => o.id === win.id)!;
    assert.equal(updatedWin.glassStyle, "warm-bronze");
    assert.equal(updatedWin.frameFinish, "spotted-gum");
    assert.equal(updatedWin.privacyScreen, "vertical-black-battens");
    assert.equal(edited.draft.walls.find((w) => w.id === wall.id)?.bulgeMm, -1600);
    validateProject(edited.draft);

    const scene = buildDesignedScene(edited.draft);
    const glassPart = scene.objects.find((p) => p.id === win.id)!;
    const framePart = scene.objects.find((p) => p.id === `${win.id}-frame`)!;
    const screenPart = scene.objects.find((p) => p.id === `${win.id}-screen`)!;
    assert.equal(glassPart.material, "glass-warm-bronze");
    assert.equal(framePart.material, "frame-spotted-gum");
    assert.ok(screenPart, "vertical privacy batten screen geometry generated");
    assert.equal(screenPart.material, "batten-black");
    assert.ok(screenPart.indices.length >= 36, "multiple vertical batten slats emitted");
  });
});
