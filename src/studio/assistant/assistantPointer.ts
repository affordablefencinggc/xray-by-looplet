import { create } from "zustand";
import { browserSingleton } from "../browserSingleton.ts";
import { plainToolNames } from "./toolReceipt.ts";
import {
  PRIVACY_SCREENS,
  getFrameFinish,
  getGlassStyle,
} from "../architecturalGlass.ts";
import type { ArchitectProject, Point } from "../architect/model.ts";
import { resolveServicePoint } from "../architect/servicePoints.ts";

export type PointerCancelToken = {
  readonly aborted: boolean;
  addEventListener?(type: "abort", listener: () => void, options?: { once?: boolean }): void;
  removeEventListener?(type: "abort", listener: () => void): void;
};

export type PointerPhase = "idle" | "thinking" | "tool" | "done";

export type PointerTargetKind =
  | "workspace"
  | "nav-tab"
  | "design-2d"
  | "viewer-3d"
  | "drawings"
  | "takeoff"
  | "estimate"
  | "checks"
  | "render"
  | "header";

export type PointerPoint = { x: number; y: number };

export type PointerActionPlan = {
  label: string;
  target: PointerTargetKind;
  targetPane: string | null;
  preClickTool: DraftingToolName | null;
  waypoints: PointerPoint[];
};

export type DraftingToolName =
  | "wall"
  | "door"
  | "window"
  | "skylight"
  | "slab"
  | "roof"
  | "stair"
  | "column"
  | "beam"
  | "balustrade"
  | "footing"
  | "truss"
  | "service-point"
  | "room"
  | "line"
  | "circle"
  | "polyline";

export type DraftingStep =
  | {
      entityId: string;
      levelId: string;
      tool: DraftingToolName;
      label: string;
      kind: "stroke";
      from: Point;
      to: Point;
      lengthMm: number;
    }
  | {
      entityId: string;
      levelId: string;
      tool: DraftingToolName;
      label: string;
      kind: "polygon";
      points: Point[];
    }
  | {
      entityId: string;
      levelId: string;
      tool: DraftingToolName;
      label: string;
      kind: "point";
      at: Point;
    };

export type DraftingScript = {
  levelId: string;
  mode?: "draw" | "edit";
  steps: DraftingStep[];
  /** Extra entity IDs beyond the animated step cap, revealed cleanly when playback ends. */
  tailIds: string[];
};

export type ActiveDraftingState = {
  levelId: string;
  activeTool: DraftingToolName | null;
  /** Non-null during the brief sub-phase when the cursor moves up to click a real toolbar button. */
  toolbarClickTool: DraftingToolName | null;
  /** Exact SVG world-space mm position the cursor tracks during live drafting. */
  worldCursor: Point | null;
  /** True while smoothly dragging along a stroke/polygon edge (60 fps, no CSS lag). */
  tracking: boolean;
  /** Live rubber-band line rendered in the SVG plan as the AI draws a wall/beam/line. */
  activeStroke: { from: Point; tip: Point; currentLengthMm: number; targetLengthMm: number } | null;
  /** Live dashed polygon trace rendered in the SVG plan as the AI draws a slab/roof/polyline. */
  activePolygon: { points: Point[]; tip: Point } | null;
  /** Live placement reticle rendered in the SVG plan as the AI places a door/window/column/room. */
  activePoint: { at: Point; label: string } | null;
  /** Entity IDs not yet visually revealed; purely visual (never mutates committed design). */
  hiddenIds: ReadonlySet<string>;
  stepIndex: number;
  totalSteps: number;
};

export type FormInteractionKind = "click" | "type" | "select" | "check" | "submit";

export type FormPointerStep = {
  /** CSS selector (comma-separated fallbacks supported) for the real form control on screen. */
  selector: string;
  kind: FormInteractionKind;
  label: string;
  valuePreview?: string;
  durationMs?: number;
};

export type PointerFeedEntry = {
  id: number;
  label: string;
  coords?: string;
  status: "active" | "done";
};

export type ActiveFormAction = {
  selector: string;
  kind: FormInteractionKind;
  label: string;
  valuePreview?: string;
  typing: boolean;
  stepIndex: number;
  totalSteps: number;
};

export type AssistantPointerState = {
  /** User preference: true by default so the live assistant mouse is always visible while working unless hidden. */
  visible: boolean;
  /** True while a live assistant turn is running or briefly settling on completion. */
  active: boolean;
  phase: PointerPhase;
  providerLabel: string;
  toolName: string | null;
  label: string;
  target: PointerTargetKind;
  targetPane: string | null;
  preClickTool: DraftingToolName | null;
  waypoints: PointerPoint[];
  clicking: boolean;
  clickNonce: number;
  actionNonce: number;
  /** Live stroke-by-stroke CAD drafting playback, null when idle or cancelled. */
  drafting: ActiveDraftingState | null;
  /** Active form-field glide/click/typing choreography targeting a concrete DOM form control. */
  formAction: ActiveFormAction | null;
  /** Compact running dot-point action feed shown along the side while the AI works. */
  actionFeed: PointerFeedEntry[];
  /** Set when the LLM finishes its turn while live drafting animation is still concluding. */
  finishPending: boolean;
  setVisible: (visible: boolean) => void;
  toggleVisible: () => void;
  startTurn: (providerLabel?: string) => void;
  notifyToolStart: (toolName: string, args?: Record<string, unknown>) => void;
  notifyToolEnd: (toolName: string, failed?: boolean) => void;
  focusFormField: (step: FormPointerStep, stepIndex?: number, totalSteps?: number) => void;
  clearFormAction: () => void;
  choreographFormSequence: (
    steps: readonly FormPointerStep[],
    cancel?: PointerCancelToken,
  ) => Promise<void>;
  choreographToolPreAction: (
    toolName: string,
    args?: Record<string, unknown>,
    cancel?: PointerCancelToken,
  ) => Promise<void>;
  choreographToolPostAction: (
    toolName: string,
    failed?: boolean,
    cancel?: PointerCancelToken,
  ) => Promise<void>;
  waitForDraftingPlayback: (cancel?: PointerCancelToken) => Promise<void>;
  startDraftingPlayback: (script: DraftingScript) => boolean;
  cancelDraftingPlayback: () => void;
  finishTurn: (stopped?: boolean) => void;
  reset: () => void;
};

export const ASSISTANT_POINTER_STORAGE_KEY = "xray:assistant-pointer-visible:v1";

const MAX_ANIMATED_DRAFTING_STEPS = 32;
const MAX_DRAFTING_TOTAL_MS = 8500;

const PANE_LABELS: Readonly<Record<string, string>> = {
  overview: "Project overview",
  sheets: "Drawings",
  measure: "Takeoff",
  components: "Quantities",
  sketch: "Design",
  model: "3D viewer",
  render: "Renders",
  cost: "Estimate",
  review: "Checks",
  proof: "Evidence",
};

const PANE_TO_WORKFLOW_TAB: Readonly<Record<string, string>> = {
  sheets: "Drawings",
  measure: "Takeoff",
  components: "Takeoff",
  sketch: "Design",
  model: "Visualise",
  render: "Visualise",
  cost: "Estimate",
  review: "Checks",
  proof: "Checks",
};

const TOOL_TARGETS: Readonly<Record<string, { target: PointerTargetKind; verb: string }>> = {
  navigate_workspace: { target: "nav-tab", verb: "Opening workspace" },
  read_architect_design: { target: "design-2d", verb: "Inspecting design" },
  draw_architect_elements: { target: "design-2d", verb: "Drawing design elements" },
  edit_architect_elements: { target: "design-2d", verb: "Editing design elements" },
  build_design_from_plan_trace: { target: "design-2d", verb: "Tracing plan into design" },
  undo_architect_change: { target: "design-2d", verb: "Undoing design edit" },
  control_draftsman: { target: "design-2d", verb: "Driving Magic Pencil" },
  read_draftsman_status: { target: "design-2d", verb: "Checking Magic Pencil" },
  show_design_in_model: { target: "viewer-3d", verb: "Showing design in 3D" },
  hide_designed_model: { target: "viewer-3d", verb: "Returning to 3D source model" },
  read_source_building: { target: "viewer-3d", verb: "Inspecting 3D building" },
  capture_workspace_image: { target: "viewer-3d", verb: "Capturing 3D view" },
  generate_render_visualisation: { target: "render", verb: "Generating render illustration" },
  read_source_geometry: { target: "drawings", verb: "Reading PDF coordinates" },
  prepare_source_room: { target: "drawings", verb: "Preparing room overlay" },
  read_source_sheets: { target: "drawings", verb: "Reading sheet register" },
  manage_source_sheet: { target: "drawings", verb: "Organising drawing sheet" },
  read_assistant_file: { target: "drawings", verb: "Reading attached file" },
  calibrate_source_sheet: { target: "takeoff", verb: "Calibrating sheet scale" },
  trace_takeoff_run: { target: "takeoff", verb: "Tracing takeoff run" },
  review_takeoff_item: { target: "takeoff", verb: "Reviewing takeoff item" },
  remove_takeoff_trace: { target: "takeoff", verb: "Removing takeoff trace" },
  read_takeoff_evidence: { target: "takeoff", verb: "Reading takeoff evidence" },
  read_price_books: { target: "estimate", verb: "Reading price books" },
  import_price_book: { target: "estimate", verb: "Importing price book" },
  add_priced_line: { target: "estimate", verb: "Adding priced estimate line" },
  update_site_survey: { target: "design-2d", verb: "Updating site survey" },
  create_bcf_issue: { target: "design-2d", verb: "Creating BCF issue" },
  run_mep_coordination: { target: "design-2d", verb: "Coordinating MEP services & risers" },
  generate_parametric_tower: { target: "design-2d", verb: "Generating parametric tower" },
  run_structural_analysis: { target: "design-2d", verb: "Running structural physics analysis" },
  run_code_compliance_audit: { target: "design-2d", verb: "Auditing NCC egress & accessibility" },
  run_qs_cost_plan: { target: "estimate", verb: "Computing AIQS elemental cost plan" },
  update_scope_checklist: { target: "checks", verb: "Updating scope checklist" },
  add_project_memory_note: { target: "workspace", verb: "Saving project memory" },
  calculate_draft_roof_area: { target: "estimate", verb: "Calculating roof areas" },
  calculate_draft_roof_sheet_coverage: { target: "estimate", verb: "Calculating roof sheet coverage" },
  calculate_draft_duct_wrap: { target: "estimate", verb: "Calculating duct wrap" },
  calculate_draft_duct_material: { target: "estimate", verb: "Calculating duct material" },
  classify_draft_quantities: { target: "estimate", verb: "Classifying quantities" },
  calculate_draft_plumbing: { target: "estimate", verb: "Calculating plumbing takeoff" },
  search_standards_library: { target: "checks", verb: "Checking NCC standards" },
  save_project: { target: "header", verb: "Saving project" },
  capture_project_backup: { target: "header", verb: "Saving workspace backup" },
  export_design_file: { target: "header", verb: "Exporting design file" },
  web_search: { target: "workspace", verb: "Searching the web" },
  read_project_context: { target: "workspace", verb: "Reading project context" },
  read_workbench_structure: { target: "workspace", verb: "Inspecting workspace" },
  read_workflow_route: { target: "workspace", verb: "Checking workflow route" },
  read_work_packet: { target: "workspace", verb: "Reading task record" },
  read_work_packet_event: { target: "workspace", verb: "Reading task history" },
};

