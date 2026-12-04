// The deliberate single breaks of the expected-red runs. Each one edits ONE place in the product source, is applied from the bytes read first, and is
// restored from those same bytes (SHA-256 compared, `git diff -- src` empty). Nothing is ever left applied. Same mechanism as the R-03 package's breaks.mjs.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export const BREAKS = {
  // layer: the pick (designMeasureLayer.ts)
  "offset-x": {
    file: "src/studio/designMeasureLayer.ts",
    says: "every picked point is 2 mm too far along X (corner or surface); the two points move together, so a distance between them is unchanged",
    find: "const clean = (v: readonly number[]): MeasurementPoint => [v[0]! + 0, v[1]! + 0, v[2]! + 0];",
    replace: "const clean = (v: readonly number[]): MeasurementPoint => [v[0]! + 0.002, v[1]! + 0, v[2]! + 0];",
  },
  "empty-pick-silent": {
    file: "src/studio/designMeasureLayer.ts",
    says: "a click on empty space is still ignored, but no longer refused in words (the status line stays empty)",
    find: "status: \"No visible model surface was hit. Click a visible part of the design.\" });",
    replace: "status: \"\" });",
  },
  "marker-offset": {
    file: "src/studio/designMeasureLayer.ts",
    says: "the marker ring is drawn 0.6 m away from the point it reports (the numbers are right, the picture is not)",
    find: "sprite.position.set(...point);",
    replace: "sprite.position.set(point[0] + 0.6, point[1], point[2]);",
  },
  // layer: the snap (designMeasurement.ts)
  "snap-wrong-vertex": {
    file: "src/studio/designMeasurement.ts",
    says: "of the corners within reach the FARTHEST one is taken instead of the nearest",
    find: "if (pixels <= thresholdPx && (!best || pixels < best.pixels)) best",
    replace: "if (pixels <= thresholdPx && (!best || pixels > best.pixels)) best",
  },
  // layer: the stated accuracy (designMeasurement.ts computes it, DesignMeasureControls.tsx shows it)
  "accuracy-bound-wrong": {
    file: "src/studio/designMeasurement.ts",
    says: "the stated bound is a tenth of what the Float32 and 0.1 mm rounding terms give",
    find: "return float + 2 * DESIGN_VERTEX_ROUNDING_MM * Math.sqrt(3);",
    replace: "return (float + 2 * DESIGN_VERTEX_ROUNDING_MM * Math.sqrt(3)) / 10;",
  },
  "accuracy-line-removed": {
    file: "src/studio/DesignMeasureControls.tsx",
    says: "the result no longer shows its accuracy line (the number is still computed)",
    find: "<p className=\"sm:col-span-2\" data-testid=\"design-measure-accuracy\">",
    replace: "<p hidden className=\"sm:col-span-2\" data-testid=\"design-measure-accuracy\">",
  },
  // layer: the arithmetic (modelMeasurement.ts)
  "wrong-unit": {
    file: "src/studio/modelMeasurement.ts",
    says: "the distance is computed in centimetres but still labelled metres (components are untouched)",
    find: "const distance = Math.hypot(...components);",
    replace: "const distance = Math.hypot(...components) * 100;",
  },
};

/** Apply one break; returns { restore(), diff, hashBefore, hashBroken }. Throws if the text to replace is not found exactly once. */
export function applyBreak(repoRoot, name) {
  const spec = BREAKS[name];
  if (!spec) throw new Error("unknown break " + name);
  const path = join(repoRoot, spec.file);
  const original = readFileSync(path);
  const text = original.toString("utf8");
  const first = text.indexOf(spec.find);
  if (first < 0 || text.indexOf(spec.find, first + 1) >= 0) throw new Error(`break ${name}: the text to replace is not found exactly once in ${spec.file}`);
  const broken = Buffer.from(text.slice(0, first) + spec.replace + text.slice(first + spec.find.length), "utf8");
  writeFileSync(path, broken);
  const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" });
  const diff = git(["diff", "--stat", "--", spec.file]).trim();
  return {
    spec, hashBefore: sha256(original), hashBroken: sha256(broken), diff,
    restore() {
      writeFileSync(path, original);
      const after = sha256(readFileSync(path));
      if (after !== sha256(original)) throw new Error("restore mismatch for " + spec.file);
      const left = git(["diff", "--stat", "--", "src"]).trim();
      if (left) throw new Error("git diff -- src is not empty after restore: " + left);
      return { hashAfter: after, srcDiffEmpty: true };
    },
  };
}
