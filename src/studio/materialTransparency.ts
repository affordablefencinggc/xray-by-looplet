/**
 * three.js draws a double-sided transparent material as two single-sided passes and compiles its shader that way, and it compiles again only when `needsUpdate` is set. A material that
 * stops being transparent without it keeps the single-sided shader, which lights the back of a face with the face's own normal instead of the flipped one: a roof slope seen from above
 * drew black after the viewer switched from its transparent (wireframe) state to solid. So every change of transparency asks for a rebuild, and no change asks for nothing.
 */
export function setMaterialTransparency(material: { transparent: boolean; needsUpdate: boolean }, transparent: boolean): void {
  if (material.transparent !== transparent) material.needsUpdate = true;
  material.transparent = transparent;
}
