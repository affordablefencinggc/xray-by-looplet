import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DESIGN_IMAGE_STATUS, designImageFooter, designImageName } from "./designImage.ts";

test("the saved file is named after the design and is always a usable PNG name", () => {
  assert.equal(designImageName("Courtyard studio / demonstration"), "Courtyard-studio-demonstration-3d-view.png");
  assert.equal(designImageName("  ..//  "), "design-3d-view.png");
  assert.equal(designImageName("Café Ünder"), "Cafe-Under-3d-view.png");
  assert.ok(designImageName("x".repeat(200)).length <= 60 + "-3d-view.png".length);
});

test("the footer names the design, revision, level and counts, and carries the not-for-construction line", () => {
  const lines = designImageFooter({ name: "Courtyard studio", revision: "A", levelLabel: "Ground (FFL 0.000 m)", walls: 5, openings: 3, roofVisible: false });
  assert.deepEqual(lines, [
    "Courtyard studio / drawing revision A",
    "Ground (FFL 0.000 m) / 5 walls, 3 openings / roof hidden",
    DESIGN_IMAGE_STATUS,
  ]);
  assert.match(DESIGN_IMAGE_STATUS, /not for construction/);
  assert.equal(designImageFooter({ name: "", revision: "", levelLabel: "All levels", walls: 0, openings: 0, roofVisible: true })[0], "Untitled design / drawing revision -");
});

test("the Design 3D view has a PNG button that exports what the canvas shows with that footer", () => {
  const source = readFileSync(new URL("./Architect3D.tsx", import.meta.url), "utf8");
  assert.match(source, /aria-label="Download design PNG"/);
  assert.match(source, /site\.draw\(\(\) => renderer\.render\(scene, camera\)\);\s+if \(canvasIsBlank\(renderer\.domElement\)\) return BLANK_VIEW_MESSAGE;\s+const p = latest\.current/);
  assert.match(source, /composeDesignPng\(renderer\.domElement, designImageFooter\(/);
  assert.match(source, /anchor\.download = designImageName\(p\.name\)/);
  assert.match(source, /shownLevel = l; shownRoof = roofs;/);
});
