import { z } from "zod";
import type { EnvironmentId } from "./buildingAppearance.ts";

export const PRESENT_SCENES_DB = "xray-present-scenes-v1";
export const PRESENT_SCENES_STORE = "scenes";
export const PRESENT_SCENES_SCHEMA = "xray.present-scenes/v1" as const;
export const MAX_PRESENT_SCENES_PER_PROJECT = 24;

export type PresentTimePresetId = "morning" | "midday" | "golden" | "dusk";

export type PresentTimePreset = {
  id: PresentTimePresetId;
  label: string;
  timeLabel: string;
  environment: EnvironmentId;
  /** Sun elevation above horizon (degrees) */
  sunElevationDeg: number;
  /** Sun compass azimuth (degrees) */
  sunAzimuthDeg: number;
  sunColor: string;
  sunIntensity: number;
  skyColor: string;
  groundBounceColor: string;
  ambientIntensity: number;
  exposure: number;
  glassEmissiveHex: string;
  glassEmissiveIntensity: number;
};

export const PRESENT_TIME_PRESETS: readonly PresentTimePreset[] = [
  {
    id: "morning",
    label: "Coastal Morning",
    timeLabel: "08:30",
    environment: "daylight",
    sunElevationDeg: 28,
    sunAzimuthDeg: 118,
    sunColor: "#fff5e2",
    sunIntensity: 3.65,
    skyColor: "#e8f2fc",
    groundBounceColor: "#9c9484",
    ambientIntensity: 2.15,
    exposure: 1.18,
    glassEmissiveHex: "#1c2a36",
    glassEmissiveIntensity: 0.06,
  },
  {
    id: "midday",
    label: "Crisp Daylight",
    timeLabel: "12:30",
    environment: "daylight",
    sunElevationDeg: 62,
    sunAzimuthDeg: 165,
    sunColor: "#ffffff",
    sunIntensity: 3.85,
    skyColor: "#f3f8ff",
    groundBounceColor: "#a8a499",
    ambientIntensity: 2.35,
    exposure: 1.14,
    glassEmissiveHex: "#20303c",
    glassEmissiveIntensity: 0.04,
  },
  {
    id: "golden",
    label: "Golden Hour",
    timeLabel: "16:45",
    environment: "sunset",
    sunElevationDeg: 15,
    sunAzimuthDeg: 254,
    sunColor: "#ffd099",
    sunIntensity: 3.9,
    skyColor: "#ffe1c4",
    groundBounceColor: "#8a7160",
    ambientIntensity: 1.85,
    exposure: 1.2,
    glassEmissiveHex: "#ffbe73",
    glassEmissiveIntensity: 0.14,
  },
  {
    id: "dusk",
    label: "Architectural Dusk",
    timeLabel: "18:15",
    environment: "blue-hour",
    sunElevationDeg: 5,
    sunAzimuthDeg: 278,
    sunColor: "#9cb8e8",
    sunIntensity: 1.45,
    skyColor: "#5375a6",
    groundBounceColor: "#384152",
    ambientIntensity: 1.35,
    exposure: 1.12,
    glassEmissiveHex: "#ffcb82",
    glassEmissiveIntensity: 0.58,
  },
] as const;

export function getPresentTimePreset(id: PresentTimePresetId): PresentTimePreset {
  return PRESENT_TIME_PRESETS.find((p) => p.id === id) ?? PRESENT_TIME_PRESETS[0]!;
}

/** Computes a directional sun offset vector from elevation & azimuth angles and building span. */
export function sunOffsetFromPreset(preset: PresentTimePreset, distance: number): [number, number, number] {
  const el = (preset.sunElevationDeg * Math.PI) / 180;
  const az = (preset.sunAzimuthDeg * Math.PI) / 180;
  const r = Math.max(8, distance);
  const horiz = Math.cos(el) * r;
  return [
    Math.round(Math.sin(az) * horiz * 1000) / 1000,
    Math.round(Math.sin(el) * r * 1000) / 1000,
    Math.round(Math.cos(az) * horiz * 1000) / 1000,
  ];
}

const finite = z.number().finite().min(-1e6).max(1e6);
const vec3Schema = z.tuple([finite, finite, finite]);

export const presentCameraPoseSchema = z
  .object({
    position: vec3Schema,
    target: vec3Schema,
    fov: z.number().finite().min(15).max(110).default(36),
  })
  .strict();

export type PresentCameraPose = z.infer<typeof presentCameraPoseSchema>;

export const presentCameraSceneSchema = z
  .object({
    id: z.string().min(1).max(100),
    name: z.string().trim().min(1).max(80),
    timePreset: z.enum(["morning", "midday", "golden", "dusk"]),
    camera: presentCameraPoseSchema,
    createdAt: z.string().datetime({ offset: true }),
  })
  .strict();

export type PresentCameraScene = z.infer<typeof presentCameraSceneSchema>;

export const projectPresentScenesRecordSchema = z
  .object({
    schema: z.literal(PRESENT_SCENES_SCHEMA),
    projectId: z.string().min(1).max(120),
    scenes: z.array(presentCameraSceneSchema).max(MAX_PRESENT_SCENES_PER_PROJECT),
    updatedAt: z.string().datetime({ offset: true }),
  })
  .strict();

export type ProjectPresentScenesRecord = z.infer<typeof projectPresentScenesRecordSchema>;

export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function interpolateCameraPose(
  from: PresentCameraPose,
  to: PresentCameraPose,
  rawT: number,
): PresentCameraPose {
  const u = easeInOutCubic(rawT);
  const lerp = (a: number, b: number) => a + (b - a) * u;
  return {
    position: [
      lerp(from.position[0], to.position[0]),
      lerp(from.position[1], to.position[1]),
      lerp(from.position[2], to.position[2]),
    ],
    target: [
      lerp(from.target[0], to.target[0]),
      lerp(from.target[1], to.target[1]),
      lerp(from.target[2], to.target[2]),
    ],
    fov: lerp(from.fov, to.fov),
  };
}

