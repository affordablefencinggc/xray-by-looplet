/**
 * Direct IFC4 -> Project Material Takeoff Bridge (P0 #1).
 *
 * Syncs verified IFC element assembly quantities directly into the project's
 * ProjectMaterials register (shown in Takeoff -> Quantities & components) with full
 * SHA-256 source file provenance, excluding site excavation pads and non-building
 * entourage (0 furniture / 0 vehicles / 0 people).
 */
import type { ParsedIfcModel, IfcTypeQuantityRow } from "./ifcImport.ts";
import {
  attachMaterialSource,
  newProjectMaterial,
  putProjectMaterial,
  projectMaterialsSchema,
  type MaterialSource,
  type ProjectMaterials,
} from "../construction/projectMaterials.ts";
import { checkIfcTakeoffSanity } from "../takeoffSanityCheck.ts";

function slugKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "item";
}

function chooseIfcUnitAndQty(row: IfcTypeQuantityRow): { unit: "m2" | "m" | "each"; quantity: number } {
  const cls = row.ifcClass;
  if (
    cls === "IfcWall" ||
    cls === "IfcCurtainWall" ||
    cls === "IfcSlab" ||
    cls === "IfcRoof" ||
    cls === "IfcCovering"
  ) {
    if (row.areaM2 > 0) return { unit: "m2", quantity: Math.round(row.areaM2 * 100) / 100 };
  }
  if (cls === "IfcPipeSegment" || cls === "IfcRailing" || cls === "IfcBeam" || cls === "IfcMember") {
    if (row.lengthM > 0) return { unit: "m", quantity: Math.round(row.lengthM * 100) / 100 };
  }
  if (
    cls === "IfcDoor" ||
    cls === "IfcWindow" ||
    cls === "IfcColumn" ||
    cls === "IfcFooting" ||
    cls === "IfcPile" ||
    cls === "IfcStair"
  ) {
    return { unit: "each", quantity: Math.max(1, Math.round(row.count)) };
  }
  if (row.areaM2 > 0) return { unit: "m2", quantity: Math.round(row.areaM2 * 100) / 100 };
  if (row.lengthM > 0) return { unit: "m", quantity: Math.round(row.lengthM * 100) / 100 };
  return { unit: "each", quantity: Math.max(1, Math.round(row.count)) };
}

function mapIfcDiscipline(ifcClass: string): "Structural" | "Architectural" | "Plumbing" | "Civil" {
  if (ifcClass === "IfcFooting" || ifcClass === "IfcPile" || ifcClass === "IfcColumn" || ifcClass === "IfcBeam") {
    return "Structural";
  }
  if (ifcClass === "IfcPipeSegment") return "Plumbing";
  return "Architectural";
}

export interface IfcMaterialSyncResult {
  next: ProjectMaterials;
  added: number;
  updated: number;
  retired: number;
  skippedSitePads: number;
}

