import { z } from "zod";

const finite = z.number().finite().min(-100_000).max(100_000);
const vector4 = z.tuple([finite, finite, finite, finite]);

const sourceRefSchema = z.object({
  page: z.number().int().min(1).max(500),
  region: vector4.optional(),
  evidenceState: z.string().min(1).max(80),
  note: z.string().min(1).max(4000),
}).passthrough();

const materialSchema = z.object({
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  opacity: z.number().min(0).max(1).optional(),
  roughness: z.number().min(0).max(1).optional(),
  metalness: z.number().min(0).max(1).optional(),
}).passthrough();

const objectSchema = z.object({
  id: z.string().min(1).max(300),
  category: z.string().min(1).max(100),
  label: z.string().min(1).max(500),
  positions: z.array(finite).min(9).max(2_000_000),
  indices: z.array(z.number().int().nonnegative().max(2_000_000)).min(3).max(6_000_000),
  material: z.string().min(1).max(100),
  sourceRefs: z.array(sourceRefSchema).min(1).max(30),
  evidenceState: z.string().min(1).max(80),
}).passthrough();

const sourceBuildingSchema = z.object({
  schema: z.literal("xray.source-building/v1"),
  source: z.object({
    name: z.string().min(1).max(1000),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i),
    pageCount: z.number().int().min(1).max(500),
    title: z.string().min(1).max(1000),
  }).passthrough(),
  units: z.string().min(1).max(80),
  coordinateSystem: z.string().min(1).max(1000),
  presentation: z.object({
    cameraDirection: z.tuple([finite, finite, finite]).optional(),
    edgeOpacity: z.number().min(0).max(1).optional(),
  }).passthrough(),
  bounds: z.object({ min: z.tuple([finite, finite, finite]), max: z.tuple([finite, finite, finite]) }).strict(),
  materials: z.record(z.string().max(100), materialSchema),
  objects: z.array(objectSchema).min(1).max(10_000),
  assumptions: z.array(z.string().min(1).max(4000)).max(100),
  sourceSheets: z.array(z.object({
    page: z.number().int().min(1).max(500),
    title: z.string().min(1).max(500),
    width: finite,
    height: finite,
    role: z.string().min(1).max(100),
  }).passthrough()).max(100),
  summary: z.record(z.string().max(100), z.unknown()),
}).passthrough().superRefine((building, ctx) => {
  const ids = new Set<string>();
  for (const [index, object] of building.objects.entries()) {
    if (ids.has(object.id)) {
      ctx.addIssue({ code: "custom", path: ["objects", index, "id"], message: "The source model repeats a part id." });
    }
    ids.add(object.id);
    if (object.positions.length % 3 !== 0 || object.indices.length % 3 !== 0) {
      ctx.addIssue({ code: "custom", path: ["objects", index], message: "Source mesh coordinates and triangle indices must be complete." });
    }
    const vertexCount = object.positions.length / 3;
    if (object.indices.some((item) => item >= vertexCount)) {
      ctx.addIssue({ code: "custom", path: ["objects", index, "indices"], message: "A source mesh triangle points outside its vertex list." });
    }
    if (!building.materials[object.material]) {
      ctx.addIssue({ code: "custom", path: ["objects", index, "material"], message: "A source mesh refers to a missing material." });
    }
  }
});

export type SourceBuildingData = z.infer<typeof sourceBuildingSchema>;
export type SourceBuildingObject = SourceBuildingData["objects"][number];

export function parseSourceBuilding(value: unknown): SourceBuildingData {
  return sourceBuildingSchema.parse(value);
}

const EXPECTED_SOURCE_SHA256 = "79126aaa2a59dfb835d840e9cbfb97225b2d905046ed6505db27aaabc191f59a";
let assetPromise: Promise<SourceBuildingData> | null = null;

export async function sourceFileSha256(file: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("Source verification is unavailable in this browser.");
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function loadSourceBuildingForFile(file: Blob): Promise<SourceBuildingData | null> {
  const fileHash = await sourceFileSha256(file);
  if (fileHash !== EXPECTED_SOURCE_SHA256) return null;
  assetPromise ??= fetch("/models/wardoo/source-building.json")
    .then(async (response) => {
      if (!response.ok) throw new Error("The source-bound model data could not be loaded.");
      const parsed = parseSourceBuilding(await response.json());
      if (parsed.source.sha256.toLowerCase() !== EXPECTED_SOURCE_SHA256) {
        throw new Error("The source-bound model does not match its declared drawing set.");
      }
      return parsed;
    })
    .catch((error: unknown) => {
      assetPromise = null;
      throw error;
    });
  return assetPromise;
}
