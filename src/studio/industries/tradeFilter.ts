import type { Pane } from "../store.ts";
import { INDUSTRY_WORKSHEETS } from "./industryChoice.ts";
import type { IndustryDraftId } from "./draftStorage.ts";

export const SELECTED_TRADE_KEY = "xray:selected-trade:v1";
export const SELECTED_TRADE_EVENT = "xray:selected-trade-changed";

export const TRADE_IDS = [
  "all",
  "residential-builder",
  "quantity-surveying",
  "architect",
  "fencing",
  "structural",
  "civil",
  "mep",
  "roofing",
  "electrical",
  "plumbing",
  "hvac",
  "fire",
] as const;

export type TradeId = (typeof TRADE_IDS)[number];

export type StorageReadLike = Pick<Storage, "getItem">;
export type StorageWriteLike = Pick<Storage, "getItem" | "setItem">;

export interface TradeDefinition {
  id: TradeId;
  label: string;
  shortLabel: string;
  group: "General" | "Building & Design" | "Trade Contractors" | "Engineering";
  description: string;
  landingPane: Pane;
  workspaceModes: readonly Pane[];
  worksheetIds: readonly IndustryDraftId[];
  keywords: string;
}

const ALL_WORKSPACE_MODES: readonly Pane[] = [
  "overview",
  "sheets",
  "measure",
  "components",
  "sketch",
  "model",
  "render",
  "cost",
  "review",
  "proof",
];

export const TRADE_DEFINITIONS: readonly TradeDefinition[] = [
  {
    id: "all",
    label: "All trades & disciplines",
    shortLabel: "All trades",
    group: "General",
    description: "Show every X-Ray workflow, tour stage, video, and worksheet.",
    landingPane: "sheets",
    workspaceModes: ALL_WORKSPACE_MODES,
    worksheetIds: INDUSTRY_WORKSHEETS.map((w) => w.id),
    keywords: "all everything show all general",
  },
  {
    id: "residential-builder",
    label: "Residential Builder",
    shortLabel: "Builder",
    group: "Building & Design",
    description: "Plans, site calibration, area/run takeoffs, 3D inspection, checks, and quotes.",
    landingPane: "sheets",
    workspaceModes: ["overview", "sheets", "measure", "components", "sketch", "model", "render", "cost", "review", "proof"],
    worksheetIds: ["residential-building", "construction", "roofing", "quantity-surveying"],
    keywords: "residential builder home house construction site framing slab",
  },
  {
    id: "quantity-surveying",
    label: "Estimator / Quantity Surveyor",
    shortLabel: "Estimator / QS",
    group: "Building & Design",
    description: "Scale calibration, measured quantities, BOM compilation, price books, and quote PDFs.",
    landingPane: "measure",
    workspaceModes: ["overview", "sheets", "measure", "components", "cost", "review", "proof"],
    worksheetIds: ["quantity-surveying", "construction", "residential-building", "roofing", "structural"],
    keywords: "estimator quantity surveyor qs takeoff bom pricing quote xlsx",
  },
  {
    id: "architect",
    label: "Architect / Draftsperson",
    shortLabel: "Architect",
    group: "Building & Design",
    description: "2D architectural drafting, openings, stairs, 3D viewer, AI renders, takeoff, estimates, DXF/IFC, and sheets.",
    landingPane: "sketch",
    workspaceModes: ["overview", "sheets", "measure", "components", "sketch", "model", "render", "cost", "review", "proof"],
    worksheetIds: ["residential-building", "construction"],
    keywords: "architect draftsperson design walls doors windows stairs 3d dxf ifc render sheets takeoff estimate",
  },
  {
    id: "fencing",
    label: "Fencing / Trade Contractor",
    shortLabel: "Fencing",
    group: "Trade Contractors",
    description: "Calibrate site plans, trace fence runs & gates, compile fencing BOM, and quote.",
    landingPane: "measure",
    workspaceModes: ["overview", "sheets", "measure", "components", "cost", "review", "proof"],
    worksheetIds: ["residential-building", "construction", "quantity-surveying"],
    keywords: "fencing fence contractor gates runs bays posts rails quote",
  },
  {
    id: "structural",
    label: "Structural Engineer",
    shortLabel: "Structural",
    group: "Engineering",
    description: "Source-linked structural 3D, AS/NZS 3679.1:2016 (Australia/New Zealand) section stiffness demo, member schedules, and checks.",
    landingPane: "model",
    workspaceModes: ["overview", "sheets", "measure", "components", "model", "cost", "review", "proof"],
    worksheetIds: ["structural", "construction", "quantity-surveying"],
    keywords: "structural engineer steel beam column slab rebar stiffness deflection",
  },
  {
    id: "civil",
    label: "Civil Engineer",
    shortLabel: "Civil",
    group: "Engineering",
    description: "Site levels, retaining walls, road corridors, geospatial cut/fill, and drainage checks.",
    landingPane: "model",
    workspaceModes: ["overview", "sheets", "measure", "model", "cost", "review", "proof"],
    worksheetIds: ["construction", "plumbing", "structural", "quantity-surveying"],
    keywords: "civil retaining wall earthworks corridor stormwater drainage grading",
  },
  {
    id: "mep",
    label: "MEP Engineer",
    shortLabel: "MEP",
    group: "Engineering",
    description: "Mechanical, electrical, plumbing, and fire risers, schedules, and service takeoffs.",
    landingPane: "cost",
    workspaceModes: ["overview", "sheets", "measure", "components", "model", "cost", "review", "proof"],
    worksheetIds: ["electrical", "plumbing", "hvac", "fire", "quantity-surveying"],
    keywords: "mep mechanical electrical plumbing fire services switchboard duct sprinkler",
  },
  {
    id: "roofing",
    label: "Roofing Contractor",
    shortLabel: "Roofing",
    group: "Trade Contractors",
    description: "Pitched roof area takeoffs, battens, trusses, sheeting counts, and roofing worksheets.",
    landingPane: "measure",
    workspaceModes: ["overview", "sheets", "measure", "components", "model", "cost", "review", "proof"],
    worksheetIds: ["roofing", "residential-building", "quantity-surveying"],
    keywords: "roofing roof pitch battens trusses gutter sheeting",
  },
  {
    id: "electrical",
    label: "Electrical",
    shortLabel: "Electrical",
    group: "Trade Contractors",
    description: "Circuit runs, point counts, switchboard schedules, and voltage-drop worksheets.",
    landingPane: "cost",
    workspaceModes: ["overview", "sheets", "measure", "components", "cost", "review", "proof"],
    worksheetIds: ["electrical", "construction", "quantity-surveying"],
    keywords: "electrical circuits switchboard voltage drop lighting power",
  },
  {
    id: "plumbing",
    label: "Plumbing & Hydraulic",
    shortLabel: "Plumbing",
    group: "Trade Contractors",
    description: "Pipe runs, fixture counts, stormwater/sewer gradients, and hydraulic worksheets.",
    landingPane: "cost",
    workspaceModes: ["overview", "sheets", "measure", "components", "cost", "review", "proof"],
    worksheetIds: ["plumbing", "construction", "quantity-surveying"],
    keywords: "plumbing drainage hydraulic water stormwater sewer gas",
  },
  {
    id: "hvac",
    label: "HVAC / Mechanical",
    shortLabel: "HVAC",
    group: "Trade Contractors",
    description: "Ductwork runs, wrap areas, mechanical equipment counts, and HVAC worksheets.",
    landingPane: "cost",
    workspaceModes: ["overview", "sheets", "measure", "components", "cost", "review", "proof"],
    worksheetIds: ["hvac", "construction", "quantity-surveying"],
    keywords: "hvac mechanical ductwork air conditioning ventilation wrap",
  },
  {
    id: "fire",
    label: "Fire Protection",
    shortLabel: "Fire",
    group: "Engineering",
    description: "Sprinkler zones, hydrant runs, fire checks, and hydraulic demand worksheets.",
    landingPane: "cost",
    workspaceModes: ["overview", "sheets", "measure", "components", "model", "cost", "review", "proof"],
    worksheetIds: ["fire", "plumbing", "construction"],
    keywords: "fire sprinkler hydrant protection riser",
  },
];