export function workflowTabForPane(pane: string | null | undefined): string | null {
  if (!pane) return null;
  return PANE_TO_WORKFLOW_TAB[pane] ?? null;
}

export function readPointerVisibility(
  storage: Pick<Storage, "getItem"> | null | undefined = typeof localStorage === "undefined" ? null : localStorage,
): boolean {
  if (!storage) return true;
  try {
    const raw = storage.getItem(ASSISTANT_POINTER_STORAGE_KEY);
    if (raw === "false" || raw === "0" || raw === "hidden") return false;
    return true;
  } catch {
    return true;
  }
}

export function writePointerVisibility(
  visible: boolean,
  storage: Pick<Storage, "setItem"> | null | undefined = typeof localStorage === "undefined" ? null : localStorage,
): void {
  if (!storage) return;
  try {
    storage.setItem(ASSISTANT_POINTER_STORAGE_KEY, visible ? "true" : "false");
  } catch {
    // Non-fatal: keep in-memory toggle state even if browser storage is full.
  }
}

const finiteNum = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function pushPoint(bucket: PointerPoint[], x: unknown, y: unknown) {
  const nx = finiteNum(x);
  const ny = finiteNum(y);
  if (nx !== null && ny !== null) bucket.push({ x: nx, y: ny });
}

function ptDist(a: Point, b: Point): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function formatMm(mm: number): string {
  const rounded = Math.round(Math.max(0, mm));
  return `${rounded.toLocaleString("en-AU")} mm`;
}

/**
 * Orders wall segments into connected chains so the AI cursor drafts walls
 * continuously corner-to-corner like an architect instead of hopping across the plan.
 */
function orderWallChain(
  walls: Array<{ id: string; a: Point; b: Point }>,
): Array<{ id: string; from: Point; to: Point; lengthMm: number }> {
  if (walls.length <= 1) {
    return walls.map((w) => ({ id: w.id, from: w.a, to: w.b, lengthMm: ptDist(w.a, w.b) }));
  }
  const remaining = walls.slice();
  const ordered: Array<{ id: string; from: Point; to: Point; lengthMm: number }> = [];
  const first = remaining.shift()!;
  ordered.push({ id: first.id, from: first.a, to: first.b, lengthMm: ptDist(first.a, first.b) });
  let curEnd: Point = first.b;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestReverse = false;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const w = remaining[i]!;
      const da = ptDist(curEnd, w.a);
      const db = ptDist(curEnd, w.b);
      if (da < bestDist) {
        bestDist = da;
        bestIdx = i;
        bestReverse = false;
      }
      if (db < bestDist) {
        bestDist = db;
        bestIdx = i;
        bestReverse = true;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    const from = bestReverse ? picked!.b : picked!.a;
    const to = bestReverse ? picked!.a : picked!.b;
    ordered.push({ id: picked!.id, from, to, lengthMm: ptDist(from, to) });
    curEnd = to;
  }
  return ordered;
}

/**
 * Builds an ordered, exact-world-coordinate drafting script from the real committed
 * ArchitectProject entities on the active level so the Live Assistant mouse can
 * click each CAD tool button and draw walls, openings, slabs, roofs, and rooms in-place.
 */
