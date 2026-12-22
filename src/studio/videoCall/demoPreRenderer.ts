import { canvasIsBlank } from "../canvasBlank.ts";
import { hasPresentController, requestPresentModeControl } from "../presentControllerBridge.ts";
import type { PresentTimePresetId } from "../presentMode.ts";
import { LIGHTING_BATCH_PRESETS } from "./meetingPackContract.ts";

export type CapturedStillResult = {
  bytes: Uint8Array;
  dataUrl: string;
  previewDataUrl: string;
  sha256: string;
  width: number;
  height: number;
};

export type RecordedWalkthroughResult = {
  bytes: Uint8Array;
  mimeType: string;
  sha256: string;
  durationSec: number;
};

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Fallback deterministic non-empty 64-char hex only in stripped runtimes without WebCrypto
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i += 1) {
    h ^= bytes[i]!;
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0").repeat(8);
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return new Uint8Array();
  const base64 = dataUrl.slice(comma + 1);
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/** Finds the largest visible WebGL / 3D canvas currently mounted in the X-Ray workspace. */
export function findActive3DCanvas(): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvases = Array.from(document.querySelectorAll<HTMLCanvasElement>("canvas"));
  let best: HTMLCanvasElement | null = null;
  let bestArea = 0;
  for (const canvas of canvases) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 120 || rect.height < 90) continue;
    if (canvas.width < 120 || canvas.height < 90) continue;
    const style = window.getComputedStyle(canvas);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
    const area = rect.width * rect.height;
    // Prefer 3D model / architect canvases when multiple canvases exist
    const boost = canvas.closest('[data-testid*="3d"], [class*="viewer"], [class*="architect"], [class*="render"]') ? 2 : 1;
    if (area * boost > bestArea) {
      bestArea = area * boost;
      best = canvas;
    }
  }
  return best;
}

function makeThumbnailDataUrl(source: HTMLCanvasElement, maxWidth = 360): string {
  try {
    const scale = Math.min(1, maxWidth / Math.max(1, source.width));
    const w = Math.max(1, Math.round(source.width * scale));
    const h = Math.max(1, Math.round(source.height * scale));
    const thumb = document.createElement("canvas");
    thumb.width = w;
    thumb.height = h;
    const ctx = thumb.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(source, 0, 0, w, h);
    return thumb.toDataURL("image/jpeg", 0.78);
  } catch {
    return "";
  }
}

export async function waitAnimationFrames(count = 3): Promise<void> {
  if (typeof requestAnimationFrame === "undefined") return;
  for (let i = 0; i < count; i += 1) {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }
}

export async function captureCurrent3DStill(): Promise<CapturedStillResult> {
  const canvas = findActive3DCanvas();
  if (!canvas) {
    throw new Error("No visible 3D or drawing canvas is mounted right now. Switch to Design or Visualise first.");
  }
  await waitAnimationFrames(2);
  let dataUrl = "";
  try {
    dataUrl = canvas.toDataURL("image/png");
  } catch {
    throw new Error("The active 3D canvas could not be captured (browser blocked pixel readback).");
  }
  if (!dataUrl.startsWith("data:image/png;base64,") || canvasIsBlank(canvas)) {
    throw new Error("The active 3D canvas appears blank. Load or build a 3D view before capturing.");
  }
  const bytes = dataUrlToBytes(dataUrl);
  const sha256 = await sha256Hex(bytes);
  const previewDataUrl = makeThumbnailDataUrl(canvas, 360);
  return {
    bytes,
    dataUrl,
    previewDataUrl,
    sha256,
    width: canvas.width,
    height: canvas.height,
  };
}

export type BatchLightingCaptureItem = {
  preset: PresentTimePresetId;
  label: string;
  talkingPoint: string;
  capture: CapturedStillResult;
};

/**
 * Cycles Present Mode through Morning, Midday, Golden Hour, and Dusk,
 * capturing a crisp pre-rendered PNG still for each lighting preset, then restores Present Mode.
 */
