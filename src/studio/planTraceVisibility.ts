/**
 * Plan trace 3D view: which kinds of object are drawn. The roof covers the whole footprint from the usual viewpoint, so most clicks land on it and the
 * openings in the walls below cannot be picked; hiding a kind lets the person get at what is behind it.
 */
export const TRACE_KIND_LABELS: Record<string, string> = { wall: "Walls", opening: "Openings", window: "Windows", trim: "Under windows", roof: "Roof" };

/** The kinds present in the model, in a stable order (walls, openings, windows, the wall under each window, roof first, any other kind after them). */
export function traceKinds(types: readonly string[]): string[] {
  const present = [...new Set(types)];
  const order = Object.keys(TRACE_KIND_LABELS);
  return present.sort((a, b) => {
    const ia = order.indexOf(a), ib = order.indexOf(b);
    return (ia < 0 ? order.length : ia) - (ib < 0 ? order.length : ib) || a.localeCompare(b);
  });
}

export function traceKindLabel(type: string): string {
  return TRACE_KIND_LABELS[type] ?? type.charAt(0).toUpperCase() + type.slice(1);
}

/** Toggle one kind in the hidden set; the set itself is never changed in place. */
export function toggleHiddenKind(hidden: ReadonlySet<string>, type: string): Set<string> {
  const next = new Set(hidden);
  if (next.has(type)) next.delete(type);
  else next.add(type);
  return next;
}

/** The identities that stay visible: those the caller allows (all when it gives no list) that are not of a hidden kind. Null means no limit at all. */
export function visibleIdentities(
  objects: readonly { nodeId: string; type: string }[],
  allowed: ReadonlySet<string> | null,
  hidden: ReadonlySet<string>,
): Set<string> | null {
  if (hidden.size === 0) return allowed ? new Set(allowed) : null;
  const ids = new Set<string>();
  for (const part of objects) if ((!allowed || allowed.has(part.nodeId)) && !hidden.has(part.type)) ids.add(part.nodeId);
  return ids;
}
