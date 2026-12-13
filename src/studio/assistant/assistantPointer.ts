import { create } from "zustand";
import { browserSingleton } from "../browserSingleton.ts";
import { plainToolNames } from "./toolReceipt.ts";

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
  waypoints: PointerPoint[];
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
  waypoints: PointerPoint[];
  clickNonce: number;
  actionNonce: number;
  setVisible: (visible: boolean) => void;
  toggleVisible: () => void;
  startTurn: (providerLabel?: string) => void;
  notifyToolStart: (toolName: string, args?: Record<string, unknown>) => void;
  notifyToolEnd: (toolName: string, failed?: boolean) => void;
  finishTurn: (stopped?: boolean) => void;
  reset: () => void;
};

export const ASSISTANT_POINTER_STORAGE_KEY = "xray:assistant-pointer-visible:v1";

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
      return [
        { x: 0.3, y: 0.38 },
        { x: 0.68, y: 0.36 },
        { x: 0.64, y: 0.66 },
        { x: 0.34, y: 0.64 },
      ];
    case "viewer-3d":
    case "render":
      return [
        { x: 0.46, y: 0.44 },
        { x: 0.58, y: 0.5 },
        { x: 0.42, y: 0.54 },
      ];
    case "takeoff":
    case "drawings":
      return [
        { x: 0.32, y: 0.42 },
        { x: 0.66, y: 0.46 },
        { x: 0.48, y: 0.62 },
      ];
    default:
      return [
        { x: 0.44, y: 0.42 },
        { x: 0.56, y: 0.48 },
      ];
  }
}

function cleanSnippet(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  const compact = value.replace(/\s+/g, " ").trim();
  if (!compact) return "";
  return compact.length > maxLen ? `${compact.slice(0, maxLen - 1).trimEnd()}…` : compact;
}

export function resolvePointerAction(toolName: string, args?: Record<string, unknown>): PointerActionPlan {
  const known = TOOL_TARGETS[toolName];
  const target: PointerTargetKind = known?.target ?? "workspace";
  let targetPane: string | null = null;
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

  return { label, target, targetPane, waypoints };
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

function clearSettleTimer() {
  if (settleTimer !== null) {
    clearTimeout(settleTimer);
    settleTimer = null;
  }
}

const singleton = browserSingleton("xray.assistant-pointer.v1", () =>
  create<AssistantPointerState>((set) => ({
    visible: readPointerVisibility(),
    active: false,
    phase: "idle",
    providerLabel: "Assistant",
    toolName: null,
    label: "",
    target: "workspace",
    targetPane: null,
    waypoints: defaultWaypointsForTarget("workspace"),
    clickNonce: 0,
    actionNonce: 0,

    setVisible: (visible) => {
      writePointerVisibility(visible);
      set({ visible });
    },

    toggleVisible: () =>
      set((state) => {
        const next = !state.visible;
        writePointerVisibility(next);
        return { visible: next };
      }),

    startTurn: (providerLabel = "Assistant") => {
      clearSettleTimer();
      set((state) => ({
        active: true,
        phase: "thinking",
        providerLabel: providerLabel.trim() || "Assistant",
        toolName: null,
        label: "Thinking…",
        target: "workspace",
        targetPane: null,
        waypoints: defaultWaypointsForTarget("workspace"),
        actionNonce: state.actionNonce + 1,
      }));
    },

    notifyToolStart: (toolName, args) => {
      clearSettleTimer();
      const plan = resolvePointerAction(toolName, args);
      set((state) => ({
        active: true,
        phase: "tool",
        toolName,
        label: plan.label,
        target: plan.target,
        targetPane: plan.targetPane,
        waypoints: plan.waypoints,
        clickNonce: state.clickNonce + 1,
        actionNonce: state.actionNonce + 1,
      }));
    },

    notifyToolEnd: (toolName, failed = false) => {
      set((state) => {
        if (!state.active || state.toolName !== toolName) return state;
        return {
          phase: "thinking",
          toolName: null,
          label: failed ? "Reviewing next step…" : "Thinking…",
          clickNonce: failed ? state.clickNonce : state.clickNonce + 1,
        };
      });
    },

    finishTurn: (stopped = false) => {
      clearSettleTimer();
      if (stopped) {
        set({
          active: false,
          phase: "idle",
          toolName: null,
          label: "",
          targetPane: null,
        });
        return;
      }
      set({
        active: true,
        phase: "done",
        toolName: null,
        label: "Done",
      });
      settleTimer = setTimeout(() => {
        settleTimer = null;
        useAssistantPointer.setState((state) =>
          state.phase === "done"
            ? { active: false, phase: "idle", toolName: null, label: "", targetPane: null }
            : state,
        );
      }, 1200);
    },

    reset: () => {
      clearSettleTimer();
      set({
        active: false,
        phase: "idle",
        toolName: null,
        label: "",
        target: "workspace",
        targetPane: null,
        waypoints: defaultWaypointsForTarget("workspace"),
      });
    },
  })),
);

export const useAssistantPointer = singleton.value;
