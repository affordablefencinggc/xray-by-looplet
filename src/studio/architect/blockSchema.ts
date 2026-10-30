import { z } from "zod";

/**
 * C-10: blocks (reusable symbols). A block definition is a named set of drafted shapes (reference lines, circles, curves, polylines and splines) drawn around a base point, and the attributes
 * it carries (a tag and a default value each). A block instance is one use of it on a level: where its base point is, how it is turned and scaled (one scale in both directions), and the value
 * of each of its attributes. The shapes of a definition are kept as they are drawn relative to its base point, so editing the definition changes every instance and an instance's own attribute
 * values stay. Both lists are optional so that every earlier design stays valid.
 */
const n = z.number().finite().min(-1e6).max(1e6);
const point = z.tuple([n, n]);
const text = (max: number) => z.string().max(max);

export const BLOCK_NAME_MAX = 60, BLOCK_ATTRIBUTE_MAX = 10, BLOCK_MEMBER_MAX = 200, BLOCK_DEFINITION_MAX = 200, BLOCK_INSTANCE_MAX = 2000;
export const BLOCK_SCALE_MIN = 0.001, BLOCK_SCALE_MAX = 1000;
export const ATTRIBUTE_TAG = /^[A-Za-z][A-Za-z0-9_]{0,29}$/;

export const blockMemberSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("line"), a: point, b: point }).strict(),
  z.object({ kind: z.literal("circle"), center: point, radius: z.number().finite().positive().max(1e6) }).strict(),
  z.object({ kind: z.literal("arc"), center: point, radius: z.number().finite().positive().max(1e6), startAngle: z.number().finite(), endAngle: z.number().finite(), clockwise: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal("polyline"), points: z.array(point).min(2).max(2000), closed: z.boolean() }).strict().refine((m) => !m.closed || m.points.length >= 3, "A closed polyline needs at least three points."),
  z.object({ kind: z.literal("spline"), controlPoints: z.array(point).min(4).max(200), tolerance: z.number().finite().min(0.01).max(100) }).strict(),
]);
export type BlockMember = z.infer<typeof blockMemberSchema>;

export const blockAttributeSchema = z.object({ tag: z.string().regex(ATTRIBUTE_TAG, "An attribute tag starts with a letter and holds letters, digits and underscores (at most 30)."), defaultValue: text(120) }).strict();

const id = z.string().min(1).max(100);
export const blockDefinitionSchema = z
  .object({
    id,
    revision: z.number().int().positive(),
    name: z.string().max(BLOCK_NAME_MAX).refine((s) => s.trim().length > 0, "A block needs a name."),
    members: z.array(blockMemberSchema).min(1).max(BLOCK_MEMBER_MAX),
    attributes: z.array(blockAttributeSchema).max(BLOCK_ATTRIBUTE_MAX),
  })
  .strict();
export type BlockDefinition = z.infer<typeof blockDefinitionSchema>;

export const blockInstanceSchema = z
  .object({
    id,
    revision: z.number().int().positive(),
    layerId: id.optional(),
    levelId: id,
    definitionId: id,
    at: point,
    /** Degrees, added to the angle of every shape of the definition (the same way an arc's angles turn). */
    rotation: z.number().finite().min(-3600).max(3600),
    scale: z.number().finite().min(BLOCK_SCALE_MIN).max(BLOCK_SCALE_MAX),
    values: z.record(z.string(), text(120)),
  })
  .strict();
export type BlockInstance = z.infer<typeof blockInstanceSchema>;

/** The rules between records: names used once (without regard to case), a tag used once in a definition, an instance of a definition that exists with values only for its tags. */
export function validateBlocks(definitions: readonly BlockDefinition[] | undefined, instances: readonly BlockInstance[] | undefined): void {
  const defs = definitions ?? [], uses = instances ?? [];
  if (new Set(defs.map((d) => d.id)).size !== defs.length) throw Error("A block definition identity is repeated.");
  if (new Set(defs.map((d) => d.name.trim().toLowerCase())).size !== defs.length) throw Error("Block names must be unique.");
  for (const d of defs) if (new Set(d.attributes.map((a) => a.tag.toLowerCase())).size !== d.attributes.length) throw Error(`The block ${d.name.trim()} uses an attribute tag twice.`);
  const byId = new Map(defs.map((d) => [d.id, d] as const));
  for (const i of uses) {
    const def = byId.get(i.definitionId);
    if (!def) throw Error("A block instance refers to a block that is not in the design.");
    const tags = new Set(def.attributes.map((a) => a.tag));
    for (const tag of Object.keys(i.values)) if (!tags.has(tag)) throw Error(`A block instance has a value for ${tag}, which the block ${def.name.trim()} does not define.`);
  }
}
