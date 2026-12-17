import type { ArchitectProject } from "./architect/model.ts";
import { derivedBuildingQuantities, totalGutterLengthM } from "./architect/derivedQuantities.ts";
import { checkServicePoints, servicePointTakeoff } from "./architect/servicePoints.ts";
import { checkStructuralElements, structuralTakeoff } from "./architect/structuralElements.ts";
import { isPierFootingSlab } from "./architect/ifc.ts";

export type ScopeJobType = "none" | "house" | "fitout" | "fence";

export type ScopeLineStatus = "measured" | "priced" | "na" | "unresolved";

export type ScopeTradeDefinition = {
  key: string;
  label: string;
  group: string;
  keywords: readonly string[];
  jobTypes: readonly Exclude<ScopeJobType, "none">[];
};

/**
 * S1: Complete trade-by-trade scope checklist matching Fabel's builder quote sweep.
 * Every applicable line must be measured, priced, or explicitly marked "N/A / by others"
 * before a project with an active scope checklist can issue a quote PDF.
 */
export const SCOPE_TRADES: readonly ScopeTradeDefinition[] = [
  { key: "site_prelims", label: "Site establishment & preliminaries", group: "Preliminaries", keywords: ["prelim", "site", "scaffold", "skip", "toilet", "temp fence", "supervision", "insurance"], jobTypes: ["house", "fitout", "fence"] },
  { key: "earthworks", label: "Earthworks / cut & fill / excavation", group: "Site & Structure", keywords: ["earthwork", "excavat", "cut", "fill", "site scrape", "strip", "trench", "spoil"], jobTypes: ["house", "fence"] },
  { key: "slab", label: "Floor slab / structural floor", group: "Site & Structure", keywords: ["slab", "concrete floor", "waffle pod", "timber floor", "subfloor", "flooring structure"], jobTypes: ["house", "fitout"] },
  { key: "footings_piers", label: "Footings, piers & edge beams", group: "Site & Structure", keywords: ["footing", "pier", "stump", "pad", "edge beam", "post hole", "concrete bag"], jobTypes: ["house", "fence"] },
  { key: "wall_frames_cladding", label: "Wall framing, partitions & cladding", group: "Structure & Envelope", keywords: ["wall", "frame", "stud", "brick", "cladding", "scyon", "weatherboard", "partition", "block"], jobTypes: ["house", "fitout"] },
  { key: "roof_trusses", label: "Roof trusses, rafters & bracing", group: "Structure & Envelope", keywords: ["truss", "rafter", "bracing", "tie-down", "batten", "roof frame"], jobTypes: ["house"] },
  { key: "roof_cover", label: "Roof cover & eaves soffit lining", group: "Structure & Envelope", keywords: ["roof", "colorbond roof", "sheet roof", "tile", "eaves", "soffit"], jobTypes: ["house"] },
  { key: "gutters_fascia", label: "Gutters & fascia", group: "Structure & Envelope", keywords: ["gutter", "fascia", "barge"], jobTypes: ["house"] },
  { key: "downpipes", label: "Downpipes", group: "Services & Plumbing", keywords: ["downpipe", "dp"], jobTypes: ["house"] },
  { key: "flashings_sarking", label: "Flashings, sarking & weatherproofing", group: "Structure & Envelope", keywords: ["flashing", "sarking", "sisalation", "wrap", "capping", "ridge"], jobTypes: ["house"] },
  { key: "windows_doors", label: "Windows, doors & hardware", group: "Envelope & Joinery", keywords: ["window", "door", "glazing", "curtain wall", "hardware", "lock", "sliding"], jobTypes: ["house", "fitout"] },
  { key: "skylights_stairs_balustrades", label: "Skylights, stairs & balustrades", group: "Structure & Envelope", keywords: ["skylight", "stair", "balustrade", "handrail", "railing"], jobTypes: ["house", "fitout"] },
  { key: "sewer_stormwater", label: "Sewer, stormwater, pits & rainwater tank", group: "Services & Plumbing", keywords: ["sewer", "stormwater", "drainage", "pit", "ag line", "rainwater tank", "plumbing rough"], jobTypes: ["house", "fitout"] },
  { key: "garden_taps", label: "External garden taps", group: "Services & Plumbing", keywords: ["garden tap", "hose cock", "bib tap", "external tap"], jobTypes: ["house"] },
  { key: "hot_water", label: "Hot water unit", group: "Services & Plumbing", keywords: ["hot water", "hwu", "heat pump", "rheem", "rinnai"], jobTypes: ["house", "fitout"] },
  { key: "gas", label: "Gas line, meter & regulator (or confirm all-electric)", group: "Services & Plumbing", keywords: ["gas", "lpg", "natural gas", "all-electric"], jobTypes: ["house"] },
  { key: "meter_box", label: "Electrical meter box & main switchboard", group: "Services & Electrical", keywords: ["meter box", "switchboard", "mains", "consumer mains", "sub-board"], jobTypes: ["house", "fitout"] },
  { key: "electrical_fitoff", label: "GPOs, lighting & smoke alarms", group: "Services & Electrical", keywords: ["gpo", "power point", "light", "downlight", "smoke alarm", "electrical"], jobTypes: ["house", "fitout"] },
  { key: "nbn", label: "NBN lead-in conduit & NTD", group: "Services & Electrical", keywords: ["nbn", "comms", "data", "conduit", "ntd", "pcd"], jobTypes: ["house", "fitout"] },
  { key: "solar", label: "Solar PV panels & inverter", group: "Services & Electrical", keywords: ["solar", "pv", "inverter", "battery"], jobTypes: ["house"] },
  { key: "ac_ventilation", label: "Air conditioning & exhaust fans", group: "Services & Mechanical", keywords: ["air con", "ac ", "hvac", "split system", "ducted", "exhaust fan", "condenser"], jobTypes: ["house", "fitout"] },
  { key: "ceilings_insulation", label: "Ceiling linings & insulation batts", group: "Internal Finishes", keywords: ["ceiling", "plasterboard", "gyprock", "batt", "insulation", "cornice"], jobTypes: ["house", "fitout"] },
  { key: "wet_areas", label: "Wet-area waterproofing & tiling", group: "Internal Finishes", keywords: ["waterproof", "tiling", "tile", "bathroom", "ensuite", "laundry", "shower screen"], jobTypes: ["house", "fitout"] },
  { key: "joinery", label: "Joinery (kitchen, vanities, robes & benches)", group: "Internal Finishes", keywords: ["joinery", "kitchen", "cabinet", "vanity", "robe", "wardrobe", "benchtop", "cupboard"], jobTypes: ["house", "fitout"] },
  { key: "skirting_flooring", label: "Skirting, architraves & floor coverings", group: "Internal Finishes", keywords: ["skirting", "architrave", "carpet", "hybrid", "vinyl", "floor covering", "timber flooring"], jobTypes: ["house", "fitout"] },
  { key: "painting", label: "Painting & coatings", group: "Internal Finishes", keywords: ["paint", "coat", "primer", "stain", "seal"], jobTypes: ["house", "fitout"] },
  { key: "driveway_decks", label: "Driveway, paths & decks", group: "External Works", keywords: ["driveway", "path", "paving", "deck", "porch", "alfresco", "patio"], jobTypes: ["house"] },
  { key: "fencing", label: "Boundary & entry fencing / gates", group: "External Works", keywords: ["fence", "fencing", "colorbond", "paling", "post & rail", "post and rail", "gate", "mesh", "pool fence"], jobTypes: ["house", "fence"] },
  { key: "landscaping_ancillary", label: "Retaining walls, landscaping, letterbox & clothesline", group: "External Works", keywords: ["retaining", "landscap", "turf", "letterbox", "clothesline", "garden"], jobTypes: ["house", "fence"] },
  { key: "approvals_fees", label: "Energy rating, building approvals & statutory fees (third-party)", group: "Approvals & Fees", keywords: ["energy", "nathers", "basix", "certif", "council", "permit", "approval", "fee", "qbcc", "home warranty"], jobTypes: ["house", "fitout", "fence"] },
];

