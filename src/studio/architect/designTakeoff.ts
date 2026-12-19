import { designQuantities, roofSurface } from "./geometry.ts";
import { designAssemblyBreakdown } from "./assemblyBreakdown.ts";
import { structuralTakeoff } from "./structuralElements.ts";
import { servicePointTakeoff } from "./servicePoints.ts";
import type { ArchitectProject } from "./model.ts";

export type DesignTakeoffRow = {
  key: string;
  item: string;
  quantity: number;
  unit: string;
  basis: string;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * #236: the quantities shown beside the 3D viewer for an AUTHORED design come from the design model itself
 * (the same sources as Design -> Materials & cost), counted once each. They are not estimated from mesh surface area.
 */
export function designTakeoffRows(p: ArchitectProject): DesignTakeoffRow[] {
  const rows: DesignTakeoffRow[] = [];
  const q = designQuantities(p).rows;
  const assemblies = designAssemblyBreakdown(p);

  // Roof: sloped surface (the quantity), plan area quoted beside it.
  if (p.roofs.length) {
    const slopes = p.roofs.map((r) => roofSurface(r));
    const sloped = slopes.reduce((s, x) => s + x.slopedAreaM2, 0);
    const plan = slopes.reduce((s, x) => s + x.projectedAreaM2, 0);
    rows.push({
      key: "roof",
      item: p.roofs.length === 1 ? "Roof surface (sloped)" : `Roof surface (sloped, ${p.roofs.length} roofs)`,
      quantity: r2(sloped),
      unit: "m²",
      basis: `Measured on the slope from the authored pitch; plan area ${plan.toFixed(2)} m².`,
    });
  }

  // Walls: one face with openings deducted, and the all-layer figure that Materials & cost lists.
  if (p.walls.length) {
    let face = 0;
    for (const w of p.walls) {
      const layerRows = q.filter((r) => r.wallId === w.id);
      if (layerRows.length) face += Math.max(...layerRows.map((r) => r.areaM2));
    }
    const layered = assemblies.elements.filter((e) => e.kind === "wall").reduce((s, e) => s + e.netAreaM2, 0);
    rows.push({
      key: "wall-face",
      item: `Walls (${p.walls.length}), one face, openings deducted`,
      quantity: r2(face),
      unit: "m²",
      basis: "Largest layer face of each wall, junction overlap removed.",
    });
    rows.push({
      key: "wall-layers",
      item: "Wall material area, all layers (as on Materials & cost)",
      quantity: r2(layered),
      unit: "m²",
      basis: "Sum of every wall element's net area on Materials & cost.",
    });
  }

  const windows = p.openings.filter((o) => o.kind === "window");
  const doors = p.openings.filter((o) => o.kind === "door");
  if (windows.length) {
    const glazing = windows.reduce((s, o) => s + (o.width * o.height) / 1_000_000, 0);
    rows.push({
      key: "windows",
      item: `Windows (${windows.length})`,
      quantity: r2(glazing),
      unit: "m² glazing",
      basis: "Each window counted once; opening width × height.",
    });
  }
  if (doors.length) {
    rows.push({ key: "doors", item: "Doors", quantity: doors.length, unit: "no.", basis: "Each door counted once." });
  }

  const slabRows = q.filter((r) => r.layerId === "slab");
  if (slabRows.length) {
    rows.push({
      key: "slabs",
      item: `Floor slabs (${slabRows.length})`,
      quantity: r2(slabRows.reduce((s, r) => s + r.areaM2, 0)),
      unit: "m²",
      basis: `Plan area; concrete ${slabRows.reduce((s, r) => s + (r.materialVolumeM3 ?? 0), 0).toFixed(2)} m³.`,
    });
  }

  const structural = structuralTakeoff(p);
  const footings = structural.filter((l) => l.category === "footing");
  if (footings.length) {
    rows.push({
      key: "footings",
      item: "Footings, piers & edge beams",
      quantity: footings.reduce((s, l) => s + l.count, 0),
      unit: "no.",
      basis: `Concrete ${footings.reduce((s, l) => s + l.volumeM3, 0).toFixed(2)} m³.`,
    });
  }
  const trussLine = structural.find((l) => l.category === "truss");
  if (trussLine) {
    rows.push({
      key: "trusses",
      item: "Roof trusses",
      quantity: trussLine.count,
      unit: "no.",
      basis: `${trussLine.lengthM.toFixed(1)} m of timber in the trusses.`,
    });
  }

  if ((p.columns?.length ?? 0) > 0) rows.push({ key: "columns", item: "Columns & posts", quantity: p.columns!.length, unit: "no.", basis: "Counted from the design." });
  if ((p.stairs?.length ?? 0) > 0) rows.push({ key: "stairs", item: "Stairs", quantity: p.stairs!.length, unit: "no.", basis: "Counted from the design." });
  if ((p.elevators?.length ?? 0) > 0) rows.push({ key: "elevators", item: "Elevators / lifts", quantity: p.elevators!.length, unit: "no.", basis: "Vertical lift shafts counted from the design." });
  if ((p.balustrades?.length ?? 0) > 0) rows.push({ key: "balustrades", item: "Balustrades", quantity: p.balustrades!.length, unit: "no.", basis: "Counted from the design." });
  if ((p.beams?.length ?? 0) > 0) rows.push({ key: "beams", item: "Beams", quantity: p.beams!.length, unit: "no.", basis: "Counted from the design." });
  const services = servicePointTakeoff(p);
  if (services.length) {
    rows.push({
      key: "services",
      item: "Service points",
      quantity: services.reduce((s, l) => s + l.count, 0),
      unit: "no.",
      basis: "Downpipes, taps, meter box, NBN, gas, hot water, AC (see Materials & cost).",
    });
  }
  return rows;
}
