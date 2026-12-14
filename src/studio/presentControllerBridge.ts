import { z } from "zod";
import type { PresentTimePresetId } from "./presentMode.ts";
import type { FrameFinishId, GlassStyleId } from "./architecturalGlass.ts";
import type { StreetSettings } from "./studyGround.ts";

export const presentTimePresetSchema = z.enum(["morning", "midday", "golden", "dusk"]);
export const presentGlassStyleSchema = z.enum([
  "coastal-smoked",
  "crystal-low-iron",
  "sky-mirror",
  "warm-bronze",
  "twilight-glow",
]);
export const presentFrameFinishSchema = z.enum([
  "monument-black",
  "brushed-bronze",
  "gunmetal",
  "spotted-gum",
  "surfmist-white",
]);

export const presentModeControlSchema = z
  .object({
    enabled: z.boolean().optional(),
    timePreset: presentTimePresetSchema.optional(),
    glassStyle: presentGlassStyleSchema.optional(),
    frameFinish: presentFrameFinishSchema.optional(),
    landscape: z.boolean().optional(),
    entourage: z.boolean().optional(),
    tiltShift: z.boolean().optional(),
    reframe: z.boolean().optional(),
    sceneId: z.string().trim().min(1).max(100).optional(),
    sceneName: z.string().trim().min(1).max(80).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      val.enabled === undefined &&
      val.timePreset === undefined &&
      val.glassStyle === undefined &&
      val.frameFinish === undefined &&
      val.landscape === undefined &&
      val.entourage === undefined &&
      val.tiltShift === undefined &&
      val.reframe === undefined &&
      val.sceneId === undefined &&
      val.sceneName === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Provide at least one Present Mode option (enabled, timePreset, glassStyle, frameFinish, landscape, entourage, tiltShift, reframe, sceneId, or sceneName).",
      });
    }
  });

export type PresentModeControlInput = z.infer<typeof presentModeControlSchema>;

export const streetEffectsControlSchema = z
  .object({
    shade: z.number().finite().min(0).max(100).optional(),
    gaps: z.number().finite().min(0).max(100).optional(),
    aggregate: z.number().finite().min(0).max(100).optional(),
    wear: z.number().finite().min(0).max(100).optional(),
    compare: z.boolean().optional(),
    reset: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      val.shade === undefined &&
      val.gaps === undefined &&
      val.aggregate === undefined &&
      val.wear === undefined &&
      val.compare === undefined &&
      val.reset === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Provide at least one Street Effects field (shade, gaps, aggregate, wear, compare, or reset).",
      });
    }
  });

export type StreetEffectsControlInput = z.infer<typeof streetEffectsControlSchema>;

export type PresentModeSnapshot = {
  enabled: boolean;
  timePreset: PresentTimePresetId;
  glassStyle: GlassStyleId;
  frameFinish: FrameFinishId;
  landscape: boolean;
  entourage: boolean;
  tiltShift: boolean;
  reframed: boolean;
  activeSceneId: string | null;
  activeSceneName: string | null;
  availableScenes: Array<{ id: string; name: string; timePreset: PresentTimePresetId }>;
  viewOnly: true;
};

export type StreetEffectsSnapshot = {
  presentModeEnabled: boolean;
  settings: StreetSettings;
  compare: boolean;
  viewOnly: true;
};

export type PresentController = {
  setPresentMode(input: PresentModeControlInput): Promise<PresentModeSnapshot> | PresentModeSnapshot;
  setStreetEffects(input: StreetEffectsControlInput): Promise<StreetEffectsSnapshot> | StreetEffectsSnapshot;
};

export type PresentScope = Readonly<{
  projectId: string;
  documentId: string | null;
  sourceSha256: string | null;
  sceneId: string;
  sceneSha256: string;
}>;

export type PresentScopeExpectation = Readonly<Pick<PresentScope, "projectId" | "documentId" | "sourceSha256">>;

type ActivePresentController = {
  token: symbol;
  scope: PresentScope;
  controller: PresentController;
  isCurrent(): boolean;
};

let activePresentController: ActivePresentController | null = null;

function scopeMatches(scope: PresentScope, expected: PresentScopeExpectation): boolean {
  return (
    scope.projectId === expected.projectId &&
    scope.documentId === expected.documentId &&
    scope.sourceSha256 === expected.sourceSha256
  );
}

function isCurrent(entry: ActivePresentController): boolean {
  try {
    return entry.isCurrent();
  } catch {
    return false;
  }
}

function currentController(expected?: PresentScopeExpectation): ActivePresentController | null {
  const current = activePresentController;
  if (!current) return null;
  if (!isCurrent(current)) {
    if (activePresentController?.token === current.token) activePresentController = null;
    return null;
  }
  return expected && !scopeMatches(current.scope, expected) ? null : current;
}

export const hasPresentController = (expected?: PresentScopeExpectation) => currentController(expected) !== null;

/** Mounted 3D viewer registers its Present Mode & Street Effects controller here. */
export function registerPresentController(
  scope: PresentScope,
  controller: PresentController,
  isCurrentScope: () => boolean,
): () => void {
  const token = Symbol("present-controller");
  activePresentController = { token, scope, controller, isCurrent: isCurrentScope };
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("xray:present-controller-ready"));
  }
  return () => {
    if (activePresentController?.token === token) activePresentController = null;
  };
}

export async function requestPresentModeControl(
  input: unknown,
  expected?: PresentScopeExpectation,
): Promise<PresentModeSnapshot> {
  const current = currentController(expected);
  if (!current) {
    throw Error(
      expected
        ? "The active project, drawing or model changed. Open the Model viewer and try the Present Mode control again."
        : "3D model viewer is not currently active. Open the Model pane to control Present Mode.",
    );
  }
  const parsed = presentModeControlSchema.parse(input);
  const result = await current.controller.setPresentMode(parsed);
  const stillCurrent = isCurrent(current);
  if (activePresentController?.token !== current.token || !stillCurrent || (expected && !scopeMatches(current.scope, expected))) {
    if (activePresentController?.token === current.token && !stillCurrent) activePresentController = null;
    throw Error("The active project, drawing or model changed while updating Present Mode.");
  }
  return result;
}

export async function requestStreetEffectsControl(
  input: unknown,
  expected?: PresentScopeExpectation,
): Promise<StreetEffectsSnapshot> {
  const current = currentController(expected);
  if (!current) {
    throw Error(
      expected
        ? "The active project, drawing or model changed. Open the Model viewer and try the Street Effects control again."
        : "3D model viewer is not currently active. Open the Model pane to control Street Effects.",
    );
  }
  const parsed = streetEffectsControlSchema.parse(input);
  const result = await current.controller.setStreetEffects(parsed);
  const stillCurrent = isCurrent(current);
  if (activePresentController?.token !== current.token || !stillCurrent || (expected && !scopeMatches(current.scope, expected))) {
    if (activePresentController?.token === current.token && !stillCurrent) activePresentController = null;
    throw Error("The active project, drawing or model changed while updating Street Effects.");
  }
  return result;
}
