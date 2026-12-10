/**
 * Direct IFC4 -> Project Material Takeoff Bridge (P0 #1).
 *
 * Syncs verified IFC element assembly quantities directly into the project's
 * ProjectMaterials register (shown in Takeoff -> Quantities & components) with full
 * SHA-256 source file provenance, excluding site excavation pads and non-building
 * entourage (0 furniture / 0 vehicles / 0 people).
 */
import type { ParsedIfcModel, IfcTypeQuantityRow } from "./ifcImport.ts";
import type { ArchitectProject } from "../architect/model.ts";
import {
  attachMaterialSource,
  newProjectMaterial,
  putProjectMaterial,
  projectMaterialsSchema,
  type MaterialSource,
  type ProjectMaterials,
} from "../construction/projectMaterials.ts";
import {
  checkIfcTakeoffSanity,
  runTakeoffSanityCheck,
  type TakeoffSanityReport,
} from "../takeoffSanityCheck.ts";

/** True for project material lines synced automatically from an IFC or Design/CAD building model. */
export function isBuildingModelMaterialKey(physicalKey: string): boolean {
  return physicalKey.startsWith("ifc:") || physicalKey.startsWith("design:");
}

export interface IfcSourceModelIdentity {
  fileName: string;
  sha12: string;
  /** Optional geometry fingerprint captured when the IFC was converted to Architect CAD (#210). */
  fp?: string;
}

const IFC_SOURCE_TAG_RE =
  /\[IFC source:\s*([^\]]+?)\s*·\s*SHA-256\s+([a-f0-9]{12})(?:\s*·\s*fp\s+([a-z0-9:_-]+))?\]/i;
const DESIGN_SOURCE_TAG_RE = /\[design-source:\s*([^\]]+)\]/i;

/** Compact geometry signature so #210 immediately detects when an IFC-imported design was edited or replaced. */
export function architectGeometryFingerprint(project: ArchitectProject): string {
  const wallLenSum = Math.round(
    project.walls.reduce((sum, w) => sum + Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), 0),
  );
  return `l${project.levels.length}-w${project.walls.length}-len${wallLenSum}-o${project.openings.length}-s${project.slabs.length}-r${project.roofs.length}-c${project.columns?.length ?? 0}`;
}

/** Shared provenance marker written onto an ArchitectProject produced by "Open in Architect CAD". */
export function formatIfcSourceModelTag(source: { sha256: string; fileName: string; fp?: string }): string {
  const cleanName = source.fileName.replace(/[\[\]\r\n]/g, " ").trim() || "model.ifc";
  const sha12 = source.sha256.toLowerCase().slice(0, 12);
  return source.fp
    ? `[IFC source: ${cleanName} · SHA-256 ${sha12} · fp ${source.fp}]`
    : `[IFC source: ${cleanName} · SHA-256 ${sha12}]`;
}

export function parseIfcSourceModelTag(notes: string | undefined | null): IfcSourceModelIdentity | null {
  if (!notes) return null;
  const match = notes.match(IFC_SOURCE_TAG_RE);
  if (!match) return null;
  return {
    fileName: match[1]!.trim(),
    sha12: match[2]!.toLowerCase(),
    ...(match[3] ? { fp: match[3].toLowerCase() } : {}),
  };
}

export function stripIfcSourceModelTag(notes: string | undefined | null): string {
  return (notes ?? "").replace(IFC_SOURCE_TAG_RE, "").replace(/\s{2,}/g, " ").trim();
}

export function hasDesignSourceOverrideTag(notes: string | undefined | null): boolean {
  return DESIGN_SOURCE_TAG_RE.test(notes ?? "");
}

export function withDesignSourceTag(notes: string | undefined | null, sourceTag: string): string {
  const clean = stripIfcSourceModelTag(notes).replace(DESIGN_SOURCE_TAG_RE, "").trim();
  const safeTag = sourceTag.replace(/[\[\]\r\n]/g, " ").trim() || "replaced";
  const marker = `[design-source: ${safeTag}]`;
  return (clean ? `${clean} ${marker}` : marker).slice(0, 5000);
}

