import type { Pane } from "../store.ts";
import { filterByTrade, type TradeId } from "../industries/tradeFilter.ts";

export type TourCategoryId =
  | "upload-open"
  | "calibrate-scale"
  | "measure-design"
  | "checks-standards"
  | "takeoff-quote-export";

export interface TourCategoryMeta {
  id: TourCategoryId;
  order: number;
  label: string;
  shortLabel: string;
  description: string;
}

export const TOUR_CATEGORIES: readonly TourCategoryMeta[] = [
  {
    id: "upload-open",
    order: 1,
    label: "1. Upload & Open Plans",
    shortLabel: "1. Plans",
    description: "Organise multi-project tabs, choose your trade, and open PDF/DXF/DWG plans.",
  },
  {
    id: "calibrate-scale",
    order: 2,
    label: "2. Calibrate & Scale",
    shortLabel: "2. Scale",
    description: "Lock a two-point or printed scale so measurements use real-world units.",
  },
  {
    id: "measure-design",
    order: 3,
    label: "3. Measure / Design & 3D",
    shortLabel: "3. Measure / 3D",
    description: "Trace runs, areas, and gates or draft 2D/3D buildings and inspect models.",
  },
  {
    id: "checks-standards",
    order: 4,
    label: "4. Checks & Standards",
    shortLabel: "4. Checks",
    description: "Inspect geometry checks, readiness blockers, and engineering demonstration tools.",
  },
  {
    id: "takeoff-quote-export",
    order: 5,
    label: "5. Takeoff, Quote & Export",
    shortLabel: "5. Quote & Export",
    description: "Compile quantities, price books, GST totals, Quote PDFs, XLSX, and evidence bundles.",
  },
];

export interface XRayTourStep {
  id: string;
  category: TourCategoryId;
  stageOrder: number;
  title: string;
  instruction: string;
  actionHint: string;
  pane: Pane;
  /** CSS selectors checked in order to locate the real DOM target to highlight. */
  targetSelectors: readonly string[];
  /** When true (default), clicking the highlighted target control automatically advances to the next step. */
  advanceOnTargetClick?: boolean;
  trades: readonly TradeId[];
  videoId?: string;
  videoLabel?: string;
}

