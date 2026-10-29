import type { SourceBuilding } from "./sourceBuilding.ts";

type FooterSource = Pick<SourceBuilding["source"], "name" | "sha256"> & Partial<Pick<SourceBuilding["source"], "title" | "author" | "license" | "licenseUrl">>;

/**
 * The three text lines under a model PNG exported from the building viewer: what the model is called (with its author and licence when it has
 * them), what kind of model it is, and the identity to cite. A model drawn in Design has no source drawing: it is not called a reconstruction,
 * its synthetic digest is not printed as a source SHA-256, and the identity given is the model revision (the scene SHA-256 that issues and
 * revision comparisons cite).
 */
export function modelExportFooterLines(source: FooterSource, scene: { designed: boolean; sceneSha256: string }): [string, string, string] {
  const name = [source.title ?? source.name, source.author, source.license].filter(Boolean).join(" / ");
  if (scene.designed) return [name, "Authored design / designed in X-Ray, no source drawing / approximate, not measured from a PDF / not for construction", `Model revision: ${scene.sceneSha256}`];
  return [name, "Curated approximate reconstruction / changes: source drawings converted to 3D / not for construction", source.licenseUrl ?? `Source SHA-256: ${source.sha256}`];
}