export type ScopeOverride = {
  status: "na";
  note?: string;
  updatedAt: string;
};

export type PersistedScopeState = {
  jobType: ScopeJobType;
  overrides: Record<string, ScopeOverride>;
};

const SCOPE_STORAGE_PREFIX = "xray:scope-checklist:v1:";

export function scopeChecklistStorageKey(projectId: string): string {
  return `${SCOPE_STORAGE_PREFIX}${projectId}`;
}

export function storedScopeChecklistForBackup(projectId: string, storage?: Storage): string | null {
  const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
  if (!store || !projectId) return null;
  const raw = store.getItem(scopeChecklistStorageKey(projectId));
  if (raw === null) return null;
  validateBackedUpScopeChecklist(raw);
  return raw;
}

export function validateBackedUpScopeChecklist(raw: string | null | undefined): void {
  if (raw === null || raw === undefined) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Error("Scope checklist record is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw Error("Scope checklist record must be a JSON object.");
  }
  const rec = parsed as Record<string, unknown>;
  if (rec.jobType !== "none" && rec.jobType !== "house" && rec.jobType !== "fitout" && rec.jobType !== "fence") {
    throw Error("Scope checklist record has an invalid jobType.");
  }
  if (!rec.overrides || typeof rec.overrides !== "object" || Array.isArray(rec.overrides)) {
    throw Error("Scope checklist record must include an overrides map.");
  }
  for (const [key, val] of Object.entries(rec.overrides as Record<string, unknown>)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      throw Error("Scope checklist record contains a forbidden override key.");
    }
    if (!val || typeof val !== "object" || Array.isArray(val) || (val as Record<string, unknown>).status !== "na") {
      throw Error(`Scope checklist override "${key}" is invalid.`);
    }
    const ov = val as Record<string, unknown>;
    if (ov.note !== undefined && typeof ov.note !== "string") {
      throw Error(`Scope checklist override "${key}" has a non-string note.`);
    }
    if (ov.updatedAt !== undefined && typeof ov.updatedAt !== "string") {
      throw Error(`Scope checklist override "${key}" has a non-string timestamp.`);
    }
  }
}

