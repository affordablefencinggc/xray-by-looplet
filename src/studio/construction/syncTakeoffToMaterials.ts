import type { FencingJob } from "../domain.ts";
import { computeTakeoffTotals, listTakeoffMeasurements } from "../takeoffItems.ts";
import {
  attachMaterialSource,
  putProjectMaterial,
  type MaterialSource,
  type ProjectMaterial,
  type ProjectMaterials,
} from "./projectMaterials.ts";

function toMaterialUnit(unit: "m" | "m²" | "ea"): "m" | "m2" | "each" {
  if (unit === "m²") return "m2";
  if (unit === "m") return "m";
  return "each";
}

function stockCodeFor(itemId: string, existingCodes: ReadonlySet<string>): string {
  const clean = itemId.replace(/[^a-zA-Z0-9]/g, "").slice(-8).toUpperCase() || "ITEM";
  let candidate = `TKF-${clean}`;
  let suffix = 2;
  while (existingCodes.has(candidate.toLowerCase())) {
    candidate = `TKF-${clean}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export type TakeoffMaterialSyncResult = {
  next: ProjectMaterials;
  syncedCount: number;
  changed: boolean;
};

/**
 * Synchronises counted Takeoff items (from Takeoff > Measure) into the project's
 * Material Register (`ProjectMaterials`), keyed deterministically by
 * `physicalKey = "takeoff-item:<item.id>"`.
 *
 * - Never touches or overwrites manually entered, prepared, or AI-reviewed lines.
 * - Never fabricates quantities: only items with counted, source-bound measurements
 *   on a verified non-sample drawing are synced, and exact measured quantities + sheet
 *   provenance are carried through.
 * - Idempotent: returns `changed: false` when every synced line already matches.
 */
export function syncTakeoffItemsToProjectMaterials(
  materials: ProjectMaterials,
  job: FencingJob,
  options: { sourceReady: boolean; defaultDiscipline?: MaterialSource["discipline"] },
): TakeoffMaterialSyncResult {
  const activeDoc = job.documents.find((entry) => entry.id === job.activeDocumentId) ?? null;
  if (!activeDoc || activeDoc.source === "sample" || !activeDoc.sha256 || !/^[a-f0-9]{64}$/.test(activeDoc.sha256)) {
    return { next: materials, syncedCount: 0, changed: false };
  }
  const pageCount = Math.max(1, activeDoc.pageCount ?? 1);
  let working = materials;
  let changed = false;

  if (!working.sources.some((entry) => entry.sha256 === activeDoc.sha256)) {
    working = attachMaterialSource(working, {
      sha256: activeDoc.sha256,
      name: activeDoc.name,
      pageCount,
      discipline: options.defaultDiscipline ?? "Architectural",
    });
    changed = true;
  }

  const measurements = listTakeoffMeasurements(job, { sourceReady: options.sourceReady });
  const summary = computeTakeoffTotals(job, measurements);
  const existingCodes = new Set(working.materials.map((entry) => entry.stock.stockCode.toLowerCase()));

  let syncedCount = 0;
  for (const row of summary.items) {
    if (row.countedMeasurements <= 0 || !Number.isFinite(row.quantity) || row.quantity <= 0) continue;
    const unit = toMaterialUnit(row.unit);
    const quantity = unit === "each" ? Math.round(row.quantity) : Number(row.quantity.toFixed(4));
    const physicalKey = `takeoff-item:${row.item.id}`;
    const sheetNumbers = [...new Set(row.bySheet.map((entry) => Math.min(pageCount, Math.max(1, entry.sheet + 1))))].sort(
      (a, b) => a - b,
    );
    const resolvedSheets = sheetNumbers.length > 0 ? sheetNumbers : [1];
    const sheetSummary = resolvedSheets.map((n) => `Sheet ${n}`).join(", ");
    const wasteNote = row.item.wastePercent > 0 ? ` (+${row.item.wastePercent}% waste -> ${row.orderQuantity.toFixed(2)} ${row.unit} order qty)` : "";
    const calculation = `Measured in Takeoff > Measure on ${sheetSummary} (${row.countedMeasurements} measurement${row.countedMeasurements === 1 ? "" : "s"}, ${activeDoc.name})${wasteNote}.`;
    const reference = `${activeDoc.name} · ${sheetSummary} · Takeoff item`;

    const existing = working.materials.find(
      (entry) => entry.physicalKey.trim().toLowerCase() === physicalKey.toLowerCase(),
    );
    if (
      existing &&
      existing.stock.description === row.item.name &&
      existing.stock.quantity === quantity &&
      existing.stock.unit === unit &&
      existing.calculation === calculation &&
      existing.stock.reference === reference
    ) {
      syncedCount += 1;
      continue;
    }

    const stockCode = existing?.stock.stockCode ?? stockCodeFor(row.item.id, existingCodes);
    existingCodes.add(stockCode.toLowerCase());

    const draft: ProjectMaterial = existing
      ? {
          ...existing,
          stock: {
            ...existing.stock,
            description: row.item.name,
            quantity,
            unit,
            reference,
          },
          quantityBasis: "measured",
          calculation,
          floor: sheetSummary,
          evidence: resolvedSheets.map((page) => ({
            sha256: activeDoc.sha256!,
            page,
            reference: `${activeDoc.name} · Sheet ${page} · ${row.item.name}`,
            x: null,
            y: null,
          })),
        }
      : {
          stock: {
            id: `takeoff-${row.item.id}`.slice(0, 100),
            stockCode,
            description: row.item.name,
            quantity,
            unit,
            unitsPerPackage: row.item.packSize ?? null,
            lengthM: null,
            widthM: null,
            heightM: null,
            specifiedWeightKg: null,
            weightBasis: "unit",
            reference,
            revision: 1,
          },
          physicalKey,
          discipline: options.defaultDiscipline ?? "Architectural",
          category: row.item.trade?.trim() || (row.item.kind === "area" ? "Floor / Area" : row.item.kind === "length" ? "Linear Run" : "Counted Items"),
          building: "Main",
          floor: sheetSummary,
          location: "Measured from plan",
          specification: row.item.workPackage ? `Work package: ${row.item.workPackage}` : "Measured in Takeoff > Measure",
          quantityBasis: "measured",
          calculation,
          dimensionsM: { length: null, width: null, height: null, depth: null },
          dimensionReference: "",
          unresolved: "",
          materialVolumePerUnitM3: null,
          volumeReference: "",
          evidence: resolvedSheets.map((page) => ({
            sha256: activeDoc.sha256!,
            page,
            reference: `${activeDoc.name} · Sheet ${page} · ${row.item.name}`,
            x: null,
            y: null,
          })),
          review: "pending",
          reviewNote: "",
        };

    working = putProjectMaterial(working, draft);
    syncedCount += 1;
    changed = true;
  }

  return { next: working, syncedCount, changed };
}