export function buildDraftingScript(
  project: ArchitectProject,
  entityIds: readonly string[],
  preferredLevelId?: string | null,
  mode: "draw" | "edit" = "draw",
): DraftingScript {
  const wanted = new Set(entityIds.filter((id) => typeof id === "string" && id.length > 0));
  const fallbackLevel = preferredLevelId || project.levels[0]?.id || "";
  if (wanted.size === 0 || !fallbackLevel) {
    return { levelId: fallbackLevel, mode, steps: [], tailIds: [] };
  }

  const wallById = new Map(project.walls.map((w) => [w.id, w]));

  // Count wanted entities per level so if the assistant built on a specific level we match it.
  const levelCounts = new Map<string, number>();
  const bump = (lvl: string | undefined) => {
    if (!lvl) return;
    levelCounts.set(lvl, (levelCounts.get(lvl) ?? 0) + 1);
  };
  for (const w of project.walls) if (wanted.has(w.id)) bump(w.levelId);
  for (const op of project.openings) {
    if (!wanted.has(op.id)) continue;
    const host = wallById.get(op.wallId);
    if (host) bump(host.levelId);
  }
  for (const s of project.slabs) if (wanted.has(s.id)) bump(s.levelId);
  for (const r of project.roofs) if (wanted.has(r.id)) bump(r.levelId);
  for (const c of project.columns ?? []) if (wanted.has(c.id)) bump(c.levelId);
  for (const b of project.beams ?? []) if (wanted.has(b.id)) bump(b.levelId);
  for (const st of project.stairs ?? []) if (wanted.has(st.id)) bump(st.levelId);
  for (const el of project.elevators ?? []) if (wanted.has(el.id)) bump(el.levelId);
  for (const bal of project.balustrades ?? []) if (wanted.has(bal.id)) bump(bal.levelId);
  for (const sk of project.skylights ?? []) if (wanted.has(sk.id)) bump(sk.levelId);
  for (const ft of project.footings ?? []) if (wanted.has(ft.id)) bump(ft.levelId);
  for (const tr of project.trusses ?? []) if (wanted.has(tr.id)) bump(tr.levelId);
  for (const sp of project.servicePoints ?? []) if (wanted.has(sp.id)) bump(sp.levelId);
  for (const rt of project.roomTags) if (wanted.has(rt.id)) bump(rt.levelId);
  for (const ln of project.lines) if (wanted.has(ln.id)) bump(ln.levelId);
  for (const ci of project.circles) if (wanted.has(ci.id)) bump(ci.levelId);
  for (const pl of project.polylines ?? []) if (wanted.has(pl.id)) bump(pl.levelId);

  const orderedLevels: string[] = [];
  if (levelCounts.size > 0) {
    const byElevation = project.levels
      .filter((lvl) => (levelCounts.get(lvl.id) ?? 0) > 0)
      .sort((a, b) => a.elevation - b.elevation)
      .map((lvl) => lvl.id);
    for (const id of byElevation) orderedLevels.push(id);
    for (const id of levelCounts.keys()) {
      if (!orderedLevels.includes(id)) orderedLevels.push(id);
    }
  } else {
    orderedLevels.push(fallbackLevel);
  }
  const targetLevel = orderedLevels[0] ?? fallbackLevel;

  const allSteps: DraftingStep[] = [];

  for (const currentLevel of orderedLevels) {
    // 1. Walls (chained corner-to-corner)
    const levelWalls = project.walls.filter((w) => w.levelId === currentLevel && wanted.has(w.id));
    const levelWallById = new Map(levelWalls.map((w) => [w.id, w]));
    for (const w of orderWallChain(levelWalls)) {
      const srcWall = levelWallById.get(w.id);
      const bulge = srcWall?.bulgeMm && Math.abs(srcWall.bulgeMm) >= 5 ? Math.round(Math.abs(srcWall.bulgeMm)) : 0;
      const prefix = mode === "edit" ? "Edit Wall" : "Wall";
      const wallLabel = bulge > 0 ? `${prefix} · Arc ${formatMm(bulge)}` : `${prefix} · ${formatMm(w.lengthMm)}`;
      allSteps.push({
        entityId: w.id,
        levelId: currentLevel,
        tool: "wall",
        label: wallLabel,
        kind: "stroke",
        from: [w.from[0], w.from[1]],
        to: [w.to[0], w.to[1]],
        lengthMm: w.lengthMm,
      });
    }

    // 2. Slabs / decks
    for (const s of project.slabs) {
      if (s.levelId !== currentLevel || !wanted.has(s.id) || s.points.length < 3) continue;
      allSteps.push({
        entityId: s.id,
        levelId: currentLevel,
        tool: "slab",
        label: `Slab · ${s.name}`,
        kind: "polygon",
        points: s.points.map((pt) => [pt[0], pt[1]] as Point),
      });
    }

    // 3. Columns & Beams
    for (const c of project.columns ?? []) {
      if (c.levelId !== currentLevel || !wanted.has(c.id)) continue;
      allSteps.push({
        entityId: c.id,
        levelId: currentLevel,
        tool: "column",
        label: `Column · ${c.name}`,
        kind: "point",
        at: [c.center[0], c.center[1]],
      });
    }
    for (const b of project.beams ?? []) {
      if (b.levelId !== currentLevel || !wanted.has(b.id)) continue;
      const len = ptDist(b.a, b.b);
      allSteps.push({
        entityId: b.id,
        levelId: currentLevel,
        tool: "beam",
        label: `Beam · ${formatMm(len)}`,
        kind: "stroke",
        from: [b.a[0], b.a[1]],
        to: [b.b[0], b.b[1]],
        lengthMm: len,
      });
    }

    // 4. Doors then Windows (exact midpoint along host wall!)
    const openingsOnLevel = project.openings
      .filter((op) => {
        if (!wanted.has(op.id)) return false;
        const host = wallById.get(op.wallId);
        return Boolean(host && host.levelId === currentLevel);
      })
      .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "door" ? -1 : 1));

    for (const op of openingsOnLevel) {
      const host = wallById.get(op.wallId);
      if (!host) continue;
      const dx = host.b[0] - host.a[0];
      const dy = host.b[1] - host.a[1];
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const t = Math.max(0.02, Math.min(0.98, (op.offset + op.width / 2) / len));
      const at: Point = [host.a[0] + dx * t, host.a[1] + dy * t];
      const isWindow = op.kind === "window";
      const finishNotes: string[] = [];
      if (op.glassStyle) {
        finishNotes.push(getGlassStyle(op.glassStyle).label);
      }
      if (op.frameFinish) {
        finishNotes.push(getFrameFinish(op.frameFinish).label);
      }
      if (op.privacyScreen && op.privacyScreen !== "none") {
        const scr = PRIVACY_SCREENS.find((s) => s.id === op.privacyScreen);
        if (scr) finishNotes.push(scr.label);
      }
      const baseNoun = isWindow ? "Window" : "Door";
      const opLabel =
        mode === "edit" && finishNotes.length > 0
          ? `${baseNoun} ${op.tag} · ${finishNotes.slice(0, 2).join(" · ")}`
          : `${mode === "edit" ? "Edit " : ""}${baseNoun} ${op.tag} · ${formatMm(op.width)}`;
      allSteps.push({
        entityId: op.id,
        levelId: currentLevel,
        tool: isWindow ? "window" : "door",
        label: opLabel,
        kind: "point",
        at,
      });
    }

    // 5. Stairs, Elevators & Balustrades
    for (const st of project.stairs ?? []) {
      if (st.levelId !== currentLevel || !wanted.has(st.id)) continue;
      allSteps.push({
        entityId: st.id,
        levelId: currentLevel,
        tool: "stair",
        label: `${st.stairKind === "fire-isolated" || st.stairKind === "scissor-fire" ? "Fire Stair" : "Stair"} · ${st.name}`,
        kind: "point",
        at: [st.origin[0], st.origin[1]],
      });
    }
    for (const el of project.elevators ?? []) {
      if (el.levelId !== currentLevel || !wanted.has(el.id)) continue;
      allSteps.push({
        entityId: el.id,
        levelId: currentLevel,
        tool: "stair",
        label: `Elevator ${el.tag} · ${el.name}`,
        kind: "point",
        at: [el.center[0], el.center[1]],
      });
    }
    for (const bal of project.balustrades ?? []) {
      if (bal.levelId !== currentLevel || !wanted.has(bal.id)) continue;
      const len = ptDist(bal.a, bal.b);
      allSteps.push({
        entityId: bal.id,
        levelId: currentLevel,
        tool: "balustrade",
        label: `Balustrade · ${formatMm(len)}`,
        kind: "stroke",
        from: [bal.a[0], bal.a[1]],
        to: [bal.b[0], bal.b[1]],
        lengthMm: len,
      });
    }

    // 6. Roofs & Skylights
    for (const r of project.roofs) {
      if (r.levelId !== currentLevel || !wanted.has(r.id) || r.points.length < 3) continue;
      allSteps.push({
        entityId: r.id,
        levelId: currentLevel,
        tool: "roof",
        label: `Roof · ${r.name}`,
        kind: "polygon",
        points: r.points.map((pt) => [pt[0], pt[1]] as Point),
      });
    }
    for (const sk of project.skylights ?? []) {
      if (sk.levelId !== currentLevel || !wanted.has(sk.id)) continue;
      allSteps.push({
        entityId: sk.id,
        levelId: currentLevel,
        tool: "skylight",
        label: `Skylight ${sk.tag}`,
        kind: "point",
        at: [sk.center[0], sk.center[1]],
      });
    }

    // 6b. Footings, Roof Trusses & Service Points
    for (const ft of project.footings ?? []) {
      if (ft.levelId !== currentLevel || !wanted.has(ft.id)) continue;
      if (ft.center) {
        allSteps.push({
          entityId: ft.id,
          levelId: currentLevel,
          tool: "footing",
          label: `Footing ${ft.tag} · ${ft.name}`,
          kind: "point",
          at: [ft.center[0], ft.center[1]],
        });
      } else if (ft.a && ft.b) {
        const len = ptDist(ft.a, ft.b);
        allSteps.push({
          entityId: ft.id,
          levelId: currentLevel,
          tool: "footing",
          label: `Footing ${ft.tag} · ${formatMm(len)}`,
          kind: "stroke",
          from: [ft.a[0], ft.a[1]],
          to: [ft.b[0], ft.b[1]],
          lengthMm: len,
        });
      }
    }
    for (const tr of project.trusses ?? []) {
      if (tr.levelId !== currentLevel || !wanted.has(tr.id)) continue;
      const len = ptDist(tr.a, tr.b);
      allSteps.push({
        entityId: tr.id,
        levelId: currentLevel,
        tool: "truss",
        label: `Truss ${tr.tag} · ${formatMm(len)}`,
        kind: "stroke",
        from: [tr.a[0], tr.a[1]],
        to: [tr.b[0], tr.b[1]],
        lengthMm: len,
      });
    }
    for (const sp of project.servicePoints ?? []) {
      if (sp.levelId !== currentLevel || !wanted.has(sp.id)) continue;
      const resolved = resolveServicePoint(project, sp);
      allSteps.push({
        entityId: sp.id,
        levelId: currentLevel,
        tool: "service-point",
        label: `${mode === "edit" ? "Move " : ""}Service ${sp.tag} · ${sp.name}`,
        kind: "point",
        at: [resolved.position[0], resolved.position[1]],
      });
    }

    // 7. Room tags
    for (const rt of project.roomTags) {
      if (rt.levelId !== currentLevel || !wanted.has(rt.id)) continue;
      allSteps.push({
        entityId: rt.id,
        levelId: currentLevel,
        tool: "room",
        label: `Room · ${rt.name}`,
        kind: "point",
        at: [rt.point[0], rt.point[1]],
      });
    }

    // 8. Reference lines, circles & polylines
    for (const ln of project.lines) {
      if (ln.levelId !== currentLevel || !wanted.has(ln.id)) continue;
      const len = ptDist(ln.a, ln.b);
      allSteps.push({
        entityId: ln.id,
        levelId: currentLevel,
        tool: "line",
        label: `Line · ${formatMm(len)}`,
        kind: "stroke",
        from: [ln.a[0], ln.a[1]],
        to: [ln.b[0], ln.b[1]],
        lengthMm: len,
      });
    }
    for (const ci of project.circles) {
      if (ci.levelId !== currentLevel || !wanted.has(ci.id)) continue;
      allSteps.push({
        entityId: ci.id,
        levelId: currentLevel,
        tool: "circle",
        label: `Circle · R${Math.round(ci.radius)} mm`,
        kind: "point",
        at: [ci.center[0], ci.center[1]],
      });
    }
    for (const pl of project.polylines ?? []) {
      if (pl.levelId !== currentLevel || !wanted.has(pl.id) || pl.points.length < 2) continue;
      allSteps.push({
        entityId: pl.id,
        levelId: currentLevel,
        tool: "polyline",
        label: "Polyline",
        kind: "polygon",
        points: pl.points.map((pt) => [pt[0], pt[1]] as Point),
      });
    }
  }

  const steps = allSteps.slice(0, MAX_ANIMATED_DRAFTING_STEPS);
  const tailIds = allSteps.slice(MAX_ANIMATED_DRAFTING_STEPS).map((s) => s.entityId);

  return { levelId: targetLevel, mode, steps, tailIds };
}

/**
 * Produces a read-only visual projection of the ArchitectProject with not-yet-drawn
 * entity IDs filtered out so BOTH the 2D plan and live 3D viewer construct wall-by-wall
 * and storey-by-storey in lockstep with the assistant's on-screen mouse cursor.
 */
export function filterProjectForDrafting(
  project: ArchitectProject,
  hiddenIds: ReadonlySet<string> | null | undefined,
): ArchitectProject {
  if (!hiddenIds || hiddenIds.size === 0) return project;
  const keep = <T extends { id: string }>(items: T[]) => items.filter((item) => !hiddenIds.has(item.id));
  const walls = keep(project.walls);
  const visibleWallIds = new Set(walls.map((w) => w.id));
  return {
    ...project,
    walls,
    openings: project.openings.filter((op) => !hiddenIds.has(op.id) && visibleWallIds.has(op.wallId)),
    slabs: keep(project.slabs),
    roofs: keep(project.roofs),
    columns: project.columns ? keep(project.columns) : project.columns,
    beams: project.beams ? keep(project.beams) : project.beams,
    stairs: project.stairs ? keep(project.stairs) : project.stairs,
    elevators: project.elevators ? keep(project.elevators) : project.elevators,
    balustrades: project.balustrades ? keep(project.balustrades) : project.balustrades,
    skylights: project.skylights ? keep(project.skylights) : project.skylights,
    footings: project.footings ? keep(project.footings) : project.footings,
    trusses: project.trusses ? keep(project.trusses) : project.trusses,
    servicePoints: project.servicePoints ? keep(project.servicePoints) : project.servicePoints,
    roomTags: keep(project.roomTags),
    lines: keep(project.lines),
    circles: keep(project.circles),
    polylines: project.polylines ? keep(project.polylines) : project.polylines,
  };
}

