/**
 * One plain sentence for each word on screen that a first-time builder had to guess (the checker's Walk 37 list). Shown as the hover text of the control that
 * uses the word, and, for the two that sit in the way of a first look, as a line on the page too, because a tablet has no hover.
 */
export const GLOSSARY = {
  mcp: "MCP lets another AI assistant, such as Claude Desktop or Cursor, work with this project on this computer. It is optional.",
  checks: "Checks lists what is still open before you export: missing scale, unreviewed runs, other gaps.",
  scope: "Scope puts a magnifier on the plan so you can place points precisely.",
  run: "A run is a length you measure along the plan: a wall, a fence line, a pipe.",
  gate: "A gate is an opening you count on the plan: a gate, door or other gap in a run.",
  marker: "A marker is a labelled point you drop on the plan to remember a spot.",
  evidenceLayers: "Evidence layers counts what the project has recorded so far: measurements, takeoff evidence and review flags.",
  lineage: "Drawing lineage is which drawing, revision and sheet a scale or measurement came from.",
  sourceLinked: "Source-linked components are the parts read straight from a CAD drawing (DXF or IFC), each one tied to its place in the drawing.",
  existingBuilding: "Existing building visualisation is a 3D model traced from the walls and openings of your plan.",
  isometric: "Isometric is a three-quarter view from above, so you see two sides and the roof.",
  regenerate: "Regenerate from current PDF traces the plan again from the drawing as it is now.",
} as const;

export type GlossaryTerm = keyof typeof GLOSSARY;

/** The line shown under the two Model views, because a tablet has no hover. */
export const MODEL_VIEWS_HINT = "Existing building visualisation is a 3D model traced from your plan. Source-linked components are the parts read straight from a CAD drawing.";
/** The line under Evidence layers. */
export const EVIDENCE_LAYERS_HINT = "What the project has recorded so far.";