export function createPresentScene(
  name: string,
  timePreset: PresentTimePresetId,
  camera: PresentCameraPose,
  now = new Date(),
): PresentCameraScene {
  const cleanName = name.trim().slice(0, 80) || "Saved view";
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `scene-${crypto.randomUUID()}`
      : `scene-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return presentCameraSceneSchema.parse({
    id,
    name: cleanName,
    timePreset,
    camera: presentCameraPoseSchema.parse(camera),
    createdAt: now.toISOString(),
  });
}

function openPresentScenesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this environment."));
      return;
    }
    const req = indexedDB.open(PRESENT_SCENES_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PRESENT_SCENES_STORE)) {
        db.createObjectStore(PRESENT_SCENES_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open Present Mode scenes database."));
  });
}

/**
 * Loads saved Present Mode camera scenes for a project from IndexedDB.
 * Hostile/corrupted records never throw and never overwrite existing bytes.
 */
export async function loadProjectPresentScenes(
  projectId: string,
): Promise<{ scenes: PresentCameraScene[]; error: string | null }> {
  if (!projectId) return { scenes: [], error: null };
  if (typeof indexedDB === "undefined") return { scenes: [], error: null };
  let db: IDBDatabase | null = null;
  try {
    db = await openPresentScenesDb();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db!.transaction(PRESENT_SCENES_STORE, "readonly");
      const req = tx.objectStore(PRESENT_SCENES_STORE).get(projectId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Could not read saved presentation scenes."));
    });
    if (raw === undefined || raw === null) return { scenes: [], error: null };
    const decoded = typeof raw === "string" ? JSON.parse(raw) : raw;
    const parsed = projectPresentScenesRecordSchema.safeParse(decoded);
    if (!parsed.success || parsed.data.projectId !== projectId) {
      return {
        scenes: [],
        error: "Saved presentation scenes for this project could not be read and were left untouched.",
      };
    }
    return { scenes: parsed.data.scenes, error: null };
  } catch {
    return {
      scenes: [],
      error: "Saved presentation scenes could not be read on this device.",
    };
  } finally {
    db?.close();
  }
}

export async function saveProjectPresentScenes(
  projectId: string,
  scenes: readonly PresentCameraScene[],
  now = new Date(),
): Promise<{ ok: boolean; error: string | null }> {
  if (!projectId) return { ok: false, error: "Project identity is required to save camera scenes." };
  if (typeof indexedDB === "undefined") return { ok: true, error: null };
  const record = projectPresentScenesRecordSchema.parse({
    schema: PRESENT_SCENES_SCHEMA,
    projectId,
    scenes: scenes.slice(0, MAX_PRESENT_SCENES_PER_PROJECT),
    updatedAt: now.toISOString(),
  });
  let db: IDBDatabase | null = null;
  try {
    db = await openPresentScenesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(PRESENT_SCENES_STORE, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not save presentation scenes."));
      tx.onabort = () => reject(tx.error ?? new Error("Could not save presentation scenes."));
      tx.objectStore(PRESENT_SCENES_STORE).put(JSON.stringify(record), projectId);
    });
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: "Storage is full or unavailable. Presentation scenes could not be saved." };
  } finally {
    db?.close();
  }
}

/**
 * Validates a backed-up Present Mode scenes JSON record against its owning project.
 * Returns `null` when absent; throws on malformed JSON, invalid schema, or cross-project mismatch.
 */
export function validateBackedUpPresentScenes(
  raw: string | null | undefined,
  projectId: string,
): ProjectPresentScenesRecord | null {
  if (raw == null) return null;
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw Error("Present Mode scenes are not valid JSON.");
  }
  const parsed = projectPresentScenesRecordSchema.safeParse(decoded);
  if (!parsed.success) {
    throw Error("Present Mode scenes failed backup format verification.");
  }
  if (parsed.data.projectId !== projectId) {
    throw Error("Present Mode scenes belong to a different project.");
  }
  return parsed.data;
}

/**
 * Reads the exact stored raw JSON string for a project's Present Mode scenes from IndexedDB.
 * Returns `null` when absent or when IndexedDB is unavailable; throws if stored bytes are unreadable.
 */
export async function readRawPresentScenes(projectId: string): Promise<string | null> {
  if (!projectId || typeof indexedDB === "undefined") return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openPresentScenesDb();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db!.transaction(PRESENT_SCENES_STORE, "readonly");
      const req = tx.objectStore(PRESENT_SCENES_STORE).get(projectId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Could not read saved presentation scenes."));
    });
    if (raw === undefined || raw === null) return null;
    if (typeof raw !== "string") throw new Error("Present Mode scenes storage is unreadable.");
    return raw;
  } finally {
    db?.close();
  }
}

/**
 * Encodes a shareable URL query hash representing a read-only Present Mode camera view
 * so architects can share clean client views without exposing edit controls.
 */
export function buildPresentShareHash(
  sceneName: string,
  timePreset: PresentTimePresetId,
  camera: PresentCameraPose,
): string {
  const params = new URLSearchParams();
  params.set("present", "1");
  params.set("time", timePreset);
  params.set("scene", sceneName.trim().slice(0, 60));
  params.set("cam", camera.position.map((v) => v.toFixed(2)).join(","));
  params.set("tgt", camera.target.map((v) => v.toFixed(2)).join(","));
  params.set("fov", String(Math.round(camera.fov)));
  return params.toString();
}
