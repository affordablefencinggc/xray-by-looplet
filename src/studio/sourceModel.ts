import { z } from "zod";

const finiteCoordinate = z.number().finite().min(-1e12).max(1e12);
const vector3 = z.tuple([finiteCoordinate, finiteCoordinate, finiteCoordinate]);

const sourcePart = z.object({
  nodeId: z.string().min(1).max(300),
  type: z.string().min(1).max(200),
  trade: z.string().max(100),
  heightTier: z.enum(["given", "needs-human"]),
  mesh: z.object({
    positions: z.array(finiteCoordinate).min(9).max(600_000),
    indices: z.array(z.number().int().nonnegative()).min(3).max(600_000),
  }).strict().optional(),
  box: z.tuple([
    finiteCoordinate, finiteCoordinate, finiteCoordinate,
    finiteCoordinate, finiteCoordinate, finiteCoordinate,
  ]),
  source: z.object({
    id: z.string().min(1).max(300),
    layer: z.string().max(300),
    path: z.array(z.string().max(300)).max(100),
    attributes: z.record(z.string().max(200), z.unknown()),
  }).strict(),
}).strict();

const presentationModelSchema = z.object({
  schema: z.literal("xray.presentation-model/v1"),
  source: z.object({
    sha256: z.string().regex(/^(?:[a-f0-9]{64})?$/),
    name: z.string().max(1000),
    units: z.string().max(100),
  }).strict(),
  coordinateSystem: z.string().min(1).max(500),
  presentationOnly: z.literal(true),
  heightBasis: z.enum(["given", "assumed"]),
  heightNote: z.string().min(1).max(1000),
  bounds: z.object({ min: vector3, max: vector3 }).strict(),
  objects: z.array(sourcePart).max(20_000),
  byType: z.record(z.string().max(200), z.number().int().min(0).max(20_000)),
  roundtrip: z.object({
    ok: z.boolean(),
    byType: z.record(z.string().max(200), z.number().int().min(0).max(20_000)),
    mismatches: z.record(z.string().max(200), z.unknown()),
  }).strict(),
}).strict().superRefine((model, context) => {
  const ids = new Set<string>();
  const counts: Record<string, number> = {};
  for (const part of model.objects) {
    if (ids.has(part.nodeId)) {
      context.addIssue({ code: "custom", message: "The source model repeats a component identity." });
    }
    ids.add(part.nodeId);
    if (part.box[3] <= part.box[0] || part.box[4] <= part.box[1] || part.box[5] <= part.box[2]) {
      context.addIssue({ code: "custom", message: "The source model contains a zero or reversed component box." });
    }
    if (part.mesh && (part.mesh.positions.length % 3 || part.mesh.indices.length % 3 ||
        part.mesh.indices.some(index => index >= part.mesh!.positions.length / 3))) {
      context.addIssue({ code: "custom", message: "The source model contains invalid source mesh geometry." });
    }
    if (part.mesh) {
      for (let offset = 0; offset < part.mesh.positions.length; offset += 3) {
        const [x, y, z] = part.mesh.positions.slice(offset, offset + 3);
        if (x! < part.box[0] - 0.01 || x! > part.box[3] + 0.01 ||
            y! < part.box[1] - 0.01 || y! > part.box[4] + 0.01 ||
            z! < part.box[2] - 0.01 || z! > part.box[5] + 0.01) {
          context.addIssue({ code: "custom", message: "The source mesh exceeds its verified part bounds." });
          break;
        }
      }
    }
    counts[part.type] = (counts[part.type] ?? 0) + 1;
  }
  if (JSON.stringify(Object.entries(counts).sort()) !== JSON.stringify(Object.entries(model.byType).sort())) {
    context.addIssue({ code: "custom", message: "The source model type counts do not match its components." });
  }
  for (let axis = 0; axis < 3; axis++) {
    if (model.bounds.min[axis] > model.bounds.max[axis]) {
      context.addIssue({ code: "custom", message: "The source model bounds are reversed." });
    }
  }
});

export type PresentationModel = z.infer<typeof presentationModelSchema>;
export type PresentationPart = PresentationModel["objects"][number];

export function parsePresentationModel(value: unknown): PresentationModel | null {
  const parsed = presentationModelSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