export function buildIfcProjectMaterials(
  parsed: ParsedIfcModel,
  register: ProjectMaterials,
  source: MaterialSource,
): IfcMaterialSyncResult {
  const sanity = checkIfcTakeoffSanity(parsed);
  if (!sanity.ok) {
    throw new Error(sanity.summary);
  }

  let next = attachMaterialSource(register, source);
  const prefix = `ifc:${source.sha256.slice(0, 12)}:`;

  // Exclude Revit site excavation pad markers from priced structural quantities
  const activeRows = parsed.typeQuantities.filter((t) => t.ifcClass !== "IfcSlab (Site Pad)");
  const skippedSitePads = parsed.typeQuantities.length - activeRows.length;

  let added = 0;
  let updated = 0;
  const activeKeys = new Set<string>();
  const usedCodes = new Set(next.materials.map((m) => m.stock.stockCode.toLowerCase()));

  for (const [idx, row] of activeRows.entries()) {
    const key = `${prefix}${slugKey(row.ifcClass)}:${slugKey(row.typeName)}`;
    activeKeys.add(key);

    const existing = next.materials.find((m) => m.physicalKey === key);
    const { unit, quantity } = chooseIfcUnitAndQty(row);
    const draft = existing
      ? structuredClone(existing)
      : newProjectMaterial(source, 1, crypto.randomUUID());

    draft.physicalKey = key;
    if (!existing) {
      let codeNum = idx + 1;
      let candidate = `IFC-${source.sha256.slice(0, 4).toUpperCase()}-${String(codeNum).padStart(3, "0")}`;
      while (usedCodes.has(candidate.toLowerCase())) {
        codeNum += 1;
        candidate = `IFC-${source.sha256.slice(0, 4).toUpperCase()}-${String(codeNum).padStart(3, "0")}`;
      }
      draft.stock.stockCode = candidate;
      usedCodes.add(candidate.toLowerCase());
      added += 1;
    } else {
      updated += 1;
    }

    const labelParts = [row.typeName, `(${row.ifcClass})`];
    if (unit === "each" && row.areaM2 > 0) {
      labelParts.push(`· ${row.areaM2.toFixed(2)} m² total`);
    } else if (unit === "m2" && row.lengthM > 0) {
      labelParts.push(`· ${row.lengthM.toFixed(2)} m run`);
    }

    draft.stock.description = labelParts.join(" ").slice(0, 290);
    draft.stock.quantity = quantity;
    draft.stock.unit = unit;
    draft.stock.reference = `${source.name} (${parsed.schema}, SHA-256 ${source.sha256.slice(0, 12)})`;
    draft.discipline = mapIfcDiscipline(row.ifcClass);
    draft.category = row.ifcClass;
    draft.building = (parsed.projectName || source.name).slice(0, 220);
    draft.floor = parsed.storeys.length > 0 ? `${parsed.storeys.length} levels` : "All levels";
    draft.location = `${row.count} element${row.count === 1 ? "" : "s"}`;
    draft.specification = `${row.typeName} (${row.ifcClass})`;
    draft.quantityBasis = "scheduled";
    draft.calculation =
      `IFC4 Qto/geometry takeoff from ${source.name}: ${row.count} × ${row.typeName}` +
      (row.lengthM > 0 ? `, length ${row.lengthM.toFixed(2)} m` : "") +
      (row.areaM2 > 0 ? `, net area ${row.areaM2.toFixed(2)} m²` : "") +
      (row.volumeM3 > 0 ? `, volume ${row.volumeM3.toFixed(2)} m³` : "") +
      ". Excludes entourage/furniture and site excavation pads.";

    if (row.volumeM3 > 0 && quantity > 0) {
      draft.materialVolumePerUnitM3 = Math.max(0.000001, Number((row.volumeM3 / quantity).toFixed(6)));
      draft.volumeReference = `IFC ${row.ifcClass} NetVolume ${row.volumeM3.toFixed(2)} m³ / ${quantity} ${unit}`;
    } else {
      draft.materialVolumePerUnitM3 = null;
      draft.volumeReference = "";
    }

    draft.unresolved = "Supplier unit rate and waste allowance to be applied in Estimate.";
    draft.evidence = [
      ...draft.evidence.filter((e) => e.sha256 !== source.sha256),
      {
        sha256: source.sha256,
        page: 1,
        reference: `IFC ${row.ifcClass} — ${row.typeName} (${row.count} items)`,
        x: null,
        y: null,
      },
    ];
    draft.review = "pending";
    draft.reviewNote = "";
    next = putProjectMaterial(next, draft);
  }

  let retired = 0;
  for (const m of next.materials.filter(
    (item) =>
      item.physicalKey.startsWith(prefix) &&
      !activeKeys.has(item.physicalKey) &&
      item.stock.quantity !== 0,
  )) {
    next = putProjectMaterial(next, {
      ...m,
      stock: { ...m.stock, quantity: 0 },
      calculation: `Retired from updated IFC import ${source.name}.`,
      review: "pending",
      reviewNote: "",
    });
    retired += 1;
  }

  return {
    next: projectMaterialsSchema.parse(next),
    added,
    updated,
    retired,
    skippedSitePads,
  };
}

/** Browser-safe SHA-256 hex digest for an uploaded File/ArrayBuffer (64 lowercase hex chars). */
export async function sha256HexFromFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