export function loadScopeChecklistState(projectId: string, storage?: Storage): PersistedScopeState {
  const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
  if (!store || !projectId) {
    return { jobType: "none", overrides: {} };
  }
  try {
    const raw = store.getItem(`${SCOPE_STORAGE_PREFIX}${projectId}`);
    if (!raw) return { jobType: "none", overrides: {} };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { jobType: "none", overrides: {} };
    }
    const rec = parsed as Partial<PersistedScopeState>;
    const jobType = rec.jobType === "house" || rec.jobType === "fitout" || rec.jobType === "fence" || rec.jobType === "none"
      ? rec.jobType
      : "none";
    const overrides: Record<string, ScopeOverride> = {};
    if (rec.overrides && typeof rec.overrides === "object" && !Array.isArray(rec.overrides)) {
      for (const [k, v] of Object.entries(rec.overrides)) {
        if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
        if (v && typeof v === "object" && (v as ScopeOverride).status === "na") {
          overrides[k] = {
            status: "na",
            note: typeof (v as ScopeOverride).note === "string" ? (v as ScopeOverride).note : undefined,
            updatedAt: typeof (v as ScopeOverride).updatedAt === "string" ? (v as ScopeOverride).updatedAt : "",
          };
        }
      }
    }
    return { jobType, overrides };
  } catch {
    return { jobType: "none", overrides: {} };
  }
}

export function saveScopeChecklistState(projectId: string, state: PersistedScopeState, storage?: Storage): void {
  const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
  if (!store || !projectId) return;
  try {
    store.setItem(`${SCOPE_STORAGE_PREFIX}${projectId}`, JSON.stringify(state));
  } catch { /* non-fatal */ }
}

export type ScopeEvidenceInput = {
  projectId: string;
  design?: ArchitectProject | null;
  pricedDescriptions: readonly string[];
  prelimDescriptions: readonly string[];
  takeoffLabels: readonly string[];
  ifcCategories?: readonly string[];
  ifcElementCount?: number;
  ifcGutterLengthM?: number;
  /** Per-IFC-class totals (IfcSlab, IfcFooting, IfcColumn ...) so rows and prompts use the import's own evidence (#244). */
  ifcClasses?: readonly { ifcClass: string; category?: string; count: number; areaM2?: number; lengthM?: number; volumeM3?: number }[];
  savedState?: PersistedScopeState;
};

