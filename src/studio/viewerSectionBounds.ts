/**
 * The section-box bounds of a source-linked model, in the viewer's axes (x, height, -y). A model with no parts, or one that is flat along an axis (a CAD
 * drawing of lines with no height, for example), has no box to cut: null, so the viewer shows the model (or says it has no parts) without section controls.
 * Before this, such a model reached createModelSection, which refuses a zero-size box, and the whole page failed ("Invalid model section bounds").
 */
type Bounds = Readonly<{ min: readonly [number, number, number] | readonly number[]; max: readonly [number, number, number] | readonly number[] }>;

export function viewerSectionBounds(model: { bounds: Bounds; objects: readonly unknown[] } | null): { min: readonly [number, number, number]; max: readonly [number, number, number] } | null {
  if (!model || !model.objects.length) return null;
  const b = model.bounds;
  const min = [b.min[0], b.min[2], -b.max[1]] as const, max = [b.max[0], b.max[2], -b.min[1]] as const;
  if (![...min, ...max].every((value) => typeof value === "number" && Number.isFinite(value))) return null;
  if (min.some((value, axis) => value >= max[axis]!)) return null;
  return { min, max };
}