/**
 * Extracts normalized [0.16..0.84] canvas waypoints from real tool arguments
 * (architectural operations, takeoff points, or PDF regions) so the cursor
 * glides along the actual geometry the assistant is authoring or reading.
 */
export function extractToolWaypoints(args?: Record<string, unknown>): PointerPoint[] {
  if (!args || typeof args !== "object") return [];

  // Normalized PDF region [x0, y0, x1, y1] in [0..1]
  if (Array.isArray(args.region) && args.region.length === 4) {
    const nums = args.region.map(finiteNum);
    if (nums.every((n): n is number => n !== null)) {
      const [x0, y0, x1, y1] = nums.map((n) => Math.max(0.08, Math.min(0.92, n)));
      return [
        { x: Number(x0.toFixed(4)), y: Number(y0.toFixed(4)) },
        { x: Number(x1.toFixed(4)), y: Number(y0.toFixed(4)) },
        { x: Number(x1.toFixed(4)), y: Number(y1.toFixed(4)) },
        { x: Number(((x0 + x1) / 2).toFixed(4)), y: Number(((y0 + y1) / 2).toFixed(4)) },
      ];
    }
  }

  const raw: PointerPoint[] = [];

  // Direct point lists (e.g. trace_takeoff_run, calibration)
  if (Array.isArray(args.points)) {
    for (const pt of args.points.slice(0, 16)) {
      if (pt && typeof pt === "object") {
        const rec = pt as Record<string, unknown>;
        pushPoint(raw, rec.x ?? rec.xMm, rec.y ?? rec.yMm);
      } else if (Array.isArray(pt) && pt.length >= 2) {
        pushPoint(raw, pt[0], pt[1]);
      }
    }
  }

  // Calibration p1/p2 or line x1/y1/x2/y2
  if (args.p1 && typeof args.p1 === "object") {
    const p1 = args.p1 as Record<string, unknown>;
    pushPoint(raw, p1.x, p1.y);
  }
  if (args.p2 && typeof args.p2 === "object") {
    const p2 = args.p2 as Record<string, unknown>;
    pushPoint(raw, p2.x, p2.y);
  }
  pushPoint(raw, args.x1 ?? args.x1Mm, args.y1 ?? args.y1Mm);
  pushPoint(raw, args.x2 ?? args.x2Mm, args.y2 ?? args.y2Mm);

  // Architectural operations (walls, rooms, columns, slabs, service points, etc.)
  if (Array.isArray(args.operations)) {
    for (const op of args.operations.slice(0, 16)) {
      if (!op || typeof op !== "object") continue;
      const rec = op as Record<string, unknown>;
      pushPoint(raw, rec.x1 ?? rec.x1Mm ?? rec.x ?? rec.xMm, rec.y1 ?? rec.y1Mm ?? rec.y ?? rec.yMm);
      pushPoint(raw, rec.x2 ?? rec.x2Mm, rec.y2 ?? rec.y2Mm);
      if (Array.isArray(rec.points)) {
        for (const pt of rec.points.slice(0, 6)) {
          if (pt && typeof pt === "object") {
            const p = pt as Record<string, unknown>;
            pushPoint(raw, p.x ?? p.xMm, p.y ?? p.yMm);
          }
        }
      }
    }
  }

  if (raw.length === 0) return [];
  if (raw.length === 1) return [{ x: 0.5, y: 0.48 }];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of raw) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);
  const pad = 0.18;
  const range = 1 - pad * 2;
  const normalized: PointerPoint[] = [];
  for (const pt of raw.slice(0, 8)) {
    const nx = spanX <= 1e-5 ? 0.5 : pad + ((pt.x - minX) / spanX) * range;
    const ny = spanY <= 1e-5 ? 0.5 : pad + ((pt.y - minY) / spanY) * range;
    const prev = normalized[normalized.length - 1];
    if (!prev || Math.hypot(nx - prev.x, ny - prev.y) > 0.03) {
      normalized.push({ x: Number(nx.toFixed(4)), y: Number(ny.toFixed(4)) });
    }
  }
  return normalized.length ? normalized : [{ x: 0.5, y: 0.48 }];
}

function defaultWaypointsForTarget(target: PointerTargetKind): PointerPoint[] {
  switch (target) {
    case "nav-tab":
    case "header":
      return [{ x: 0.5, y: 0.52 }];
    case "design-2d":
      return [{ x: 0.5, y: 0.48 }];
    case "viewer-3d":
    case "render":
      return [{ x: 0.5, y: 0.48 }];
    case "takeoff":
    case "drawings":
      return [{ x: 0.48, y: 0.46 }];
    default:
      return [{ x: 0.48, y: 0.44 }];
  }
}

function cleanSnippet(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  const compact = value.replace(/\s+/g, " ").trim();
  if (!compact) return "";
  return compact.length > maxLen ? `${compact.slice(0, maxLen - 1).trimEnd()}…` : compact;
}

function inferPreClickTool(toolName: string, args?: Record<string, unknown>): DraftingToolName | null {
  if (toolName === "build_design_from_plan_trace") return "wall";
  if (toolName !== "draw_architect_elements" && toolName !== "edit_architect_elements") return null;
  const ops = Array.isArray(args?.operations) ? args.operations : [];
  for (const op of ops) {
    if (!op || typeof op !== "object") continue;
    const kind = typeof (op as Record<string, unknown>).kind === "string" ? ((op as Record<string, unknown>).kind as string) : "";
    switch (kind) {
      case "wall":
      case "set-wall":
      case "footprint":
      case "extrude":
        return "wall";
      case "door":
        return "door";
      case "window":
      case "set-opening":
        return "window";
      case "slab":
      case "set-slab":
        return "slab";
      case "roof":
      case "set-roof":
        return "roof";
      case "stair":
        return "stair";
      case "column":
        return "column";
      case "beam":
        return "beam";
      case "balustrade":
        return "balustrade";
      case "skylight":
        return "skylight";
      case "footing":
        return "footing";
      case "truss":
        return "truss";
      case "service-point":
      case "move-service-point":
        return "service-point";
      case "room":
      case "set-room":
        return "room";
      case "line":
        return "line";
      case "circle":
        return "circle";
      case "polyline":
        return "polyline";
    }
  }
  return "wall";
}

export function resolvePointerAction(toolName: string, args?: Record<string, unknown>): PointerActionPlan {
  const known = TOOL_TARGETS[toolName];
  const target: PointerTargetKind = known?.target ?? "workspace";
  let targetPane: string | null = null;
  const preClickTool = inferPreClickTool(toolName, args);
  let label = known?.verb ?? plainToolNames(toolName.replace(/_/g, " "), [toolName]).replace(/^\w/, (c) => c.toUpperCase());

  if (toolName === "navigate_workspace") {
    const pane = typeof args?.pane === "string" ? args.pane : null;
    targetPane = pane;
    const paneName = pane ? PANE_LABELS[pane] ?? pane : "workspace";
    label = `Opening ${paneName}`;
  } else if (toolName === "draw_architect_elements" || toolName === "edit_architect_elements") {
    const count = Array.isArray(args?.operations) ? args.operations.length : 0;
    if (count > 0) {
      label = `${toolName === "draw_architect_elements" ? "Drawing" : "Editing"} ${count} ${count === 1 ? "element" : "elements"}`;
    }
  } else if (toolName === "web_search") {
    const snippet = cleanSnippet(args?.query, 34);
    if (snippet) label = `Searching: ${snippet}`;
  } else if (toolName === "read_source_geometry" || toolName === "prepare_source_room" || toolName === "calibrate_source_sheet") {
    const page = finiteNum(args?.page ?? args?.sheet);
    if (page !== null && page >= 1) {
      label = `${known?.verb ?? "Inspecting"} (sheet ${Math.round(page)})`;
    }
  } else if (toolName === "export_design_file") {
    const fmt = typeof args?.format === "string" ? args.format.toUpperCase() : "";
    if (fmt && /^[A-Z0-9]{2,8}$/.test(fmt)) label = `Exporting ${fmt}`;
  }

  const extracted = extractToolWaypoints(args);
  const waypoints = extracted.length ? extracted : defaultWaypointsForTarget(target);

  return { label, target, targetPane, preClickTool, waypoints };
}

export type FormPreMountPlan = {
  pane: string | null;
  subTabLabels: readonly string[];
  openDetailsSelector?: string;
  scrollSelector?: string;
};

/**
 * Deterministic UI pre-mount plan so the AI mouse visibly clicks the target pane,
 * sub-tab (e.g. Site & survey, BCF issues, Priced worksheet) and disclosure BEFORE
 * running field-by-field form choreography — guaranteeing visible mouse movement
 * from ANY starting screen in X-Ray.
 */
