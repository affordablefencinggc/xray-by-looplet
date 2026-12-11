import { distance, type ArchitectProject, type Wall } from "./model.ts";
import { roofSurface, roofTrims, rooms, wallSolids } from "./geometry.ts";

export type DerivedFinishRow = {
  id: "ceiling_linings" | "ceiling_batts" | "skirting" | "wall_painting" | "eaves_lining";
  label: string;
  quantity: number;
  unit: "m²" | "m";
  basis: string;
  tradeKey: string;
};

function wallMidpointOnPerimeter(w: Wall, minX: number, maxX: number, minY: number, maxY: number): boolean {
  const tol = 350;
  const onX = (Math.abs(w.a[0] - minX) < tol && Math.abs(w.b[0] - minX) < tol) ||
    (Math.abs(w.a[0] - maxX) < tol && Math.abs(w.b[0] - maxX) < tol);
  const onY = (Math.abs(w.a[1] - minY) < tol && Math.abs(w.b[1] - minY) < tol) ||
    (Math.abs(w.a[1] - maxY) < tol && Math.abs(w.b[1] - maxY) < tol);
  return onX || onY;
}

/**
 * S3: Derived building finish quantities computed directly from already-drawn geometry
 * (rooms, walls, doors, roofs). Every row states its exact geometric basis for estimator review.
 */
