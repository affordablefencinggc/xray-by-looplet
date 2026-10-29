import type { Pane } from "./store";

export type GettingStartedStep = { id: string; title: string; detail: string; pane: Pane | null };

/** The order a job goes in. The first step is the one on this screen; the rest say where each later step lives. */
export const GETTING_STARTED_STEPS: readonly GettingStartedStep[] = [
  { id: "open", title: "Open a drawing", detail: "PDF, DXF or SVG. It is stored with this project. No plan file? Draw it yourself in Design.", pane: null },
  { id: "see", title: "See it in 3D", detail: "Visualise builds a model from your plan's walls and openings.", pane: "model" },
  { id: "scale", title: "Set the scale", detail: "Takeoff > Measure: enter a known distance, pick its two ends, lock the scale.", pane: "measure" },
  { id: "measure", title: "Measure", detail: "Takeoff > Measure: runs, areas, gates and markers. Name what you are taking off in Takeoff items.", pane: "measure" },
  { id: "price", title: "Price it", detail: "Estimate > Costs & pricing: type your own rate for a line (no price sheet needed), or import a supplier price sheet.", pane: "cost" },
  { id: "check", title: "Check and export", detail: "Checks lists what is still open. Export the draft quote PDF from Estimate > Costs & pricing and the takeoff CSVs from Takeoff > Measure.", pane: "review" },
];
