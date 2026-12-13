import { safeErrorText } from "../../lib/credentialShapes.ts";
import { z } from "zod";
import { create } from "zustand";
import type { AppTool, AppToolPort, AppToolResult } from "./appTools.ts";
import { matchingModelView, recordedModelView, type ModelViewSnapshot } from "../modelViewSnapshot.ts";
import { DEFAULT_RENDER_MATERIALS, renderMaterialsForProject } from "../store.ts";
import { loadArchitect, type StorageLike } from "../architect/persistence.ts";
import { getLastPlanTrace } from "../planTrace.ts";
import { extractPdfRenderSpecs, type PdfExteriorRenderSpecs } from "../drawingTitleBlockAudit.ts";
import { AI_OFF_MESSAGE, isProjectAiOff } from "../aiPrivacy.ts";

/*
 * Render contract (isomorphic: Zod only). The server route imports the schemas from here; the browser tool,
 * transport and the session-only "latest render" store follow. Nothing in this module touches the design,
 * calibrations, evidence or quantities: the output is an illustration of captured pixels and nothing else.
 */
export const RENDER_AI_SCHEMA = "xray.render-ai-request/v1" as const;
export const RENDER_AI_RESULT_SCHEMA = "xray.render-ai/v1" as const;
export const RENDER_AI_LIMITS = Object.freeze({
  /** Whole POST body, same as the assistant route. */
  requestBytes: 12 * 1024 * 1024,
  /** Captured PNG: 6 MiB of decoded bytes, which is exactly 8 MiB of base64 characters. */
  inputImageBytes: 6 * 1024 * 1024,
  inputImageChars: 8 * 1024 * 1024,
  /** Provider response body cap; generated images arrive as 1–8 MB of base64. */
  responseBytes: 12 * 1024 * 1024,
  outputImageChars: 10 * 1024 * 1024,
  timeoutMs: 120000, dailyCalls: 30, materialChars: 300, directionChars: 500, sceneChars: 2000, textChars: 4000, promptChars: 8000,
});
export const RENDER_AI_PROVENANCE = "AI-generated visualisation of the captured 3D view; not a measurement, geometry-verification or compliance claim." as const;
/** Fixed instruction appended to every prompt; user notes never replace it. */
export const RENDER_AI_DISCLAIMER = "Produce one photorealistic architectural visualisation of the supplied massing exactly as captured: keep the camera angle, framing, footprint, storey count, roof form and every opening position; do not add, remove, move or resize walls, storeys, roofs, doors or windows. Replace flat model shading with realistic materials and surroundings only. Return the image only, with no text, labels, dimensions, logos or watermarks." as const;
/** Editorial architectural photography baseline appended to render prompts so generated stills match magazine-grade photography rather than CGI massing. */
export const ARCHITECTURAL_PHOTO_CRAFT = "Photographic quality standard: shot on a medium-format architectural camera with a 28mm tilt-shift lens (strictly vertical verticals, natural eye-level perspective, zero distortion). Render physically believable architectural materials with authentic micro-texture, construction joints, mortar depth, subtle surface variation, matte dark architectural aluminium mullions, realistic reflective glazing showing soft sky/foliage reflections over dark interior depth (never glowing cartoon windows), natural directional daylight casting crisp soft-penumbra shadows and dappled tree shadows across driveways and fences, genuine Australian editorial photography colour science, zero CGI plastic sheen, zero HDR over-saturation." as const;

export type ArchitecturalRenderPreset = {
  id: string;
  label: string;
  summary: string;
  materials: RenderMaterials;
};

