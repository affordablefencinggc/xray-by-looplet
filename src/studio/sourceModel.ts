import { z } from "zod";

const finite = z.number().finite().min(-1e12).max(1e12);
const vector3 = z.tuple([finite, finite, finite]);

const objectSchema = z.object({
  nodeId: z.string().min(1).max(300),
  type: z.string().min(1).max(200),
  trade: z.string().max(100),
  heightTier: z.enum(["given", "needs-human"]),
  box: z.tuple([finite, finite, finite, finite, finite, finite]),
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
  objects: z.array(objectSchema).max(20000),
  byType: z.record(z.string().max(200), z.number().int().nonnegative().max(20000)),
  roundtrip: z.object({
    ok: z.boolean(),
    byType: z.record(z.string().max(200), z.number().int().nonnegative().max(20000)),
    mismatches: z.record(z.string().max(200), z.unknown()),
  }).strict(),
}).strict().superRefine((model, ctx) => {
  const ids = new Set<string>();
  for (const part of model.objects) {
    if (ids.has(part.nodeId)) ctx.addIssue({ code: "custom", message: "Presentation model repeats a source node id." });
    ids.add(part.nodeId);
    if (part.box[3] <= part.box[0] || part.box[4] <= part.box[1] || part.box[5] <= part.box[2])
      ctx.addIssue({ code: "custom", message: "Presentation model has a zero or reversed component dimension." });
  }
  const actualCounts: Record<string, number> = {};
  for (const part of model.objects) actualCounts[part.type] = (actualCounts[part.type] ?? 0) + 1;
  if (JSON.stringify(Object.entries(actualCounts).sort()) !== JSON.stringify(Object.entries(model.byType).sort()))
    ctx.addIssue({ code: "custom", message: "Presentation model type counts do not match its parts." });
});

export type PresentationModel = z.infer<typeof presentationModelSchema>;
export type PresentationPart = PresentationModel["objects"][number];

export function parsePresentationModel(value: unknown): PresentationModel {
  return presentationModelSchema.parse(value);
}
