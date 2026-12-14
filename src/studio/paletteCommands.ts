import type { Pane } from "./store";
import { INDUSTRY_WORKSHEETS } from "./industries/industryChoice.ts";
import type { IndustryDraftId } from "./industries/draftStorage.ts";
import { STARTER_TEMPLATES } from "./templates/starterTemplates.ts";

export type ExportPaletteTarget = "dxf" | "ifc" | "takeoff-csv" | "takeoff-xlsx" | "quote-pdf" | "drawing-pdf" | "bcf" | "evidence-manifest";
export type PresentPaletteCommand =
  | { command: "enter" }
  | { command: "time"; preset: "morning" | "midday" | "golden" | "dusk" }
  | { command: "studio-render" }
  | { command: "export-4k" }
  | { command: "record-video" };
export type ViewPaletteTarget =
  | "source-model"
  | "building-viewer"
  | "import-bim"
  | "local-study"
  | "demo-folder"
  | "architect-workspace"
  | "source-annotations";
export type CommandAction =
  | { type: "pane"; pane: Pane }
  | { type: "worksheet"; industry: IndustryDraftId }
  | { type: "export"; target: ExportPaletteTarget }
  | { type: "present"; present: PresentPaletteCommand }
  | { type: "template"; templateId: string | null }
  | { type: "view"; target: ViewPaletteTarget }
  | { type: "openPlan" }
  | { type: "settings" }
  | { type: "shortcuts" };
/** Actions that go to something in the open project; CommandPalette carries them out itself. */
export type ContentAction = { type: "document"; documentId: string } | { type: "sheet"; documentId: string; sheet: number } | { type: "run"; runId: string; sheet: number }
  | { type: "takeoffItem"; itemId: string; name: string };
export type PaletteCommand = { id: string; label: string; group: string; keywords: string; action: CommandAction | ContentAction };

/**
 * Navigation commands only: nothing here changes or discards project data. Labels use the names on the tabs, so what a person types is
 * what they see on screen.
 */