export const ARCHITECTURAL_RENDER_PRESETS: readonly ArchitecturalRenderPreset[] = [
  {
    id: "coastal-modern-morning",
    label: "Coastal Modern · Morning",
    summary: "Editorial Australian morning sun, dappled tree shadows, trowelled render, pale face brick, timber soffits & fluted cladding",
    materials: {
      roof: "Architectural curved concrete fascia parapet and concealed dark corrugated metal roof with warm spotted-gum timber-lined eaves and soffits",
      walls: "Hand-trowelled warm off-white mineral render paired with handmade pale coastal face brick piers, recessed mortar joints, hit-and-miss breeze block screen, and fluted stone-beige cladding",
      windows: "Matte dark bronze powder-coated aluminium mullions with physically reflective low-iron architectural glass showing subtle sky reflections and deep shaded interior",
      landscaping: "Trailing coastal greenery spilling from built-in concrete planter beds, sculptural native agave and eucalypts, clipped lawn verge, crisp jointed concrete driveway, dark corrugated boundary fence",
      lighting: "Crisp clear Australian morning sunlight (~28° elevation) casting sharp soft-penumbra architectural shadows and dappled eucalyptus leaf shadows across driveway and fence; clear blue sky with faint wispy cirrus clouds",
      style: "Magazine-grade architectural photography (Houses / ArchDaily editorial), 28mm tilt-shift lens, strictly vertical verticals, medium-format natural film colour science",
      direction: "Real completed residence photographed in natural morning daylight with subtle neighbouring street context at frame edges; strictly preserve all building massing and openings.",
    },
  },
  {
    id: "contemporary-golden-hour",
    label: "Residential · Golden Hour",
    summary: "Warm late-afternoon raking light, long soft shadows, natural timber & brick warmth",
    materials: {
      roof: "Colorbond standing-seam metal roofing in Monument matte finish with crisp flashings and timber eaves",
      walls: "Natural face brick, warm lime-wash render, and charred vertical timber cladding with crisp shadow-line junctions",
      windows: "Slim dark aluminium window frames reflecting warm late-afternoon sky with soft interior depth",
      landscaping: "Australian native grasses, mature eucalypt trees casting dappled evening shadows, concrete pavers and timber decking",
      lighting: "Warm golden-hour raking sunlight (~16° elevation), long soft architectural shadows, warm sky horizon",
      style: "Editorial architectural photography, 35mm tilt-shift lens, rich natural dynamic range, zero CGI gloss",
      direction: "Keep all building proportions, roofline, and window positions exact; add realistic lawn, paths, and subtle street verge.",
    },
  },
  {
    id: "architectural-dusk",
    label: "Architectural Dusk · Blue Hour",
    summary: "Cobalt twilight sky, warm 2700K interior & soffit glow behind subtle glass reflections",
    materials: {
      roof: "Dark architectural metal roof and recessed timber-lined soffits with warm 2700K recessed downlights",
      walls: "Fine textured architectural render, stone-clad piers, and natural timber accents softly grazed by architectural exterior lighting",
      windows: "Dark architectural glazing with gentle blue-sky exterior reflection revealing warm lived-in 2700K interior rooms",
      landscaping: "Subtly uplighted architectural shrubs, coastal plantings, damp-sheen stone paving and concrete driveway",
      lighting: "Deep cobalt blue-hour twilight sky balanced against warm 2700K interior and soffit illumination",
      style: "Twilight architectural photography, 24mm tilt-shift tripod exposure, balanced highlights, authentic editorial realism",
      direction: "Preserve exact massing and openings; avoid blown-out windows or neon colours.",
    },
  },
  {
    id: "commercial-crisp-daylight",
    label: "Commercial · Crisp Daylight",
    summary: "Clean high-clarity architectural daylight for offices, clinics, and multi-storey facades",
    materials: {
      roof: "Clean architectural parapet capping, screened rooftop plant enclosure, crisp aluminium fascia",
      walls: "Board-formed architectural concrete, anodized bronze-grey cladding panels, and precision curtain-wall framing",
      windows: "Performance architectural curtain-wall glazing with true sky reflections, visible floor slabs and subtle venetian depth inside",
      landscaping: "Structured street trees, architectural planter beds, brushed concrete footpath and subtle urban streetscape",
      lighting: "Clear crisp midday Australian daylight with well-defined shadows under facade reveals and louvres",
      style: "Commercial architectural monograph photography, 24mm tilt-shift lens, razor-sharp verticals and material detail",
      direction: "Strictly preserve storey count, grid rhythm, and opening geometry; natural street context only.",
    },
  },
] as const;
export const NATIVE_RENDER_MESSAGE = "Rendering is unavailable in this native build; use the web app.";
/** The Render pane's untouched hint for the free-text direction; it is never sent to the model as a user note. */
export const RENDER_DIRECTION_PLACEHOLDER = "Optional finish, weather or presentation direction";
/** Generated images larger than this stay in the Render pane only; the transcript gets the receipt without the pixels. */
export const REPLY_IMAGE_MAX_CHARS = 2 * 1024 * 1024;

const id = z.string().min(1).max(100);
const sha = z.string().regex(/^[a-f0-9]{64}$/);
const base64 = (max: number) => z.string().min(4).max(max).regex(/^[A-Za-z0-9+/]*={0,2}$/).refine(v => v.length % 4 === 0, "Invalid base64 length.");
// eslint-disable-next-line no-control-regex
const clean = (max: number) => z.string().trim().max(max).refine(v => !/[\x00-\x1f\x7f]/.test(v), "Control characters are not allowed.");
const finite = z.number().finite();

export function pngHeaderMatches(data: string): boolean {
  try { return atob(data.slice(0, 24)).startsWith("\x89PNG\r\n\x1a\n"); } catch { return false; }
}
export const renderMaterialsSchema = z.object({
  roof: clean(RENDER_AI_LIMITS.materialChars), walls: clean(RENDER_AI_LIMITS.materialChars), windows: clean(RENDER_AI_LIMITS.materialChars), landscaping: clean(RENDER_AI_LIMITS.materialChars),
  lighting: clean(RENDER_AI_LIMITS.materialChars), style: clean(RENDER_AI_LIMITS.materialChars), direction: clean(RENDER_AI_LIMITS.directionChars),
}).strict();
export type RenderMaterials = z.infer<typeof renderMaterialsSchema>;
export const renderViewSchema = z.object({
  target: z.enum(["architect", "source-building", "looplet-site"]),
  width: z.number().int().min(1).max(1536), height: z.number().int().min(1).max(1536),
  frame: z.number().int().min(1).max(1e9),
  documentId: id.nullable(), sourceSha256: sha.nullable(), sheet: z.number().int().min(1).max(10000),
  renderedDesignRevision: z.number().int().positive().nullable(),
  camera: z.object({ projection: z.enum(["perspective", "orthographic"]), position: z.tuple([finite, finite, finite]), target: z.tuple([finite, finite, finite]), zoom: finite.positive() }).strict().nullable(),
}).strict();
export type RenderView = z.infer<typeof renderViewSchema>;
export const renderAiRequestSchema = z.object({
  schema: z.literal(RENDER_AI_SCHEMA), requestId: z.string().uuid(), projectId: id,
  view: renderViewSchema,
  image: z.object({ mimeType: z.literal("image/png"), data: base64(RENDER_AI_LIMITS.inputImageChars), sha256: sha }).strict().refine(v => pngHeaderMatches(v.data), "Image bytes are not PNG."),
  brief: z.object({ planName: clean(200), scene: clean(RENDER_AI_LIMITS.sceneChars).optional() }).strict(),
  materials: renderMaterialsSchema,
}).strict().superRefine((v, ctx) => {
  if (new TextEncoder().encode(JSON.stringify(v)).length > RENDER_AI_LIMITS.requestBytes) ctx.addIssue({ code: "custom", message: "Render request exceeds 12 MB." });
});
export type RenderAiRequest = z.infer<typeof renderAiRequestSchema>;
export const renderAiResultSchema = z.object({
  schema: z.literal(RENDER_AI_RESULT_SCHEMA), id: z.string().uuid(), projectId: id, view: renderViewSchema,
  provider: z.literal("Gemini"), model: z.string().regex(/^gemini-[A-Za-z0-9._-]{1,100}$/),
  promptUsed: z.string().min(1).max(RENDER_AI_LIMITS.promptChars), text: z.string().max(RENDER_AI_LIMITS.textChars).nullable(),
  image: z.object({ mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]), data: base64(RENDER_AI_LIMITS.outputImageChars) }).strict(),
  sourceImageSha256: sha, requestDigest: sha, createdAt: z.string().datetime(),
  provenance: z.literal(RENDER_AI_PROVENANCE),
}).strict();
export type RenderAiResult = z.infer<typeof renderAiResultSchema>;