export type ScopeChecklistRow = {
  key: string;
  label: string;
  group: string;
  status: ScopeLineStatus;
  detail: string;
  naNote?: string;
};

export type ScopeAutoPrompt = {
  id: string;
  severity: "warning" | "error";
  tradeKey: string;
  message: string;
};

export type ScopeChecklistReport = {
  jobType: ScopeJobType;
  active: boolean;
  rows: ScopeChecklistRow[];
  prompts: ScopeAutoPrompt[];
  measuredCount: number;
  pricedCount: number;
  naCount: number;
  unresolvedCount: number;
  quoteBlockedReason: string | null;
};

/** Infer a default scope job type when the project already has a real building design or IFC model. */
export function inferScopeJobType(input: ScopeEvidenceInput): ScopeJobType {
  if (input.savedState && input.savedState.jobType !== "none") return input.savedState.jobType;
  const d = input.design;
  if (d) {
    const nameLower = `${d.name} ${d.notes}`.toLowerCase();
    const hasRoof = d.roofs.length > 0;
    const hasHouseWalls = d.walls.some((w) => w.layers.reduce((s, l) => s + l.thickness, 0) >= 60);
    const hasThinFenceOnly = d.walls.length > 0 && !hasHouseWalls && !hasRoof && d.slabs.length === 0;
    if (hasThinFenceOnly || /\bfence\b|\bgate\b/.test(nameLower) && !hasRoof) return "fence";
    if (/\boffice\b|\bwarehouse\b|\bretail\b|\btenancy\b|\bfit-?out\b|\bclinic\b/.test(nameLower)) return "fitout";
    if (hasHouseWalls || hasRoof || d.slabs.length > 0 || (d.servicePoints?.length ?? 0) > 0) return "house";
  }
  if ((input.ifcElementCount ?? 0) > 0 || (input.ifcCategories?.length ?? 0) > 0) {
    return "house";
  }
  return "none";
}

function matchesKeywords(haystack: readonly string[], keywords: readonly string[]): string | null {
  for (const item of haystack) {
    const low = item.toLowerCase();
    for (const kw of keywords) {
      if (low.includes(kw)) return item;
    }
  }
  return null;
}

/**
 * Evaluate the complete per-trade scope checklist for the project and produce
 * auto-prompts + the quote PDF readiness gate.
 */
