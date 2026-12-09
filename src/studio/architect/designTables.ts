import { designQuantities } from "./geometry.ts";
import { designRowAreaBasis } from "./designQuantityBasis.ts";
import { buildOpeningSchedule } from "./openingLibrary.ts";
import type { ArchitectProject } from "./model.ts";
import type { Table } from "../tabular.ts";

/** I-09 + CR-07 + CR-08: Typed Door, Window & Skylight Schedule with Type Marks, Instance Marks, Distance from Wall End, and clean Operation/Swing (never "left/in" on windows or sliders). */
export function openingScheduleTable(p: ArchitectProject): Table {
  const { instances } = buildOpeningSchedule(p);
  return {
    columns: [
      { header: "Type Mark", type: "text" },
      { header: "Instance", type: "text" },
      { header: "Category", type: "text" },
      { header: "Opening Type", type: "text" },
      { header: "Level", type: "text" },
      { header: "Host", type: "text" },
      { header: "Dist from Wall End", type: "number", unit: "mm" },
      { header: "Width", type: "number", unit: "mm" },
      { header: "Height", type: "number", unit: "mm" },
      { header: "Sill", type: "number", unit: "mm" },
      { header: "Head", type: "number", unit: "mm" },
      { header: "Operation / Swing", type: "text" },
    ],
    rows: instances.map((r) => [
      r.typeMark,
      r.instanceMark,
      r.kind,
      r.typeLabel,
      r.levelName,
      r.hostName,
      r.distFromWallEndMm,
      r.width,
      r.height,
      r.sill,
      r.head,
      r.operation,
    ]),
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
