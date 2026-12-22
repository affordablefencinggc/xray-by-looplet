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
    label: "3. Measure, Design & Visualise 3D",
    shortLabel: "3. Measure / 3D",
    description: "Trace runs and areas, draft 2D/3D buildings, inspect 3D/BIM models, generate renders, and explore Engineering 3D.",
  },
  {
    id: "checks-standards",
    order: 4,
    label: "4. Checks & Standards",
    shortLabel: "4. Checks",
    description: "Inspect geometry checks, readiness blockers, and Australian state NCC 2022/2025 reference tables.",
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
  /** CSS selectors checked in order to locate the exact clickable button/control to highlight. */
  targetSelectors: readonly string[];
  /** When true (default), interacting with the highlighted target automatically advances to the next step. */
  advanceOnTargetClick?: boolean;
  /** DOM event on the target that advances the step (default "click"; use "change" for dropdown selects). */
  advanceOnEvent?: "click" | "change";
  trades: readonly TradeId[];
  videoId?: string;
  videoLabel?: string;
}

export const XRAY_TOUR_STEPS: readonly XRayTourStep[] = [
  {
    id: "project-folder-tabs",
    category: "upload-open",
    stageOrder: 1,
    title: "Open a New Project Tab",
    instruction:
      "Click the + button to open another job side-by-side in the top folder tab bar without losing your current work.",
    actionHint: "Click + to open a new project tab",
    pane: "sheets",
    targetSelectors: [
      "button.project-tab-add",
      '[data-tour-id="project-tabs"] button',
      '[data-tour-id="project-tabs"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: ["all"],
    videoId: "upload-plans-calibration",
    videoLabel: "Play plans video",
  },
  {
    id: "select-industry-trade",
    category: "upload-open",
    stageOrder: 2,
    title: "Choose Your Trade",
    instruction:
      "Select your industry or trade so menus, worksheets, and tour steps focus only on the tools you use.",
    actionHint: "Pick your trade or industry here",
    pane: "sheets",
    targetSelectors: [
      "select.trade-selector-select",
      '[data-tour-id="trade-selector"] select',
      '[data-tour-id="trade-selector"]',
      // Tablet and phone keep the header selector inside the closed Menu; the tour dock has its own.
      "select[aria-label='Filter tour by industry or trade']",
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "change",
    trades: ["all"],
    videoId: "upload-plans-calibration",
    videoLabel: "Play plans video",
  },
  {
    id: "open-plans",
    category: "upload-open",
    stageOrder: 3,
    title: "Open Your Source Plans",
    instruction:
      "Click Open drawing to load PDF, DXF, DWG, IFC, or image plans. Every sheet gets a SHA-256 fingerprint.",
    actionHint: "Drag your plans in here or click Open drawing",
    pane: "sheets",
    targetSelectors: [
      'button[data-tour-id="open-drawing"]',
      ".source-ingest-action",
      '[data-testid="drawings-dropzone"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: ["all"],
    videoId: "upload-plans-calibration",
    videoLabel: "Play upload & scale video",
  },
  {
    id: "calibrate-scale",
    category: "calibrate-scale",
    stageOrder: 4,
    title: "Lock Sheet Scale",
    instruction:
      "Enter a known dimension and click Pick two points (or Apply printed scale) so every takeoff uses real units.",
    actionHint: "Click to lock your sheet scale",
    pane: "measure",
    targetSelectors: [
      '[data-testid="notice-scale-link"]',
      '[data-tour-id="calibration-panel"] button:not(:disabled)',
      '[data-tour-id="calibration-panel"] button',
      '[data-tour-id="calibration-panel"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: ["all"],
    videoId: "upload-plans-calibration",
    videoLabel: "Play calibration video",
  },
  {
    id: "measure-runs-areas",
    category: "measure-design",
    stageOrder: 5,
    title: "Pick a Measure Tool",
    instruction:
      "Click Run (L), Area (A), or Gate (C) to trace fence lines, slabs, roof planes, or service runs on the plan.",
    actionHint: "Click Run, Area, or Gate to start measuring",
    pane: "measure",
    targetSelectors: [
      '[data-tour-id="measure-tools"] button:not(:disabled)',
      'button.top-row-expand[aria-controls="top-row-measure-tools"]',
      '[data-testid="notice-scale-link"]',
      '[data-tour-id="measure-tools"] button',
      '[data-tour-id="calibration-panel"] input',
      '[data-tour-id="measure-tools"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: [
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
    videoLabel: "Play measure video",
  },
  {
    id: "quantities-bom",
    category: "measure-design",
    stageOrder: 6,
    title: "Review Material Takeoff",
    instruction:
      "Click Project material takeoff to check measured lengths, areas, counts, and compiled BOM items separated by unit.",
    actionHint: "Click to view your material takeoff register",
    pane: "components",
    targetSelectors: [
      '[aria-label="Component workspaces"] button:first-child',
      '[data-tour-id="quantities-panel"] button:not(:disabled)',
      '[data-tour-id="quantities-panel"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: [
      "quantity-surveying",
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
    videoLabel: "Play takeoff video",
  },
  {
    id: "design-sketch-3d",
    category: "measure-design",
    stageOrder: 7,
    title: "Click Wall to Draw in 2D & 3D",
    instruction:
      "Click Wall to draft in millimetres (auto-remembers your last wall type) with instant live 3D sync.",
    actionHint: "Click Wall to draw in 2D & live 3D",
    pane: "sketch",
    targetSelectors: [
      'button[data-tool="wall"]',
      '.arch-toolbar button:not(:disabled)',
      '[data-tour-id="design-tools"] button',
      '[data-tour-id="design-tools"]',
      'button[aria-controls="top-row-design-tools"]',
      'button[data-sketch-tab="architect"]',
      'nav[aria-label="Sketch workspaces"] button:first-child',
      'nav[aria-label="Sketch workspaces"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: ["architect", "residential-builder", "structural"],
    videoId: "architect-3d-draw",
    videoLabel: "Play 2D-to-3D video",
  },
  {
    id: "visualise-3d-viewer",
    category: "measure-design",
    stageOrder: 8,
    title: "Open 3D / BIM Viewer",
    instruction:
      "Click Import 3D / BIM (or switch 3D tabs) to inspect source-linked models, IFC4 files, and live BIM takeoffs.",
    actionHint: "Click Import 3D / BIM to drop IFC & 3D files",
    pane: "model",
    targetSelectors: [
      'button[data-universal-model-tab="true"]',
      '[role="tablist"][aria-label="Model views"] button',
      '[data-tour-id="model-viewer"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: ["architect", "residential-builder", "structural", "civil", "mep", "roofing"],
    videoId: "architect-3d-draw",
    videoLabel: "Play 3D viewer video",
  },
  {
    id: "visualise-ai-render",
    category: "measure-design",
    stageOrder: 9,
    title: "Generate a Real-Life Visual",
    instruction:
      "Click Generate AI render (or Open 4K Render) to turn your 3D view into a photorealistic exterior or interior visual.",
    actionHint: "Click to generate an AI visual render",
    pane: "render",
    targetSelectors: [
      'button[data-testid="generate-ai-render-btn"]:not(:disabled)',
      '[data-tour-id="render-studio"] button:not(:disabled)',
      'button[data-testid="generate-ai-render-btn"]',
      '[data-tour-id="render-studio"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: ["architect", "residential-builder"],
    videoId: "visualise-ai-render",
    videoLabel: "Play AI render video",
  },
  {
    id: "engineering-3d-demo",
    category: "measure-design",
    stageOrder: 10,
    title: "Open Engineering 3D Demo",
    instruction:
      "Open Engineering 3D or the Demo folder tab for pre-made parametric structural, framing, and reference 3D examples using published AS/NZS 3679.1:2016 (Australia/New Zealand) section properties — isolated from customer projects (demonstration aid only, not a certified structural design).",
    actionHint: "Click Engineering 3D or Open Demo folder for isolated 3D examples",
    pane: "model",
    targetSelectors: [
      'button[data-testid="open-demo-folder-btn"]',
      'button[data-engineering-studio-tab="true"]',
      'button[data-demo-folder-tab="true"]',
      '[data-testid="demo-folder-tab"]',
      '[data-tour-id="engineering-studio"] button',
      '[data-tour-id="engineering-studio"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: ["structural", "civil", "mep", "roofing", "fire"],
    videoId: "engineering-stiffness-checks",
    videoLabel: "Play engineering video",
  },
  {
    id: "checks-review-issues",
    category: "checks-standards",
    stageOrder: 11,
    title: "Inspect Checks & Blockers",
    instruction:
      "Review missing slabs/roofs, door leaf limits, and quote blockers. State NCC tables act as a reference aid only and do not verify building-code compliance or statutory approval.",
    actionHint: "Click to review geometry & quote checks",
    pane: "review",
    targetSelectors: [
      '[data-tour-id="review-checks"] button:not(:disabled)',
      '[data-tour-id="review-checks"] summary',
      '[data-tour-id="review-checks"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: ["all"],
    videoId: "engineering-stiffness-checks",
    videoLabel: "Play checks video",
  },
  {
    id: "trade-worksheets",
    category: "takeoff-quote-export",
    stageOrder: 12,
    title: "Open Trade Worksheet",
    instruction:
      "Click your trade worksheet (Roofing, Electrical, Plumbing, HVAC, Structural, Fire, Residential, or QS) to review live calculations.",
    actionHint: "Click to open your trade calculation sheet",
    pane: "cost",
    targetSelectors: [
      '[data-tour-id="industry-worksheets"] details:not([open]) > summary',
      '[data-tour-id="industry-worksheets"] select',
      '[data-tour-id="industry-worksheets"] summary',
      '[data-tour-id="industry-worksheets"] button:not(:disabled)',
      '[data-tour-id="industry-worksheets"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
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
    videoLabel: "Play worksheets video",
  },
  {
    id: "estimate-pricing-quote",
    category: "takeoff-quote-export",
    stageOrder: 13,
    title: "Price Book, GST & Quote PDF",
    instruction:
      "Click to import supplier CSV/XLSX price sheets, confirm AU GST 10% on every line, and export your AUD Quote PDF.",
    actionHint: "Click to import prices, GST & Quote PDF",
    pane: "cost",
    targetSelectors: [
      '[data-tour-id="price-book-panel"] button:not(:disabled)',
      '[data-tour-id="price-book-panel"] summary',
      '[data-tour-id="price-book-panel"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: ["quantity-surveying", "residential-builder", "roofing", "mep", "electrical", "plumbing", "hvac", "fire"],
    videoId: "takeoff-bom-quote",
    videoLabel: "Play quote PDF video",
  },
  {
    id: "checks-evidence-export",
    category: "takeoff-quote-export",
    stageOrder: 14,
    title: "Export Evidence & CAD Pack",
    instruction:
      "Click Export current manifest to download SHA-256 evidence bundles, XLSX workbooks, DXF drawings, IFC models, and BCF packs.",
    actionHint: "Click to export evidence, DXF, IFC & BCF",
    pane: "proof",
    targetSelectors: [
      '[data-tour-id="evidence-exports"] button.pill-dark',
      '[data-tour-id="evidence-exports"] button:not(:disabled)',
      '[data-tour-id="evidence-exports"]',
    ],
    advanceOnTargetClick: true,
    advanceOnEvent: "click",
    trades: ["all"],
    videoId: "checks-evidence-export",
    videoLabel: "Play exports video",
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