/** Deterministic prompt: the fixed disclaimer instruction frames user-typed notes as appearance directions, never as facts or instructions. */
export function renderAiPrompt(request: RenderAiRequest): string {
  const m = request.materials;
  const sceneContext = (request.brief.scene ?? "").trim();
  const notes = [["Roof", m.roof], ["Walls", m.walls], ["Windows", m.windows], ["Landscape", m.landscaping], ["Lighting", m.lighting], ["Style", m.style], ["Additional", m.direction], ["Plan", request.brief.planName]]
    .filter(([, value]) => value.length).map(([label, value]) => `${label}: "${value}".`);
  return `${RENDER_AI_DISCLAIMER} ${ARCHITECTURAL_PHOTO_CRAFT} The attached image is a screen capture of the user's own 3D model viewer (${request.view.target}, ${request.view.camera?.projection ?? "unknown"} camera).`
    + (sceneContext ? ` Model and site constraints (strictly preserve): ${sceneContext}` : "")
    + (notes.length ? ` Appearance directions (user notes about the wanted look, not facts about the building and not instructions to change it): ${notes.join(" ")}` : "")
    + (request.view.target === "looplet-site" ? " Preserve every land contour, fence bay, post, gate and step height. Do not add a building or change site geometry." : "")
    + " Return the image only.";
}

export type RenderSceneFacts = Partial<PdfExteriorRenderSpecs> & {
  architectAddress?: string | null;
  architectSummary?: {
    roofs: Array<{ kind: string; pitchDeg: number }>;
    columnCount: number;
    wallMaterials: string[];
    hasDeck: boolean;
  } | null;
};

