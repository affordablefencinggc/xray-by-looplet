import { isDesignedBuildingCurrent, type DesignedBuildingScope } from "./designedBuildingScope.ts";
import { DESIGNED_VIEW_DOCUMENT_ID, type ModelViewSnapshot } from "./modelViewSnapshot.ts";

/**
 * R-07/R-08: which model's views the Render page records, reads back and restores.
 *
 * A drawing's model (the prepared reconstruction or the automatic plan trace) is recorded under the open drawing. An authored design (Visualise > 3D viewer >
 * Authored design) has no drawing of its own: Model publishes its views as the "designed" document with the design revision's digest as the source bytes. While
 * the model last shown in Model is the design bound to this project and drawing, the Render page records and restores the design's view under that identity, the
 * same way as a drawing's. In every other case it is the open drawing, as before.
 */
export type RenderViewTarget = Readonly<{ documentId: string; sha256: string; name: string; designed: boolean }>;

export type RenderViewTargetInput = {
  projectId: string;
  activeDocumentId: string | null | undefined;
  /** The open drawing of this project (activePlanForCurrentProject), or null. */
  source: { documentId: string; sha256: string; name: string } | null | undefined;
  /** The authored design shown in Model (store.designedBuilding) and the drawing it was shown with (store.designedBuildingScope). */
  design: { source: { sha256: string; name: string; title?: string } } | null | undefined;
  designScope: DesignedBuildingScope | null | undefined;
  /** The view Model published last (latestModelView). */
  latest: ModelViewSnapshot | null | undefined;
};

/** The revision digest of the authored design shown with this project and drawing, or null when none is. */
export function renderDesignSha256({ projectId, activeDocumentId, source, design, designScope }: Omit<RenderViewTargetInput, "latest">): string | null {
  return design && isDesignedBuildingCurrent(designScope, projectId, activeDocumentId ?? null, source?.sha256 ?? null) ? design.source.sha256 : null;
}

export function renderViewTarget({ projectId, activeDocumentId, source, design, designScope, latest }: RenderViewTargetInput): RenderViewTarget | null {
  const designBound = renderDesignSha256({ projectId, activeDocumentId, source, design, designScope }) !== null;
  if (designBound && latest && latest.projectId === projectId && latest.documentId === DESIGNED_VIEW_DOCUMENT_ID && latest.sourceSha256 === design!.source.sha256)
    return Object.freeze({ documentId: DESIGNED_VIEW_DOCUMENT_ID, sha256: design!.source.sha256, name: design!.source.title?.trim() || design!.source.name, designed: true });
  return source ? Object.freeze({ documentId: source.documentId, sha256: source.sha256, name: source.name, designed: false }) : null;
}
