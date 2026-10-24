import { designQuantities, roofSurface, type RoofSurface } from "./geometry.ts";
import type { ArchitectProject } from "./model.ts";

/**
 * One material row of an element, with every assumption that shaped its quantity written
 * out so a reviewer can accept or challenge it without reading the register calculation.
 */
export type AssemblyLine = {
  id: string;
  material: string;
  thicknessMm: number | null;
  netAreaM2: number;
  materialVolumeM3: number | null;
  densityKgM3: number | null;
  weightKg: number | null;
  wastePercent: number;
  orderAreaM2: number;
  rate: string;
  assumptions: string[];
  unresolved: string[];
  /** T-05: a roof line states both of its areas. The quantity is the sloped one. */
  areaBasis?: RoofSurface;
};

export type AssemblyElement = {
  elementId: string;
  elementName: string;
  kind: "wall" | "slab" | "roof";
  lines: AssemblyLine[];
  netAreaM2: number;
  orderAreaM2: number;
  unresolvedCount: number;
};

export type AssemblyBreakdown = {
  elements: AssemblyElement[];
  lineCount: number;
  unresolvedCount: number;
};

export function designAssemblyBreakdown(p: ArchitectProject): AssemblyBreakdown {
  const rows = designQuantities(p).rows;
  const byHost = new Map<string, typeof rows>();
  for (const row of rows) byHost.set(row.wallId, [...(byHost.get(row.wallId) ?? []), row]);
  const elements: AssemblyElement[] = [];
  const hosts: { id: string; name: string; kind: AssemblyElement["kind"] }[] = [
    ...p.walls.map((w) => ({ id: w.id, name: w.name, kind: "wall" as const })),
    ...p.slabs.map((s) => ({ id: s.id, name: s.name, kind: "slab" as const })),
    ...p.roofs.map((r) => ({ id: r.id, name: r.name, kind: "roof" as const })),
  ];
  for (const host of hosts) {
    const hostRows = byHost.get(host.id);
    if (!hostRows?.length) continue;
    const wall = p.walls.find((w) => w.id === host.id);
    const slab = p.slabs.find((s) => s.id === host.id);
    const roof = p.roofs.find((x) => x.id === host.id);
    const lines = hostRows.map((row): AssemblyLine => {
      const layer = wall?.layers.find((l) => l.id === row.layerId);
      const thicknessMm = layer ? layer.thickness : row.layerId === "slab" && slab ? slab.thickness : null;
      const density = layer?.densityKgM3 ?? null;
      const assumptions: string[] = [];
      const unresolved: string[] = [];
      let areaBasis: RoofSurface | undefined;
      if (wall) {
        assumptions.push("Net face area: openings deducted and wall junction overlap removed.");
        assumptions.push(
          layer?.kind === "solid"
            ? `Solid layer: volume is face area times ${thicknessMm} mm.`
            : "Assembly layer: contents are not decomposed, so no solid volume is claimed.",
        );
      } else if (slab) {
        assumptions.push(`Slab plan area times ${thicknessMm} mm; edges are not stepped or deducted.`);
      } else if (row.layerId === "roof") {
        assumptions.push("Roof face area measured on the slope from the authored pitch.");
        if (roof) {
          const basis = roofSurface(roof);
          areaBasis = basis;
          assumptions.push(
            `Area basis: the quantity is the sloped surface, ${basis.slopedAreaM2.toFixed(3)} m2. The projected plan area is ${basis.projectedAreaM2.toFixed(3)} m2 and is not the quantity.`,
          );
        }
      } else {
        assumptions.push("Authored nominal trim profile, not a supplier specification.");
      }
      assumptions.push(
        row.allowancePercent > 0
          ? `Waste ${row.allowancePercent}% is added for ordering and excluded from the net quantity.`
          : "No waste allowance is declared; the order area equals the net area.",
      );
      if (row.materialVolumeM3 === null) unresolved.push("Volume unspecified: the assembly contents or covering thickness are not authored.");
      if (row.weightKg === null) unresolved.push("Weight unspecified: no density is declared for this material.");
      if (row.cost === null) unresolved.push("Unpriced: no rate is declared for this material.");
      else if (!row.supplierReference.trim() || !row.rateRevision.trim()) unresolved.push("Rate has no supplier reference or revision.");
      return {
        id: row.id,
        material: row.name,
        thicknessMm,
        netAreaM2: row.areaM2,
        materialVolumeM3: row.materialVolumeM3,
        densityKgM3: density,
        weightKg: row.weightKg,
        wastePercent: row.allowancePercent,
        orderAreaM2: row.orderAreaM2,
        rate: row.cost === null ? "Unpriced" : `${row.supplierReference || "no supplier"} ${row.rateRevision || "no revision"}`.trim(),
        assumptions,
        unresolved,
        ...(areaBasis ? { areaBasis } : {}),
      };
    });
    elements.push({
      elementId: host.id,
      elementName: host.name,
      kind: host.kind,
      lines,
      netAreaM2: lines.reduce((s, l) => s + l.netAreaM2, 0),
      orderAreaM2: lines.reduce((s, l) => s + l.orderAreaM2, 0),
      unresolvedCount: lines.reduce((s, l) => s + l.unresolved.length, 0),
    });
  }
  return {
    elements,
    lineCount: elements.reduce((s, e) => s + e.lines.length, 0),
    unresolvedCount: elements.reduce((s, e) => s + e.unresolvedCount, 0),
  };
}