export const PALETTE_COMMANDS: readonly PaletteCommand[] = [
  { id: "pane-overview", label: "Project overview", group: "Go to", keywords: "overview home start summary project glance", action: { type: "pane", pane: "overview" } },
  { id: "pane-sheets", label: "Drawings: Sheets & files", group: "Go to", keywords: "plans sheets files pdf dxf svg", action: { type: "pane", pane: "sheets" } },
  { id: "pane-measure", label: "Takeoff: Measure", group: "Go to", keywords: "scale calibrate run area gate marker takeoff items count counting length perimeter snap angle rectangle circle arc", action: { type: "pane", pane: "measure" } },
  { id: "pane-components", label: "Takeoff: Quantities & components", group: "Go to", keywords: "quantities components materials ai review inventory", action: { type: "pane", pane: "components" } },
  { id: "pane-sketch", label: "Design: Sketch & redesign", group: "Go to", keywords: "design sketch architectural workspace ai layout draw wall walls roof slab room rooms opening door window floor elevation building", action: { type: "pane", pane: "sketch" } },
  { id: "pane-model", label: "Visualise: 3D viewer", group: "Go to", keywords: "3d model viewer orbit fly walk", action: { type: "pane", pane: "model" } },
  { id: "pane-render", label: "Visualise: Renders", group: "Go to", keywords: "render image visualise", action: { type: "pane", pane: "render" } },
  { id: "pane-cost", label: "Estimate: Costs & pricing", group: "Go to", keywords: "estimate price books quote invoice rates supplier cost worksheet", action: { type: "pane", pane: "cost" } },
  ...INDUSTRY_WORKSHEETS.map((worksheet): PaletteCommand => ({ id: `worksheet-${worksheet.id}`, label: `Estimate: ${worksheet.label} worksheet`, group: "Go to", keywords: `industry worksheet ${worksheet.keywords}`, action: { type: "worksheet", industry: worksheet.id } })),
  { id: "pane-review", label: "Checks: Review issues", group: "Go to", keywords: "checks issues review readiness", action: { type: "pane", pane: "review" } },
  { id: "pane-proof", label: "Checks: Evidence & exports", group: "Go to", keywords: "evidence export proof csv pdf", action: { type: "pane", pane: "proof" } },
  // Views
  { id: "view-architect-workspace", label: "View: Architectural design workspace", group: "Views", keywords: "view design cad walls plan 3d elevation", action: { type: "view", target: "architect-workspace" } },
  { id: "view-source-annotations", label: "View: Source plan annotations", group: "Views", keywords: "view source sketch manual layer overlay", action: { type: "view", target: "source-annotations" } },
  { id: "view-building-viewer", label: "View: 3D Building & Present viewer", group: "Views", keywords: "view 3d building orbit walk fly visualise", action: { type: "view", target: "building-viewer" } },
  { id: "view-source-model", label: "View: Source-linked 3D components", group: "Views", keywords: "view source linked components 3d model", action: { type: "view", target: "source-model" } },
  { id: "view-import-bim", label: "View: Import 3D / BIM model", group: "Views", keywords: "view import ifc glb obj step bim 3d", action: { type: "view", target: "import-bim" } },
  { id: "view-local-study", label: "View: Local Python facade study", group: "Views", keywords: "view local study facade python preset", action: { type: "view", target: "local-study" } },
  { id: "view-demo-folder", label: "View: Demo folder (Engineering & Reference 3D)", group: "Views", keywords: "view demo sample reference engineering 3d", action: { type: "view", target: "demo-folder" } },
  // Present Mode commands
  { id: "present-mode", label: "Present Mode: Enter 3D presentation", group: "Present Mode", keywords: "present mode showcase lighting materials scenes 3d", action: { type: "present", present: { command: "enter" } } },
  { id: "present-time-morning", label: "Present Mode: Coastal Morning lighting (08:30)", group: "Present Mode", keywords: "present mode time lighting morning sun coastal", action: { type: "present", present: { command: "time", preset: "morning" } } },
  { id: "present-time-midday", label: "Present Mode: Crisp Daylight lighting (12:30)", group: "Present Mode", keywords: "present mode time lighting midday daylight noon", action: { type: "present", present: { command: "time", preset: "midday" } } },
  { id: "present-time-golden", label: "Present Mode: Golden Hour lighting (16:45)", group: "Present Mode", keywords: "present mode time lighting golden hour sunset warm", action: { type: "present", present: { command: "time", preset: "golden" } } },
  { id: "present-time-dusk", label: "Present Mode: Architectural Dusk lighting (18:15)", group: "Present Mode", keywords: "present mode time lighting dusk blue hour twilight night", action: { type: "present", present: { command: "time", preset: "dusk" } } },
  { id: "present-studio-render", label: "Present Mode: Studio Render (16× PBR still)", group: "Present Mode", keywords: "present mode studio render 16x pbr still ssao export", action: { type: "present", present: { command: "studio-render" } } },
  { id: "present-export-4k", label: "Present Mode: Export 4K Still (3840×2160)", group: "Present Mode", keywords: "present mode export 4k still png highres", action: { type: "present", present: { command: "export-4k" } } },
  { id: "present-record-video", label: "Present Mode: Record Walkthrough Video", group: "Present Mode", keywords: "present mode record walkthrough video webm movie", action: { type: "present", present: { command: "record-video" } } },
  // Templates
  { id: "template-picker", label: "Templates: Browse all starter templates", group: "Templates", keywords: "template starter preset design blank start", action: { type: "template", templateId: null } },
  ...STARTER_TEMPLATES.map((t): PaletteCommand => ({
    id: `template-${t.id}`,
    label: `Template: ${t.title}`,
    group: "Templates",
    keywords: `template starter ${t.category} ${t.examples.join(" ")}`,
    action: { type: "template", templateId: t.id },
  })),
  // Exports
  { id: "export-dxf", label: "Export DXF (Design)", group: "Export", keywords: "export dxf cad drawing design download", action: { type: "export", target: "dxf" } },
  { id: "export-ifc", label: "Export IFC (Design)", group: "Export", keywords: "export ifc bim 3d model design download", action: { type: "export", target: "ifc" } },
  { id: "export-takeoff-csv", label: "Export Takeoff CSV", group: "Export", keywords: "export csv takeoff quantities measure summary spreadsheet download", action: { type: "export", target: "takeoff-csv" } },
  { id: "export-takeoff-xlsx", label: "Export Takeoff XLSX", group: "Export", keywords: "export xlsx excel takeoff quantities measure spreadsheet download", action: { type: "export", target: "takeoff-xlsx" } },
  { id: "export-quote-pdf", label: "Export Draft Quote PDF", group: "Export", keywords: "export quote pdf estimate draft download", action: { type: "export", target: "quote-pdf" } },
  { id: "export-drawing-pdf", label: "Export Drawing Sheet PDF", group: "Export", keywords: "export drawing sheet pdf vector design download", action: { type: "export", target: "drawing-pdf" } },
  { id: "export-bcf", label: "Export BCF issues", group: "Export", keywords: "export bcf issues coordination design download", action: { type: "export", target: "bcf" } },
  { id: "export-evidence-manifest", label: "Export Proof Evidence Manifest JSON", group: "Export", keywords: "export proof evidence manifest json download", action: { type: "export", target: "evidence-manifest" } },
  { id: "open-plan", label: "Open a drawing", group: "Do", keywords: "import upload plan pdf dxf svg", action: { type: "openPlan" } },
  { id: "settings", label: "Open Settings", group: "Do", keywords: "preferences account assistant theme skin appearance cream charcoal colour colours", action: { type: "settings" } },
  { id: "shortcuts", label: "Show keyboard shortcuts", group: "Help", keywords: "keys help hotkeys keyboard", action: { type: "shortcuts" } },
];