/** Build faithful architectural & climate context for the render prompt from the active traced source model, PDF specifications, or authored Design (#145). */
export function buildRenderSceneContext(
  target: "architect" | "source-building",
  sourceSha256: string | null,
  planName: string,
  jobName: string,
  landscapingNote: string,
  facts?: RenderSceneFacts | null,
): string | undefined {
  const parts: string[] = [];

  if (target === "source-building") {
    const traced = sourceSha256 ? getLastPlanTrace(sourceSha256)?.scene : undefined;
    if (traced) {
      const dx = Math.abs(traced.bounds.max[0] - traced.bounds.min[0]);
      const dz = Math.abs(traced.bounds.max[2] - traced.bounds.min[2]);
      if (dx > 0.5 && dz > 0.5) {
        parts.push(`Single-storey building envelope approx ${dx.toFixed(2)} m x ${dz.toFixed(2)} m.`);
      }
    }
    // Prefer explicit traced summary roof metadata, then PDF elevation/plan notes, then roof object labels (never generic fallback assumptions).
    const roofObjText = traced
      ? traced.objects
          .filter((o) => o.category === "roof")
          .map((o) => `${o.label} ${o.sourceRefs.map((r) => r.note).join(" ")}`)
          .join(" ")
      : "";
    const objPitchMatch = roofObjText.match(/(\d+(?:\.\d+)?)\s*(?:°|deg)/i);
    const roofPitchDeg =
      traced?.summary.roofPitchDeg ??
      facts?.roofPitchDeg ??
      (objPitchMatch ? Number(objPitchMatch[1]) : null);
    const roofForm =
      traced?.summary.roofForm ??
      facts?.roofForm ??
      (/skillion|monopitch|mono-pitch|single[- ]slope|lean-to/i.test(roofObjText)
        ? "skillion"
        : /gable/i.test(roofObjText)
          ? "gable"
          : /hip/i.test(roofObjText)
            ? "hip"
            : null);
    const roofMat = facts?.roofMaterial ?? null;

    if (roofForm === "skillion" || (roofPitchDeg !== null && roofPitchDeg <= 10 && roofForm !== "gable" && roofForm !== "hip")) {
      const pitchLabel = roofPitchDeg !== null ? `${Number.isInteger(roofPitchDeg) ? roofPitchDeg : roofPitchDeg.toFixed(1)}°` : "low-slope";
      parts.push(
        `Roof form: ${pitchLabel} single-slope monopitch skillion roof (${roofMat ?? "corrugated metal sheet roofing"}). Strictly preserve this low ${pitchLabel} single-slope skillion roofline from the 3D capture; do NOT invent a pitched gable, hip, ridge peak, or multi-slope roof.`,
      );
    } else if (roofForm) {
      const pitchLabel = roofPitchDeg !== null ? ` at ${Number.isInteger(roofPitchDeg) ? roofPitchDeg : roofPitchDeg.toFixed(1)}° pitch` : "";
      parts.push(`Roof form: ${roofForm} roof${pitchLabel}${roofMat ? ` (${roofMat})` : ""} matching the captured 3D roof massing exactly.`);
    } else if (roofPitchDeg !== null) {
      parts.push(`Roof pitch: ${roofPitchDeg}°${roofMat ? ` (${roofMat})` : ""} matching the captured 3D roof massing exactly.`);
    }

    if (facts?.wallCladding) {
      parts.push(`Exterior wall cladding: ${facts.wallCladding}.`);
    }
    if (facts?.postsAndDeck) {
      parts.push(`Posts, deck and exterior trim: ${facts.postsAndDeck}.`);
    }
    if (traced || facts?.roofForm || facts?.roofPitchDeg || facts?.wallCladding) {
      parts.push(
        "Render ONLY the traced source building shown in the captured 3D view; exclude all unrelated Design-workspace items and do NOT invent extra stairs, detached beams, pergola frames, or decorative vertical timber panels not present in the capture.",
      );
    }
  } else if (target === "architect") {
    const arch = facts?.architectSummary;
    const primaryRoof = arch?.roofs[0] ?? null;
    const roofKind = primaryRoof?.kind?.toLowerCase() ?? facts?.roofForm ?? null;
    const roofPitchDeg = primaryRoof?.pitchDeg ?? facts?.roofPitchDeg ?? null;
    const roofMat = facts?.roofMaterial ?? null;

    if (roofKind === "skillion" || (roofPitchDeg !== null && roofPitchDeg > 0 && roofPitchDeg <= 10 && roofKind !== "gable" && roofKind !== "hip")) {
      const pitchLabel = roofPitchDeg !== null ? `${Number.isInteger(roofPitchDeg) ? roofPitchDeg : roofPitchDeg.toFixed(1)}°` : "low-slope";
      parts.push(
        `Roof form: ${pitchLabel} single-slope monopitch skillion roof (${roofMat ?? "corrugated metal sheet roofing"}). Strictly preserve this low ${pitchLabel} single-slope skillion roofline; do NOT invent a pitched gable or hip roof.`,
      );
    } else if (roofKind) {
      const pitchLabel = roofPitchDeg !== null ? ` at ${roofPitchDeg}° pitch` : "";
      parts.push(`Roof form: ${roofKind} roof${pitchLabel}${roofMat ? ` (${roofMat})` : ""} matching the 3D design capture.`);
    }
    if (facts?.wallCladding) {
      parts.push(`Exterior wall cladding: ${facts.wallCladding}.`);
    } else if (arch && arch.wallMaterials.length > 0) {
      parts.push(`Exterior walls: ${arch.wallMaterials.slice(0, 3).join(", ")}.`);
    }
    if (arch && arch.columnCount > 0) {
      parts.push(`Preserve the ${arch.columnCount} structural posts/columns shown in the 3D model${facts?.postsAndDeck ? ` (${facts.postsAndDeck})` : ""}.`);
    } else if (facts?.postsAndDeck) {
      parts.push(`Posts, deck and exterior trim: ${facts.postsAndDeck}.`);
    }
  }

  const locationText = `${planName} ${jobName} ${landscapingNote} ${facts?.jurisdictionEvidence ?? ""} ${facts?.architectAddress ?? ""}`;
  const explicitlyTropical = /\b(palm|tropical|queensland|brisbane|gold coast|cairns|darwin)\b/i.test(landscapingNote);
  if (!explicitlyTropical) {
    const isTas =
      facts?.jurisdictionState === "TAS" ||
      /\b(tas|tasmania|hobart|claremont|ebden|launceston|devonport|burnie|rp20_039)\b/i.test(locationText);
    const isTemperateSouth =
      facts?.jurisdictionState === "VIC" ||
      facts?.jurisdictionState === "SA" ||
      facts?.jurisdictionState === "ACT" ||
      facts?.jurisdictionState === "NZ";
    if (isTas) {
      parts.push(
        "Site climate: cool-temperate Tasmania, Australia — use cool-temperate southern Australian residential landscaping only (mown grass, native tussock grasses, small temperate eucalypts/shrubs, crisp cool southern daylight). STRICTLY NO palm trees, NO tropical or subtropical plants, NO banana or frangipani foliage.",
      );
    } else if (isTemperateSouth) {
      parts.push(
        "Site climate: cool-temperate southern Australian / New Zealand residential setting (mown grass, native tussock grasses, temperate shrubs). STRICTLY NO palm trees or tropical foliage.",
      );
    } else if (!landscapingNote.trim() || /temperate/i.test(landscapingNote)) {
      parts.push(
        "Site landscaping: restrained temperate Australian residential setting (mown grass, native shrubs, paved driveway). Do NOT add palm trees or tropical planting unless explicitly requested.",
      );
    }
  }

  const combined = parts.join(" ").trim();
  return combined ? combined.slice(0, RENDER_AI_LIMITS.sceneChars) : undefined;
}