const TRADE_MAP = new Map<TradeId, TradeDefinition>(TRADE_DEFINITIONS.map((item) => [item.id, item]));

export function isTradeId(value: unknown): value is TradeId {
  return typeof value === "string" && TRADE_MAP.has(value as TradeId);
}

export function normalizeTradeId(value: unknown): TradeId {
  if (typeof value !== "string") return "all";
  const trimmed = value.trim().toLowerCase();
  if (isTradeId(trimmed)) return trimmed;
  if (trimmed === "residential-building" || trimmed === "builder") return "residential-builder";
  if (trimmed === "qs" || trimmed === "estimator") return "quantity-surveying";
  if (trimmed === "draftsperson") return "architect";
  if (trimmed === "construction") return "residential-builder";
  return "all";
}

export function getTradeDefinition(trade: TradeId): TradeDefinition {
  return TRADE_MAP.get(trade) ?? TRADE_DEFINITIONS[0];
}

export function formatTradeLabel(trade: TradeId): string {
  return getTradeDefinition(trade).label;
}

function defaultBrowserStorage(): StorageWriteLike | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function readSelectedTrade(storage: StorageReadLike | undefined = defaultBrowserStorage()): TradeId {
  try {
    const raw = storage?.getItem(SELECTED_TRADE_KEY);
    if (!raw) return "all";
    return normalizeTradeId(raw);
  } catch {
    return "all";
  }
}

