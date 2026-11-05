import type { ArchitectProject } from "./architect/model.ts";
import { alterationStageFacets, visibilityFacet, type VisibilityFacet } from "./modelVisibility.ts";

/**
 * R-04: the layer and alteration-phase filters of an authored design shown in Model.
 *
 * A drawing's model is filtered by kind only. An authored design also knows, for every wall, door, window, slab and roof it holds, which material layers the
 * wall is built from and which lifecycle tag (existing, new, demolished, repaired, none) the person gave it. The design workspace's own 3D view already filters by
 * those; this lets the Model viewer do the same, so the view a person records on the Render page (which keeps the filters that are switched off) reproduces
 * the same object set as the design workspace shows. Nothing here changes geometry: a phase filter selects before/proposed membership, a layer filter hides
 * the whole wall that has the layer (the wall is one drawn solid).
 */
export type DesignedPartOwner = { id: string; kind: "wall" | "opening" | "slab" | "roof" };

/** The layer and phase facets of the design object each scene part belongs to. A part whose object the design does not have is left out. */
export function designedPartFacets(project: ArchitectProject, owners: ReadonlyMap<string, DesignedPartOwner>): Map<string, VisibilityFacet[]> {
  const walls = new Map(project.walls.map((wall) => [wall.id, wall]));
  const openings = new Map(project.openings.map((opening) => [opening.id, opening]));
  const slabs = new Map(project.slabs.map((slab) => [slab.id, slab]));
  const roofs = new Map(project.roofs.map((roof) => [roof.id, roof]));
  const result = new Map<string, VisibilityFacet[]>();
  for (const [partId, owner] of owners) {
    const facets: VisibilityFacet[] = [];
    let status: string | undefined;
    if (owner.kind === "wall") {
      const wall = walls.get(owner.id);
      if (!wall) continue;
      status = wall.lifecycle?.status;
      for (const layer of wall.layers) {
        const facet = visibilityFacet("layer", layer.name, layer.name);
        if (facet && !facets.some((existing) => existing.key === facet.key)) facets.push(facet);
      }
    } else if (owner.kind === "opening") {
      const opening = openings.get(owner.id);
      if (!opening) continue;
      status = opening.lifecycle?.status;
    } else if (owner.kind === "slab") {
      const slab = slabs.get(owner.id);
      if (!slab) continue;
      status = slab.lifecycle?.status;
    } else {
      const roof = roofs.get(owner.id);
      if (!roof) continue;
      status = roof.lifecycle?.status;
    }
    facets.push(...alterationStageFacets(status));
    result.set(partId, facets);
  }
  return result;
}

/** How many scenes' facets are kept: the design shown now and a few earlier revisions of it, so a long session cannot grow this without bound. */
const MAX_SCENES = 24;
const registry = new Map<string, ReadonlyMap<string, readonly VisibilityFacet[]>>();

/** Remember the facets of the scene with this digest (the design revision's digest, which is also the recorded view's source identity). */
export function registerDesignedFacets(sceneSha256: string, facets: ReadonlyMap<string, readonly VisibilityFacet[]>): void {
  registry.delete(sceneSha256);
  registry.set(sceneSha256, facets);
  while (registry.size > MAX_SCENES) registry.delete(registry.keys().next().value as string);
}

/** The layer and phase facets of a part of the designed scene with this digest; none for any other scene, any unknown part, or no scene. */
export function designedFacetsFor(sceneSha256: string | null | undefined, partId: string): readonly VisibilityFacet[] {
  if (!sceneSha256) return [];
  return registry.get(sceneSha256)?.get(partId) ?? [];
}