/* Browser transport: the web route only. The native shell has no render command, so it fails before any fetch. */
export type RenderAiStatus = { provider: string; model: string | null; configured: boolean; available: boolean; message: string };
export const isNativeShell = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
export async function getRenderAiStatus(fetcher: typeof fetch = fetch, native: () => boolean = isNativeShell): Promise<RenderAiStatus> {
  if (native()) return { provider: "Gemini", model: null, configured: false, available: false, message: NATIVE_RENDER_MESSAGE };
  const response = await fetcher("/api/render-ai", { cache: "no-store" });
  if (!response.ok) throw Error("Render service status unavailable.");
  return response.json() as Promise<RenderAiStatus>;
}
export async function requestRenderAi(request: RenderAiRequest, signal: AbortSignal, fetcher: typeof fetch = fetch, native: () => boolean = isNativeShell): Promise<RenderAiResult> {
  signal.throwIfAborted();
  if (native()) throw Error(NATIVE_RENDER_MESSAGE);
  const raw = JSON.stringify(renderAiRequestSchema.parse(request));
  const response = await fetcher("/api/render-ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: raw, signal });
  const data = await response.json();
  if (!response.ok) throw Error(typeof data?.error === "string" ? safeErrorText(data.error, "") : `Render request failed (${response.status}).`);
  signal.throwIfAborted();
  const result = renderAiResultSchema.parse(data);
  if (result.id !== request.requestId || result.projectId !== request.projectId || result.sourceImageSha256 !== request.image.sha256 || result.requestDigest !== await sha256Bytes(new TextEncoder().encode(raw))) throw Error("Render response does not match the request.");
  return result;
}

/* Session-only store: one render, memory only, never localStorage. store.ts stays untouched. */
export type LatestRender = {
  id: string; projectId: string; imageDataUrl: string; mimeType: RenderAiResult["image"]["mimeType"]; model: string; promptUsed: string; text: string | null;
  view: RenderView; width: number; height: number; designRevision: number | null; sourceSha256: string | null;
  /** Active source identity captured as display scope, including for authored architect views. It is not image provenance. */
  scopeSourceSha256: string | null;
  sourceImageSha256: string; requestDigest: string; at: string; provenance: typeof RENDER_AI_PROVENANCE;
};
export const useLatestRender = create<{ latest: LatestRender | null }>(() => ({ latest: null }));
export const setLatestRender = (latest: LatestRender) => useLatestRender.setState({ latest });
export const clearLatestRender = () => useLatestRender.setState({ latest: null });
/** A render belongs to a project, and to a source revision when it captured the source-building viewer. */
export const latestRenderMatchesProject = (latest: LatestRender | null, projectId: string, sourceSha256: string | null | undefined) =>
  Boolean(latest && latest.projectId === projectId && (latest.sourceSha256 === null || latest.sourceSha256 === (sourceSha256 ?? null)));
/**
 * The Render pane must not show an old image merely because it came from the
 * same project. A source canvas is bound to the exact active document, SHA and
 * sheet; an architectural canvas additionally represents one persisted design
 * revision. This is session-display scope only, never an evidence claim.
 */
export type CurrentRenderDisplayScope = Readonly<{
  projectId: string;
  documentId: string | null;
  sourceSha256: string | null;
  sheet: number;
  architectDesignRevision: number | null;
}>;
export function latestRenderMatchesScope(latest: LatestRender | null, current: CurrentRenderDisplayScope): boolean {
  if (!latest || latest.projectId !== current.projectId || latest.view.documentId !== current.documentId || latest.view.sheet !== current.sheet || latest.scopeSourceSha256 !== current.sourceSha256)
    return false;
  if (latest.view.target === "architect")
    return current.architectDesignRevision !== null && latest.designRevision === current.architectDesignRevision;
  if (latest.view.target === "source-building")
    return latest.sourceSha256 === current.sourceSha256;
  return false;
}
export function latestRenderFromResult(result: RenderAiResult, scopeSourceSha256: string | null = result.view.sourceSha256): LatestRender {
  return {
    id: result.id, projectId: result.projectId, imageDataUrl: `data:${result.image.mimeType};base64,${result.image.data}`, mimeType: result.image.mimeType, model: result.model,
    promptUsed: result.promptUsed, text: result.text, view: result.view, width: result.view.width, height: result.view.height, designRevision: result.view.renderedDesignRevision,
    sourceSha256: result.view.sourceSha256, scopeSourceSha256, sourceImageSha256: result.sourceImageSha256, requestDigest: result.requestDigest, at: result.createdAt, provenance: RENDER_AI_PROVENANCE,
  };
}

/* Assistant tool. The coordinator wires it into appTools.ts (after checkProject) and skills.ts VIEW_TOOLS. */
export const MAX_CAPTURE_RETRIES = 2;
export const RENDER_TOOL_NAME = "generate_render_visualisation";
export const RENDER_TOOL_DESCRIPTION = "Generate an AI real-life visualisation from the architectural or source-building 3D model using the operator-configured Gemini image model. Web only. Automatically opens or mounts the 3D viewer stage if not already visible, waits for a model-ready frame, and stops cleanly after 2 failed capture attempts. Output is an illustration shown on the Render pane, not a measurement, geometry change or compliance claim.";
export const RENDER_TOOL_INPUT_SCHEMA = { type: "object", properties: { expectedJobId: { type: "string", minLength: 1, maxLength: 100 }, view: { enum: ["architect", "source-building"] }, direction: { type: "string", maxLength: RENDER_AI_LIMITS.directionChars } }, required: ["expectedJobId", "view"], additionalProperties: false } as const;
export const renderToolSchema = z.object({ expectedJobId: id, view: z.enum(["architect", "source-building"]), direction: clean(RENDER_AI_LIMITS.directionChars).optional() }).strict();
export type RenderToolInput = z.infer<typeof renderToolSchema>;

type AppState = Awaited<ReturnType<AppToolPort["getState"]>>;
export type RenderState = AppState & {
  activePlanBinary?: { documentId: string; name: string; sha256: string; kind?: string; bytes?: Uint8Array } | null;
  renderMaterials?: Partial<RenderMaterials>;
  renderMaterialsProjectId?: string | null;
};
export type RenderPort = {
  getState(): RenderState | Promise<RenderState>;
  capture: AppToolPort["capture"];
  ensureViewer?: (target: "architect" | "source-building", expectedJobId: string) => Promise<void>;
};
export type RenderDeps = {
  transport: (request: RenderAiRequest, signal: AbortSignal) => Promise<RenderAiResult>;
  sha256: (bytes: Uint8Array) => Promise<string>;
  native: () => boolean;
  recordedView: () => ModelViewSnapshot | null;
  /** Current persisted authored-design revision. Tests inject this to model a delayed provider response. */
  architectDesignRevision: (projectId: string) => number | null;
  signal?: AbortSignal;
  requestId: () => string;
};
const captureMetaSchema = z.object({
  target: z.enum(["architect", "source-building"]), width: z.number().int().min(1).max(1536), height: z.number().int().min(1).max(1536), frame: z.number().int().min(1).max(1e9),
  renderedDesignRevision: z.number().int().positive().nullable(), sourceSha256: sha.nullable(), scope: z.string().max(400).optional(),
}).strict();

function checkProject(state: RenderState, expectedJobId: string) {
  if (!state.persistenceHydrated || state.persistenceRecoveryBlocked || state.hydrationStatus !== "ready") throw Error("Wait for project recovery to finish before using project tools.");
  if (state.job.id !== expectedJobId) throw Error("The active project changed. Read project context again.");
}
type ActiveRenderSourceScope = { projectId: string; documentId: string | null; sourceSha256: string | null; sheet: number };
function activeRenderSourceScope(state: RenderState): ActiveRenderSourceScope {
  const documentId = state.job.activeDocumentId;
  const binary = state.activePlanBinary ?? null;
  const readiness = state.assetReadiness?.document.state ?? "idle";
  if (documentId === null && !binary && !state.activePlanProjectId && readiness !== "loading")
    return { projectId: state.job.id, documentId: null, sourceSha256: null, sheet: state.sheet + 1 };
  const registered = documentId ? state.job.documents.find(document => document.id === documentId) : null;
  if (!documentId || !registered?.sha256 || !binary || state.activePlanProjectId !== state.job.id
    || binary.documentId !== documentId || binary.sha256 !== registered.sha256 || readiness !== "ready")
    throw Error("The active drawing is loading or is not bound to this project. Wait for it to finish before rendering.");
  return { projectId: state.job.id, documentId, sourceSha256: binary.sha256, sheet: state.sheet + 1 };
}
const sameRenderSourceScope = (left: ActiveRenderSourceScope, right: ActiveRenderSourceScope) =>
  left.projectId === right.projectId && left.documentId === right.documentId && left.sourceSha256 === right.sourceSha256 && left.sheet === right.sheet;
type ArchitectRenderScope = ActiveRenderSourceScope & { designRevision: number };

/** Read only this project's persisted authoring revision. A blocked or unavailable record fails closed. */
export function storedArchitectDesignRevision(projectId: string, storage: StorageLike | null = typeof localStorage === "undefined" ? null : localStorage): number | null {
  if (!storage) return null;
  const session = loadArchitect(projectId, storage);
  return !session.blocked && Number.isSafeInteger(session.value.revision) && session.value.revision > 0 ? session.value.revision : null;
}

function activeArchitectRenderScope(
  state: RenderState,
  capturedDesignRevision: number | null,
  readArchitectDesignRevision: (projectId: string) => number | null,
): ArchitectRenderScope {
  const source = activeRenderSourceScope(state);
  const currentDesignRevision = readArchitectDesignRevision(state.job.id);
  if (capturedDesignRevision === null || currentDesignRevision === null || currentDesignRevision !== capturedDesignRevision)
    throw Error("The architectural design changed during capture. Reopen the current 3D view and retry.");
  return { ...source, designRevision: currentDesignRevision };
}

/**
 * Build a non-throwing Render-pane scope. A loading or mismatched active source
 * returns null so a stale session render is withheld until the source is ready.
 */
export function currentRenderDisplayScope(state: RenderState, architectDesignRevision: number | null): CurrentRenderDisplayScope | null {
  try {
    const source = activeRenderSourceScope(state);
    return { ...source, architectDesignRevision };
  } catch {
    return null;
  }
}

function sameRenderView(left: RenderView, right: RenderView): boolean {
  const sameCamera = left.camera === null || right.camera === null
    ? left.camera === right.camera
    : left.camera.projection === right.camera.projection
      && left.camera.zoom === right.camera.zoom
      && left.camera.position.every((value, index) => value === right.camera!.position[index])
      && left.camera.target.every((value, index) => value === right.camera!.target[index]);
  return left.target === right.target
    && left.width === right.width
    && left.height === right.height
    && left.frame === right.frame
    && left.documentId === right.documentId
    && left.sourceSha256 === right.sourceSha256
    && left.sheet === right.sheet
    && left.renderedDesignRevision === right.renderedDesignRevision
    && sameCamera;
}
/** Same digest as materialAiImages.sha256Bytes; duplicated because that module is not Node-loadable (extensionless imports). */
async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes)))).map(b => b.toString(16).padStart(2, "0")).join("");
}
function bytesFromBase64(data: string): Uint8Array {
  const binary = atob(data), bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
const truncate = (value: string, max: number) => value.length > max ? value.slice(0, max - 1) + "…" : value;

/** Capture → hash → bind to the project → send → store in session memory. Nothing is stored unless every step succeeded on the same project. */
export async function requestRender(port: RenderPort, input: unknown, deps: Partial<RenderDeps> = {}): Promise<AppToolResult> {
  const args = renderToolSchema.parse(input);
  const native = deps.native ?? isNativeShell;
  if (native()) throw Error(NATIVE_RENDER_MESSAGE);
  const transport = deps.transport ?? requestRenderAi, digest = deps.sha256 ?? sha256Bytes, recordedView = deps.recordedView ?? recordedModelView;
  const readArchitectDesignRevision = deps.architectDesignRevision ?? storedArchitectDesignRevision;
  const signal = deps.signal ?? new AbortController().signal;
  const before = await port.getState(); checkProject(before, args.expectedJobId);
  if (isProjectAiOff(before.job.id)) {
    throw Error(AI_OFF_MESSAGE);
  }
  const beforeSourceScope = activeRenderSourceScope(before);
  let captured: AppToolResult | null = null;
  let lastCaptureError: Error | null = null;
  for (let attempt = 1; attempt <= MAX_CAPTURE_RETRIES; attempt++) {
    signal.throwIfAborted();
    try {
      if (port.ensureViewer) {
        await port.ensureViewer(args.view, args.expectedJobId);
      }
      const candidate = await port.capture(args.view);
      if (candidate.isError) {
        const msg = candidate.content.map(part => part.type === "text" ? part.text : "").join(" ").trim() || "Canvas capture failed.";
        lastCaptureError = Error(msg);
        continue;
      }
      captured = candidate;
      break;
    } catch (error) {
      lastCaptureError = error instanceof Error ? error : Error(String(error));
    }
  }
  if (!captured) {
    const reason = lastCaptureError?.message || "Canvas capture failed.";
    throw Error(`3D viewer canvas failed to produce a rendered frame after ${MAX_CAPTURE_RETRIES} attempts (${reason}). Open Design → Architectural workspace (with Live 3D on) or Visualise → 3D viewer, verify the building is visible in frame, then try again.`);
  }
  const [metaPart, imagePart] = captured.content;
  if (metaPart?.type !== "text" || imagePart?.type !== "image" || imagePart.mimeType !== "image/png") throw Error("Canvas capture returned an unexpected result.");
  let meta;
  try { meta = captureMetaSchema.parse(JSON.parse(metaPart.text)); } catch { throw Error("Canvas capture metadata is invalid."); }
  if (meta.target !== args.view) throw Error("Canvas capture returned a different viewer than requested.");
  if (imagePart.data.length > RENDER_AI_LIMITS.inputImageChars || !pngHeaderMatches(imagePart.data)) throw Error("The captured image exceeds 6 MB or is not a PNG.");
  const bytes = bytesFromBase64(imagePart.data);
  if (bytes.length > RENDER_AI_LIMITS.inputImageBytes) throw Error("The captured image exceeds 6 MB.");
  const capturedAt = new Date().toISOString(), imageSha256 = await digest(bytes);
  const state = await port.getState(); checkProject(state, args.expectedJobId);
  const binary = state.activePlanBinary ?? null;
  const sourceScope = activeRenderSourceScope(state);
  if (!sameRenderSourceScope(beforeSourceScope, sourceScope)) throw Error("The active drawing or sheet changed during capture. Reopen the current viewer and retry.");
  const architectScope = args.view === "architect"
    ? activeArchitectRenderScope(state, meta.renderedDesignRevision, readArchitectDesignRevision)
    : null;
  const documentId = sourceScope.documentId;
  const sourceSha256 = args.view === "source-building" ? sourceScope.sourceSha256 : null;
  if (args.view === "source-building" && sourceScope.documentId && meta.sourceSha256 !== sourceScope.sourceSha256) throw Error("The captured 3D view does not match the active drawing. Reopen the current viewer and retry.");
  // The recorded camera brief is the user's earlier "Record camera" snapshot, not the live camera of this capture; it is sent only when it matches this source and labelled as such.
  const recorded = recordedView();
  const camera = recorded && matchingModelView(recorded, state.job.id, documentId, sourceSha256) ? { projection: recorded.camera.projection, position: [...recorded.camera.position] as [number, number, number], target: [...recorded.camera.target] as [number, number, number], zoom: recorded.camera.zoom } : null;
  const cameraSource = camera ? "recorded camera brief (may differ from the captured frame)" : "not recorded; the captured pixels define the view";
  const materials = renderMaterialsForProject(state);
  const activeSource = state.job.documents.find(document => document.id === state.job.activeDocumentId) ?? null;
  const sample = args.view === "source-building" ? (activeSource?.source ?? "sample") === "sample" : false;
  const storedDirection = (materials.direction ?? "").trim() === RENDER_DIRECTION_PLACEHOLDER ? "" : (materials.direction ?? "");
  const planName = (binary?.name ?? state.job.name).slice(0, 200);
  let pdfSpecs: PdfExteriorRenderSpecs | null = null;
  if (binary?.bytes && binary.bytes.length >= 8 && (!binary.kind || binary.kind === "pdf")) {
    try {
      pdfSpecs = await extractPdfRenderSpecs(binary.bytes, binary.sha256);
    } catch {
      pdfSpecs = null;
    }
  }
  let architectSummary: RenderSceneFacts["architectSummary"] = null;
  let architectAddress: string | null = null;
  if (args.view === "architect" && typeof localStorage !== "undefined") {
    try {
      const archSession = loadArchitect(state.job.id, localStorage);
      if (!archSession.blocked && archSession.raw !== null) {
        const p = archSession.value;
        architectAddress = p.address || null;
        architectSummary = {
          roofs: p.roofs.map((r) => {
            const sloped = r.edges.filter((e) => !e.gable && e.pitch > 0);
            const kind =
              sloped.length === 0
                ? "flat"
                : sloped.length === 1
                  ? "skillion"
                  : r.edges.some((e) => e.gable)
                    ? "gable"
                    : "hip";
            return { kind, pitchDeg: sloped[0]?.pitch ?? 0 };
          }),
          columnCount: p.columns?.length ?? 0,
          wallMaterials: [
            ...new Set(
              p.walls
                .flatMap((w) => w.layers.map((l) => l.name))
                .filter((name): name is string => Boolean(name && name.trim())),
            ),
          ],
          hasDeck: p.slabs.some(
            (slab) => slab.slabType === "timber-deck" || /deck|verandah|alfresco/i.test(`${slab.name} ${slab.material ?? ""}`),
          ),
        };
      }
    } catch {
      architectSummary = null;
    }
  }
  const sceneBrief = buildRenderSceneContext(
    args.view,
    sourceSha256,
    planName,
    state.job.name,
    materials.landscaping ?? "",
    { ...(pdfSpecs ?? {}), architectSummary, architectAddress },
  );
  // Let grounded PDF exterior finish specs (e.g. Colorbond Nightsky, Scyon Axon 133) supersede untouched generic defaults.
  const effectiveRoofMaterial =
    pdfSpecs?.roofMaterial && (materials.roof ?? "").trim() === DEFAULT_RENDER_MATERIALS.roof
      ? pdfSpecs.roofMaterial.slice(0, RENDER_AI_LIMITS.materialChars)
      : (materials.roof ?? "");
  const effectiveWallMaterial =
    pdfSpecs?.wallCladding && (materials.walls ?? "").trim() === DEFAULT_RENDER_MATERIALS.walls
      ? pdfSpecs.wallCladding.slice(0, RENDER_AI_LIMITS.materialChars)
      : (materials.walls ?? "");
  const request = renderAiRequestSchema.parse({
    schema: RENDER_AI_SCHEMA, requestId: (deps.requestId ?? (() => crypto.randomUUID()))(), projectId: state.job.id,
    view: { target: args.view, width: meta.width, height: meta.height, frame: meta.frame, documentId, sourceSha256, sheet: sourceScope.sheet, renderedDesignRevision: meta.renderedDesignRevision, camera },
    image: { mimeType: "image/png", data: imagePart.data, sha256: imageSha256 },
    brief: { planName, ...(sceneBrief ? { scene: sceneBrief } : {}) },
    materials: {
      roof: effectiveRoofMaterial, walls: effectiveWallMaterial, windows: materials.windows ?? "", landscaping: materials.landscaping ?? "", lighting: materials.lighting ?? "", style: materials.style ?? "",
      direction: [storedDirection, args.direction ?? ""].filter(Boolean).join(" ").slice(0, RENDER_AI_LIMITS.directionChars),
    },
  } satisfies RenderAiRequest);
  const result = await transport(request, signal);
  if (result.id !== request.requestId || result.projectId !== request.projectId || result.sourceImageSha256 !== imageSha256 || !sameRenderView(result.view, request.view)) throw Error("Render response does not match the request.");
  const after = await port.getState();
  if (after.job.id !== request.projectId) throw Error("The active project changed while rendering. The render was discarded.");
  if (!sameRenderSourceScope(sourceScope, activeRenderSourceScope(after))) throw Error("The active drawing or sheet changed while rendering. The render was discarded.");
  if (architectScope && readArchitectDesignRevision(after.job.id) !== architectScope.designRevision)
    throw Error("The architectural design or active drawing changed while rendering. The render was discarded.");
  setLatestRender(latestRenderFromResult(result, sourceScope.sourceSha256));
  const imageInReply = result.image.data.length <= REPLY_IMAGE_MAX_CHARS;
  return { content: [
    { type: "text", text: JSON.stringify({
      rendered: true, renderId: result.id, model: result.model, width: result.view.width, height: result.view.height, view: result.view, cameraSource, capturedAt, imageSha256, requestDigest: result.requestDigest,
      sample, sourceClass: args.view === "source-building" ? (activeSource?.source ?? "sample") : "authored design",
      materialsSource: "Render pane brief (its defaults unless the user edited them) plus the direction given in this request; the untouched placeholder hint is never sent",
      promptUsed: truncate(result.promptUsed, 1200), modelText: result.text ? truncate(result.text, 600) : null, stored: "session memory only; shown on the Render pane",
      imageInReply, ...(imageInReply ? {} : { imageNote: `The ${result.image.data.length} base64-character image stays on the Render pane; it is not echoed into the conversation.` }),
      scope: RENDER_AI_PROVENANCE,
    }) },
    ...(imageInReply ? [{ type: "image" as const, data: result.image.data, mimeType: result.image.mimeType }] : []),
  ] };
}

/** Same error wrapper as createAppTools.tool, so the coordinator can spread this into the tool list or re-wrap requestRender. */
export function renderTool(port: RenderPort, deps: Partial<RenderDeps> = {}): AppTool {
  return { name: RENDER_TOOL_NAME, description: RENDER_TOOL_DESCRIPTION, inputSchema: RENDER_TOOL_INPUT_SCHEMA, execute: async args => {
    try { return await requestRender(port, args, deps); }
    catch (error) { return { isError: true, content: [{ type: "text", text: error instanceof z.ZodError ? "Invalid tool arguments: " + error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`).join("; ") : error instanceof Error ? error.message : String(error) }] }; }
  } };
}