/**
 * The nine screens keys 1 to 9 open, in the order of PANES (Studio.tsx), named as the navigation names them (WorkflowNavigation.tsx: the tab, then the sub-tab).
 * A test pins the order and the names to those two files, so the list cannot go back to the old pane names (Overview, Sheets, Sketch, Model...).
 */
export const SCREEN_KEYS: readonly { pane: Pane; name: string }[] = [
  { pane: "overview", name: "Project overview" },
  { pane: "sheets", name: "Drawings > Sheets & files" },
  { pane: "measure", name: "Takeoff > Measure" },
  { pane: "sketch", name: "Design > Sketch & redesign" },
  { pane: "components", name: "Takeoff > Quantities & components" },
  { pane: "model", name: "Visualise > 3D viewer" },
  { pane: "render", name: "Visualise > Renders" },
  { pane: "review", name: "Checks > Review issues" },
  { pane: "cost", name: "Estimate > Costs & pricing" },
];

const NEEDS_SCALE = "; needs a locked scale (without one the key opens Measure and picks no tool)";

/**
 * The keys the studio already answers to (src/studio/shortcuts.ts, canvasKeyboard.ts, orbitKeyboard.ts, FirstPersonNavigation.ts), as shown to the person.
 * Tests pin the screen names and order, the letters that need a locked scale, and the canvas and 3D keys to the code that handles them.
 */
export const KEYBOARD_SHORTCUTS: readonly { keys: string; does: string }[] = [
  { keys: "Ctrl+K (Cmd+K)", does: "Open this command list" },
  { keys: "1 to 9", does: "Go to a screen: " + SCREEN_KEYS.map((s, i) => `${i + 1} ${s.name}`).join(", ") + ". Checks > Evidence & exports has no key: find it in the command list." },
  { keys: "L", does: "Measure a run (length)" + NEEDS_SCALE },
  { keys: "A", does: "Measure an area" + NEEDS_SCALE },
  { keys: "C", does: "Count gates" + NEEDS_SCALE },
  { keys: "K", does: "Place a marker" + NEEDS_SCALE },
  { keys: "R", does: "Rectangle" + NEEDS_SCALE },
  { keys: "E", does: "Circle" + NEEDS_SCALE },
  { keys: "B", does: "Arc" + NEEDS_SCALE },
  { keys: "N", does: "Angle" + NEEDS_SCALE },
  { keys: "M", does: "Stop measuring (no tool)" },
  { keys: "S", does: "Turn snapping on or off" },
  { keys: "O", does: "Cycle the angle lock" },
  { keys: "Enter", does: "Finish the trace you are drawing" },
  { keys: "Esc", does: "Cancel the trace and clear the selection" },
  { keys: "Delete / Backspace", does: "Remove the last point, or the selected item" },
  { keys: "Ctrl+Z / Ctrl+Y", does: "Undo / redo a drawn change" },
  { keys: "Arrow keys (plan focused)", does: "Move the cross-hair; Shift for a larger step, Alt for one pixel" },
  { keys: "Enter (plan focused)", does: "Place a point at the cross-hair, as a click there would; Enter again finishes the shape" },
  { keys: "Esc (plan focused)", does: "Take the cross-hair away" },
  { keys: "Arrow keys, Shift + arrow keys, + and -, Home or 0 (3D view focused)", does: "Pan, orbit, zoom in and out, fit the model" },
  { keys: "W A S D (walking in 3D)", does: "Walk or fly; Shift goes faster" },
];

/** The words of a text, lower-cased, each without leading punctuation (so "(length)" is "length)"), in any script. */
const wordsOf = (text: string) => text.toLowerCase().split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+/u, "")).filter(Boolean);

