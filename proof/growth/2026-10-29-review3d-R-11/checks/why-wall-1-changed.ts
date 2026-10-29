// R-11 side check (w-services, 2026-10-29): why the comparison also lists Wall 1 as changed when only Wall 2 was deleted and Wall 3 raised.
// Builds the bundled demonstration design's 3D scene, deletes Wall 2 with the model's own removeEntity, and prints the x positions (mm) of
// Wall 1's brick part before and after, and whether Wall 1's stored record changed.
// Run from the repository root: node --experimental-strip-types proof/growth/2026-10-29-review3d-R-11/checks/why-wall-1-changed.ts
import { demonstration, removeEntity } from "../../../../src/studio/architect/model.ts";
import { buildDesignedScene } from "../../../../src/studio/architect/designedScene.ts";

const design = demonstration("job");
const wall1 = design.walls[0]!, wall2 = design.walls[1]!;
const edited = removeEntity(design, wall2.id);
const xs = (scene: ReturnType<typeof buildDesignedScene>) => scene.objects.filter((o) => o.id.includes(wall1.id)).map((o) => ({
  id: o.id, label: o.label,
  xMm: [...new Set(Array.from(o.positions).filter((_, i) => i % 3 === 0).map((v) => Math.round(v * 1000)))].sort((a, b) => a - b),
}));
console.log("Wall 1 runs from", JSON.stringify(wall1.a), "to", JSON.stringify(wall1.b), "; Wall 2 (deleted) from", JSON.stringify(wall2.a), "to", JSON.stringify(wall2.b));
console.log("before:", JSON.stringify(xs(buildDesignedScene(design))));
console.log("after: ", JSON.stringify(xs(buildDesignedScene(edited))));
console.log("Wall 1's stored record unchanged:", JSON.stringify(design.walls[0]) === JSON.stringify(edited.walls[0]));