export function buildFormPreMountPlan(toolName: string): FormPreMountPlan | null {
  switch (toolName) {
    case "update_site_survey":
      return {
        pane: "sketch",
        subTabLabels: ["Architectural workspace", "Site & survey"],
        scrollSelector: ".site-survey-panel",
      };
    case "create_bcf_issue":
      return {
        pane: "sketch",
        subTabLabels: ["Architectural workspace", "BCF issues"],
        scrollSelector: ".bcf-panel",
      };
    case "add_priced_line":
      return {
        pane: "cost",
        subTabLabels: ["Priced worksheet"],
        openDetailsSelector: "details.price-typed-details",
        scrollSelector: "details.price-typed-details",
      };
    case "update_scope_checklist":
      return {
        pane: "review",
        subTabLabels: [],
        scrollSelector: ".scope-checklist",
      };
    case "add_project_memory_note":
      return {
        pane: null,
        subTabLabels: [],
        openDetailsSelector: "details.memory-card",
        scrollSelector: 'input[placeholder*="Colorbond Monument"], .memory-card',
      };
    default:
      return null;
  }
}

export function buildFormStepsForTool(
  toolName: string,
  args?: Record<string, unknown>,
): FormPointerStep[] {
  const str = (v: unknown, max = 28): string | undefined => {
    if (typeof v !== "string" && typeof v !== "number") return undefined;
    const s = String(v).trim();
    if (!s) return undefined;
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
  };

  switch (toolName) {
    case "calibrate_source_sheet": {
      const dist = str(args?.knownDistance ?? args?.distance ?? args?.lengthM ?? args?.scaleDenominator);
      const unit = str(args?.unit);
      const steps: FormPointerStep[] = [
        {
          selector: '.calibration-panel input[type="text"], .calibration-panel input[inputmode="decimal"], .calibration-panel input',
          kind: "type",
          label: dist ? `Entering distance: ${dist}` : "Entering known distance",
          valuePreview: dist,
        },
      ];
      if (unit) {
        steps.push({
          selector: ".calibration-panel select",
          kind: "select",
          label: `Selecting unit: ${unit}`,
          valuePreview: unit,
        });
      }
      steps.push({
        selector: '.calibration-panel button.primary, .calibration-panel button[type="submit"], .calibration-panel button',
        kind: "submit",
        label: "Locking sheet scale",
      });
      return steps;
    }
    case "import_price_book": {
      const supplier = str(args?.supplier ?? args?.name);
      return [
        {
          selector: 'input[aria-label*="Supplier"], input[placeholder*="Supplier"], .price-books input[type="text"]',
          kind: "type",
          label: supplier ? `Entering supplier: ${supplier}` : "Filling price book details",
          valuePreview: supplier,
        },
        {
          selector: 'select[aria-label*="tax" i], select[aria-label*="Tax" i], [data-testid="project-tax-mode"]',
          kind: "select",
          label: "Setting tax basis",
        },
        {
          selector: '.price-books button.primary, .price-actions button.primary',
          kind: "submit",
          label: "Saving price book",
        },
      ];
    }
    case "manage_source_sheet": {
      const name = str(args?.name ?? args?.label ?? args?.group);
      return [
        {
          selector: 'details.drawing-sheet-manager input[type="text"], details.drawing-sheet-manager input, .sheet-manager input',
          kind: "type",
          label: name ? `Updating sheet: ${name}` : "Updating sheet register",
          valuePreview: name,
        },
        {
          selector: 'details.drawing-sheet-manager button.primary, details.drawing-sheet-manager button',
          kind: "submit",
          label: "Applying sheet change",
        },
      ];
    }
    case "review_takeoff_item": {
      const note = str(args?.label ?? args?.description ?? args?.status);
      return [
        {
          selector: '[data-tour-id="quantities-panel"] input, [data-tour-id="quantities-panel"] select, .takeoff-panel input',
          kind: "type",
          label: note ? `Updating takeoff: ${note}` : "Updating takeoff item",
          valuePreview: note,
        },
        {
          selector: '[data-tour-id="quantities-panel"] button.primary, .takeoff-panel button.primary',
          kind: "submit",
          label: "Saving takeoff review",
        },
      ];
    }
    case "calculate_draft_roof_area":
    case "calculate_draft_roof_sheet_coverage":
    case "calculate_draft_duct_wrap":
    case "calculate_draft_duct_material":
    case "classify_draft_quantities":
    case "calculate_draft_plumbing": {
      return [
        {
          selector: '[data-tour-id="industry-worksheets"] input, [data-tour-id="industry-worksheets"] select, .industry-worksheet input',
          kind: "type",
          label: "Filling worksheet inputs",
        },
        {
          selector: '[data-tour-id="industry-worksheets"] button.primary, .industry-worksheet button.primary',
          kind: "submit",
          label: "Calculating worksheet",
        },
      ];
    }
    case "search_standards_library": {
      const q = str(args?.query ?? args?.jurisdiction ?? args?.code);
      return [
        {
          selector: 'select[aria-label="Design check jurisdiction reference"], .model-check select, .model-check input',
          kind: "select",
          label: q ? `Checking standards: ${q}` : "Selecting code jurisdiction",
          valuePreview: q,
        },
      ];
    }
    case "generate_render_visualisation": {
      const prompt = str(args?.prompt ?? args?.style, 26);
      return [
        {
          selector: '[data-tour-id="render-studio"] textarea, [data-tour-id="render-studio"] input[type="text"]',
          kind: "type",
          label: prompt ? `Typing brief: ${prompt}` : "Entering render brief",
          valuePreview: prompt,
        },
        {
          selector: '[data-tour-id="render-studio"] button.primary',
          kind: "submit",
          label: "Starting render",
        },
      ];
    }
    case "capture_project_backup": {
      const label = str(args?.label ?? args?.name);
      return [
        {
          selector: 'dialog[open] input[type="text"], .backup-panel input[type="text"]',
          kind: "type",
          label: label ? `Naming backup: ${label}` : "Naming backup snapshot",
          valuePreview: label,
        },
        {
          selector: 'dialog[open] button.primary, .backup-panel button.primary',
          kind: "submit",
          label: "Saving workspace backup",
        },
      ];
    }
    case "update_site_survey": {
      const lot = str(args?.lotPlan ?? args?.address);
      const refVal = str(args?.surveyorRef);
      const steps: FormPointerStep[] = [];
      if (args?.loadPreset) {
        steps.push({
          selector: '.site-survey-panel button',
          kind: "click",
          label: "Loading Lot 412 survey draft",
        });
      }
      steps.push({
        selector: '.site-survey-panel input:not([type="checkbox"])',
        kind: "type",
        label: lot ? `Typing lot: ${lot}` : refVal ? `Typing surveyor ref: ${refVal}` : "Filling site survey fields",
        valuePreview: lot ?? refVal,
      });
      if (args?.surveySigned !== undefined) {
        steps.push({
          selector: '.site-survey-panel input[type="checkbox"]',
          kind: "check",
          label: args.surveySigned ? "Confirming signed survey" : "Marking survey unsigned",
        });
      }
      return steps;
    }
    case "create_bcf_issue": {
      const title = str(args?.title, 24);
      const desc = str(args?.description, 24);
      return [
        {
          selector: 'input[aria-label="BCF topic title"], .bcf-panel input:not([type="checkbox"])',
          kind: "type",
          label: title ? `Typing BCF title: ${title}` : "Typing BCF topic title",
          valuePreview: title,
        },
        {
          selector: 'textarea[aria-label="BCF topic description"], .bcf-panel textarea',
          kind: "type",
          label: desc ? `Typing notes: ${desc}` : "Typing BCF description",
          valuePreview: desc,
        },
        {
          selector: '.bcf-panel input[type="checkbox"]',
          kind: "check",
          label: "Linking IFC model part",
        },
        {
          selector: '.bcf-panel .bcf-create-btn, .bcf-panel button',
          kind: "submit",
          label: "Creating BCF issue",
        },
      ];
    }
    case "add_priced_line": {
      const desc = str(args?.description, 22);
      const rate = str(args?.rate);
      const qty = str(args?.quantity);
      const gst = str(args?.taxPercent);
      return [
        {
          selector: 'details.price-typed-details input[placeholder*="Walls"], details.price-typed-details input',
          kind: "type",
          label: desc ? `Typing item: ${desc}` : "Typing estimate line",
          valuePreview: desc,
        },
        {
          selector: 'details.price-typed-details input[placeholder*="22.13"]',
          kind: "type",
          label: qty ? `Entering quantity: ${qty}` : "Entering quantity",
          valuePreview: qty,
        },
        {
          selector: 'details.price-typed-details input[placeholder*="85.00"]',
          kind: "type",
          label: rate ? `Entering rate: ${rate}` : "Entering unit rate",
          valuePreview: rate,
        },
        {
          selector: 'details.price-typed-details input[placeholder*="10"], details.price-typed-details select',
          kind: gst ? "type" : "select",
          label: gst ? `Setting GST ${gst}%` : "Selecting tax basis",
          valuePreview: gst,
        },
        {
          selector: 'details.price-typed-details button[type="submit"]',
          kind: "submit",
          label: "Adding priced line",
        },
      ];
    }
    case "update_scope_checklist": {
      const jt = str(args?.jobType);
      return [
        {
          selector: '.scope-checklist select, select[aria-label*="Job type" i], .model-check select',
          kind: "select",
          label: jt ? `Selecting job type: ${jt}` : "Updating scope checklist",
          valuePreview: jt,
        },
        {
          selector: '.scope-checklist button, .model-check button',
          kind: "click",
          label: "Updating trade scope status",
        },
      ];
    }
    case "add_project_memory_note": {
      const note = str(args?.note ?? (Array.isArray(args?.notes) ? args.notes[0] : undefined), 24);
      return [
        {
          selector: 'input[placeholder*="Colorbond Monument"], .memory-card input',
          kind: "type",
          label: note ? `Saving memory: ${note}` : "Saving project memory note",
          valuePreview: note,
        },
      ];
    }
    default:
      return [];
  }
}

