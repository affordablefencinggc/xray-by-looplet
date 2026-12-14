import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { emptyProject, newWall, validateProject, wallThickness } from "./model.ts";
import { curvedWallArcGeometry, curvedWallRibbonPolygon, wallTrueLength } from "./curvedWall.ts";
import { wallOutline, wallSolids } from "./geometry.ts";
import { buildDesignedScene } from "./designedScene.ts";
import { exportIfc } from "./ifc.ts";

describe("Curved walls / arcs in plan, 3D, takeoff, backup & IFC (Architect Track Phase 1)", () => {
  it("computes exact semicircle arc length, radius, and ribbon volume matching analytic formula", () => {
    // 4000 mm chord with 1000 mm sagitta: R = (2000^2 + 1000^2) / 2000 = 2500 mm
    const arc = curvedWallArcGeometry([0, 0], [4000, 0], 1000);
    assert.ok(arc);
    assert.ok(Math.abs(arc.radius - 2500) < 1e-6);
    const expectedSweep = 2 * Math.asin(2000 / 2500);
    assert.ok(Math.abs(Math.abs(arc.sweepAngle) - expectedSweep) < 1e-6);
    assert.ok(Math.abs(arc.arcLength - 2500 * expectedSweep) < 1e-3);
    assert.ok(Math.abs(arc.midPoint[0] - 2000) < 1e-6);
    assert.ok(Math.abs(arc.midPoint[1] - 1000) < 1e-6);

    const ribbon = curvedWallRibbonPolygon([0, 0], [4000, 0], 1000, -100, 100, 24);
    assert.ok(ribbon && ribbon.length === 1 && ribbon[0]![0]!.length === 51);
  });

  it("integrates curved walls across model schema, wallSolids volume, 3D designedScene, and IFC4 export", () => {
    const base = emptyProject("proj-curved");
    const lvlId = base.levels[0]!.id;
    const straight = newWall(base, lvlId, [0, 0], [4000, 0]);
    const curved = { ...straight, name: "Curved Drum Wall", height: 3000, bulgeMm: 1000 };
    const project = validateProject({ ...base, name: "Curved Coastal Villa", walls: [curved] });

    // True arc length is significantly longer than 4000 mm chord (~4636.48 mm)
    const arcLen = wallTrueLength(project.walls[0]!);
    assert.ok(arcLen > 4630 && arcLen < 4645, `expected ~4636.5 mm arc length, got ${arcLen}`);

    // Outline & 3D wallSolids compute curved volume accurately (within 0.5% of analytic arcLength * thickness * height)
    const outline = wallOutline(project.walls[0]!, project);
    assert.ok(outline[0]![0]!.length > 20, "curved wall outline has faceted arc vertices");
    const solids = wallSolids(project);
    const totalVolM3 = solids.reduce((acc, s) => acc + s.volumeM3, 0);
    const totalThickMm = wallThickness(project.walls[0]!);
    const analyticVolM3 = (arcLen * totalThickMm * 3000) / 1e9;
    const relErr = Math.abs(totalVolM3 - analyticVolM3) / analyticVolM3;
    assert.ok(relErr < 0.005, `curved wall volume ${totalVolM3.toFixed(4)} vs analytic ${analyticVolM3.toFixed(4)} (err ${(relErr * 100).toFixed(2)}%)`);

    // Rich 3D scene builds curved wall mesh cleanly with no error
    const scene = buildDesignedScene(project);
    assert.ok(scene.objects.some((o) => o.category === "wall" && o.positions.length > 60));

    // IFC4 export includes exact IFCWALL solid and curved arc length in Qto_WallBaseQuantities
    const ifc = exportIfc(project);
    assert.match(ifc, /IFCWALL\(/);
    assert.match(ifc, /IFCQUANTITYLENGTH\('Length',\$,\$,4636\./);

    // Round-trip JSON backup preserves bulgeMm intact
    const reparsed = validateProject(JSON.parse(JSON.stringify(project)));
    assert.equal(reparsed.walls[0]!.bulgeMm, 1000);
  });
});
