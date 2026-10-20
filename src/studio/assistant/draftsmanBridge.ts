import { z } from "zod";
import type { DraftsmanStatus } from "../MagicPencilDraftsman.ts";

export const draftsmanActionSchema = z.enum([
  "play",
  "pause",
  "replay",
  "seek",
  "set_speed",
  "finish",
  "exit",
  "status",
  "tour",
  "jump_storey",
  "blueprint",
  "section_cut",
  "dimensions",
  "plan_book",
  "set_pencil_scale",
  "set_pencil_color",
  "set_dock_position",
]);
export type DraftsmanAction = z.infer<typeof draftsmanActionSchema>;

/** MCP publishes only viewer actions with an implemented, observable result.
 * Blueprint/export and presentation controls remain UI-only until receipt APIs exist. */
export const draftsmanMcpActions = ["play", "pause", "replay", "seek", "set_speed", "finish", "exit", "status", "tour", "jump_storey"] as const;
export const draftsmanMcpSchema = z.object({
  expectedJobId: z.string().min(1).max(100),
  action: z.enum(draftsmanMcpActions),
  progress: z.number().finite().min(0).max(1).optional(),
  speed: z.number().finite().positive().max(20).optional(),
  storey: z.union([z.string().min(1), z.number().finite().int().min(0)]).optional(),
}).strict();

export const draftsmanControlSchema = z.object({
  action: draftsmanActionSchema,
  progress: z.number().finite().min(0).max(1).optional(),
  speed: z.number().finite().positive().max(20).optional(),
  storey: z.union([z.string(), z.number()]).optional(),
  filename: z.string().max(200).optional(),
  mode: z.enum(["none", "plan", "section-x", "section-z"]).optional(),
  visible: z.boolean().optional(),
  download: z.boolean().optional(),
  pencilScale: z.number().finite().positive().max(10).optional(),
  pencilColor: z.string().max(50).optional(),
  dockPosition: z.enum(["bottom-left", "bottom-center"]).optional(),
}).strict().superRefine((val, ctx) => {
  if (val.action === "seek" && val.progress === undefined) {
    ctx.addIssue({
      code: "custom",
      message: "Action 'seek' requires a 'progress' value between 0.0 and 1.0.",
    });
  }
  if (val.action === "set_speed" && val.speed === undefined) {
    ctx.addIssue({
      code: "custom",
      message: "Action 'set_speed' requires a 'speed' multiplier value.",
    });
  }
  if (val.action === "jump_storey" && val.storey === undefined) {
    ctx.addIssue({
      code: "custom",
      message: "Action 'jump_storey' requires a 'storey' level label or index.",
    });
  }
  if (val.action === "set_pencil_scale" && val.pencilScale === undefined) {
    ctx.addIssue({
      code: "custom",
      message: "Action 'set_pencil_scale' requires a 'pencilScale' number value.",
    });
  }
  if (val.action === "set_pencil_color" && val.pencilColor === undefined) {
    ctx.addIssue({
      code: "custom",
      message: "Action 'set_pencil_color' requires a 'pencilColor' string value.",
    });
  }
  if (val.action === "set_dock_position" && val.dockPosition === undefined) {
    ctx.addIssue({
      code: "custom",
      message: "Action 'set_dock_position' requires a 'dockPosition' value ('bottom-left' | 'bottom-center').",
    });
  }
});
export type DraftsmanControlInput = z.infer<typeof draftsmanControlSchema>;

export type DraftsmanController = {
  control(input: DraftsmanControlInput): Promise<DraftsmanStatus | null> | DraftsmanStatus | null;
  getStatus(): DraftsmanStatus | null;
  isActive(): boolean;
  getModelInfo(): { id: string; title: string; meshCount: number } | null;
};

/**
 * The controller is a browser-global bridge, so its owner must be explicit. A copied
 * project can legitimately have the same source document ID and SHA-256; projectId
 * remains part of every controller identity.
 */
export type DraftsmanScope = Readonly<{
  projectId: string;
  documentId: string | null;
  sourceSha256: string | null;
  sceneId: string;
  sceneSha256: string;
}>;

/** The assistant can derive the active project/source boundary, while the mounted viewer owns scene identity. */
export type DraftsmanScopeExpectation = Readonly<Pick<DraftsmanScope, "projectId" | "documentId" | "sourceSha256">>;

type ActiveDraftsmanController = {
  token: symbol;
  scope: DraftsmanScope;
  controller: DraftsmanController;
  isCurrent(): boolean;
};

let activeController: ActiveDraftsmanController | null = null;

function scopeMatches(scope: DraftsmanScope, expected: DraftsmanScopeExpectation): boolean {
  return scope.projectId === expected.projectId &&
    scope.documentId === expected.documentId &&
    scope.sourceSha256 === expected.sourceSha256;
}

function isCurrent(entry: ActiveDraftsmanController): boolean {
  try {
    return entry.isCurrent();
  } catch {
    return false;
  }
}

/**
 * Resolve a controller only while its owning viewer still matches the active project,
 * source and scene. A stale registration is discarded rather than left for a later call.
 */
function currentController(expected?: DraftsmanScopeExpectation): ActiveDraftsmanController | null {
  const current = activeController;
  if (!current) return null;
  if (!isCurrent(current)) {
    if (activeController?.token === current.token) activeController = null;
    return null;
  }
  return expected && !scopeMatches(current.scope, expected) ? null : current;
}

export const hasDraftsmanController = (expected?: DraftsmanScopeExpectation) => currentController(expected) !== null;

/** The mounted 3D building viewer owns registration and drives the real draftsman lifecycle. */
export function registerDraftsmanController(
  scope: DraftsmanScope,
  controller: DraftsmanController,
  isCurrentScope: () => boolean,
): () => void {
  const token = Symbol("draftsman-controller");
  activeController = { token, scope, controller, isCurrent: isCurrentScope };
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("xray:draftsman-controller-ready"));
  }
  return () => {
    if (activeController?.token === token) activeController = null;
  };
}

export async function requestDraftsmanTool(
  action: DraftsmanAction,
  input?: unknown,
  expected?: DraftsmanScopeExpectation,
): Promise<unknown> {
  const current = currentController(expected);
  if (!current) {
    throw Error(expected
      ? "The active project, drawing or model changed. Open the current Model viewer and try the Magic Pencil action again."
      : "3D model viewer is not currently active. Open the 3D viewer (Model pane) to use the Magic Pencil draftsman.");
  }
  const payload = typeof input === "object" && input !== null ? { ...input, action } : { action };
  const parsed = draftsmanControlSchema.parse(payload);
  const status = await current.controller.control(parsed);
  // A project/source/scene switch can happen while a controller action awaits. Do not
  // return A's telemetry as B's result, and clear the stale controller if it remains.
  const stillCurrent = isCurrent(current);
  if (activeController?.token !== current.token || !stillCurrent || (expected && !scopeMatches(current.scope, expected))) {
    if (activeController?.token === current.token && !stillCurrent) activeController = null;
    throw Error("The active project, drawing or model changed while controlling the Magic Pencil. Open the current Model viewer and try again.");
  }
  const modelInfo = current.controller.getModelInfo();
  return {
    model: modelInfo,
    active: current.controller.isActive(),
    status,
  };
}
