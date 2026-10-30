import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { demonstration, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { annotationHeading } from "./inspectorHeading.ts";

const here = dirname(fileURLToPath(import.meta.url));
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function design() {
  const p = validateProject(demonstration("inspector-heading")) as ArchitectProject;
  const level = p.levels[0].id;
  p.freeDimensions = [{ id: uid(1), revision: 1, levelId: level, a: [0, 0] as Point, b: [3000, 0] as Point, offset: 650 }];
  p.arcs = [{ id: uid(2), revision: 1, levelId: level, center: [0, 0] as Point, radius: 500, startAngle: 0, endAngle: Math.PI / 2 }] as ArchitectProject["arcs"];
  return p;
}

test("a selected free dimension, wall dimension or arc is named in the inspector's heading, and nothing else is", () => {
  const p = design();
  assert.equal(annotationHeading(p, uid(1)), "Free dimension");
  assert.equal(annotationHeading(p, p.dimensions[0].id), "Dimension");
  assert.equal(annotationHeading(p, uid(2)), "Arc");
  assert.equal(annotationHeading(p, null), null, "nothing selected: the heading stays Design settings");
  assert.equal(annotationHeading(p, p.walls[0].id), null, "a wall is named by the inspector itself");
  assert.equal(annotationHeading(p, "no-such-id"), null);
});

test("the inspector uses it: the heading chain ends with the curve, then the annotation, then the room, then Design settings", () => {
  const inspector = readFileSync(join(here, "ArchitectInspector.tsx"), "utf8");
  assert.match(inspector, /import \{ annotationHeading \} from "\.\/inspectorHeading\.ts";/);
  assert.match(inspector, /curve\?\.heading \?\? annotationHeading\(p, selected\) \?\? room\?\.name \?\? "Design settings"/);
});