export async function captureLightingBatchStills(
  onProgress?: (done: number, total: number, label: string) => void,
  signal?: AbortSignal,
): Promise<BatchLightingCaptureItem[]> {
  const results: BatchLightingCaptureItem[] = [];
  const total = LIGHTING_BATCH_PRESETS.length;
  const controllerReady = hasPresentController();
  let originalPreset: PresentTimePresetId | null = null;
  let originalEnabled: boolean | null = null;

  for (let i = 0; i < total; i += 1) {
    if (signal?.aborted) break;
    const step = LIGHTING_BATCH_PRESETS[i]!;
    onProgress?.(i, total, `Rendering ${step.label}...`);
    if (controllerReady) {
      try {
        const snap = await requestPresentModeControl({ enabled: true, timePreset: step.preset });
        if (i === 0) {
          originalPreset = snap.timePreset;
          originalEnabled = snap.enabled;
        }
        await waitAnimationFrames(6);
        await new Promise((r) => setTimeout(r, 120));
      } catch {
        // Fall back to capturing the active 3D view even if Present controller isn't scoped to this pane
      }
    }
    const capture = await captureCurrent3DStill();
    results.push({
      preset: step.preset,
      label: step.label,
      talkingPoint: step.talkingPoint,
      capture,
    });
    onProgress?.(i + 1, total, `Captured ${step.label}`);
  }

  if (controllerReady && originalPreset && originalEnabled !== null) {
    try {
      await requestPresentModeControl({ enabled: originalEnabled, timePreset: originalPreset });
    } catch {
      // ignore restore failure
    }
  }
  return results;
}

/**
 * Records a smooth pre-rendered WebM video clip directly from the live 3D WebGL canvas
 * so it can be pre-attached to a Looplet Video Call with zero live GPU lag on client phones.
 */
export async function record3DWalkthroughClip(
  durationSec = 5,
  onProgress?: (elapsedSec: number, totalSec: number) => void,
  signal?: AbortSignal,
): Promise<RecordedWalkthroughResult> {
  const canvas = findActive3DCanvas();
  if (!canvas) {
    throw new Error("No visible 3D canvas found. Open Visualise or Design 3D before recording a walkthrough clip.");
  }
  if (typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
    throw new Error("Video clip recording (MediaRecorder) is unavailable in this browser. Use 3D Still Capture instead.");
  }
  const safeDuration = Math.max(2, Math.min(30, Math.round(durationSec)));
  const candidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "video/webm";

  const stream = canvas.captureStream(30);
  const chunks: Blob[] = [];

  return new Promise<RecordedWalkthroughResult>((resolve, reject) => {
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });
    } catch (err) {
      stream.getTracks().forEach((t) => t.stop());
      reject(new Error(err instanceof Error ? err.message : "Could not start walkthrough video recorder."));
      return;
    }

    const startedAt = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Math.min(safeDuration, (Date.now() - startedAt) / 1000);
      onProgress?.(elapsed, safeDuration);
    }, 200);

    const stopAll = () => {
      window.clearInterval(tick);
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      stream.getTracks().forEach((t) => t.stop());
    };

    const timer = window.setTimeout(() => stopAll(), safeDuration * 1000);

    const onAbort = () => {
      window.clearTimeout(timer);
      stopAll();
      reject(new Error("Walkthrough recording cancelled."));
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      stopAll();
      reject(new Error("Walkthrough video recording failed."));
    };
    recorder.onstop = async () => {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      window.clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      if (signal?.aborted) return;
      try {
        const blob = new Blob(chunks, { type: mimeType });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (bytes.byteLength === 0) {
          reject(new Error("Recorded walkthrough clip was empty."));
          return;
        }
        const sha256 = await sha256Hex(bytes);
        onProgress?.(safeDuration, safeDuration);
        resolve({ bytes, mimeType, sha256, durationSec: safeDuration });
      } catch (err) {
        reject(err instanceof Error ? err : new Error("Failed to finalize walkthrough clip."));
      }
    };

    recorder.start(250);
  });
}
