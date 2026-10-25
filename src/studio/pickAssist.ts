/**
 * Picking in the 3D views: an opening in a traced model is a box about 25 x 8 px on screen, so a click that is a few pixels off hits nothing at all.
 * When the click itself hits nothing, look a little way around it and take the nearest object. A click that hits something is never changed.
 */
export const PICK_ASSIST_RADII: readonly number[] = [6, 12];

/** Eight points on a circle of the given radius (screen pixels): right, down-right, down, and so on. */
export function ringOffsets(radius: number): [number, number][] {
  const d = radius * Math.SQRT1_2;
  return [[radius, 0], [d, d], [0, radius], [-d, d], [-radius, 0], [-d, -d], [0, -radius], [d, -d]];
}

/**
 * `hitAt(dx, dy)` answers which object a ray through the click plus that pixel offset hits (an id, or null for nothing).
 * The centre wins; otherwise the nearest ring that hits anything decides, and on a ring the first offset that hits.
 */
export function pickWithAssist(hitAt: (dx: number, dy: number) => string | null, radii: readonly number[] = PICK_ASSIST_RADII): string | null {
  const centre = hitAt(0, 0);
  if (centre !== null) return centre;
  for (const radius of radii) {
    for (const [dx, dy] of ringOffsets(radius)) {
      const found = hitAt(dx, dy);
      if (found !== null) return found;
    }
  }
  return null;
}

/**
 * The nearest hit that is visible. A ray also crosses parts the person has hidden (a hidden roof still sits over the walls and openings), and the ray caster
 * does not skip them, so the hits are walked nearest first and hidden ones are passed over instead of ending the pick.
 */
export function firstVisible<T>(hits: readonly T[], idOf: (hit: T) => string | null, visible: (id: string) => boolean): string | null {
  for (const hit of hits) {
    const id = idOf(hit);
    if (id !== null && visible(id)) return id;
  }
  return null;
}

/** How far (screen pixels) the pointer may travel between press and release and still count as a click. Further than that is an orbit or pan drag. */
export const DRAG_PX = 5;

/** True when the pointer moved far enough between press and release that the gesture was a drag, which must not select anything under the release point. */
export function movedLikeADrag(down: { x: number; y: number } | null, up: { x: number; y: number }, threshold = DRAG_PX): boolean {
  return down !== null && Math.hypot(up.x - down.x, up.y - down.y) > threshold;
}
