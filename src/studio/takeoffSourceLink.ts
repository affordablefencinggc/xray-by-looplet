import type { FencingJob } from "./domain.ts";
import { sourceViewport, type SourceBounds, validSourceBounds } from "./documentViewport.ts";
import type { MeasurementEntityType, TakeoffMeasurement } from "./takeoffItems.ts";

export type ActiveSourceIdentity = {
  projectId: string | null;
  documentId: string | null;
  sourceSha256: string | null;
  ready: boolean;
};

export type TakeoffSourceTarget = {
  projectId: string;
  documentId: string;
  sourceSha256: string;
  sheet: number;
  entityType: MeasurementEntityType;
  entityId: string;
  region: SourceBounds;
};

export type TakeoffSourceFocusRequest = TakeoffSourceTarget & { requestId: string };

function sourceRegion(points: readonly { x: number; y: number }[]): SourceBounds | null {
  if (!points.length || points.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1e9 || Math.abs(y) > 1e9)) {
    return null;
  }
  let x = Number.POSITIVE_INFINITY;
  let y = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    x = Math.min(x, point.x);
    y = Math.min(y, point.y);
    right = Math.max(right, point.x);
    bottom = Math.max(bottom, point.y);
  }
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Resolve a takeoff row to the exact source region only while both the project
 * and the currently loaded original bytes match the entity's stored identity.
 * This is navigation metadata; it never grants quantity or measurement authority.
 */
export function resolveTakeoffSourceTarget(
  job: FencingJob,
  measurement: Pick<TakeoffMeasurement, "entityType" | "entityId" | "sheet">,
  activeSource: ActiveSourceIdentity,
): TakeoffSourceTarget | null {
  const activeDocuments = job.documents.filter((document) => document.id === job.activeDocumentId);
  if (activeDocuments.length !== 1) return null;
  const document = activeDocuments[0]!;
  if (
    !activeSource.ready || document.source === "sample" || !document.sha256 ||
    !/^[a-f0-9]{64}$/.test(document.sha256) || activeSource.projectId !== job.id ||
    activeSource.documentId !== document.id || activeSource.sourceSha256 !== document.sha256 ||
    !Number.isInteger(measurement.sheet) || measurement.sheet < 0 ||
    (document.pageCount !== null && measurement.sheet >= document.pageCount)
  ) return null;

  let entityPoints: readonly { x: number; y: number }[] | null = null;
  if (measurement.entityType === "run") {
    const matches = job.runs.filter((run) => run.id === measurement.entityId);
    if (matches.length !== 1) return null;
    const run = matches[0]!;
    if (run.sheet !== measurement.sheet || run.sourceRef?.documentId !== document.id || run.sourceRef.sourceSha256 !== document.sha256) return null;
    entityPoints = run.points;
  } else if (measurement.entityType === "gate") {
    const matches = job.gates.filter((gate) => gate.id === measurement.entityId);
    if (matches.length !== 1) return null;
    const gate = matches[0]!;
    if (gate.sheet !== measurement.sheet || gate.sourceRef?.documentId !== document.id || gate.sourceRef.sourceSha256 !== document.sha256) return null;
    entityPoints = [gate.point];
  } else {
    const matches = (job.annotations ?? []).filter((annotation) => annotation.id === measurement.entityId);
    if (matches.length !== 1) return null;
    const annotation = matches[0]!;
    if (
      annotation.sheet !== measurement.sheet || annotation.documentId !== document.id ||
      annotation.sourceSha256 !== document.sha256 || annotation.coordinateSpace !== "source-page-v1"
    ) return null;

    const typeMatches = measurement.entityType === "area" || measurement.entityType === "perimeter"
      ? annotation.kind === "area"
      : measurement.entityType === "sketch"
        ? annotation.kind === "sketch"
        : measurement.entityType === "marker"
          ? annotation.kind === "marker"
          : false;
    if (!typeMatches) return null;
    entityPoints = annotation.kind === "area"
      ? [
          ...annotation.points,
          ...(annotation.measurement?.holes ?? []).flat(),
        ]
      : annotation.points;
  }

  const region = sourceRegion(entityPoints);
  if (!region) return null;
  return {
    projectId: job.id,
    documentId: document.id,
    sourceSha256: document.sha256,
    sheet: measurement.sheet,
    entityType: measurement.entityType,
    entityId: measurement.entityId,
    region,
  };
}

export function takeoffSourceKey(entityType: MeasurementEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

export function sameTakeoffSourceTarget(a: TakeoffSourceTarget, b: TakeoffSourceTarget): boolean {
  return a.projectId === b.projectId && a.documentId === b.documentId && a.sourceSha256 === b.sourceSha256 &&
    a.sheet === b.sheet && a.entityType === b.entityType && a.entityId === b.entityId &&
    a.region.x === b.region.x && a.region.y === b.region.y && a.region.width === b.region.width && a.region.height === b.region.height;
}

export type SourceFocusTransform = { zoom: number; pan: { x: number; y: number } };

/** Fit a source region into the same page-fit transform used by DocumentPreview. */
export function sourceFocusTransform(
  page: SourceBounds,
  region: SourceBounds,
  width: number,
  height: number,
): SourceFocusTransform | null {
  if (
    !validSourceBounds(page) ||
    ![region.x, region.y, region.width, region.height, width, height].every(Number.isFinite) ||
    region.width < 0 || region.height < 0 || width <= 0 || height <= 0 ||
    region.x < page.x || region.y < page.y ||
    region.x + region.width > page.x + page.width || region.y + region.height > page.y + page.height
  ) return null;

  const baseViewport = sourceViewport(page, width, height);
  if (!baseViewport) return null;
  const pointSpan = Math.max(page.width, page.height) / 40;
  const regionWidth = Math.max(region.width, pointSpan);
  const regionHeight = Math.max(region.height, pointSpan);
  const margin = Math.min(56, width / 5, height / 5);
  const usableWidth = width - margin * 2;
  const usableHeight = height - margin * 2;
  if (usableWidth <= 0 || usableHeight <= 0) return null;

  const fittedScale = Math.min(usableWidth / regionWidth, usableHeight / regionHeight);
  const zoom = Math.max(0.1, Math.min(20, fittedScale / baseViewport.scale));
  const scale = baseViewport.scale * zoom;
  const regionCenterX = region.x + region.width / 2;
  const regionCenterY = region.y + region.height / 2;
  const pageCenterX = page.x + page.width / 2;
  const pageCenterY = page.y + page.height / 2;
  const pan = { x: (pageCenterX - regionCenterX) * scale, y: (pageCenterY - regionCenterY) * scale };
  if (![zoom, pan.x, pan.y].every(Number.isFinite)) return null;
  return { zoom, pan };
}