export function evaluateScopeChecklist(input: ScopeEvidenceInput): ScopeChecklistReport {
  const saved = input.savedState ?? loadScopeChecklistState(input.projectId);
  const jobType = saved.jobType !== "none" ? saved.jobType : inferScopeJobType(input);
  if (jobType === "none") {
    return {
      jobType: "none",
      active: false,
      rows: [],
      prompts: [],
      measuredCount: 0,
      pricedCount: 0,
      naCount: 0,
      unresolvedCount: 0,
      quoteBlockedReason: null,
    };
  }

  const d = input.design ?? null;
  const derived = d ? derivedBuildingQuantities(d) : [];
  const services = d ? servicePointTakeoff(d) : [];
  const structLines = d ? structuralTakeoff(d) : [];
  const gutterM = (d ? totalGutterLengthM(d) : 0) || (input.ifcGutterLengthM ?? 0);
  const serviceClashes = d ? checkServicePoints(d) : [];
  const structFindingsAll = d ? checkStructuralElements(d) : [];
  const ifcLower = (input.ifcCategories ?? []).map((c) => c.toLowerCase());
  const ifcActive = (input.ifcElementCount ?? 0) > 0 || ifcLower.length > 0;
  const ifcClasses = input.ifcClasses ?? [];
  const ifcSlab = ifcClasses.find((c) => /slab/i.test(c.ifcClass) && !/footing/i.test(c.ifcClass));
  const ifcFooting = ifcClasses.find((c) => /footing/i.test(c.ifcClass));
  const ifcColumn = ifcClasses.find((c) => /column/i.test(c.ifcClass));
  const ifcDoor = ifcClasses.find((c) => /^IfcDoor$/i.test(c.ifcClass));
  const ifcWindow = ifcClasses.find((c) => /^IfcWindow$/i.test(c.ifcClass));
  const allPriced = [...input.pricedDescriptions, ...input.prelimDescriptions];
  const takeoff = input.takeoffLabels;

  const trades = SCOPE_TRADES.filter((t) => t.jobTypes.includes(jobType));
  const rows: ScopeChecklistRow[] = [];

  for (const trade of trades) {
    const override = saved.overrides[trade.key];
    const pricedHit = matchesKeywords(allPriced, trade.keywords);
    const takeoffHit = matchesKeywords(takeoff, trade.keywords);
    let measuredDetail: string | null = null;

    // 1. Check direct design geometry & services & derived finishes
    // #244: on an IFC job the import's own class totals are the evidence (and the label says so).
    if (ifcActive && trade.key === "slab" && ifcSlab && ifcSlab.count > 0) {
      measuredDetail = `${ifcSlab.count} floor slab(s)${ifcSlab.areaM2 ? `, ${ifcSlab.areaM2.toFixed(2)} m²` : ""} from IFC (${ifcSlab.ifcClass})`;
    } else if (ifcActive && trade.key === "footings_piers" && ((ifcFooting?.count ?? 0) > 0 || (ifcColumn?.count ?? 0) > 0)) {
      const parts = [
        (ifcFooting?.count ?? 0) > 0 ? `${ifcFooting!.count} footing(s)/pier(s) (${ifcFooting!.ifcClass})` : null,
        (ifcColumn?.count ?? 0) > 0 ? `${ifcColumn!.count} column(s) (${ifcColumn!.ifcClass})` : null,
      ].filter(Boolean);
      measuredDetail = `${parts.join(" + ")} from IFC`;
    } else if (ifcActive && trade.key === "windows_doors" && ((ifcDoor?.count ?? 0) > 0 || (ifcWindow?.count ?? 0) > 0)) {
      // #260: the import's own totals, so a roof window the transfer files as a skylight is still counted as the window it is.
      const parts = [
        (ifcDoor?.count ?? 0) > 0 ? `${ifcDoor!.count} door(s) (${ifcDoor!.ifcClass})` : null,
        (ifcWindow?.count ?? 0) > 0 ? `${ifcWindow!.count} window(s) (${ifcWindow!.ifcClass})` : null,
      ].filter(Boolean);
      measuredDetail = `${parts.join(" + ")} from IFC`;
    }
    if (d && !measuredDetail) {
      const floorSlabs = d.slabs.filter((s) => !/deck|driveway|path/i.test(`${s.name} ${s.material}`) && !isPierFootingSlab(s));
      if (trade.key === "slab" && floorSlabs.length > 0) {
        measuredDetail = `${floorSlabs.length} floor slab(s) in Design`;
      } else if (trade.key === "footings_piers" && ((d.footings?.length ?? 0) > 0 || (d.columns?.length ?? 0) > 0)) {
        const ftVol = structLines.filter((l) => l.category === "footing").reduce((s, l) => s + l.volumeM3, 0);
        measuredDetail = (d.footings?.length ?? 0) > 0
          ? `${d.footings!.length} footing(s)/pier(s) (${ftVol.toFixed(2)} m³) in Design`
          : `${d.columns!.length} column(s)/pier(s) in Design`;
      } else if (trade.key === "roof_trusses" && (d.trusses?.length ?? 0) > 0) {
        const trLine = structLines.find((l) => l.category === "truss");
        measuredDetail = `${d.trusses!.length} roof truss(es)${trLine ? ` (${trLine.lengthM.toFixed(1)} m timber + bracing)` : ""} in Design`;
      } else if (trade.key === "wall_frames_cladding" && d.walls.some((w) => w.layers.reduce((s, l) => s + l.thickness, 0) >= 60)) {
        measuredDetail = `${d.walls.length} wall(s) in Design`;
      } else if (trade.key === "roof_cover" && d.roofs.length > 0) {
        const eaves = derived.find((r) => r.id === "eaves_lining");
        measuredDetail = `${d.roofs.length} roof(s)${eaves ? ` + ${eaves.quantity} m² eaves lining` : ""}`;
      } else if (trade.key === "gutters_fascia" && gutterM > 0) {
        measuredDetail = `${gutterM.toFixed(2)} m gutter + fascia in Design`;
      } else if (trade.key === "windows_doors" && d.openings.filter((o) => o.kind !== "void").length > 0) {
        const doors = d.openings.filter((o) => o.kind === "door").length;
        const wins = d.openings.filter((o) => o.kind === "window").length;
        measuredDetail = `${doors} door(s), ${wins} window(s) in Design`;
      } else if (trade.key === "skylights_stairs_balustrades" && ((d.skylights?.length ?? 0) + (d.stairs?.length ?? 0) + (d.balustrades?.length ?? 0) > 0)) {
        measuredDetail = `${d.skylights?.length ?? 0} skylight(s), ${d.stairs?.length ?? 0} stair(s), ${d.balustrades?.length ?? 0} balustrade(s)`;
      } else if (trade.key === "driveway_decks" && d.slabs.some((s) => /deck|driveway|path|patio|porch/i.test(`${s.name} ${s.material}`))) {
        measuredDetail = "Deck / driveway slab in Design";
      } else if (trade.key === "fencing" && d.walls.some((w) => w.layers.reduce((s, l) => s + l.thickness, 0) < 60 || /fence/i.test(w.name))) {
        measuredDetail = "Fence run in Design";
      }

      // Check S2 service-point lines
      if (!measuredDetail) {
        const spLines = services.filter((s) => {
          if (trade.key === "downpipes") return s.type === "downpipe";
          if (trade.key === "sewer_stormwater") return s.type === "stormwater-outlet" || s.type === "rainwater-tank";
          if (trade.key === "garden_taps") return s.type === "garden-tap";
          if (trade.key === "meter_box") return s.type === "meter-box" || s.type === "switchboard";
          if (trade.key === "nbn") return s.type === "nbn";
          if (trade.key === "gas") return s.type === "gas-meter";
          if (trade.key === "hot_water") return s.type === "hot-water-unit";
          if (trade.key === "ac_ventilation") return s.type === "ac-condenser";
          if (trade.key === "solar") return s.type === "solar-inverter";
          return false;
        });
        if (spLines.length > 0) {
          const totalCount = spLines.reduce((s, l) => s + l.count, 0);
          const totalDpM = spLines.reduce((s, l) => s + l.downpipeTotalM, 0);
          measuredDetail = trade.key === "downpipes"
            ? `${totalCount} downpipe(s) · ${totalDpM.toFixed(2)} m in Design`
            : `${totalCount} service point(s) in Design`;
        }
      }

      // Check S3 derived quantities
      if (!measuredDetail) {
        const dHit = derived.find((r) => r.tradeKey === trade.key);
        if (dHit) {
          measuredDetail = `${dHit.quantity} ${dHit.unit} derived (${dHit.label})`;
        }
      }
    }

    // 2. Check IFC categories if present
    if (!measuredDetail && ifcLower.length > 0) {
      if (trade.key === "wall_frames_cladding" && ifcLower.some((c) => c.includes("wall"))) measuredDetail = "Measured from IFC walls";
      else if (trade.key === "slab" && ifcLower.some((c) => c.includes("slab") || c.includes("floor"))) measuredDetail = "Measured from IFC slabs";
      else if (trade.key === "footings_piers" && ifcLower.some((c) => c.includes("footing") || c.includes("column"))) measuredDetail = "Measured from IFC footings/columns";
      else if (trade.key === "roof_cover" && ifcLower.some((c) => c.includes("roof"))) measuredDetail = "Measured from IFC roof";
      else if (trade.key === "gutters_fascia" && ifcLower.some((c) => c.includes("gutter") || c.includes("pipe"))) measuredDetail = "Measured from IFC gutter";
      else if (trade.key === "windows_doors" && ifcLower.some((c) => c.includes("door") || c.includes("window"))) measuredDetail = "Measured from IFC doors/windows";
      else if (trade.key === "skylights_stairs_balustrades" && ifcLower.some((c) => c.includes("railing") || c.includes("stair"))) measuredDetail = "Measured from IFC railing/stairs";
      else if (trade.key === "driveway_decks" && ifcLower.some((c) => c.includes("deck") || c.includes("driveway"))) measuredDetail = "Measured from IFC deck/driveway";
    }

    // 3. Check manual Takeoff / Prelims
    if (!measuredDetail && takeoffHit) {
      measuredDetail = `Measured in Takeoff ("${takeoffHit}")`;
    }
    if (!measuredDetail && trade.key === "site_prelims" && input.prelimDescriptions.length > 0) {
      measuredDetail = `${input.prelimDescriptions.length} preliminary item(s) recorded`;
    }

    let status: ScopeLineStatus = "unresolved";
    let detail = "Not yet measured, priced, or marked N/A";
    if (override?.status === "na") {
      status = "na";
      detail = override.note ? `N/A / by others — ${override.note}` : "Marked N/A / by others";
    } else if (pricedHit) {
      status = "priced";
      detail = `Priced ("${pricedHit}")${measuredDetail ? ` · ${measuredDetail}` : ""}`;
    } else if (measuredDetail) {
      status = "measured";
      detail = measuredDetail;
    }

    rows.push({
      key: trade.key,
      label: trade.label,
      group: trade.group,
      status,
      detail,
      ...(override?.note ? { naNote: override.note } : {}),
    });
  }

  // Automatic plain-English gap prompts (Fabel S1 spec!)
  const prompts: ScopeAutoPrompt[] = [];
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const dpRow = byKey.get("downpipes");
  if (gutterM > 0 && dpRow && dpRow.status === "unresolved") {
    prompts.push({
      id: "prompt-gutter-no-downpipes",
      severity: "warning",
      tradeKey: "downpipes",
      message: `${gutterM.toFixed(1)} m of gutter drawn, 0 downpipes placed or priced.`,
    });
  }
  const mbRow = byKey.get("meter_box");
  if (mbRow && mbRow.status === "unresolved") {
    prompts.push({
      id: "prompt-no-meter-box",
      severity: "warning",
      tradeKey: "meter_box",
      message: "No electrical meter box / main switchboard placed or priced.",
    });
  }
  const nbnRow = byKey.get("nbn");
  if (nbnRow && nbnRow.status === "unresolved") {
    prompts.push({
      id: "prompt-no-nbn",
      severity: "warning",
      tradeKey: "nbn",
      message: "No NBN lead-in / NTD placed or priced.",
    });
  }
  const gasRow = byKey.get("gas");
  if (gasRow && gasRow.status === "unresolved") {
    prompts.push({
      id: "prompt-no-gas",
      severity: "warning",
      tradeKey: "gas",
      message: "No gas meter or line placed or priced — confirm all-electric (mark N/A) or add gas scope.",
    });
  }
  for (const clash of serviceClashes) {
    prompts.push({
      id: clash.id,
      severity: clash.severity,
      tradeKey: clash.kind === "gutter-without-downpipe" ? "downpipes" : "meter_box",
      message: clash.message,
    });
  }
  for (const sf of structFindingsAll) {
    // #244: a prompt must use the same evidence as its row. A trade that is measured, priced or marked N/A is not "missing".
    const row = byKey.get(sf.kind === "building-without-footings" ? "footings_piers" : sf.kind === "roof-without-trusses" ? "roof_trusses" : "");
    if (row && row.status !== "unresolved") continue;
    if (sf.kind === "long-truss-span" || sf.kind === "column-clear-gap") {
      prompts.push({ id: sf.id, severity: "warning", tradeKey: "roof_trusses", message: sf.message });
      continue;
    }
    prompts.push({
      id: sf.id,
      severity: "warning",
      tradeKey: sf.kind === "building-without-footings" ? "footings_piers" : "roof_trusses",
      message: sf.message,
    });
  }

  const measuredCount = rows.filter((r) => r.status === "measured").length;
  const pricedCount = rows.filter((r) => r.status === "priced").length;
  const naCount = rows.filter((r) => r.status === "na").length;
  const unresolvedCount = rows.filter((r) => r.status === "unresolved").length;
  const quoteBlockedReason = unresolvedCount > 0
    ? `Scope checklist incomplete: ${unresolvedCount} of ${rows.length} trade line(s) still unresolved. Mark every trade measured, priced, or N/A / by others in Checks before issuing a quote PDF.`
    : null;

  return {
    jobType,
    active: true,
    rows,
    prompts,
    measuredCount,
    pricedCount,
    naCount,
    unresolvedCount,
    quoteBlockedReason,
  };
}