export function derivedBuildingQuantities(p: ArchitectProject): DerivedFinishRow[] {
  const out: DerivedFinishRow[] = [];

  // 1 & 2. Ceiling linings + ceiling insulation batts (m²) from enclosed room areas across all levels
  let roomCount = 0;
  let totalCeilingM2 = 0;
  let totalRoomPerimeterM = 0;
  let totalDoorDeductionM = 0;

  for (const lv of p.levels) {
    const lvRooms = rooms(p, lv.id);
    for (const r of lvRooms) {
      roomCount += 1;
      totalCeilingM2 += r.areaM2;
      totalRoomPerimeterM += r.perimeterM;
    }
    const lvWallIds = new Set(p.walls.filter((w) => w.levelId === lv.id).map((w) => w.id));
    for (const o of p.openings) {
      if (o.kind !== "door" || !lvWallIds.has(o.wallId)) continue;
      // Internal doors deduct from both sides of the doorway (2 faces); exterior doors deduct 1 interior face.
      const hostWall = p.walls.find((w) => w.id === o.wallId);
      const lvWalls = p.walls.filter((w) => w.levelId === lv.id);
      const xs = lvWalls.flatMap((w) => [w.a[0], w.b[0]]);
      const ys = lvWalls.flatMap((w) => [w.a[1], w.b[1]]);
      const isExt = hostWall && xs.length
        ? wallMidpointOnPerimeter(hostWall, Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys))
        : false;
      totalDoorDeductionM += (o.width / 1000) * (isExt ? 1 : 2);
    }
  }

  // Fallback to top-floor slab area only if no enclosed rooms are tagged yet
  let ceilingBasis = `Derived from ${roomCount} enclosed room(s)`;
  if (totalCeilingM2 <= 0 && p.slabs.length > 0) {
    for (const s of p.slabs) {
      let a2 = 0;
      for (let i = 0; i < s.points.length; i++) {
        const p1 = s.points[i], p2 = s.points[(i + 1) % s.points.length];
        a2 += p1[0] * p2[1] - p2[0] * p1[1];
      }
      totalCeilingM2 += Math.abs(a2) / 2e6;
    }
    ceilingBasis = `Derived from ${p.slabs.length} floor slab(s) (tag enclosed rooms to refine)`;
  }

  if (totalCeilingM2 > 0) {
    const areaRounded = Number(totalCeilingM2.toFixed(2));
    out.push({
      id: "ceiling_linings",
      label: "Ceiling linings (plasterboard)",
      quantity: areaRounded,
      unit: "m²",
      basis: `${ceilingBasis} · net horizontal ceiling area`,
      tradeKey: "ceilings_insulation",
    });
    out.push({
      id: "ceiling_batts",
      label: "Ceiling insulation batts",
      quantity: areaRounded,
      unit: "m²",
      basis: `${ceilingBasis} · net ceiling insulation coverage`,
      tradeKey: "ceilings_insulation",
    });
  }

  // 3. Skirting (m): room perimeters minus door widths
  const skirtingM = Math.max(0, totalRoomPerimeterM - totalDoorDeductionM);
  if (skirtingM > 0) {
    out.push({
      id: "skirting",
      label: "Skirting boards",
      quantity: Number(skirtingM.toFixed(2)),
      unit: "m",
      basis: `${totalRoomPerimeterM.toFixed(2)} m room perimeter across ${roomCount} room(s) less ${totalDoorDeductionM.toFixed(2)} m door openings`,
      tradeKey: "skirting_flooring",
    });
  }

  // 4. Interior wall painting (m²): net wall face area (openings deducted)
  const solids = wallSolids(p);
  let totalPaintM2 = 0;
  let paintedWallCount = 0;
  for (const lv of p.levels) {
    const lvWalls = p.walls.filter((w) => w.levelId === lv.id);
    if (!lvWalls.length) continue;
    const xs = lvWalls.flatMap((w) => [w.a[0], w.b[0]]);
    const ys = lvWalls.flatMap((w) => [w.a[1], w.b[1]]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    for (const w of lvWalls) {
      const firstLayer = w.layers.find((l) => l.kind !== "void");
      if (!firstLayer || firstLayer.thickness <= 0) continue;
      // Skip thin fence/balustrade walls (< 60 mm total thickness) from interior painting
      const totalThick = w.layers.reduce((s, l) => s + l.thickness, 0);
      if (totalThick < 60) continue;
      const pieces = solids.filter((s) => s.wallId === w.id && s.layerId === firstLayer.id);
      const netOneFaceM2 = pieces.reduce((s, v) => s + v.volumeM3, 0) / (firstLayer.thickness / 1000);
      if (netOneFaceM2 <= 0) continue;
      const isExt = wallMidpointOnPerimeter(w, minX, maxX, minY, maxY);
      // Exterior walls have 1 interior painted face; interior partitions have 2 painted faces
      totalPaintM2 += netOneFaceM2 * (isExt ? 1 : 2);
      paintedWallCount += 1;
    }
  }
  if (totalPaintM2 > 0) {
    out.push({
      id: "wall_painting",
      label: "Interior wall painting (net face area)",
      quantity: Number(totalPaintM2.toFixed(2)),
      unit: "m²",
      basis: `${paintedWallCount} wall(s) net area (openings deducted; 1× interior face on perimeter walls, 2× on internal partitions)`,
      tradeKey: "painting",
    });
  }

  // 5. Eaves soffit lining (m²): the overhang ring = roof plan area (eaves included) minus the footprint it overhangs.
  // (#Round24 minor: perimeter × overhang misses the four corner squares, 4.1% short on a 16 × 12 m house.)
  let totalEaveLenM = 0;
  let totalEavesM2 = 0;
  let totalPlanM2 = 0;
  let totalFootprintM2 = 0;
  for (const r of p.roofs) {
    if (r.eaves <= 0 || r.points.length < 3) continue;
    let roofPerimM = 0;
    let a2 = 0;
    for (let i = 0; i < r.points.length; i++) {
      const a = r.points[i]!;
      const b = r.points[(i + 1) % r.points.length]!;
      roofPerimM += distance(a, b) / 1000;
      a2 += a[0] * b[1] - b[0] * a[1];
    }
    const footprintM2 = Math.abs(a2) / 2e6;
    const planM2 = roofSurface(r).projectedAreaM2;
    totalEaveLenM += roofPerimM;
    totalFootprintM2 += footprintM2;
    totalPlanM2 += planM2;
    totalEavesM2 += planM2 > footprintM2 ? planM2 - footprintM2 : roofPerimM * (r.eaves / 1000);
  }
  if (totalEavesM2 > 0) {
    out.push({
      id: "eaves_lining",
      label: "Eaves soffit lining",
      quantity: Number(totalEavesM2.toFixed(2)),
      unit: "m²",
      basis: `${totalPlanM2.toFixed(2)} m² roof plan − ${totalFootprintM2.toFixed(2)} m² footprint (${totalEaveLenM.toFixed(2)} m of eaves, corner squares included) across ${p.roofs.length} roof(s)`,
      tradeKey: "roof_cover",
    });
  }

  return out;
}

/** Total authored gutter length (m) across all roofs with gutters enabled. */
export function totalGutterLengthM(p: ArchitectProject): number {
  let lenM = 0;
  for (const r of p.roofs) {
    if (r.gutterEnabled === false) continue;
    const gutters = roofTrims(r).filter((t) => t.kind === "gutter");
    if (gutters.length > 0) {
      // Derive exact eave edge length from non-gable roof edges + 2*eaves corner extension
      for (let i = 0; i < r.points.length; i++) {
        if (r.edges[i]?.gable) continue;
        const a = r.points[i];
        const b = r.points[(i + 1) % r.points.length];
        lenM += (distance(a, b) + 2 * Math.max(0, r.eaves)) / 1000;
      }
    }
  }
  return Number(lenM.toFixed(2));
}
