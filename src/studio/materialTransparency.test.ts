import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setMaterialTransparency } from "./materialTransparency.ts";

/** A material that counts the times it is asked to rebuild, the way three.js counts `needsUpdate = true`. */
function material(transparent: boolean) {
  const state = { transparent, rebuilds: 0 };
  return Object.defineProperties(state, { needsUpdate: { set(value: boolean) { if (value) state.rebuilds++; } } }) as typeof state & { needsUpdate: boolean };
}

test("a material that stops being transparent, or starts to be, is asked to rebuild once and takes the new value", () => {
  const solid = material(true);
  setMaterialTransparency(solid, false);
  assert.deepEqual([solid.transparent, solid.rebuilds], [false, 1]);
  setMaterialTransparency(solid, true);
  assert.deepEqual([solid.transparent, solid.rebuilds], [true, 2]);
});

test("a material whose transparency does not change is not rebuilt", () => {
  const opaque = material(false);
  setMaterialTransparency(opaque, false);
  const glass = material(true);
  setMaterialTransparency(glass, true);
  assert.deepEqual([opaque.rebuilds, glass.rebuilds], [0, 0]);
});

test("the viewer changes transparency only through that helper, in both the instanced and the direct groups", () => {
  const source = readFileSync(new URL("./SourceModelViewer.tsx", import.meta.url), "utf8");
  assert.equal(/\.transparent\s*=[^=]/.test(source), false, "no direct assignment of transparent is left in the viewer's toggle code");
  assert.equal(source.match(/setMaterialTransparency\(/g)?.length, 2);
});