export function clampPointerPosition(
  x: number,
  y: number,
  viewportW: number,
  viewportH: number,
): { x: number; y: number; flipX: boolean; flipY: boolean } {
  const safeW = Math.max(80, Number.isFinite(viewportW) ? viewportW : 1280);
  const safeH = Math.max(80, Number.isFinite(viewportH) ? viewportH : 800);
  const cx = Math.max(16, Math.min(safeW - 22, Number.isFinite(x) ? x : safeW / 2));
  const cy = Math.max(16, Math.min(safeH - 22, Number.isFinite(y) ? y : safeH / 2));
  return {
    x: Math.round(cx),
    y: Math.round(cy),
    flipX: cx > safeW - 235,
    flipY: cy > safeH - 76,
  };
}

let settleTimer: ReturnType<typeof setTimeout> | null = null;
let draftingRaf: number | null = null;
let draftingSessionNonce = 0;
const draftingDoneWaiters: Array<() => void> = [];

function flushDraftingWaiters() {
  while (draftingDoneWaiters.length > 0) {
    const fn = draftingDoneWaiters.shift();
    try {
      fn?.();
    } catch {
      // ignore waiter errors
    }
  }
}

function shouldChoreographInBrowser(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (typeof requestAnimationFrame !== "function") return false;
  if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return false;
  }
  return true;
}

function waitCancellable(ms: number, cancel?: PointerCancelToken): Promise<void> {
  if (ms <= 0 || cancel?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cancel?.removeEventListener?.("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    cancel?.addEventListener?.("abort", finish, { once: true });
  });
}

function clearSettleTimer() {
  if (settleTimer !== null) {
    clearTimeout(settleTimer);
    settleTimer = null;
  }
}

function stopDraftingRaf() {
  draftingSessionNonce += 1;
  if (draftingRaf !== null && typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(draftingRaf);
  }
  draftingRaf = null;
  flushDraftingWaiters();
}

type TimelineSegment =
  | { kind: "select-tool"; startMs: number; endMs: number; stepIndex: number; step: DraftingStep }
  | { kind: "move-start"; startMs: number; endMs: number; stepIndex: number; step: DraftingStep; at: Point }
  | { kind: "draw-stroke"; startMs: number; endMs: number; stepIndex: number; step: Extract<DraftingStep, { kind: "stroke" }> }
  | { kind: "draw-polygon"; startMs: number; endMs: number; stepIndex: number; step: Extract<DraftingStep, { kind: "polygon" }> }
  | { kind: "place-point"; startMs: number; endMs: number; stepIndex: number; step: Extract<DraftingStep, { kind: "point" }> };

function buildTimeline(steps: DraftingStep[]): { segments: TimelineSegment[]; totalMs: number } {
  const raw: TimelineSegment[] = [];
  let t = 0;
  let prevTool: DraftingToolName | null = null;

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i]!;
    if (step.tool !== prevTool) {
      const dur = 260;
      raw.push({ kind: "select-tool", startMs: t, endMs: t + dur, stepIndex: i, step });
      t += dur;
      prevTool = step.tool;
    }

    if (step.kind === "stroke") {
      const moveDur = 115;
      const drawDur = 320;
      raw.push({ kind: "move-start", startMs: t, endMs: t + moveDur, stepIndex: i, step, at: step.from });
      t += moveDur;
      raw.push({ kind: "draw-stroke", startMs: t, endMs: t + drawDur, stepIndex: i, step });
      t += drawDur;
    } else if (step.kind === "polygon") {
      const moveDur = 115;
      const drawDur = Math.min(720, Math.max(360, step.points.length * 120));
      raw.push({ kind: "move-start", startMs: t, endMs: t + moveDur, stepIndex: i, step, at: step.points[0]! });
      t += moveDur;
      raw.push({ kind: "draw-polygon", startMs: t, endMs: t + drawDur, stepIndex: i, step });
      t += drawDur;
    } else {
      const moveDur = 120;
      const placeDur = 175;
      raw.push({ kind: "move-start", startMs: t, endMs: t + moveDur, stepIndex: i, step, at: step.at });
      t += moveDur;
      raw.push({ kind: "place-point", startMs: t, endMs: t + placeDur, stepIndex: i, step });
      t += placeDur;
    }
  }

  if (t <= MAX_DRAFTING_TOTAL_MS || t <= 0) {
    return { segments: raw, totalMs: t };
  }
  const scale = MAX_DRAFTING_TOTAL_MS / t;
  const scaled = raw.map((seg) => ({
    ...seg,
    startMs: seg.startMs * scale,
    endMs: seg.endMs * scale,
  }));
  return { segments: scaled, totalMs: MAX_DRAFTING_TOTAL_MS };
}