export function tagArchitectProjectWithIfcSource(
  project: ArchitectProject,
  source: { sha256: string; fileName: string },
): ArchitectProject {
  const fp = architectGeometryFingerprint(project);
  const tag = formatIfcSourceModelTag({ ...source, fp });
  const baseNotes = stripIfcSourceModelTag(project.notes).replace(DESIGN_SOURCE_TAG_RE, "").trim();
  const combined = baseNotes ? `${baseNotes} ${tag}` : tag;
  return {
    ...project,
    notes: combined.slice(0, 5000),
  };
}

/**
 * Replaces or retires all building-model synced lines (`ifc:*` and `design:*`) that are not in `keepKeys`.
 * Manual 2D takeoff (`takeoff-item:*`) and hand-entered schedule rows are preserved untouched.
 * Lines referenced by linked sheet discoveries or AI decisions are zeroed instead of deleted so
 * `projectMaterialsSchema` referential integrity always holds.
 */
export function retireBuildingModelMaterials(
  register: ProjectMaterials,
  keepKeys: ReadonlySet<string> = new Set(),
): { next: ProjectMaterials; retired: number } {
  const referencedIds = new Set<string>();
  for (const d of register.discoveries) {
    if (d.status === "linked" && d.materialId) referencedIds.add(d.materialId);
  }
  for (const run of register.aiRuns) {
    for (const dec of run.decisions) {
      if (dec.materialId) referencedIds.add(dec.materialId);
    }
  }

  let retired = 0;
  const keptMaterials = [];
  for (const item of register.materials) {
    const isSupersededModelLine =
      isBuildingModelMaterialKey(item.physicalKey) && !keepKeys.has(item.physicalKey);
    if (!isSupersededModelLine) {
      keptMaterials.push(item);
      continue;
    }
    if (referencedIds.has(item.stock.id)) {
      if (item.stock.quantity !== 0) {
        keptMaterials.push({
          ...item,
          stock: { ...item.stock, quantity: 0 },
          calculation: "Retired after building-model re-import or stale-line cleanup.",
          review: "pending" as const,
          reviewNote: "",
        });
        retired += 1;
      } else {
        keptMaterials.push(item);
      }
    } else {
      retired += 1;
    }
  }

  if (retired === 0) return { next: register, retired: 0 };
  return {
    next: projectMaterialsSchema.parse({
      ...register,
      revision: register.revision + 1,
      materials: keptMaterials,
    }),
    retired,
  };
}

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
  registerSanity: TakeoffSanityReport;
}

export function buildIfcProjectMaterials(
  parsed: ParsedIfcModel,
  register: ProjectMaterials,
  source: MaterialSource,
  options: { overrideReason?: string | null } = {},
): IfcMaterialSyncResult {
  const sanity = checkIfcTakeoffSanity(parsed, { overrideReason: options.overrideReason });
  if (!sanity.ok) {
    throw new Error(sanity.summary);
  }

  const prefix = `ifc:${source.sha256.slice(0, 12)}:`;

  // Exclude Revit site excavation pad markers from priced structural quantities
  const activeRows = parsed.typeQuantities.filter((t) => t.ifcClass !== "IfcSlab (Site Pad)");
  const skippedSitePads = parsed.typeQuantities.length - activeRows.length;
  const activeKeys = new Set<string>(
    activeRows.map((row) => `${prefix}${slugKey(row.ifcClass)}:${slugKey(row.typeName)}`),
  );

  // #196: Replace/retire ALL prior building-model synced lines (older IFC imports AND stale Design/CAD lines)
  // so re-importing never appends duplicates or accumulates stale volume.
  const cleaned = retireBuildingModelMaterials(register, activeKeys);
  const retired = cleaned.retired;
  let next = attachMaterialSource(cleaned.next, source);

  let added = 0;
  let updated = 0;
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

  const parsedNext = projectMaterialsSchema.parse(next);
  // #176 / #196: Run sanity check across the ENTIRE resulting project material register, not just the new batch.
  const registerSanity = runTakeoffSanityCheck(parsedNext, { overrideReason: options.overrideReason });
  if (!registerSanity.ok) {
    throw new Error(registerSanity.summary);
  }

  return {
    next: parsedNext,
    added,
    updated,
    retired,
    skippedSitePads,
    registerSanity,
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
