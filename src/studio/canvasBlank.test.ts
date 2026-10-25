import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BLANK_VIEW_MESSAGE, isFeatureless } from "./canvasBlank.ts";

const W = 100, H = 60;
const picture = (colour: (x: number, y: number) => [number, number, number]) => { const data = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set([...colour(x, y), 255], (y * W + x) * 4); return data; };

test("one flat colour, shading noise and a smooth lighting gradient are blank", () => {
  assert.equal(isFeatureless(picture(() => [228, 230, 233]), W), true);
  assert.equal(isFeatureless(picture((x, y) => [80 + ((x + y) % 5) - 2, 90, 91]), W), true, "noise");
  assert.equal(isFeatureless(picture((x, y) => [40 + Math.round(y / 2), 45 + Math.round(y / 2), 46 + Math.round(y / 2)]), W), true, "a dark wall lit by a soft gradient is not a picture");
  assert.equal(isFeatureless(new Uint8ClampedArray(0), W), true);
});

test("a model against its background, a ground line or an outline is a picture", () => {
  const model = picture((x, y) => (x > 30 && x < 70 && y > 15 && y < 45 ? [40, 60, 70] : [228, 230, 233]));
  assert.equal(isFeatureless(model, W), false);
  const horizon = picture((_x, y) => (y < 30 ? [228, 230, 233] : [200, 205, 190]));
  assert.equal(isFeatureless(horizon, W), false, "sky above ground");
  const line = picture((x, y) => (y === 30 && x > 10 && x < 90 ? [20, 20, 20] : [228, 230, 233]));
  assert.equal(isFeatureless(line, W), false, "one thin outline");
});

test("the Design, plan-trace and reconstruction exports refuse a blank view with the sentence instead of saving it", () => {
  assert.match(BLANK_VIEW_MESSAGE, /blank/);
  assert.match(BLANK_VIEW_MESSAGE, /Press Fit and try again/);
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(read("./architect/Architect3D.tsx"), /if \(canvasIsBlank\(renderer\.domElement\)\) return BLANK_VIEW_MESSAGE;/);
  assert.match(read("./SourceBuildingViewer.tsx"), /if \(canvasIsBlank\(renderer\.domElement\)\) \{ onError\(BLANK_VIEW_MESSAGE\); return; \}/);
  assert.match(read("./SourceModelViewer.tsx"), /if \(canvasIsBlank\(canvas\)\) \{ setRendererError\(BLANK_VIEW_MESSAGE\); return; \}/);
});
