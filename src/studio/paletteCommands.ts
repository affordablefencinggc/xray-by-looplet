import type { Pane } from "./store";
import { INDUSTRY_WORKSHEETS } from "./industries/industryChoice.ts";
import type { IndustryDraftId } from "./industries/draftStorage.ts";

export type CommandAction = { type: "pane"; pane: Pane } | { type: "worksheet"; industry: IndustryDraftId } | { type: "openPlan" } | { type: "settings" } | { type: "shortcuts" };
export type PaletteCommand = { id: string; label: string; group: string; keywords: string; action: CommandAction };

/**
 * Navigation commands only: nothing here changes or discards project data. Labels use the names on the tabs, so what a person types is
 * what they see on screen.
 */
export const PALETTE_COMMANDS: readonly PaletteCommand[] = [
  { id: "pane-sheets", label: "Drawings: Sheets & files", group: "Go to", keywords: "plans sheets files pdf dxf svg", action: { type: "pane", pane: "sheets" } },
  { id: "pane-measure", label: "Takeoff: Measure", group: "Go to", keywords: "scale calibrate run area gate marker takeoff items", action: { type: "pane", pane: "measure" } },
  { id: "pane-components", label: "Takeoff: Quantities & components", group: "Go to", keywords: "quantities components materials ai review inventory", action: { type: "pane", pane: "components" } },
  { id: "pane-sketch", label: "Design: Sketch & redesign", group: "Go to", keywords: "design sketch architectural workspace ai layout draw", action: { type: "pane", pane: "sketch" } },
  { id: "pane-model", label: "Visualise: 3D viewer", group: "Go to", keywords: "3d model viewer orbit fly walk", action: { type: "pane", pane: "model" } },
  { id: "pane-render", label: "Visualise: Renders", group: "Go to", keywords: "render image visualise", action: { type: "pane", pane: "render" } },
  { id: "pane-cost", label: "Estimate: Costs & pricing", group: "Go to", keywords: "estimate price books quote rates supplier cost worksheet", action: { type: "pane", pane: "cost" } },
  ...INDUSTRY_WORKSHEETS.map((worksheet): PaletteCommand => ({ id: `worksheet-${worksheet.id}`, label: `Estimate: ${worksheet.label} worksheet`, group: "Go to", keywords: `industry worksheet ${worksheet.keywords}`, action: { type: "worksheet", industry: worksheet.id } })),
  { id: "pane-review", label: "Checks: Review issues", group: "Go to", keywords: "checks issues review readiness", action: { type: "pane", pane: "review" } },
  { id: "pane-proof", label: "Checks: Evidence & exports", group: "Go to", keywords: "evidence export proof csv pdf", action: { type: "pane", pane: "proof" } },
  { id: "open-plan", label: "Open a drawing", group: "Do", keywords: "import upload plan pdf dxf svg", action: { type: "openPlan" } },
  { id: "settings", label: "Open Settings", group: "Do", keywords: "preferences account assistant", action: { type: "settings" } },
  { id: "shortcuts", label: "Show keyboard shortcuts", group: "Help", keywords: "keys help hotkeys keyboard", action: { type: "shortcuts" } },
];

/** The keys the studio already answers to (src/studio/shortcuts.ts), as shown to the person. */
export const KEYBOARD_SHORTCUTS: readonly { keys: string; does: string }[] = [
  { keys: "Ctrl+K (Cmd+K)", does: "Open this command list" },
  { keys: "1 to 9", does: "Go to a workspace pane in the order Overview, Sheets, Measure, Sketch, Components, Model, Render, Review, Cost" },
  { keys: "L", does: "Measure a run (length)" },
  { keys: "A", does: "Measure an area" },
  { keys: "C", does: "Count gates" },
  { keys: "K", does: "Place a marker" },
  { keys: "R", does: "Rectangle" },
  { keys: "E", does: "Circle" },
  { keys: "B", does: "Arc" },
  { keys: "N", does: "Angle" },
  { keys: "M", does: "Stop measuring (no tool)" },
  { keys: "S", does: "Turn snapping on or off" },
  { keys: "O", does: "Cycle the angle lock" },
  { keys: "Enter", does: "Finish the trace you are drawing" },
  { keys: "Esc", does: "Cancel the trace and clear the selection" },
  { keys: "Delete / Backspace", does: "Remove the last point, or the selected item" },
  { keys: "Ctrl+Z / Ctrl+Y", does: "Undo / redo a drawn change" },
];

/** Every word typed must appear in the label or its keywords; label-prefix matches come first, then label matches, then keyword matches. */
export function filterCommands(query: string, commands: readonly PaletteCommand[] = PALETTE_COMMANDS): PaletteCommand[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...commands];
  const rank = (c: PaletteCommand) => {
    const label = c.label.toLowerCase(), all = label + " " + c.keywords.toLowerCase();
    if (!words.every(w => all.includes(w))) return null;
    if (label.startsWith(words[0])) return 0;
    return words.every(w => label.includes(w)) ? 1 : 2;
  };
  return commands.map((c, i) => ({ c, i, r: rank(c) })).filter(x => x.r !== null).sort((a, b) => a.r! - b.r! || a.i - b.i).map(x => x.c);
}

/** Ctrl+K or Cmd+K, with no other modifier. */
export function isPaletteShortcut(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }): boolean {
  return (e.ctrlKey === true || e.metaKey === true) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k";
}
