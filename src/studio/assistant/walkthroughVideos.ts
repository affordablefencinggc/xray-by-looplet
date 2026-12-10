import type { Pane } from "../store.ts";
import { filterByTrade, type TradeId } from "../industries/tradeFilter.ts";

export type WalkthroughStageId =
  | "upload-open"
  | "calibrate-scale"
  | "measure-takeoff"
  | "architect-3d"
  | "engineering-checks"
  | "visualise-render"
  | "estimate-quote"
  | "checks-export";

export interface WalkthroughVideo {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  videoUrl: string;
  posterUrl?: string;
  durationSec: number;
  durationLabel: string;
  pane: Pane;
  stageId: WalkthroughStageId;
  tourStepIds: readonly string[];
  trades: readonly TradeId[];
  endResult: string;
}

export const WALKTHROUGH_VIDEOS: readonly WalkthroughVideo[] = [
  {
    id: "upload-plans-calibration",
    title: "Upload Plans & Lock Scale",
    subtitle: "Drawings -> Measure calibration",
    description:
      "Open PDF, DXF, DWG, or image plans in Drawings, verify sheet metadata, and lock a two-point or printed scale in Takeoff > Measure.",
    videoUrl: "/videos/upload-plans-calibration.webm",
    durationSec: 19,
    durationLabel: "0:19",
    pane: "measure",
    stageId: "calibrate-scale",
    tourStepIds: ["open-plans", "calibrate-scale"],
    trades: ["all"],
    endResult: "Drawing loaded with SHA-256 identity and locked sheet scale ready for tracing.",
  },
  {
    id: "fencing-trade-takeoff",
    title: "Fencing Run, Gate & BOM Takeoff",
    subtitle: "Measure -> Quantities -> Quote",
    description:
      "Trace fence boundary runs with Snap and Ortho, place a gate opening deduction, assign fencing specifications, and compile the BOM.",
    videoUrl: "/videos/fencing-trade-takeoff.webm",
    durationSec: 19,
    durationLabel: "0:19",
    pane: "measure",
    stageId: "measure-takeoff",
    tourStepIds: ["measure-runs-areas", "quantities-bom"],
    trades: ["fencing", "residential-builder", "quantity-surveying"],
    endResult: "Net fence length, gate count, and post/rail/panel BOM compiled from measured geometry.",
  },
  {
    id: "architect-3d-draw",
    title: "Architectural 2D Sketch to Live 3D",
    subtitle: "Design -> 3D Viewer & Sheets",
    description:
      "Draw walls in millimetres using last-used presets, place doors, windows, slabs and roofs, and inspect the synchronised 3D model and sheet PDFs.",
    videoUrl: "/videos/architect-3d-draw.webm",
    durationSec: 16,
    durationLabel: "0:16",
    pane: "sketch",
    stageId: "architect-3d",
    tourStepIds: ["design-sketch-3d", "visualise-3d-viewer"],
    trades: ["architect", "residential-builder", "structural"],
    endResult: "Parametric 2D plan with hosted openings, live 3D cutaway, and dimensioned drawing sheets.",
  },
  {
    id: "engineering-stiffness-checks",
    title: "Engineering 3D & Model Checks",
    subtitle: "Visualise 3D -> Checks & Standards",
    description:
      "Inspect structural AS/NZS 3679.1 steel section stiffness (demonstration aid, Australia/New Zealand), run architectural geometry checks, and review state NCC editions.",
    videoUrl: "/videos/engineering-stiffness-checks.webm",
    durationSec: 31,
    durationLabel: "0:31",
    pane: "review",
    stageId: "engineering-checks",
    tourStepIds: ["checks-review-issues", "engineering-3d-demo"],
    trades: ["structural", "civil", "mep", "electrical", "plumbing", "hvac", "fire", "residential-builder", "architect"],
    endResult: "Interactive 3D structural/MEP check summary and clear geometry & readiness blockers.",
  },
  {
    id: "visualise-ai-render",
    title: "3D Model Capture & AI Render",
    subtitle: "Visualise -> Renders",
    description:
      "Capture a camera view from your 3D building model and generate an illustrative real-life render without leaving Visualise > Renders.",
    videoUrl: "/videos/visualise-ai-render.webm",
    durationSec: 14,
    durationLabel: "0:14",
    pane: "render",
    stageId: "visualise-render",
    tourStepIds: ["visualise-ai-render"],
    trades: ["architect", "residential-builder"],
    endResult: "Saved camera brief and illustrative exterior/interior render ready to download.",
  },
  {
    id: "takeoff-bom-quote",
    title: "Price Books, Worksheets & Quote PDF",
    subtitle: "Estimate -> Costs & Pricing",
    description:
      "Review trade worksheets, apply supplier price books with AU GST 10% tax basis, export Takeoff XLSX, and download a Quote PDF.",
    videoUrl: "/videos/takeoff-bom-quote.webm",
    durationSec: 14,
    durationLabel: "0:14",
    pane: "cost",
    stageId: "estimate-quote",
    tourStepIds: ["estimate-pricing-quote", "trade-worksheets"],
    trades: ["quantity-surveying", "residential-builder", "fencing", "roofing", "mep", "electrical", "plumbing", "hvac", "fire", "structural", "civil"],
    endResult: "Unified AUD grand-total Quote PDF (ex GST, GST, inc GST) and formula-driven XLSX export.",
  },
  {
    id: "checks-evidence-export",
    title: "Evidence Register & Handover Exports",
    subtitle: "Checks -> Evidence & Exports",
    description:
      "Verify source SHA-256 provenance, review entity approvals, and export audit-ready CSV, XLSX, DXF, IFC, and BCF packages.",
    videoUrl: "/videos/checks-evidence-export.webm",
    durationSec: 12,
    durationLabel: "0:12",
    pane: "proof",
    stageId: "checks-export",
    tourStepIds: ["checks-evidence-export"],
    trades: ["all"],
    endResult: "Complete source-linked evidence manifest and CAD/BIM/BOM export bundle.",
  },
];

export function getWalkthroughVideosForTrade(trade: TradeId, showAll = false): WalkthroughVideo[] {
  return filterByTrade(WALKTHROUGH_VIDEOS, trade, (video) => video.trades, { showAll });
}

export function findWalkthroughVideoById(id: string | null | undefined): WalkthroughVideo | null {
  if (!id) return null;
  return WALKTHROUGH_VIDEOS.find((video) => video.id === id) ?? null;
}

export function findWalkthroughVideoForStage(stageId: WalkthroughStageId): WalkthroughVideo | null {
  return WALKTHROUGH_VIDEOS.find((video) => video.stageId === stageId) ?? null;
}

export function findWalkthroughVideoForStep(stepId: string): WalkthroughVideo | null {
  return WALKTHROUGH_VIDEOS.find((video) => video.tourStepIds.includes(stepId)) ?? null;
}