export function writeSelectedTrade(
  trade: TradeId,
  storage: StorageWriteLike | undefined = defaultBrowserStorage(),
  eventTarget: Pick<EventTarget, "dispatchEvent"> | undefined = typeof window === "undefined" ? undefined : window,
): TradeId {
  const normalized = normalizeTradeId(trade);
  try {
    storage?.setItem(SELECTED_TRADE_KEY, normalized);
  } catch {
    // Keep runtime switching functional when storage is restricted.
  }
  try {
    eventTarget?.dispatchEvent(new CustomEvent(SELECTED_TRADE_EVENT, { detail: { trade: normalized } }));
  } catch {
    // Ignore environments without CustomEvent dispatch support.
  }
  return normalized;
}

export function subscribeSelectedTrade(
  onChange: (trade: TradeId) => void,
  storage: StorageReadLike | undefined = defaultBrowserStorage(),
): () => void {
  if (typeof window === "undefined") return () => {};
  const handleCustom = (event: Event) => {
    const detail = (event as CustomEvent<{ trade?: unknown }>).detail;
    onChange(normalizeTradeId(detail?.trade ?? readSelectedTrade(storage)));
  };
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SELECTED_TRADE_KEY) {
      onChange(readSelectedTrade(storage));
    }
  };
  window.addEventListener(SELECTED_TRADE_EVENT, handleCustom);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(SELECTED_TRADE_EVENT, handleCustom);
    window.removeEventListener("storage", handleStorage);
  };
}

/**
 * Returns the workspace panes relevant to the selected trade (or all modes when `showAll` is true or `trade === "all"`).
 */
export function getRelevantWorkspaceModes(trade: TradeId, showAll = false): readonly Pane[] {
  if (showAll || trade === "all") return ALL_WORKSPACE_MODES;
  return getTradeDefinition(trade).workspaceModes;
}

/**
 * Determines whether a workspace pane/mode or top-level workflow group ("Drawings", "Takeoff", "Design", "Visualise", "Estimate", "Checks")
 * or worksheet ID is relevant to the selected trade.
 */
export function isWorkflowRelevantToTrade(trade: TradeId, modeId: string, showAll = false): boolean {
  if (showAll || trade === "all") return true;
  const def = getTradeDefinition(trade);
  const key = modeId.trim().toLowerCase();

  // Direct Pane match
  if ((def.workspaceModes as readonly string[]).includes(key)) return true;

  // Top-level WorkflowNavigation group labels
  const groupPanes: Record<string, readonly Pane[]> = {
    drawings: ["sheets"],
    takeoff: ["measure", "components"],
    design: ["sketch"],
    visualise: ["model", "render"],
    visualize: ["model", "render"],
    estimate: ["cost"],
    checks: ["review", "proof"],
  };
  if (key in groupPanes) {
    return groupPanes[key].some((pane) => (def.workspaceModes as readonly string[]).includes(pane));
  }

  // Industry worksheet id match
  if ((def.worksheetIds as readonly string[]).includes(key)) return true;

  return false;
}

/**
 * Filters and prioritizes the Estimate industry worksheets for the selected trade.
 */
export function getRelevantWorksheets(trade: TradeId, showAll = false) {
  if (showAll || trade === "all") return [...INDUSTRY_WORKSHEETS];
  const preferred = getTradeDefinition(trade).worksheetIds;
  const rank = new Map<IndustryDraftId, number>(preferred.map((id, idx) => [id, idx]));
  const matching = INDUSTRY_WORKSHEETS.filter((w) => rank.has(w.id));
  if (matching.length === 0) return [...INDUSTRY_WORKSHEETS];
  return matching.sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99));
}

export interface TradeFilterOptions {
  /** Return every item, placing trade-matched items first instead of hiding non-matches. */
  showAll?: boolean;
  /** Alias for `showAll` when callers want prioritized order without hiding items. */
  prioritizeOnly?: boolean;
}

/**
 * Shared relevance filter/prioritizer for Guided Tour steps, walkthrough videos, and assistant skills.
 * Items tagged with `"all"` (or empty/missing tags) apply across every discipline.
 */
export function filterByTrade<T>(
  items: readonly T[],
  trade: TradeId,
  getTrades: (item: T) => readonly TradeId[] | undefined,
  options: TradeFilterOptions = {},
): T[] {
  const normalized = normalizeTradeId(trade);
  const includeAll = Boolean(options.showAll || options.prioritizeOnly || normalized === "all");

  const scored = items.map((item, index) => {
    const tags = getTrades(item);
    const isUniversal = !tags || tags.length === 0 || tags.includes("all");
    const isDirectMatch = Boolean(tags && tags.includes(normalized));
    const isParentMatch =
      normalized === "mep" && Boolean(tags && tags.some((t) => t === "electrical" || t === "plumbing" || t === "hvac" || t === "fire"));
    const relevant = normalized === "all" || isDirectMatch || isParentMatch || isUniversal;
    const priority = isDirectMatch ? 0 : isParentMatch ? 1 : isUniversal ? 2 : 3;
    return { item, index, relevant, priority };
  });

  const filtered = includeAll ? scored : scored.filter((entry) => entry.relevant);
  return filtered
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map((entry) => entry.item);
}