function easeInOutQuad(u: number): number {
  const c = Math.max(0, Math.min(1, u));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

let feedSeq = 0;
function pushFeedEntry(
  prev: readonly PointerFeedEntry[],
  label: string,
  coords?: string,
): PointerFeedEntry[] {
  const clean = label.trim();
  if (!clean) return [...prev];
  const last = prev[prev.length - 1];
  if (last && last.label === clean && last.coords === coords && last.status === "active") {
    return [...prev];
  }
  const marked = prev.map((entry) => (entry.status === "active" ? { ...entry, status: "done" as const } : entry));
  return [...marked, { id: ++feedSeq, label: clean, coords, status: "active" as const }].slice(-12);
}

function scheduleDoneSettle() {
  clearSettleTimer();
  useAssistantPointer.setState((state) => ({
    active: true,
    phase: "done",
    toolName: null,
    label: "Done",
    drafting: null,
    formAction: null,
    actionFeed: state.actionFeed.map((e) => ({ ...e, status: "done" as const })),
    finishPending: false,
  }));
  settleTimer = setTimeout(() => {
    settleTimer = null;
    useAssistantPointer.setState((state) =>
      state.phase === "done"
        ? { active: false, phase: "idle", toolName: null, label: "", targetPane: null, drafting: null, formAction: null, actionFeed: [], finishPending: false }
        : state,
    );
  }, 1200);
}

const singleton = browserSingleton("xray.assistant-pointer.v1", () =>
  create<AssistantPointerState>((set, get) => ({
    visible: readPointerVisibility(),
    active: false,
    phase: "idle",
    providerLabel: "Assistant",
    toolName: null,
    label: "",
    target: "workspace",
    targetPane: null,
    preClickTool: null,
    waypoints: defaultWaypointsForTarget("workspace"),
    clicking: false,
    clickNonce: 0,
    actionNonce: 0,
    drafting: null,
    formAction: null,
    actionFeed: [],
    finishPending: false,

    setVisible: (visible) => {
      writePointerVisibility(visible);
      if (!visible) {
        stopDraftingRaf();
        const hadFinishPending = get().finishPending;
        set({ visible: false, clicking: false, preClickTool: null, drafting: null, formAction: null, finishPending: false });
        if (hadFinishPending) scheduleDoneSettle();
        return;
      }
      set({ visible: true });
    },

    toggleVisible: () => {
      const next = !get().visible;
      get().setVisible(next);
    },

    startTurn: (providerLabel = "Assistant") => {
      clearSettleTimer();
      stopDraftingRaf();
      set((state) => ({
        active: true,
        phase: "thinking",
        providerLabel: providerLabel.trim() || "Assistant",
        toolName: null,
        label: "Thinking…",
        target: "workspace",
        targetPane: null,
        preClickTool: null,
        waypoints: defaultWaypointsForTarget("workspace"),
        clicking: false,
        drafting: null,
        formAction: null,
        actionFeed: [],
        finishPending: false,
        actionNonce: state.actionNonce + 1,
      }));
    },

    notifyToolStart: (toolName, args) => {
      clearSettleTimer();
      stopDraftingRaf();
      const plan = resolvePointerAction(toolName, args);
      set((state) => ({
        active: true,
        phase: "tool",
        toolName,
        label: plan.label,
        target: plan.target,
        targetPane: plan.targetPane,
        preClickTool: plan.preClickTool,
        waypoints: plan.waypoints,
        clicking: false,
        drafting: null,
        formAction: null,
        actionFeed: pushFeedEntry(state.actionFeed, plan.label),
        finishPending: false,
        clickNonce: state.clickNonce + 1,
        actionNonce: state.actionNonce + 1,
      }));
    },

    notifyToolEnd: (toolName, failed = false) => {
      set((state) => {
        if (!state.active || state.toolName !== toolName) return state;
        // If live stroke-by-stroke drafting playback is running, keep the tool visual alive
        // so the user watches the actual walls/doors/rooms being drawn instead of flashing back to "Thinking…".
        if (!failed && state.drafting) return state;
        return {
          phase: "thinking",
          toolName: null,
          preClickTool: null,
          clicking: false,
          formAction: null,
          label: failed ? "Reviewing next step…" : "Thinking…",
          clickNonce: failed ? state.clickNonce : state.clickNonce + 1,
        };
      });
    },

    focusFormField: (step, stepIndex = 0, totalSteps = 1) => {
      clearSettleTimer();
      set((prev) => ({
        active: true,
        phase: "tool",
        label: step.label,
        clicking: step.kind === "click" || step.kind === "check" || step.kind === "submit",
        clickNonce: prev.clickNonce + 1,
        actionNonce: prev.actionNonce + 1,
        formAction: {
          selector: step.selector,
          kind: step.kind,
          label: step.label,
          valuePreview: step.valuePreview,
          typing: step.kind === "type",
          stepIndex,
          totalSteps: Math.max(1, totalSteps),
        },
      }));
    },

    clearFormAction: () => {
      set((prev) => (prev.formAction ? { formAction: null, clicking: false } : prev));
    },

    choreographFormSequence: async (steps, cancel) => {
      if (!steps.length || !get().visible || !shouldChoreographInBrowser() || cancel?.aborted) {
        return;
      }
      for (let i = 0; i < steps.length; i += 1) {
        if (cancel?.aborted || !get().visible) break;
        const step = steps[i]!;
        // Scroll the real DOM control into center view so the user ALWAYS sees the AI mouse move onto it.
        if (typeof document !== "undefined") {
          try {
            const el = document.querySelector<HTMLElement>(step.selector);
            el?.scrollIntoView?.({ block: "center", inline: "nearest", behavior: "smooth" });
          } catch { /* ignore invalid selector */ }
        }
        // 1. Glide smoothly onto the exact form input/select/checkbox/button
        set((prev) => ({
          active: true,
          phase: "tool",
          label: step.label,
          clicking: false,
          actionNonce: prev.actionNonce + 1,
          actionFeed: pushFeedEntry(prev.actionFeed, step.label, step.valuePreview),
          formAction: {
            selector: step.selector,
            kind: step.kind,
            label: step.label,
            valuePreview: step.valuePreview,
            typing: false,
            stepIndex: i,
            totalSteps: steps.length,
          },
        }));
        await waitCancellable(220, cancel);
        if (cancel?.aborted || !get().visible) break;

        // 2. Click press + expanding amber ripple on the control
        set((prev) => ({
          clicking: true,
          clickNonce: prev.clickNonce + 1,
          formAction: prev.formAction ? { ...prev.formAction, typing: step.kind === "type" } : null,
        }));
        await waitCancellable(130, cancel);
        if (cancel?.aborted || !get().visible) break;

        // 3. Release click; if typing/selecting, hold brief readable typing beat with pulsing field halo
        set((prev) => ({
          clicking: false,
          formAction: prev.formAction ? { ...prev.formAction, typing: step.kind === "type" } : null,
        }));
        const holdMs = step.durationMs ?? (step.kind === "type" ? 260 : step.kind === "submit" ? 160 : 140);
        await waitCancellable(holdMs, cancel);
      }
      if (!cancel?.aborted) {
        set((prev) => (prev.formAction ? { formAction: null, clicking: false } : prev));
      }
    },

    waitForDraftingPlayback: async (cancel) => {
      if (!get().drafting || draftingRaf === null || !get().visible || cancel?.aborted) {
        return;
      }
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          cancel?.removeEventListener?.("abort", onAbort);
          resolve();
        };
        const onAbort = () => {
          get().cancelDraftingPlayback();
          finish();
        };
        draftingDoneWaiters.push(finish);
        cancel?.addEventListener?.("abort", onAbort, { once: true });
        if (!get().drafting || !get().visible || cancel?.aborted) {
          finish();
        }
      });
    },

    choreographToolPreAction: async (toolName, args, cancel) => {
      // Wait for any previous live drafting playback to finish before clicking the next control
      // (prevents e.g. show_design_in_model from cancelling wall/window strokes after 10 ms!).
      if (get().drafting && get().visible && shouldChoreographInBrowser()) {
        await get().waitForDraftingPlayback(cancel);
      }
      if (cancel?.aborted) return;

      get().notifyToolStart(toolName, args);

      // In Node tests, when pointer is hidden, or under reduced motion: zero delay.
      if (!get().visible || !shouldChoreographInBrowser()) return;

      // If this tool targets live form controls, visibly click the target pane / sub-tab / disclosure FIRST
      // so the real form inputs are mounted on screen before field-by-field choreography runs!
      const preMount = buildFormPreMountPlan(toolName);
      if (preMount && typeof document !== "undefined") {
        // A. Click the workflow navigation tab if the target pane is not currently active
        if (preMount.pane) {
          const tabLabel = workflowTabForPane(preMount.pane);
          if (tabLabel) {
            const navBtn = Array.from(document.querySelectorAll<HTMLButtonElement>(".workflow-nav button"))
              .find((btn) => (btn.textContent || "").trim().toLowerCase() === tabLabel.toLowerCase());
            if (navBtn && navBtn.getAttribute("aria-current") !== "page" && !navBtn.classList.contains("active")) {
              set((prev) => ({
                active: true,
                phase: "tool",
                target: "nav-tab",
                targetPane: preMount.pane,
                label: `Opening ${tabLabel}`,
                clicking: false,
                actionNonce: prev.actionNonce + 1,
              }));
              await waitCancellable(240, cancel);
              if (cancel?.aborted || !get().visible) return;
              set((prev) => ({ clicking: true, clickNonce: prev.clickNonce + 1 }));
              navBtn.click();
              await waitCancellable(140, cancel);
              set({ clicking: false });
              await waitCancellable(220, cancel);
            }
          }
        }
        // B. Click any required inner sub-tab (e.g. Architectural workspace -> Site & survey / BCF issues / Priced worksheet)
        for (const subLabel of preMount.subTabLabels) {
          if (cancel?.aborted || !get().visible) return;
          const lower = subLabel.toLowerCase();
          const btn = Array.from(document.querySelectorAll<HTMLButtonElement>("button, [role='tab']"))
            .find((b) => {
              const txt = (b.textContent || "").trim().toLowerCase();
              return txt === lower || txt.startsWith(`${lower} (`);
            });
          if (btn && btn.getAttribute("aria-selected") !== "true" && btn.getAttribute("aria-pressed") !== "true") {
            btn.scrollIntoView?.({ block: "nearest", inline: "nearest" });
            const subSelector = `button[data-ai-subtab="${lower.replace(/[^a-z0-9]+/g, "-")}"]`;
            btn.setAttribute("data-ai-subtab", lower.replace(/[^a-z0-9]+/g, "-"));
            set((prev) => ({
              active: true,
              phase: "tool",
              label: `Opening ${subLabel}`,
              clicking: false,
              actionNonce: prev.actionNonce + 1,
              formAction: { selector: subSelector, kind: "click", label: `Opening ${subLabel}`, typing: false, stepIndex: 0, totalSteps: 1 },
            }));
            await waitCancellable(220, cancel);
            if (cancel?.aborted || !get().visible) return;
            set((prev) => ({ clicking: true, clickNonce: prev.clickNonce + 1 }));
            btn.click();
            await waitCancellable(130, cancel);
            set({ clicking: false, formAction: null });
            await waitCancellable(220, cancel);
          }
        }
        // C. Open target <details> disclosure if collapsed (e.g. typed-rate form or memory card)
        if (preMount.openDetailsSelector) {
          try {
            const det = document.querySelector<HTMLDetailsElement>(preMount.openDetailsSelector);
            if (det && !det.open) {
              det.open = true;
              await waitCancellable(120, cancel);
            }
          } catch { /* ignore */ }
        }
        // D. Scroll target panel into view cleanly
        if (preMount.scrollSelector) {
          try {
            document.querySelector<HTMLElement>(preMount.scrollSelector)?.scrollIntoView?.({ block: "center", behavior: "smooth" });
            await waitCancellable(140, cancel);
          } catch { /* ignore */ }
        }
      }

      // Now that the live form controls are mounted on screen, glide field-by-field (click -> type -> submit)!
      const formSteps = buildFormStepsForTool(toolName, args);
      if (formSteps.length > 0 && typeof document !== "undefined") {
        const mountedSteps = formSteps.filter((step) => {
          try {
            return document.querySelector(step.selector) !== null;
          } catch {
            return false;
          }
        });
        if (mountedSteps.length > 0) {
          await get().choreographFormSequence(mountedSteps, cancel);
          return;
        }
      }

      // 1. Let the cursor glide smoothly onto the real target tab/button/control.
      await waitCancellable(310, cancel);
      if (cancel?.aborted || !get().visible) return;

      // 2. Physical click press + expanding amber click ripple (browser-extension style).
      set((prev) => (prev.active && prev.toolName === toolName ? { clicking: true, clickNonce: prev.clickNonce + 1 } : prev));
      await waitCancellable(150, cancel);
      if (cancel?.aborted) {
        set({ clicking: false });
        return;
      }
      set((prev) => (prev.active ? { clicking: false } : prev));
      await waitCancellable(70, cancel);
    },

    choreographToolPostAction: async (toolName, failed = false, cancel) => {
      if (!failed && get().drafting && get().visible && shouldChoreographInBrowser()) {
        // Hold until the live 60 fps stroke-by-stroke drafting choreography finishes cleanly
        // so the user watches walls, doors, windows, slabs & roofs draw themselves in real time.
        await get().waitForDraftingPlayback(cancel);
      } else if (!failed && get().visible && shouldChoreographInBrowser() && !cancel?.aborted) {
        // Keep brief non-drafting actions visible for a human-readable beat so clicks never vanish in 5 ms.
        await waitCancellable(220, cancel);
      }
      get().notifyToolEnd(toolName, failed);
    },

    startDraftingPlayback: (script) => {
      const state = get();
      if (!state.visible || script.steps.length === 0) return false;
      if (typeof window === "undefined" || typeof requestAnimationFrame !== "function") return false;
      // Respect reduced motion preference: skip animation and reveal immediately.
      if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return false;
      }

      clearSettleTimer();
      stopDraftingRaf();
      const mySession = draftingSessionNonce;
      const { segments, totalMs } = buildTimeline(script.steps);
      if (segments.length === 0 || totalMs <= 0) return false;

      const hidden = new Set<string>();
      if (script.mode !== "edit") {
        for (const st of script.steps) hidden.add(st.entityId);
        for (const id of script.tailIds) hidden.add(id);
      }

      const firstStep = script.steps[0]!;
      let lastRevealedStep = -1;
      let lastClickedSegment = -1;

      set((prev) => ({
        active: true,
        phase: "tool",
        target: "design-2d",
        label: firstStep.label,
        drafting: {
          levelId: script.levelId,
          activeTool: firstStep.tool,
          toolbarClickTool: firstStep.tool,
          worldCursor: null,
          tracking: false,
          activeStroke: null,
          activePolygon: null,
          activePoint: null,
          hiddenIds: new Set(hidden),
          stepIndex: 0,
          totalSteps: script.steps.length,
        },
        clickNonce: prev.clickNonce + 1,
        actionNonce: prev.actionNonce + 1,
      }));

      const startedAt = performance.now();

      const tick = (now: number) => {
        if (mySession !== draftingSessionNonce) return;
        const cur = get();
        if (!cur.visible) {
          stopDraftingRaf();
          set({ drafting: null, finishPending: false });
          return;
        }

        const elapsed = now - startedAt;
        if (elapsed >= totalMs) {
          draftingRaf = null;
          const shouldFinish = get().finishPending;
          set((prev) => ({
            drafting: null,
            clicking: false,
            clickNonce: prev.clickNonce + 1,
          }));
          flushDraftingWaiters();
          if (shouldFinish) {
            scheduleDoneSettle();
          } else {
            set((prev) =>
              prev.active && prev.phase === "tool" && prev.target === "design-2d"
                ? { phase: "thinking", toolName: null, preClickTool: null, label: "Thinking…" }
                : prev,
            );
          }
          return;
        }

        // Find active segment
        let segIdx = segments.length - 1;
        for (let i = 0; i < segments.length; i += 1) {
          if (elapsed < segments[i]!.endMs) {
            segIdx = i;
            break;
          }
        }
        const seg = segments[segIdx]!;

        // Reveal any earlier steps that have now completed.
        let revealedNow = false;
        while (lastRevealedStep < seg.stepIndex - 1) {
          lastRevealedStep += 1;
          const doneStep = script.steps[lastRevealedStep];
          if (doneStep) hidden.delete(doneStep.entityId);
          revealedNow = true;
        }

        const span = Math.max(1, seg.endMs - seg.startMs);
        const u = Math.max(0, Math.min(1, (elapsed - seg.startMs) / span));
        const eu = easeInOutQuad(u);

        let toolbarClickTool: DraftingToolName | null = null;
        let worldCursor: Point | null = null;
        let tracking = false;
        let activeStroke: ActiveDraftingState["activeStroke"] = null;
        let activePolygon: ActiveDraftingState["activePolygon"] = null;
        let activePoint: ActiveDraftingState["activePoint"] = null;
        let label = seg.step.label;
        let shouldClick = false;

        if (seg.kind === "select-tool") {
          toolbarClickTool = seg.step.tool;
          label = `Select ${seg.step.tool} tool`;
          if (lastClickedSegment !== segIdx) {
            lastClickedSegment = segIdx;
            shouldClick = true;
          }
        } else if (seg.kind === "move-start") {
          worldCursor = seg.at;
          tracking = false;
          if (u >= 0.85 && lastClickedSegment !== segIdx) {
            lastClickedSegment = segIdx;
            shouldClick = true;
          }
        } else if (seg.kind === "draw-stroke") {
          const { from, to, lengthMm } = seg.step;
          const tip: Point = [from[0] + (to[0] - from[0]) * eu, from[1] + (to[1] - from[1]) * eu];
          worldCursor = tip;
          tracking = true;
          activeStroke = {
            from,
            tip,
            currentLengthMm: Math.round(lengthMm * eu),
            targetLengthMm: Math.round(lengthMm),
          };
          label = `${seg.step.tool === "wall" ? "Drawing wall" : "Drawing"} · ${formatMm(lengthMm * eu)}`;
          if (u >= 0.96 && lastClickedSegment !== segIdx) {
            lastClickedSegment = segIdx;
            shouldClick = true;
            if (lastRevealedStep < seg.stepIndex) {
              lastRevealedStep = seg.stepIndex;
              hidden.delete(seg.step.entityId);
              revealedNow = true;
            }
          }
        } else if (seg.kind === "draw-polygon") {
          const pts = seg.step.points;
          const closed = [...pts, pts[0]!];
          const edgeCount = closed.length - 1;
          const pos = eu * edgeCount;
          const edgeIdx = Math.min(edgeCount - 1, Math.floor(pos));
          const edgeU = pos - edgeIdx;
          const a = closed[edgeIdx]!;
          const b = closed[edgeIdx + 1]!;
          const tip: Point = [a[0] + (b[0] - a[0]) * edgeU, a[1] + (b[1] - a[1]) * edgeU];
          const tracePoints: Point[] = closed.slice(0, edgeIdx + 1);
          worldCursor = tip;
          tracking = true;
          activePolygon = { points: tracePoints, tip };
          if (u >= 0.96 && lastClickedSegment !== segIdx) {
            lastClickedSegment = segIdx;
            shouldClick = true;
            if (lastRevealedStep < seg.stepIndex) {
              lastRevealedStep = seg.stepIndex;
              hidden.delete(seg.step.entityId);
              revealedNow = true;
            }
          }
        } else {
          worldCursor = seg.step.at;
          tracking = false;
          activePoint = { at: seg.step.at, label: seg.step.label };
          if (u >= 0.35 && lastClickedSegment !== segIdx) {
            lastClickedSegment = segIdx;
            shouldClick = true;
          }
          if (u >= 0.55 && lastRevealedStep < seg.stepIndex) {
            lastRevealedStep = seg.stepIndex;
            hidden.delete(seg.step.entityId);
            revealedNow = true;
          }
        }

        set((prev) => ({
          label,
          clicking: shouldClick,
          clickNonce: shouldClick ? prev.clickNonce + 1 : prev.clickNonce,
          drafting: {
            levelId: seg.step.levelId || script.levelId,
            activeTool: seg.step.tool,
            toolbarClickTool,
            worldCursor,
            tracking,
            activeStroke,
            activePolygon,
            activePoint,
            hiddenIds: revealedNow || !prev.drafting ? new Set(hidden) : prev.drafting.hiddenIds,
            stepIndex: seg.stepIndex,
            totalSteps: script.steps.length,
          },
        }));

        draftingRaf = requestAnimationFrame(tick);
      };

      draftingRaf = requestAnimationFrame(tick);
      return true;
    },

    cancelDraftingPlayback: () => {
      stopDraftingRaf();
      const state = get();
      if (!state.drafting && !state.finishPending) return;
      const shouldFinish = state.finishPending;
      set({ drafting: null, finishPending: false });
      if (shouldFinish) scheduleDoneSettle();
    },

    finishTurn: (stopped = false) => {
      clearSettleTimer();
      if (stopped) {
        stopDraftingRaf();
        set({
          active: false,
          phase: "idle",
          toolName: null,
          label: "",
          targetPane: null,
          preClickTool: null,
          clicking: false,
          drafting: null,
          formAction: null,
          finishPending: false,
        });
        return;
      }
      if (get().drafting && draftingRaf !== null) {
        // Let the active stroke-by-stroke drafting choreography finish cleanly, then settle to "Done".
        set({ finishPending: true });
        return;
      }
      if (get().drafting) {
        set({ drafting: null });
      }
      scheduleDoneSettle();
    },

    reset: () => {
      clearSettleTimer();
      stopDraftingRaf();
      set({
        active: false,
        phase: "idle",
        toolName: null,
        label: "",
        target: "workspace",
        targetPane: null,
        preClickTool: null,
        waypoints: defaultWaypointsForTarget("workspace"),
        clicking: false,
        drafting: null,
        formAction: null,
        finishPending: false,
      });
    },
  })),
);