export const XRAY_TOUR_STEPS: readonly XRayTourStep[] = [
  {
    id: "project-folder-tabs",
    category: "upload-open",
    stageOrder: 1,
    title: "Multi-Project Folder Tabs",
    instruction:
      "Keep multiple jobs open side-by-side in the top folder tab bar. Click any tab to switch projects without losing work, or click + to open a fresh project tab.",
    actionHint: "Click a project tab or + button, or press Next to continue.",
    pane: "sheets",
    targetSelectors: [
      '[data-tour-id="project-tabs"]',
      ".project-tabs-bar",
      ".project-identity",
    ],
    advanceOnTargetClick: true,
    trades: ["all"],
    videoId: "upload-plans-calibration",
    videoLabel: "Watch workspace & plans video",
  },
  {
    id: "select-industry-trade",
    category: "upload-open",
    stageOrder: 2,
    title: "Choose Your Industry / Trade",
    instruction:
      "Pick your trade or discipline anytime to focus navigation, worksheets, guided tours, and assistant videos on the tools you actually use. You can switch trades or choose Show all at any moment.",
    actionHint: "Select your trade or click Next to move on.",
    pane: "sheets",
    targetSelectors: [
      '[data-tour-id="trade-selector"]',
      ".trade-selector-pill",
      ".studio-header-actions",
    ],
    advanceOnTargetClick: false,
    trades: ["all"],
    videoId: "upload-plans-calibration",
    videoLabel: "Watch workspace & plans video",
  },
  {
    id: "open-plans",
    category: "upload-open",
    stageOrder: 3,
    title: "Upload or Open Source Plans",
    instruction:
      "Drop PDF, DXF, DWG, SVG, or image drawings here (or click Open drawing). X-Ray records a SHA-256 hash so every sheet and measurement stays linked to the exact source file.",
    actionHint: "Click Open drawing (or Add drawing) to import plans, or click Next.",
    pane: "sheets",
    targetSelectors: [
      '[data-tour-id="open-drawing"]',
      ".source-ingest-action",
      '[data-testid="drawings-dropzone"]',
    ],
    advanceOnTargetClick: true,
    trades: ["all"],
    videoId: "upload-plans-calibration",
    videoLabel: "Watch upload & calibration video",
  },
  {
    id: "calibrate-scale",
    category: "calibrate-scale",
    stageOrder: 4,
    title: "Calibrate & Lock Sheet Scale",
    instruction:
      "Before measuring, enter a known distance and pick two points on the plan (or apply a printed PDF scale) in the Measure inspector, then lock the scale.",
    actionHint: "Click inside the Calibration panel or click Next once you see how scale locks.",
    pane: "measure",
    targetSelectors: [
      '[data-tour-id="calibration-panel"]',
      ".measure-inspector",
      ".measure-workspace",
    ],
    advanceOnTargetClick: true,
    trades: ["all"],
    videoId: "upload-plans-calibration",
    videoLabel: "Watch upload & calibration video",
  },
  {
    id: "measure-runs-areas",
    category: "measure-design",
    stageOrder: 5,
    title: "Trace Runs, Areas & Openings",
    instruction:
      "Use Run (L), Area (A), Gate (C), and Snap (S) to trace fence lines, slabs, roof planes, or service runs directly over the calibrated sheet.",
    actionHint: "Click a measurement tool button (or expand Measurement tools) to advance.",
    pane: "measure",
    targetSelectors: [
      '[data-tour-id="measure-tools"]',
      ".measure-tools",
      ".measure-main-column",
    ],
    advanceOnTargetClick: true,
    trades: [
      "fencing",
      "residential-builder",
      "quantity-surveying",
      "roofing",
      "civil",
      "mep",
      "electrical",
      "plumbing",
      "hvac",
      "fire",
      "structural",
    ],
    videoId: "fencing-trade-takeoff",
    videoLabel: "Watch run & gate takeoff video",
  },
  {
    id: "quantities-bom",
    category: "measure-design",
    stageOrder: 6,
    title: "Review Quantities & Material Register",
    instruction:
      "Open Takeoff > Quantities & components to inspect measured lengths, areas, counts, and compiled BOM quantities kept strictly separate by unit.",
    actionHint: "Click the Quantities & components area or click Next.",
    pane: "components",
    targetSelectors: [
      '[data-tour-id="quantities-panel"]',
      ".takeoff-filters",
      ".studio-main",
    ],
    advanceOnTargetClick: true,
    trades: [
      "quantity-surveying",
      "fencing",
      "residential-builder",
      "roofing",
      "mep",
      "electrical",
      "plumbing",
      "hvac",
      "fire",
      "structural",
    ],
    videoId: "fencing-trade-takeoff",
    videoLabel: "Watch takeoff & BOM video",
  },
  {
    id: "design-sketch-3d",
    category: "measure-design",
    stageOrder: 7,
    title: "Draft 2D Plans & Live 3D Model",
    instruction:
      "In Design > Sketch & redesign, draw walls in millimetres (auto-remembering your last wall type), host doors, windows, slabs, roofs, columns, and section lines with live 3D sync.",
    actionHint: "Click a Design drawing tool or click Next to continue.",
    pane: "sketch",
    targetSelectors: [
      '[data-tour-id="design-tools"]',
      ".arch-toolbar",
      ".architect-workspace",
      '[role="tablist"][aria-label*="Design"]',
      ".studio-main",
    ],
    advanceOnTargetClick: true,
    trades: ["architect", "residential-builder", "structural"],
    videoId: "architect-3d-draw",
    videoLabel: "Watch 2D sketch to 3D video",
  },
  {
    id: "visualise-3d-viewer",
    category: "measure-design",
    stageOrder: 8,
    title: "Inspect Source-Linked 3D Model",
    instruction:
      "Orbit, cutaway, and inspect reconstructed or authored 3D models. Click any element to jump straight to its source sheet provenance.",
    actionHint: "Click inside the 3D viewer toolbar or click Next.",
    pane: "model",
    targetSelectors: [
      '[data-tour-id="model-viewer"]',
      ".source-model-main",
      ".building-workspace",
    ],
    advanceOnTargetClick: true,
    trades: ["architect", "residential-builder", "structural", "civil", "mep", "roofing"],
    videoId: "architect-3d-draw",
    videoLabel: "Watch 3D inspection video",
  },
  {
    id: "visualise-ai-render",
    category: "measure-design",
    stageOrder: 9,
    title: "Capture Camera & AI Render",
    instruction:
      "Switch to Visualise > Renders to capture your 3D view and generate an illustrative real-life exterior or interior visualisation.",
    actionHint: "Click Generate AI render or click Next.",
    pane: "render",
    targetSelectors: [
      '[data-tour-id="render-studio"]',
      ".render-studio",
      ".studio-main",
    ],
    advanceOnTargetClick: true,
    trades: ["architect", "residential-builder"],
    videoId: "visualise-ai-render",
    videoLabel: "Watch AI render walkthrough",
  },
  {
    id: "engineering-3d-demo",
    category: "measure-design",
    stageOrder: 10,
    title: "Engineering 3D & Section Stiffness Demo",
    instruction:
      "Explore parametric structural, roof framing, retaining wall, and corridor 3D demonstrations. Structural steel properties use published AS/NZS 3679.1:2016 strong-axis Ix values (demonstration aid only for Australia/New Zealand, not a certified structural design).",
    actionHint: "Click an engineering control or click Next.",
    pane: "model",
    targetSelectors: [
      '[data-tour-id="engineering-studio"]',
      ".engineering-studio",
      ".source-model-main",
    ],
    advanceOnTargetClick: false,
    trades: ["structural", "civil", "mep", "roofing", "fire"],
    videoId: "engineering-stiffness-checks",
    videoLabel: "Watch engineering checks video",
  },
  {
    id: "checks-review-issues",
    category: "checks-standards",
    stageOrder: 11,
    title: "Design Geometry Checks & Readiness",
    instruction:
      "Checks > Review issues highlights missing slabs/roofs, door leaf limits, rooms without doors, and quote readiness blockers. State NCC lookup tables act as a reference aid only and do not verify building-code compliance or statutory approval.",
    actionHint: "Click a check item or Next to move to pricing & quotes.",
    pane: "review",
    targetSelectors: [
      '[data-tour-id="review-checks"]',
      ".review-workspace",
      ".review-blockers",
    ],
    advanceOnTargetClick: true,
    trades: ["all"],
    videoId: "engineering-stiffness-checks",
    videoLabel: "Watch checks & standards video",
  },
  {
    id: "trade-worksheets",
    category: "takeoff-quote-export",
    stageOrder: 12,
    title: "Industry Worksheets & Calculations",
    instruction:
      "In Estimate > Costs & pricing, open the worksheet tailored to your trade (Roofing, Electrical, Plumbing, HVAC, Structural, Fire, Residential, or QS) to review live calculations.",
    actionHint: "Click an industry worksheet or click Next.",
    pane: "cost",
    targetSelectors: [
      '[data-tour-id="industry-worksheets"]',
      ".industry-draft-host",
      ".studio-main",
    ],
    advanceOnTargetClick: true,
    trades: [
      "roofing",
      "electrical",
      "plumbing",
      "hvac",
      "fire",
      "mep",
      "structural",
      "civil",
      "residential-builder",
      "quantity-surveying",
    ],
    videoId: "takeoff-bom-quote",
    videoLabel: "Watch worksheets & quote video",
  },
  {
    id: "estimate-pricing-quote",
    category: "takeoff-quote-export",
    stageOrder: 13,
    title: "Price Books, GST Totals & Quote PDF",
    instruction:
      "Import supplier CSV/XLSX price books, link takeoff items, verify AU GST 10% tax status on every line, export frozen-pane XLSX workbooks, and download your AUD Quote PDF.",
    actionHint: "Click inside the Pricing & Quote panel or click Next.",
    pane: "cost",
    targetSelectors: [
      '[data-tour-id="price-book-panel"]',
      ".price-book-panel",
      ".studio-main",
    ],
    advanceOnTargetClick: true,
    trades: ["quantity-surveying", "fencing", "residential-builder", "roofing", "mep", "electrical", "plumbing", "hvac", "fire"],
    videoId: "takeoff-bom-quote",
    videoLabel: "Watch pricing & quote PDF video",
  },
  {
    id: "checks-evidence-export",
    category: "takeoff-quote-export",
    stageOrder: 14,
    title: "Evidence Manifest & CAD/BIM Exports",
    instruction:
      "Finish in Checks > Evidence & exports to download audit-ready CSV/XLSX manifests, standards-structured DXF drawings, IFC models, and BCF issue packs.",
    actionHint: "Click Done to start working, or watch the walkthrough video.",
    pane: "proof",
    targetSelectors: [
      '[data-tour-id="evidence-exports"]',
      ".proof-workspace",
      ".studio-main",
    ],
    advanceOnTargetClick: false,
    trades: ["all"],
    videoId: "checks-evidence-export",
    videoLabel: "Watch evidence & export video",
  },
];

