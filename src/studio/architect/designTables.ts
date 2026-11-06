import { designQuantities } from "./geometry.ts";
import { designRowAreaBasis } from "./designQuantityBasis.ts";
import type { ArchitectProject } from "./model.ts";
import type { Table } from "../tabular.ts";

/** I-09: the Design exports as typed tables, so the CSV and the XLSX say the same thing and every number column is a number column. */
export function openingScheduleTable(p: ArchitectProject): Table {
  return {
    columns: [
      { header: "Tag", type: "text" }, { header: "Type", type: "text" }, { header: "Level", type: "text" }, { header: "Host", type: "text" },
      { header: "Width", type: "number", unit: "mm" }, { header: "Height", type: "number", unit: "mm" }, { header: "Sill", type: "number", unit: "mm" },
      { header: "Head", type: "number", unit: "mm" }, { header: "Hinge", type: "text" }, { header: "Swing", type: "text" },
    ],
    rows: p.openings.filter((o) => o.kind !== "void").map((o) => {
      const w = p.walls.find((wall) => wall.id === o.wallId);
      return [o.tag, o.kind, (w && p.levels.find((l) => l.id === w.levelId)?.name) ?? "", w?.name ?? "", o.width, o.height, o.sill, o.sill + o.height, o.hinge, o.swing];
    }),
  };
}

export function designQuantitiesTable(p: ArchitectProject, quantities = designQuantities(p)): Table {
  return {
    columns: [
      { header: "Design material", type: "text" }, { header: "Net area", type: "number", unit: "m2" }, { header: "Material volume", type: "number", unit: "m3" },
      { header: "Weight", type: "number", unit: "kg" }, { header: "Order area", type: "number", unit: "m2" }, { header: "Waste", type: "number", unit: "%" },
      { header: "Cost", type: "number" }, { header: "Rate reference", type: "text" }, { header: "Rate revision", type: "text" },
      // T-05: what each area rests on: a roof's sloped surface against its plan area, a wall's face, a flat slab's plan area.
      { header: "Area basis", type: "text" }, { header: "Plan (projected) area", type: "number", unit: "m2" },
    ],
    rows: quantities.rows.map((r) => {
      const basis = designRowAreaBasis(p, r);
      return [r.name, r.areaM2, r.materialVolumeM3, r.weightKg, r.orderAreaM2, r.allowancePercent, r.cost, r.supplierReference, r.rateRevision, basis.text, basis.planAreaM2];
    }),
  };
}
