import type { SiteBox } from "./siteBackdropStore.ts";

export type Feature = {
  kind: "fence" | "path" | "building";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  height: number;
};

// The diagram, Python service and renderer all use the drawing origin. Never fit measured
// objects to the current viewport or infer site measurements from a panorama.
export function parseRows(text: string): Feature[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length > 256) throw Error("Use up to 256 measured features.");
  return lines.map((line, i) => {
    const [kind, ...fields] = line.split(",").map((s) => s.trim());
    const error = (reason: string) => new Error("Row " + (i + 1) + " · " + reason);
    if (kind !== "path" && kind !== "fence" && kind !== "building")
      throw error("Choose fence, path or building.");
    if (
      fields.length !== 6 ||
      fields.some(
        (f) => !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(f) || !Number.isFinite(Number(f)),
      )
    )
      throw error("Enter six numbers in millimetres.");
    const [x1, y1, x2, y2, width, height] = fields.map(Number);
    if ([x1, y1, x2, y2].some((v) => Math.abs(v) > 1e7))
      throw error("Coordinates exceed the 10 km drawing limit.");
    if (height < 0.001 || height > 1e6 || width > 1e6) throw error("Check the feature dimensions.");
    if (kind === "building") {
      if (width !== 0) throw error("Use 0 for width. The corners define the footprint.");
      if (Math.min(Math.abs(x1 - x2), Math.abs(y1 - y2)) < 1)
        throw error("Enter opposite corners of the building footprint.");
    } else if (width < 0.001 || Math.hypot(x2 - x1, y2 - y1) < 1)
      throw error("Enter a positive width and distinct endpoints.");
    return { kind, x1, y1, x2, y2, width, height };
  });
}
export const writeFeatures = (features: Feature[]) =>
  features.map((f) => [f.kind, f.x1, f.y1, f.x2, f.y2, f.width, f.height].join(",")).join("\n");
export function readFeatures(raw: string): Feature[] {
  const data = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(data) || data.length > 256) throw Error("Invalid stored site measurements.");
  return parseRows(writeFeatures(data));
}
export function sitePose(b: SiteBox) {
  return {
    position: [b.x / 1000, b.z / 1000, b.y / 1000] as const,
    scale: [b.length / 1000, b.height / 1000, b.width / 1000] as const,
    yaw: -b.angle,
  };
}
// Three's equirectangular centre faces +X. Zero bearing faces the top of the plan (-Z).
export const bearingRotation = (deg: number) => ((90 - deg) * Math.PI) / 180;