const CATEGORY_ORDER = new Map<TourCategoryId, number>(
  TOUR_CATEGORIES.map((cat) => [cat.id, cat.order]),
);

export function getTourStepsForTrade(
  trade: TradeId,
  options: { category?: TourCategoryId | "all"; showAll?: boolean } = {},
): XRayTourStep[] {
  const matched = filterByTrade(XRAY_TOUR_STEPS, trade, (step) => step.trades, {
    showAll: options.showAll,
  });
  const byCategory =
    options.category && options.category !== "all"
      ? matched.filter((step) => step.category === options.category)
      : matched;

  // Keep chronological industry workflow order (Plans -> Scale -> Measure/3D -> Checks -> Quote/Export)
  return byCategory
    .slice()
    .sort(
      (a, b) =>
        (CATEGORY_ORDER.get(a.category) ?? 99) - (CATEGORY_ORDER.get(b.category) ?? 99) ||
        a.stageOrder - b.stageOrder,
    );
}

export function getTourCategoriesForTrade(
  trade: TradeId,
  showAll = false,
): Array<TourCategoryMeta & { stepCount: number; firstStepId: string; videoId?: string }> {
  const steps = getTourStepsForTrade(trade, { showAll });
  return TOUR_CATEGORIES.map((category) => {
    const catSteps = steps.filter((step) => step.category === category.id);
    if (catSteps.length === 0) return null;
    return {
      ...category,
      stepCount: catSteps.length,
      firstStepId: catSteps[0].id,
      videoId: catSteps.find((s) => s.videoId)?.videoId,
    };
  }).filter((entry): entry is NonNullable<typeof entry> => entry !== null);
}
