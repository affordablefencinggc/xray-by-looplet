import { localPythonPost } from "./serviceRoutingHttp.server.ts";

const maxFeatures = 256;
const maxBoxes = 8192;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const within = (v: unknown, limit: number): v is number =>
  typeof v === "number" && Math.abs(v) <= limit;

function validRequest(data: unknown): data is { features: unknown[] } {
  if (
    !isRecord(data) ||
    Object.keys(data).length !== 1 ||
    !Array.isArray(data.features) ||
    data.features.length > maxFeatures
  )
    return false;
  return data.features.every((f) => {
    if (
      !isRecord(f) ||
      Object.keys(f).length !== 7 ||
      !within(f.x1, 10_000_000) ||
      !within(f.y1, 10_000_000) ||
      !within(f.x2, 10_000_000) ||
      !within(f.y2, 10_000_000) ||
      !within(f.height, 1_000_000) ||
      f.height < 0.001 ||
      !within(f.width, 1_000_000) ||
      f.width < 0
    )
      return false;
    const dx = f.x2 - f.x1,
      dy = f.y2 - f.y1;
    if (f.kind === "building") return Math.min(Math.abs(dx), Math.abs(dy)) >= 1;
    return (f.kind === "fence" || f.kind === "path") && f.width >= 0.001 && Math.hypot(dx, dy) >= 1;
  });
}

const parts = new Set(["post", "rail", "panel", "paving", "wall", "cap"]);
function validBox(b: unknown) {
  return (
    isRecord(b) &&
    Object.keys(b).length === 8 &&
    typeof b.kind === "string" &&
    parts.has(b.kind) &&
    within(b.x, 10_000_001) &&
    within(b.y, 10_000_001) &&
    within(b.length, 30_000_000) &&
    b.length > 0 &&
    within(b.width, 20_000_000) &&
    b.width > 0 &&
    within(b.height, 1_000_000) &&
    b.height > 0 &&
    within(b.angle, Math.PI) &&
    within(b.z, 1_000_000) &&
    b.z >= b.height / 2 &&
    b.z + b.height / 2 <= 1_000_000.000001
  );
}

// Keep the strict JSON body intact for Python's duplicate-key check. Return only
// bounded display geometry, never diagnostics from a Python exception.
export const serveSiteContext = localPythonPost({
  client: "site-context",
  maxInput: 256 * 1024,
  maxOutput: 4 * 1024 * 1024,
  validRequest,
  result: (value, request) => {
    if (
      Object.keys(value).length !== 1 ||
      !Array.isArray(value.boxes) ||
      value.boxes.length > maxBoxes ||
      !validRequest(request) ||
      value.boxes.length < request.features.length ||
      (!request.features.length && value.boxes.length) ||
      !value.boxes.every(validBox)
    )
      return null;
    return { boxes: value.boxes };
  },
  invalid: "Check the site feature coordinates, widths and heights.",
  tooLarge: "The site preview request exceeds 256 KiB.",
  detailLimit: "The site preview exceeds 8,192 boxes. Shorten the runs or use fewer features.",
  busy: "A site preview is already running.",
  timeout: "The site preview timed out.",
  unavailable: "The local Python site preview engine is unavailable.",
});