/**
 * Every word typed must match the START of a word in the label or its keywords (so "count" no longer finds Settings through "account", and "ricing" finds nothing); punctuation words such as "&" are ignored.
 * Label-prefix matches come first, then matches whose words are all in the label, then keyword matches.
 */
export function filterCommands(query: string, commands: readonly PaletteCommand[] = PALETTE_COMMANDS): PaletteCommand[] {
  const words = wordsOf(query);
  if (!words.length) return [...commands];
  const rank = (c: PaletteCommand) => {
    const label = c.label.toLowerCase(), labelWords = wordsOf(label), keywordWords = wordsOf(c.keywords);
    const inLabel = (w: string) => labelWords.some((l) => l.startsWith(w));
    if (!words.every((w) => inLabel(w) || keywordWords.some((k) => k.startsWith(w)))) return null;
    if (label.startsWith(words[0])) return 0;
    if (c.group === "Templates") return words.every(inLabel) ? 3 : 4;
    return words.every(inLabel) ? 1 : 2;
  };
  return commands.map((c, i) => ({ c, i, r: rank(c) })).filter((x) => x.r !== null).sort((a, b) => a.r! - b.r! || a.i - b.i).map((x) => x.c);
}

/**
 * Ctrl+K or Cmd+K, with no other modifier, on any keyboard layout. The typed Latin letter k wins wherever its key is (QWERTY, AZERTY, Dvorak,
 * where k is on the physical V key). The physical K key counts only when the layout types a single character that is not a Latin letter on it
 * (Russian, Hebrew, Greek: Ctrl+Z already works that way in shortcuts.ts) or the browser cannot name the character; on Dvorak the physical K key
 * types t, and Ctrl+T stays the browser's.
 */
export function isPaletteShortcut(e: { key: string; code?: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }): boolean {
  if (!(e.ctrlKey === true || e.metaKey === true) || e.altKey || e.shiftKey) return false;
  if (e.key.toLowerCase() === "k") return true;
  return e.code === "KeyK" && (e.key === "Unidentified" || (e.key.length === 1 && !/[a-z]/i.test(e.key)));
}

/** What the open project holds, in the shape the command list needs (U-02). */
export type ProjectContent = {
  documents: readonly { id: string; name: string; source: string }[];
  activeDocumentId?: string | null;
  /** Sheets of the open drawing as Drawings names them; archived (removed) sheets are left out. */
  sheets: readonly { pageIndex: number; name: string; archived?: boolean }[];
  runs: readonly { id: string; label: string; sheet: number; lengthM: number }[];
  takeoffItems: readonly { id: string; name: string; kind: string }[];
};

const IN_PROJECT = "In this project";

/** Drawings (not the bundled sample), the open drawing's sheets, measured runs and takeoff items, each as a command that goes to it. */
export function projectCommands(content: ProjectContent): PaletteCommand[] {
  const drawings = content.documents.filter((d) => d.source !== "sample");
  const active = drawings.find((d) => d.id === content.activeDocumentId);
  return [
    ...drawings.map((d): PaletteCommand => ({ id: `document-${d.id}`, label: `Drawing: ${d.name}`, group: IN_PROJECT, keywords: "drawing plan file", action: { type: "document", documentId: d.id } })),
    ...(active ? content.sheets.filter((p) => !p.archived).map((p): PaletteCommand => ({
      id: `sheet-${active.id}-${p.pageIndex}`, label: `Sheet: ${p.name} (${active.name}, page ${p.pageIndex + 1})`, group: IN_PROJECT, keywords: "sheet page",
      action: { type: "sheet", documentId: active.id, sheet: p.pageIndex },
    })) : []),
    ...content.runs.map((r): PaletteCommand => ({
      id: `run-${r.id}`, label: `Measured run: ${r.label} (${r.lengthM.toFixed(2)} m, sheet ${r.sheet + 1})`, group: IN_PROJECT, keywords: "run length measured",
      action: { type: "run", runId: r.id, sheet: r.sheet },
    })),
    ...content.takeoffItems.map((t): PaletteCommand => ({
      id: `item-${t.id}`, label: `Takeoff item: ${t.name} (${t.kind})`, group: IN_PROJECT, keywords: "takeoff item",
      action: { type: "takeoffItem", itemId: t.id, name: t.name },
    })),
  ];
}

/** The list for what is typed: screens and actions first, then project content. Content shows only once something is typed. */
export function searchCommands(query: string, content?: ProjectContent): PaletteCommand[] {
  const screens = filterCommands(query);
  if (!query.trim() || !content) return screens;
  return [...screens, ...filterCommands(query, projectCommands(content))];
}