export const useAssistantPointer = singleton.value;

/**
 * Browser-side bridge allowing form-filling macros, live assistant tools, and desktop QA flows
 * to visibly glide, click, and type with X-Ray's amber AI mouse cursor on every form field.
 */
export type XrayAiPointerBridge = {
  start: (providerLabel?: string) => void;
  focusField: (selector: string, kind: FormInteractionKind, label: string, valuePreview?: string) => void;
  runFormSequence: (steps: readonly FormPointerStep[]) => Promise<void>;
  choreographTool: (toolName: string, args?: Record<string, unknown>) => Promise<void>;
  previewCadCrosshair: (worldMm: readonly [number, number], tool?: DraftingToolName, label?: string) => void;
  clearField: () => void;
  done: () => void;
};

if (typeof window !== "undefined") {
  (window as unknown as { __xrayAiPointer?: XrayAiPointerBridge }).__xrayAiPointer = {
    start: (providerLabel = "Assistant") => useAssistantPointer.getState().startTurn(providerLabel),
    focusField: (selector, kind, label, valuePreview) =>
      useAssistantPointer.getState().focusFormField({ selector, kind, label, valuePreview }),
    runFormSequence: (steps) => useAssistantPointer.getState().choreographFormSequence(steps),
    choreographTool: (toolName, args) => useAssistantPointer.getState().choreographToolPreAction(toolName, args),
    previewCadCrosshair: (worldMm, tool = "wall", label = "Drawing wall") =>
      useAssistantPointer.setState((prev) => ({
        active: true,
        visible: true,
        phase: "tool",
        target: "design-2d",
        label,
        actionNonce: prev.actionNonce + 1,
        actionFeed: pushFeedEntry(
          prev.actionFeed,
          label,
          `${Math.round(worldMm[0]).toLocaleString("en-US")} · ${Math.round(worldMm[1]).toLocaleString("en-US")} mm`,
        ),
        drafting: {
          levelId: "preview",
          activeTool: tool,
          toolbarClickTool: null,
          worldCursor: [worldMm[0], worldMm[1]],
          tracking: true,
          activeStroke: null,
          activePolygon: null,
          activePoint: { at: [worldMm[0], worldMm[1]], label },
          hiddenIds: new Set<string>(),
          stepIndex: 0,
          totalSteps: 1,
        },
      })),
    clearField: () => useAssistantPointer.getState().clearFormAction(),
    done: () => useAssistantPointer.getState().finishTurn(false),
  };
}
