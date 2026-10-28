export type VisibilityGroup = "kind" | "layer" | "phase";
export type VisibilityFacet = Readonly<{ key: string; group: VisibilityGroup; label: string }>;
export type VisibilityObject = Readonly<{ id: string; facets: readonly VisibilityFacet[] }>;
export type ModelVisibility = Readonly<{ hidden: readonly string[] }>;

export const EMPTY_MODEL_VISIBILITY: ModelVisibility = Object.freeze({ hidden: Object.freeze([]) });
const MAX_HIDDEN_FACETS = 128;
const validFacetKey = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 180 && /^(kind|layer|phase):[^\u0000-\u001f]{1,172}$/.test(value);

export function visibilityFacet(group: VisibilityGroup, value: string, label = value): VisibilityFacet | null {
  const cleanValue = value.trim();
  const cleanLabel = label.trim();
  if (!cleanValue || cleanValue.length > 172 || !cleanLabel || cleanLabel.length > 180) return null;
  return Object.freeze({ key: `${group}:${cleanValue}`, group, label: cleanLabel });
}

/** Lifecycle tags translated to the before/proposed model phases without inventing geometry. */
export function alterationStageFacets(status: string | null | undefined): VisibilityFacet[] {
  if (status === "new") return [visibilityFacet("phase", "proposed", "Proposed")!];
  if (status === "demolished") return [visibilityFacet("phase", "before", "Before")!];
  if (status === "existing" || status === "repaired") return [
    visibilityFacet("phase", "before", "Before")!,
    visibilityFacet("phase", "proposed", "Proposed")!,
  ];
  return [visibilityFacet("phase", "unassigned", "Unassigned")!];
}

export function collectVisibilityFacets(objects: readonly VisibilityObject[]): VisibilityFacet[] {
  const unique = new Map<string, VisibilityFacet>();
  for (const object of objects) for (const facet of object.facets) {
    if (!validFacetKey(facet.key) || !facet.label.trim() || facet.key.slice(0, facet.key.indexOf(":")) !== facet.group) continue;
    if (!unique.has(facet.key)) unique.set(facet.key, facet);
  }
  const order: Record<VisibilityGroup, number> = { kind: 0, layer: 1, phase: 2 };
  return [...unique.values()].sort((a, b) => order[a.group] - order[b.group] || a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
}

/** Validate and canonicalize the small filter set persisted with a model view. */
export function normaliseModelVisibility(value: unknown): ModelVisibility {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid model visibility");
  const hidden = (value as { hidden?: unknown }).hidden;
  if (!Array.isArray(hidden) || hidden.length > MAX_HIDDEN_FACETS || !hidden.every(validFacetKey)) throw Error("Invalid model visibility");
  return Object.freeze({ hidden: Object.freeze([...new Set(hidden)].sort()) });
}

export function toggleHiddenFacet(state: ModelVisibility, facetKey: string): ModelVisibility {
  if (!validFacetKey(facetKey)) throw Error("Invalid model visibility facet");
  const hidden = new Set(state.hidden);
  if (hidden.has(facetKey)) hidden.delete(facetKey);
  else hidden.add(facetKey);
  return normaliseModelVisibility({ hidden: [...hidden] });
}

/** Return the exact stable IDs left visible after all active facet filters. */
export function visibleObjectIds(objects: readonly VisibilityObject[], state: ModelVisibility): Set<string> {
  const hidden = new Set(state.hidden);
  const visible = new Set<string>();
  for (const object of objects) {
    const nonPhaseHidden = object.facets.some((facet) => facet.group !== "phase" && hidden.has(facet.key));
    const phases = object.facets.filter((facet) => facet.group === "phase");
    // Existing/repaired geometry can belong to both alteration stages. Hiding
    // one stage removes only stage-exclusive objects; hiding both removes the shared object.
    const phaseHidden = phases.length > 0 && phases.every((facet) => hidden.has(facet.key));
    if (!object.id || nonPhaseHidden || phaseHidden) continue;
    visible.add(object.id);
  }
  return visible;
}

export function hiddenVisibilitySummary(state: ModelVisibility): string | null {
  const count = new Set(state.hidden).size;
  return count === 0 ? null : `hidden: ${count} ${count === 1 ? "kind" : "kinds"}`;
}
