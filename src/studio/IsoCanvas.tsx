import { useContext, useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize, Magnet } from "lucide-react";
import { HOUSE, PAL, PLAN, SHEETS, type Seg, type SheetKind } from "./geometry";
import { useStudio } from "./store";
import { mountWireframe, type Elem } from "./wireframeGl";
import { getSnapPoint, type SnapTarget } from "./snapping";
import { computeFaces } from "./faces";
import { buildElevationStack } from "./elevationStack";
import { buildWtcGeometry } from "./wtcModel";
import { buildFencingGeometry } from "./fencingModel";
import { areaM2, canvasPointToDocument, documentLengthM, documentPointToCanvas, type CalibrationPoint } from "./calibration";
import type { FenceRun } from "./domain";
import { sourceViewport, sourceToCanvas, canvasToSource, pointOnSource, snapSourcePoint, type SourceBounds, type SourcePoint } from "./documentViewport";
import { sourceFocusTransform } from "./takeoffSourceLink.ts";
import { resolveLinePoint } from "./linework.ts";
import { buildShape, isShapeTool, SHAPE_CLICKS } from "./shapes.ts";
import { lineworkKey, lineworkSourceScope, selectLineIndex, useLineworkStore } from "./lineworkSource.ts";

import { SourceScopeContext } from "./DocumentPreview";
import { PlanScope, type DrawScopeScene } from "./PlanScope";
import { scopeFrame, throughScope, insideScope, routeScopeWheel, type ScopeFrame } from "./precisionScope";
import "./planScope.css";
import { sourceAreaDragCommitPoint, type SourceAreaDrag } from "./sourceAreaDrag.ts";
import { GLOSSARY } from "./glossary";
import { KEYBOARD_CANVAS_HELP, describeCursor, keyboardIntent, moveCursor, type CanvasCursor } from "./canvasKeyboard.ts";
import "./canvasKeyboard.css";
const EMPTY_CALIBRATION_POINTS: readonly CalibrationPoint[] = [];

export function IsoCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; az: number; el: number; pan: boolean } | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    const viewer = mountWireframe(canvas, {
      getElements() {
        const s = useStudio.getState();
        const out: Elem[] = [];

        // Project Preset 1: World Trade Center WTC 1 (281 columns)
        if (s.projectPreset === "wtc") {
          const wtc = buildWtcGeometry(s.wtcLayers);
          for (const seg of wtc.perimeter) {
            out.push({
              type: "perimeter",
              colour: PAL.cyan,
              a: [seg[0], seg[1], seg[2]],
              b: [seg[3], seg[4], seg[5]],
            });
          }
          for (const seg of wtc.core) {
            out.push({
              type: "core",
              colour: PAL.roof,
              a: [seg[0], seg[1], seg[2]],
              b: [seg[3], seg[4], seg[5]],
            });
          }
          for (const seg of wtc.floorLines) {
            out.push({
              type: "floors",
              colour: PAL.mist,
              a: [seg[0], seg[1], seg[2]],
              b: [seg[3], seg[4], seg[5]],
            });
          }
          return out;
        }

        // Project Preset 2: Fencing Boundary (48 lm Colorbond)
        if (s.projectPreset === "fencing") {
          const f = buildFencingGeometry();
          for (const seg of f) {
            out.push({
              type: "fencing",
              colour: PAL.cyan,
              a: [seg[0], seg[1], seg[2]],
              b: [seg[3], seg[4], seg[5]],
            });
          }
          return out;
        }

        const kind = SHEETS[s.sheet]?.kind ?? "elev";
        const geom = kind === "elev" || kind === "detail" ? HOUSE : PLAN;

        if (s.showSrc) {
          out.push(
            ...buildElevationStack({
              buildingSegs: geom.B,
              roofSegs: geom.R,
              floors: s.floors,
              pose: s.pose,
              skin: s.skin,
              floorHeight: 2.8,
              explode: s.explodeFloors,
              activeFloor: s.activeFloor,
              showBld: s.showBld,
              showRoof: s.showRoof,
            })
          );
        }
        if (s.showMan) {
          for (const m of s.markups) {
            if (m.kind !== "sketch" && m.kind !== "length") continue;
            const pts = m.points;
            for (let i = 0; i < pts.length - 1; i++) {
              const y = s.height * (s.pose === "laid" ? 0.02 : 1);
              out.push({
                type: "manual",
                colour: PAL.manual,
                a: [pts[i].x, pts[i].y, y],
                b: [pts[i + 1].x, pts[i + 1].y, y],
              });
            }
          }
        }
        return out;
      },
      getFaces() {
        return computeFaces(useStudio.getState());
      },
      getCam() {
        const s = useStudio.getState();
        return { az: s.az, el: s.el, dist: s.dist };
      },
      getClear() {
        const dark = useStudio.getState().skin === "navy";
        return dark ? [0.133, 0.133, 0.133, 1] : [0.949, 0.929, 0.89, 1];
      },
    });

    const unsub = useStudio.subscribe((s, prev) => {
      if (
        s.sheet !== prev.sheet ||
        s.showSrc !== prev.showSrc ||
        s.showBld !== prev.showBld ||
        s.showRoof !== prev.showRoof ||
        s.showMan !== prev.showMan ||
        s.showSurfaces !== prev.showSurfaces ||
        s.floors !== prev.floors ||
        s.explodeFloors !== prev.explodeFloors ||
        s.activeFloor !== prev.activeFloor ||
        s.pose !== prev.pose ||
        s.skin !== prev.skin ||
        s.markups !== prev.markups ||
        s.height !== prev.height
      ) {
        viewer.rebuild();
      }
    });

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const st = useStudio.getState();
      st.setDist(Math.max(0.1, Math.min(8, st.dist * (1 + Math.sign(e.deltaY) * 0.1))));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    const onCtx = (e: Event) => e.preventDefault();
    canvas.addEventListener("contextmenu", onCtx);

    return () => {
      unsub();
      viewer.stop();
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onCtx);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      className="block h-full w-full touch-none"
      onPointerDown={(e) => {
        const s = useStudio.getState();
        drag.current = { x: e.clientX, y: e.clientY, az: s.az, el: s.el, pan: e.button === 2 || e.shiftKey };
        (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const dx = e.clientX - drag.current.x;
        const dy = e.clientY - drag.current.y;
        useStudio.getState().setOrbit(
          drag.current.az + dx * 0.006,
          Math.max(-0.7, Math.min(1.4, drag.current.el - dy * 0.005)),
        );
        drag.current.x = e.clientX;
        drag.current.y = e.clientY;
        drag.current.az = useStudio.getState().az;
        drag.current.el = useStudio.getState().el;
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    />
  );
}

export type PlanCanvasViewport = {
  width: number;
  height: number;
  zoom: number;
  pan: CalibrationPoint;
  kind: SheetKind;
  floors: number;
  sourceBounds?: SourceBounds | null;
};

export type PlanCanvasProps = {
  interactive: boolean;
  sourceMode?: "procedural" | "overlay";
  sourceBounds?: SourceBounds | null;
  legacyReadOnly?: boolean;
  calibrationCaptureActive?: boolean;
  calibrationPoints?: readonly CalibrationPoint[];
  onCalibrationPoint?: (point: CalibrationPoint) => void;
  selectedRunId?: string | null;
  selectedAreaId?: string | null;
  selectedGateId?: string | null;
  selectedVertexIndex?: number | null;
  editMode?: "select" | "move" | "insert";
  onSelectRun?: (runId: string | null) => void;
  onSelectVertex?: (runId: string, vertexIndex: number) => void;
  onMoveVertex?: (runId: string, vertexIndex: number, point: CalibrationPoint) => void;
  onSelectArea?: (id: string) => void;
  onMoveAreaVertex?: (id: string, ringIndex: number, vertexIndex: number, point: CalibrationPoint, revision: number) => void;
};

function getPlanCanvasGeometry(viewport: PlanCanvasViewport) {
  const centerX = viewport.width / 2;
  const centerY = viewport.height / 2;
  const totalHeight = viewport.kind === "elev" ? viewport.floors * 2.8 + 2 : 7.2;
  const padding = 48;
  const scale = Math.min(
    (viewport.width - padding * 2) / 18,
    (viewport.height - padding * 2) / totalHeight,
  );
  return {
    centerX,
    centerY,
    totalHeight,
    scale,
    offsetX: (viewport.width - 18 * scale) / 2,
    offsetY: (viewport.height - totalHeight * scale) / 2,
  };
}

/** Maps a pointer position in the rendered canvas to the document coordinates used by tracing. */
export function canvasPointToDocumentPoint(
  point: CalibrationPoint,
  viewport: PlanCanvasViewport,
): CalibrationPoint {
  if(viewport.sourceBounds) {
    const frame=sourceViewport(viewport.sourceBounds,viewport.width,viewport.height,viewport.zoom,viewport.pan);
    if(!frame)throw Error("Source viewport is unavailable.");
    return canvasToSource(point,frame);
  }
  const geometry = getPlanCanvasGeometry(viewport);
  const untransformedX = geometry.centerX
    + (point.x - geometry.centerX - viewport.pan.x) / viewport.zoom;
  const untransformedY = geometry.centerY
    + (point.y - geometry.centerY - viewport.pan.y) / viewport.zoom;

  return {
    x: (untransformedX - geometry.offsetX) / geometry.scale,
    y: viewport.kind === "elev"
      ? geometry.totalHeight - (untransformedY - geometry.offsetY) / geometry.scale
      : (untransformedY - geometry.offsetY) / geometry.scale,
  };
}

/** Inverse of canvasPointToDocumentPoint, including the current zoom and pan. */
export function documentPointToCanvasPoint(
  point: CalibrationPoint,
  viewport: PlanCanvasViewport,
): CalibrationPoint {
  if(viewport.sourceBounds) {
    const frame=sourceViewport(viewport.sourceBounds,viewport.width,viewport.height,viewport.zoom,viewport.pan);
    if(!frame)throw Error("Source viewport is unavailable.");
    return sourceToCanvas(point,frame);
  }
  const geometry = getPlanCanvasGeometry(viewport);
  const untransformedX = geometry.offsetX + point.x * geometry.scale;
  const untransformedY = viewport.kind === "elev"
    ? geometry.offsetY + (geometry.totalHeight - point.y) * geometry.scale
    : geometry.offsetY + point.y * geometry.scale;

  return {
    x: geometry.centerX + viewport.pan.x
      + (untransformedX - geometry.centerX) * viewport.zoom,
    y: geometry.centerY + viewport.pan.y
      + (untransformedY - geometry.centerY) * viewport.zoom,
  };
}

export function resolvePlanCanvasPointerMode(input: {
  calibrationCaptureActive: boolean;
  interactive: boolean;
  button: number;
  shiftKey: boolean;
  toolActive: boolean;
}): "calibration" | "pan" | "trace" {
  if (input.calibrationCaptureActive) return "calibration";
  if (!input.interactive || input.button === 2 || input.button === 1 || input.shiftKey || !input.toolActive) {
    return "pan";
  }
  return "trace";
}

export type RunPathHit = {
  runId: string;
  segmentIndex: number;
  distancePx: number;
};

export type RunVertexHit = {
  runId: string;
  vertexIndex: number;
  distancePx: number;
};

/**
 * An angle on the sheet: a small arc at the corner on the inside of the two arms, and the reading.
 * Sizes are in screen units (divided by the zoom) so it reads the same at any magnification.
 */
function paintAngle(
  ctx: CanvasRenderingContext2D,
  a: [number, number],
  vertex: [number, number],
  b: [number, number],
  degrees: number,
  zoom: number,
  ink: string,
) {
  const armA = Math.atan2(a[1] - vertex[1], a[0] - vertex[0]);
  const armB = Math.atan2(b[1] - vertex[1], b[0] - vertex[0]);
  const shortest = Math.min(Math.hypot(a[0] - vertex[0], a[1] - vertex[1]), Math.hypot(b[0] - vertex[0], b[1] - vertex[1]));
  const radius = Math.max(4 / zoom, Math.min(26 / zoom, shortest * 0.45));
  // Sweep the short way round, so the arc is always the angle that was measured.
  let delta = armB - armA;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta < -Math.PI) delta += 2 * Math.PI;
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 1.6 / zoom;
  ctx.beginPath();
  ctx.moveTo(vertex[0], vertex[1]);
  ctx.arc(vertex[0], vertex[1], radius, armA, armA + delta, delta < 0);
  ctx.closePath();
  ctx.globalAlpha = 0.16;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(vertex[0], vertex[1], radius, armA, armA + delta, delta < 0);
  ctx.stroke();
  const mid = armA + delta / 2;
  ctx.font = `bold ${Math.max(9, 11 / zoom)}px monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`${degrees.toFixed(1)}°`, vertex[0] + Math.cos(mid) * (radius + 6 / zoom), vertex[1] + Math.sin(mid) * (radius + 6 / zoom));
  ctx.restore();
}

/** Two presses this close in time and place are one double click. */
const DOUBLE_PRESS_MS = 500;
const DOUBLE_PRESS_PX = 5;

function distanceToSegment(
  point: CalibrationPoint,
  start: CalibrationPoint,
  end: CalibrationPoint,
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (dx === 0 && dy === 0) return Math.hypot(point.x - start.x, point.y - start.y);
  const t = Math.max(0, Math.min(1,
    ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy),
  ));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

/** Hit-tests the closest visible segment using a screen-pixel tolerance. */
export function hitTestFenceRuns(
  canvasPoint: CalibrationPoint,
  runs: readonly Pick<FenceRun, "id" | "points">[],
  viewport: PlanCanvasViewport,
  tolerancePx = 10,
): RunPathHit | null {
  let closest: RunPathHit | null = null;
  for (const run of runs) {
    for (let segmentIndex = 0; segmentIndex < run.points.length - 1; segmentIndex += 1) {
      const start = documentPointToCanvasPoint(run.points[segmentIndex], viewport);
      const end = documentPointToCanvasPoint(run.points[segmentIndex + 1], viewport);
      const distancePx = distanceToSegment(canvasPoint, start, end);
      if (distancePx <= tolerancePx && (!closest || distancePx < closest.distancePx)) {
        closest = { runId: run.id, segmentIndex, distancePx };
      }
    }
  }
  return closest;
}

/** Hit-tests the closest vertex handle on a selected run. */
export function hitTestRunVertices(
  canvasPoint: CalibrationPoint,
  run: Pick<FenceRun, "id" | "points">,
  viewport: PlanCanvasViewport,
  tolerancePx = 12,
): RunVertexHit | null {
  let closest: RunVertexHit | null = null;
  run.points.forEach((point, vertexIndex) => {
    const rendered = documentPointToCanvasPoint(point, viewport);
    const distancePx = Math.hypot(canvasPoint.x - rendered.x, canvasPoint.y - rendered.y);
    if (distancePx <= tolerancePx && (!closest || distancePx < closest.distancePx)) {
      closest = { runId: run.id, vertexIndex, distancePx };
    }
  });
  return closest;
}

export function resolveTracingCanvasPointerMode(input: {
  calibrationCaptureActive: boolean;
  interactive: boolean;
  button: number;
  shiftKey: boolean;
  toolActive: boolean;
  vertexHit: boolean;
  runHit: boolean;
  vertexEditingEnabled: boolean;
  runSelectionEnabled: boolean;
  placementToolActive?: boolean;
  editMode?: "select" | "move" | "insert";
}): "calibration" | "move-vertex" | "select-vertex" | "select-run" | "pan" | "trace" {
  if (input.calibrationCaptureActive) return "calibration";
  if (!input.interactive || input.button === 2 || input.button === 1 || input.shiftKey) return "pan";
  if (input.toolActive || input.placementToolActive) return "trace";
  if (input.vertexHit && input.vertexEditingEnabled && input.editMode === "move") return "move-vertex";
  if (input.vertexHit && input.runSelectionEnabled) return "select-vertex";
  if (input.runSelectionEnabled && input.runHit) return "select-run";
  return input.toolActive ? "trace" : "pan";
}

export type VertexDragPreview = {
  documentId: string | null; sourceSha256: string | null; sheet: number; runId: string; runRevision: number;
  vertexIndex: number; originalPoint: CalibrationPoint; point: CalibrationPoint;
};

/** A release may commit only against the exact source and run where the gesture began. */
export function vertexDragCommitPoint(preview: VertexDragPreview | null, current: {
  documentId: string | null; sourceSha256: string | null; sheet: number; run?: Pick<FenceRun, "id" | "revision" | "points">;
  allowed: boolean;
}): CalibrationPoint | null {
  if (!preview || !current.allowed || preview.documentId !== current.documentId || preview.sourceSha256 !== current.sourceSha256 || preview.sheet !== current.sheet ||
    preview.runId !== current.run?.id || preview.runRevision !== (current.run.revision ?? 1)) return null;
  const original = current.run.points[preview.vertexIndex];
  if (!original || original.x !== preview.originalPoint.x || original.y !== preview.originalPoint.y ||
    !Number.isFinite(preview.point.x) || !Number.isFinite(preview.point.y) ||
    (preview.point.x === original.x && preview.point.y === original.y)) return null;
  return preview.point;
}

export function PlanCanvas({
  interactive,
  sourceMode = "procedural",
  sourceBounds = null,
  legacyReadOnly = false,
  calibrationCaptureActive = false,
  calibrationPoints = EMPTY_CALIBRATION_POINTS,
  onCalibrationPoint,
  selectedRunId = null,
  selectedAreaId = null,
  selectedGateId = null,
  selectedVertexIndex = null,
  editMode = "select",
  onSelectRun,
  onSelectVertex,
  onMoveVertex,
  onSelectArea,
  onMoveAreaVertex,
}: PlanCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const s = useStudio();
  const zoom = s.zoom2d;
  const pan = s.pan2d;
  const activeDocument = s.job.documents.find((document) => document.id === s.job.activeDocumentId);
  const pageCount = activeDocument?.pageCount ?? 1;
  const [vertexPreview, setVertexPreview] = useState<VertexDragPreview | null>(null);
  const vertexPreviewRef = useRef<VertexDragPreview | null>(null);
  const updateVertexPreview = (preview: VertexDragPreview | null) => { vertexPreviewRef.current = preview; setVertexPreview(preview); };
  const [areaPreview, setAreaPreview] = useState<SourceAreaDrag | null>(null);
  const areaPreviewRef = useRef<SourceAreaDrag | null>(null);
  const updateAreaPreview = (preview: SourceAreaDrag | null) => { areaPreviewRef.current = preview; setAreaPreview(preview); };
  const currentAreas = (s.job.annotations ?? []).filter(area => area.kind === "area" && area.sheet === s.sheet && area.documentId === s.job.activeDocumentId).map(area => {
    if (!areaPreview || !area.measurement || areaPreview.entityId !== area.id || areaPreview.revision !== area.measurement.revision) return area;
    const ring = (points: typeof area.points, index: number) => index === areaPreview.ringIndex ? points.map((point, i) => i === areaPreview.vertexIndex ? areaPreview.point : point) : points;
    return { ...area, points: ring(area.points, 0), measurement: { ...area.measurement, holes: area.measurement.holes.map((points, i) => ring(points, i + 1)) } };
  });
  const currentRuns = s.job.runs.filter((run) => run.sheet === s.sheet).map(run =>
    vertexPreview && vertexPreview.runId === run.id && vertexPreview.documentId === s.job.activeDocumentId &&
    vertexPreview.sheet === s.sheet && vertexPreview.runRevision === (run.revision ?? 1)
      ? { ...run, points: run.points.map((point, index) => index === vertexPreview.vertexIndex ? vertexPreview.point : point) } : run);
  const currentGates = s.job.gates.filter((gate) => gate.sheet === s.sheet);
  const multiSelected = new Set(s.multiSelectedIds);
  const currentMarkers = (s.job.annotations ?? []).filter(
    (annotation) => annotation.kind === "marker" && annotation.sheet === s.sheet && annotation.documentId === s.job.activeDocumentId,
  );
  const [isDragging, setIsDragging] = useState(false);
  const [hoverSnap, setHoverSnap] = useState<SnapTarget | null>(null);
  const lastPress = useRef<{ x: number; y: number; t: number } | null>(null);
  // U-05: keyboard point placement. The cross-hair is in canvas pixels; a placement replays the click there (canvasKeyboard.ts).
  const keyboardHelpId = useId();
  const [kbCursor, setKbCursor] = useState<CanvasCursor | null>(null);
  const kbMoved = useRef(false);
  const kbPlaced = useRef<{ purpose: "calibration" | "measure"; count: number } | null>(null);
  const kbPendingBefore = useRef(0);
  const [kbTick, setKbTick] = useState(0);
  const [kbAnnouncement, setKbAnnouncement] = useState("");
  const lineworkScope = lineworkSourceScope({
    job: s.job,
    activePlanProjectId: s.activePlanProjectId,
    activePlanBinary: s.activePlanBinary,
  });
  const lineKey = lineworkScope && activeDocument?.id === lineworkScope.documentId && activeDocument.sha256?.toLowerCase() === lineworkScope.sourceSha256
    ? lineworkKey(lineworkScope.projectId, lineworkScope.documentId, lineworkScope.sourceSha256, s.sheet)
    : null;
  const lineIndex = useLineworkStore((state) => selectLineIndex(state, lineKey));
  /** The one place a pointer position becomes the point that is recorded, so what the
   * indicator shows is exactly what a click stores. Your own vertices, the drawing's
   * lines and the ortho/polar lock all resolve here. */
  const resolveSourcePoint = (world: SourcePoint, scale: number, magnification: number, withLock: boolean): SnapTarget => {
    const state = useStudio.getState();
    // A count marker marks the object under the click. Snapping would pull two close
    // objects onto the same line end and the duplicate guard would then drop one.
    if (state.tool === "marker") return { point: world, snapped: false, distance: 0, kind: "markup", lock: null };
    const radius = 24 / (scale * magnification);
    const own = snapSourcePoint(world, [...currentRuns.flatMap((run) => run.points), ...state.pending], radius, state.snappingEnabled);
    const drawing = withLock && (state.tool === "length" || state.tool === "area" || state.tool === "sketch" || isShapeTool(state.tool));
    const tracing = withLock && (state.tool === "length" || state.tool === "area" || state.tool === "sketch");
    const from = drawing && state.pending.length ? state.pending[state.pending.length - 1] : null;
    const line = resolveLinePoint(lineIndex, world, {
      radius, from, lock: tracing ? state.angleLock : "off", polarStepDeg: state.polarStepDeg, snapEnabled: state.snappingEnabled,
    });
    const lock = line.lockHeld && line.lock.ray && from && line.lock.angleDeg !== null && state.angleLock !== "off"
      ? { angleDeg: line.lock.angleDeg, from: { ...from }, mode: state.angleLock }
      : null;
    if (own.snapped && (!line.snap || own.distance <= line.snap.distance)) {
      return { point: own.point, snapped: true, distance: own.distance, kind: "markup", lock: null };
    }
    if (line.snap) return { point: line.point, snapped: true, distance: line.snap.distance, kind: line.snap.kind, lock };
    return { point: line.point, snapped: false, distance: 0, kind: "markup", lock };
  };
  const drag = useRef<
    | { kind: "pan"; x: number; y: number }
    | { kind: "vertex"; runId: string; vertexIndex: number }
    | { kind: "area" }
    | null
  >(null);
  const lastPointerMode = useRef<ReturnType<typeof resolveTracingCanvasPointerMode> | null>(null);
  const paintSource = useContext(SourceScopeContext);
  const [scopeEnabled, setScopeEnabled] = useState(false);
  const [scopeZoom, setScopeZoom] = useState(4);
  const [scopeAnchor, setScopeAnchor] = useState<{ x: number; y: number } | null>(null);
  const [placingScope, setPlacingScope] = useState(false);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [scopeDraw, setScopeDraw] = useState<DrawScopeScene | null>(null);
  const precisionFrame = useMemo(() => scopeEnabled && (sourceMode !== "overlay" || sourceBounds)
    ? scopeFrame(canvasSize.width, canvasSize.height, scopeAnchor ?? { x: canvasSize.width / 2, y: canvasSize.height / 2 },
      { enabled: true, zoom: scopeZoom, diameter: 280 }, window.devicePixelRatio || 1) : null,
    [scopeEnabled, scopeAnchor, scopeZoom, canvasSize, sourceMode, sourceBounds]);
  const lensRef = useRef(precisionFrame); lensRef.current = precisionFrame;
  useEffect(() => {
    setScopeAnchor(null); setPlacingScope(false); drag.current = null; updateVertexPreview(null); updateAreaPreview(null); setIsDragging(false);
  }, [s.sheet, s.job.activeDocumentId]);
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    const resize = () => setCanvasSize({ width: canvas.clientWidth, height: canvas.clientHeight });
    resize(); const observer = new ResizeObserver(resize); observer.observe(canvas);
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { setScopeEnabled(false); setPlacingScope(false); drag.current = null; updateVertexPreview(null); updateAreaPreview(null); setIsDragging(false); } };
    window.addEventListener("keydown", escape);
    return () => { observer.disconnect(); window.removeEventListener("keydown", escape); };
  }, []);
  useEffect(() => {
    const request = s.sourceFocusRequest;
    if (!request) return;
    const state = useStudio.getState();
    const document = state.job.documents.find((item) => item.id === state.job.activeDocumentId);
    if (
      request.projectId !== state.job.id || request.documentId !== state.job.activeDocumentId ||
      request.sourceSha256 !== document?.sha256 || request.sheet !== state.sheet
    ) {
      state.finishSourceFocusRequest(request.requestId, "unavailable");
      return;
    }
    if (
      !sourceBounds || canvasSize.width <= 0 || canvasSize.height <= 0 ||
      state.persistenceRecoveryBlocked || state.assetReadiness.document.state !== "ready" ||
      state.projectWriteStale ||
      state.activePlanProjectId !== request.projectId || state.activePlanBinary?.documentId !== request.documentId ||
      state.activePlanBinary.sha256 !== request.sourceSha256
    ) return;
    const transform = sourceFocusTransform(sourceBounds, request.region, canvasSize.width, canvasSize.height);
    if (transform) {
      state.setZoom2d(transform.zoom);
      state.setPan2d(transform.pan);
    }
    state.finishSourceFocusRequest(request.requestId, transform ? "focused" : "unavailable");
  }, [
    s.sourceFocusRequest, s.sheet, s.job.id, s.job.activeDocumentId, activeDocument?.sha256,
    s.activePlanProjectId, s.activePlanBinary?.documentId, s.activePlanBinary?.sha256,
    s.persistenceRecoveryBlocked, s.assetReadiness.document.state, sourceBounds,
    s.projectWriteStale,
    canvasSize.width, canvasSize.height,
  ]);
  const canvasPointer = (e: { clientX: number; clientY: number }) => {
    const canvas = ref.current!, r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * canvas.clientWidth / r.width, y: (e.clientY - r.top) * canvas.clientHeight / r.height };
  };
  const precisePointer = (e: { clientX: number; clientY: number }) => {
    const point = canvasPointer(e);
    return lensRef.current ? throughScope(point, lensRef.current) : point;
  };
  const pointerMagnification = (e: { clientX: number; clientY: number }) =>
    lensRef.current && insideScope(canvasPointer(e), lensRef.current) ? scopeZoom : 1;


  const zoomCenter = (factor: number) => {
    const oldZoom = s.zoom2d;
    const newZoom = Math.max(0.1, Math.min(20, oldZoom * factor));
    const ratio = newZoom / oldZoom;
    s.setZoom2d(newZoom);
    s.setPan2d({ x: s.pan2d.x * ratio, y: s.pan2d.y * ratio });
  };

  const handleZoomIn = () => {
    zoomCenter(1.25);
  };

  const handleZoomOut = () => {
    zoomCenter(1 / 1.25);
  };

  const handleReset = () => {
    s.setZoom2d(1);
    s.setPan2d({ x: 0, y: 0 });
  };

  function toWorld(e: { clientX: number; clientY: number }) {
    const canvas = ref.current!;
    const r = canvas.getBoundingClientRect();
    const kind = SHEETS[s.sheet]?.kind ?? "elev";
    return canvasPointToDocumentPoint(
      precisePointer(e),
      { width: canvas.clientWidth, height: canvas.clientHeight, zoom, pan, kind, floors: s.floors, sourceBounds },
    );
  }

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const onWheel = (e: WheelEvent) => {
      if (routeScopeWheel(e, canvasPointer(e), lensRef.current, scopeZoom, setScopeZoom)) return;
      e.preventDefault();
      const zoomFactor = 1.1;
      const f = e.deltaY < 0 ? zoomFactor : 1 / zoomFactor;
      
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const cx = w / 2;
      const cy = h / 2;

      const st = useStudio.getState();
      const oldZoom = st.zoom2d;
      const newZoom = Math.max(0.1, Math.min(20, oldZoom * f));
      const ratio = newZoom / oldZoom;
      st.setZoom2d(newZoom);
      st.setPan2d({
        x: mx - cx - (mx - cx - st.pan2d.x) * ratio,
        y: my - cy - (my - cy - st.pan2d.y) * ratio,
      });
    };

    canvas.addEventListener("wheel", onWheel, { passive: false });

    const drawScene = (ctx: CanvasRenderingContext2D, crop?: ScopeFrame) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w < 2 || h < 2) return;
      if (!crop) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else {
        const scale = crop.pixels / crop.sampleSize;
        ctx.setTransform(scale, 0, 0, scale, -crop.sampleLeft * scale, -crop.sampleTop * scale);
      }

      const drawZoom = zoom * (crop ? crop.diameter / crop.sampleSize : 1);
      const navy = s.skin === "navy";
      if (!crop) ctx.clearRect(0, 0, w, h);
      else { ctx.fillStyle = "#e4e5e7"; ctx.fillRect(crop.sampleLeft, crop.sampleTop, crop.sampleSize, crop.sampleSize); }
      if (crop && sourceMode === "overlay") paintSource?.(ctx);
      if(sourceMode === "overlay" && (!sourceBounds || legacyReadOnly))return;
      if (sourceMode === "procedural") {
        ctx.fillStyle = navy ? PAL.navy : PAL.paper;
        ctx.fillRect(0, 0, w, h);
      }

      // Apply zoom & pan transformations
      const cx = w / 2;
      const cy = h / 2;
      ctx.translate(pan.x, pan.y);
      ctx.translate(cx, cy);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);

      const kind = SHEETS[s.sheet]?.kind ?? "elev";
      const geom = kind === "elev" || kind === "detail" ? HOUSE : PLAN;
      const totalH = kind === "elev" ? (s.floors * 2.8 + 2.0) : 7.2;
      const pad = 48;
      const sx_factor = (w - pad * 2) / 18;
      const sy_factor = (h - pad * 2) / totalH;
      const sc = Math.min(sx_factor, sy_factor);
      const ox = (w - 18 * sc) / 2;
      const oy = (h - totalH * sc) / 2;
      const sourceFrame=sourceBounds?sourceViewport(sourceBounds,w,h):null;
      const to = (x: number, z_or_y: number): [number, number] => {
        if(sourceMode === "overlay" && sourceFrame){const p=sourceToCanvas({x,y:z_or_y},sourceFrame);return [p.x,p.y];}
        if (kind === "elev") {
          return [ox + x * sc, oy + (totalH - z_or_y) * sc];
        } else {
          return [ox + x * sc, oy + z_or_y * sc];
        }
      };

      if (s.showSrc && sourceMode === "procedural") {
        if (s.showBld) {
          ctx.strokeStyle = navy ? PAL.cyan : PAL.planInk;
          ctx.lineWidth = 1.6 / drawZoom;
          if (kind === "elev") {
            for (let f = 0; f < s.floors; f++) {
              const yOffset = f * 2.8;
              for (const seg of geom.B) {
                const a = to(seg[0], seg[1] + yOffset);
                const b = to(seg[3], seg[4] + yOffset);
                ctx.beginPath();
                ctx.moveTo(a[0], a[1]);
                ctx.lineTo(b[0], b[1]);
                ctx.stroke();
              }
            }
          } else {
            for (const seg of geom.B) {
              const a = to(seg[0], seg[2]);
              const b = to(seg[3], seg[5]);
              ctx.beginPath();
              ctx.moveTo(a[0], a[1]);
              ctx.lineTo(b[0], b[1]);
              ctx.stroke();
            }
          }
        }
        if (s.showRoof) {
          ctx.strokeStyle = navy ? PAL.roof : "#c9a227";
          ctx.lineWidth = 1.1 / drawZoom;
          if (kind === "elev") {
            const topOffset = (s.floors - 1) * 2.8;
            for (const seg of geom.R) {
              const a = to(seg[0], seg[1] + topOffset);
              const b = to(seg[3], seg[4] + topOffset);
              ctx.beginPath();
              ctx.moveTo(a[0], a[1]);
              ctx.lineTo(b[0], b[1]);
              ctx.stroke();
            }
          } else {
            for (const seg of geom.R) {
              const a = to(seg[0], seg[2]);
              const b = to(seg[3], seg[5]);
              ctx.beginPath();
              ctx.moveTo(a[0], a[1]);
              ctx.lineTo(b[0], b[1]);
              ctx.stroke();
            }
          }
        }

        if (kind !== "elev") {
          // Room footprints
          const rooms = [
            { name: "LIVING / KITCHEN", rect: [0.4, 0.4, 5.3, 2.6], col: navy ? "rgba(127,219,255,0.06)" : "rgba(28,110,164,0.06)" },
            { name: "MASTER BED", rect: [0.4, 3.8, 5.3, 3.0], col: navy ? "rgba(232,179,57,0.06)" : "rgba(201,162,39,0.06)" },
            { name: "GARAGE / WORKSHOP", rect: [12.6, 0.4, 5.0, 6.4], col: navy ? "rgba(192,122,91,0.06)" : "rgba(192,122,91,0.08)" },
            { name: "ENTRY / PATIO", rect: [6.5, 0.4, 5.3, 6.4], col: navy ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)" },
          ];
          for (const rm of rooms) {
            const p0 = to(rm.rect[0], rm.rect[1]);
            const p1 = to(rm.rect[0] + rm.rect[2], rm.rect[1] + rm.rect[3]);
            ctx.fillStyle = rm.col;
            ctx.fillRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]);
            ctx.fillStyle = navy ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.45)";
            ctx.font = `${Math.max(9, 10 / drawZoom)}px monospace`;
            ctx.fillText(rm.name, p0[0] + 8 / drawZoom, p0[1] + 16 / drawZoom);
          }
        }

        // Drawing titleblock
        const tb0 = to(13.2, kind === "elev" ? (s.floors * 2.8 + 0.2) : 5.4);
        const tb1 = to(17.6, kind === "elev" ? (s.floors * 2.8 + 1.6) : 6.8);
        ctx.strokeStyle = navy ? "rgba(127,219,255,0.4)" : "rgba(28,110,164,0.4)";
        ctx.lineWidth = 1 / drawZoom;
        ctx.strokeRect(tb0[0], tb0[1], tb1[0] - tb0[0], tb1[1] - tb0[1]);
        ctx.fillStyle = navy ? "rgba(127,219,255,0.7)" : "rgba(28,110,164,0.8)";
        ctx.font = `bold ${Math.max(9, 10 / drawZoom)}px monospace`;
        ctx.fillText("X-RAY TAKEOFF STUDIO", tb0[0] + 6 / drawZoom, tb0[1] + 14 / drawZoom);
        ctx.font = `${Math.max(8, 8.5 / drawZoom)}px monospace`;
        
        let dynamicSheetTitle = "SHEET 17 · GROUND FLOOR PLAN";
        if (kind === "cover") {
          dynamicSheetTitle = `SHEET ${s.sheet + 1} · COVER PAGE`;
        } else if (kind === "plan") {
          dynamicSheetTitle = `SHEET ${s.sheet + 1} · GROUND FLOOR PLAN`;
        } else if (kind === "elev") {
          dynamicSheetTitle = `SHEET ${s.sheet + 1} · ${s.floors > 1 ? `${s.floors}-STOREY ` : ""}ELEVATION`;
        } else if (kind === "detail") {
          dynamicSheetTitle = `SHEET ${s.sheet + 1} · DETAILS & SECTIONS`;
        }
        
        ctx.fillText(dynamicSheetTitle, tb0[0] + 6 / drawZoom, tb0[1] + 26 / drawZoom);
        ctx.fillText("LOCAL SKETCH · UNVERIFIED SCALE", tb0[0] + 6 / drawZoom, tb0[1] + 36 / drawZoom);
      }

      if (s.showBld && sourceMode === "procedural") {
        if (kind === "elev") {
          ctx.strokeStyle = navy ? PAL.cyan : PAL.planInk;
          ctx.lineWidth = 1.2 / drawZoom;
          for (let f = 0; f < s.floors; f++) {
            const yOffset = f * 2.8;
            for (const seg of geom.B) {
              const a = to(seg[0], seg[1] + yOffset);
              const b = to(seg[3], seg[4] + yOffset);
              ctx.beginPath();
              ctx.moveTo(a[0], a[1]);
              ctx.lineTo(b[0], b[1]);
              ctx.stroke();
            }
          }
        } else {
          const outlines = [
            [[0, 0], [18, 0], [18, 7.2], [0, 7.2]],
            [[0, 3.4], [6.1, 3.4]],
            [[12.2, 3.6], [18, 3.6]],
            [[6.1, 0], [6.1, 7.2]],
            [[12.2, 0], [12.2, 7.2]],
          ].map((pts) => pts.map(([x, y]) => to(x, y)));
          ctx.strokeStyle = navy ? PAL.cyan : PAL.planInk;
          ctx.lineWidth = 1.2 / drawZoom;
          for (const outline of outlines) {
            ctx.beginPath();
            ctx.moveTo(outline[0][0], outline[0][1]);
            outline.slice(1).forEach((p) => ctx.lineTo(p[0], p[1]));
            ctx.stroke();
          }
        }
      }

      if (s.showMan) {
        for (const m of s.markups) {
          if (m.sheet !== s.sheet) continue;
          if (currentRuns.some((run) => run.id === m.id)) continue;
          if (currentAreas.some(area => area.id === m.id)) continue;
          if (m.points.length === 0) continue;
          const selected = multiSelected.has(m.id);
          ctx.save();
          ctx.strokeStyle = selected ? "#ffb000" : PAL.manual;
          ctx.fillStyle = selected ? "#ffb000" : PAL.manual;
          ctx.lineWidth = (selected ? 3.5 : 1.2) / drawZoom;
          ctx.beginPath();
          m.points.forEach((p, i) => {
            const q = to(p.x, p.y);
            if (i === 0) ctx.moveTo(q[0], q[1]);
            else ctx.lineTo(q[0], q[1]);
          });
          if (m.kind === "area") ctx.closePath();
          ctx.stroke();
          if (m.kind === "angle" && m.points.length === 3) {
            paintAngle(ctx, to(m.points[0].x, m.points[0].y), to(m.points[1].x, m.points[1].y), to(m.points[2].x, m.points[2].y), m.value, drawZoom, selected ? "#ffb000" : PAL.manual);
          }
          if (m.kind === "count") {
            const q = to(m.points[0].x, m.points[0].y);
            ctx.beginPath();
            ctx.arc(q[0], q[1], 4 / drawZoom, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        for (const area of currentAreas) {
          const selected = area.id === selectedAreaId || multiSelected.has(area.id);
          const rings = [area.points, ...(area.measurement?.holes ?? [])];
          ctx.save();
          ctx.strokeStyle = selected ? "#ffb000" : PAL.manual;
          ctx.fillStyle = selected ? "rgba(255,176,0,0.24)" : "rgba(110,155,184,0.10)";
          ctx.lineWidth = (selected ? 4 : 1.5) / drawZoom;
          ctx.beginPath();
          for (const ring of rings) {
            ring.forEach((point, index) => { const q = to(point.x, point.y); if (index === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); });
            ctx.closePath();
          }
          ctx.fill("evenodd"); ctx.stroke();
          if (selected && interactive && onMoveAreaVertex && editMode === "move") {
            for (const point of rings.flat()) {
              const q = to(point.x, point.y); ctx.beginPath(); ctx.arc(q[0], q[1], 6 / drawZoom, 0, Math.PI * 2);
              ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.stroke();
            }
          }
          ctx.restore();
        }

        for (const run of currentRuns) {
          if (run.points.length < 2) continue;
          const selected = run.id === selectedRunId || multiSelected.has(run.id);
          ctx.save();
          ctx.strokeStyle = selected ? "#ffb000" : navy ? PAL.cyan : PAL.planInk;
          ctx.lineWidth = (selected ? 4 : 2.5) / drawZoom;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          run.points.forEach((point, index) => {
            const rendered = to(point.x, point.y);
            if (index === 0) ctx.moveTo(rendered[0], rendered[1]);
            else ctx.lineTo(rendered[0], rendered[1]);
          });
          ctx.stroke();
          ctx.restore();
        }

        // Numbered count markers: constant on-screen size at any zoom.
        for (const [index, marker] of currentMarkers.entries()) {
          const q = to(marker.points[0].x, marker.points[0].y);
          const number = /(\d+)$/.exec(marker.label)?.[1] ?? String(index + 1);
          ctx.save();
          ctx.beginPath();
          if (multiSelected.has(marker.id)) {
            ctx.beginPath(); ctx.arc(q[0], q[1], 14 / drawZoom, 0, Math.PI * 2);
            ctx.strokeStyle = "#ffb000"; ctx.lineWidth = 3 / drawZoom; ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(q[0], q[1], 9 / drawZoom, 0, Math.PI * 2);
          ctx.fillStyle = "#147562";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2 / drawZoom;
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.font = `600 ${10 / drawZoom}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(Number(number)), q[0], q[1] + 0.5 / drawZoom);
          ctx.restore();
        }

        for (const gate of currentGates) {
          const rendered = to(gate.point.x, gate.point.y);
          const associatedRun = gate.runId
            ? currentRuns.find((run) => run.id === gate.runId)
            : undefined;
          let segmentIndex = gate.segmentIndex ?? null;
          if (associatedRun && (segmentIndex === null || segmentIndex >= associatedRun.points.length - 1)) {
            let closestDistance = Number.POSITIVE_INFINITY;
            associatedRun.points.slice(0, -1).forEach((point, index) => {
              const distance = distanceToSegment(gate.point, point, associatedRun.points[index + 1]);
              if (distance < closestDistance) {
                closestDistance = distance;
                segmentIndex = index;
              }
            });
          }

          ctx.save();
          const markerSize = 9 / drawZoom;
          ctx.strokeStyle = gate.id === selectedGateId || gate.runId === selectedRunId || multiSelected.has(gate.id) ? "#ffb000" : "#ff4f87";
          ctx.fillStyle = navy ? PAL.navy : "#ffffff";
          ctx.lineWidth = 3 / drawZoom;
          if (associatedRun && segmentIndex !== null) {
            const start = to(associatedRun.points[segmentIndex].x, associatedRun.points[segmentIndex].y);
            const end = to(associatedRun.points[segmentIndex + 1].x, associatedRun.points[segmentIndex + 1].y);
            const length = Math.hypot(end[0] - start[0], end[1] - start[1]) || 1;
            const normalX = -(end[1] - start[1]) / length;
            const normalY = (end[0] - start[0]) / length;
            ctx.beginPath();
            ctx.moveTo(rendered[0] - normalX * markerSize, rendered[1] - normalY * markerSize);
            ctx.lineTo(rendered[0] + normalX * markerSize, rendered[1] + normalY * markerSize);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(rendered[0], rendered[1], 5 / drawZoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        const selectedRun = currentRuns.find((run) => run.id === selectedRunId);
        if (selectedRun) {
          selectedRun.points.forEach((point, vertexIndex) => {
            const rendered = to(point.x, point.y);
            const selected = vertexIndex === selectedVertexIndex;
            ctx.save();
            ctx.fillStyle = selected ? "#ff4f87" : "#ffffff";
            ctx.strokeStyle = "#ffb000";
            ctx.lineWidth = 2.5 / drawZoom;
            ctx.beginPath();
            ctx.arc(rendered[0], rendered[1], (selected ? 7 : 5.5) / drawZoom, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          });
        }

        if (s.pending.length) {
          ctx.strokeStyle = PAL.manual;
          ctx.lineWidth = 1.2 / drawZoom;
          ctx.setLineDash([4 / drawZoom, 4 / drawZoom]);
          ctx.beginPath();
          s.pending.forEach((p, i) => {
            const q = to(p.x, p.y);
            if (i === 0) ctx.moveTo(q[0], q[1]);
            else ctx.lineTo(q[0], q[1]);
          });
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Rubber-band preview line for active measurement/sketching tools
      if (!calibrationCaptureActive && interactive && s.tool !== "none" && s.pending.length > 0 && hoverSnap) {
        const lastPt = s.pending[s.pending.length - 1];
        const qLast = to(lastPt.x, lastPt.y);
        const qHover = to(hoverSnap.point.x, hoverSnap.point.y);

        ctx.save();
        ctx.strokeStyle = PAL.manual;
        ctx.lineWidth = 1.2 / drawZoom;
        ctx.setLineDash([4 / drawZoom, 4 / drawZoom]);
        ctx.beginPath();
        ctx.moveTo(qLast[0], qLast[1]);
        ctx.lineTo(qHover[0], qHover[1]);
        ctx.stroke();
        ctx.restore();

        // Draw active segment length label along the line
        // T-02: on a sheet locked with separate scales across and down, the live length uses each axis.
        const stretchedCal = s.currentCalibration?.locked && s.currentCalibration.axisScales ? s.currentCalibration : null;
        const dist = stretchedCal
          ? documentLengthM(canvasPointToDocument(lastPt, stretchedCal.transform), canvasPointToDocument(hoverSnap.point, stretchedCal.transform), stretchedCal)
          : Math.hypot(hoverSnap.point.x - lastPt.x, hoverSnap.point.y - lastPt.y) * s.scaleM;
        ctx.save();
        ctx.font = `bold ${Math.max(9, 10 / drawZoom)}px monospace`;
        const text = `${dist.toFixed(2)} m`;
        const midX = (qLast[0] + qHover[0]) / 2;
        const midY = (qLast[1] + qHover[1]) / 2;
        const textWidth = ctx.measureText(text).width;
        ctx.fillStyle = navy ? "rgba(5, 11, 20, 0.75)" : "rgba(242, 237, 227, 0.75)";
        ctx.fillRect(midX + 2 / drawZoom, midY - 12 / drawZoom, textWidth + 6 / drawZoom, 12 / drawZoom);
        ctx.fillStyle = navy ? "#7fdbff" : "#1c6ea4";
        ctx.fillText(text, midX + 5 / drawZoom, midY - 3 / drawZoom);
        ctx.restore();
      }

      // Shape tools: show the whole shape as it will be drawn, with its size.
      if (!calibrationCaptureActive && interactive && isShapeTool(s.tool) && s.pending.length > 0 && hoverSnap) {
        const need = SHAPE_CLICKS[s.tool];
        const clicked = [...s.pending, hoverSnap.point];
        if (clicked.length === need) {
          try {
            const cal = s.currentCalibration;
            const built = buildShape(s.tool, clicked.map((point) => canvasPointToDocument(point, cal.transform)));
            const mpu = cal.metresPerUnit;
            const tip = to(hoverSnap.point.x, hoverSnap.point.y);
            ctx.save();
            ctx.strokeStyle = PAL.manual;
            ctx.fillStyle = "rgba(110,155,184,0.14)";
            ctx.lineWidth = 1.6 / drawZoom;
            ctx.setLineDash([5 / drawZoom, 4 / drawZoom]);
            let text = "";
            if ("error" in built) {
              text = "";
            } else if (built.type === "angle") {
              ctx.setLineDash([]);
              paintAngle(ctx, to(clicked[0].x, clicked[0].y), to(clicked[1].x, clicked[1].y), to(clicked[2].x, clicked[2].y), built.degrees, drawZoom, PAL.manual);
            } else {
              ctx.beginPath();
              built.points.forEach((point, index) => {
                const canvasPoint = documentPointToCanvas(point, cal.transform);
                const q = to(canvasPoint.x, canvasPoint.y);
                if (index === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
              });
              if (built.type === "ring") { ctx.closePath(); ctx.fill(); }
              ctx.stroke();
              // T-02: a stretched sheet has no single diameter or radius; its area and arc length use each axis.
              text = cal.axisScales
                ? built.type === "ring"
                  ? `${areaM2(built.areaDoc, cal).toFixed(2)} m²`
                  : `${built.points.slice(1).reduce((sum, point, index) => sum + documentLengthM(built.points[index], point, cal), 0).toFixed(2)} m`
                : built.type === "ring"
                ? built.tool === "circle" ? `Ø ${(2 * (built.radiusDoc ?? 0) * mpu).toFixed(2)} m · ${(built.areaDoc * mpu * mpu).toFixed(2)} m²` : `${(built.areaDoc * mpu * mpu).toFixed(2)} m²`
                : `R ${(built.radiusDoc * mpu).toFixed(2)} m · ${(built.lengthDoc * mpu).toFixed(2)} m`;
            }
            if (text) {
              ctx.setLineDash([]);
              ctx.font = `bold ${Math.max(9, 10 / drawZoom)}px monospace`;
              ctx.fillStyle = navy ? "#7fdbff" : "#1c6ea4";
              ctx.fillText(text, tip[0] + 12 / drawZoom, tip[1] - 10 / drawZoom);
            }
            ctx.restore();
          } catch { /* a preview must never break drawing */ }
        }
      }

      // Angle lock guide: the held direction, so ortho/polar is visible, not implied.
      if (hoverSnap?.lock && s.tool !== "none" && s.pending.length > 0) {
        const origin = to(hoverSnap.lock.from.x, hoverSnap.lock.from.y);
        const head = to(hoverSnap.point.x, hoverSnap.point.y);
        const dx = head[0] - origin[0], dy = head[1] - origin[1];
        const span = Math.hypot(dx, dy) || 1;
        const reach = 4000 / drawZoom;
        ctx.save();
        ctx.strokeStyle = "rgba(0, 150, 120, 0.55)";
        ctx.lineWidth = 1 / drawZoom;
        ctx.setLineDash([2 / drawZoom, 5 / drawZoom]);
        ctx.beginPath();
        ctx.moveTo(origin[0] - (dx / span) * reach, origin[1] - (dy / span) * reach);
        ctx.lineTo(origin[0] + (dx / span) * reach, origin[1] + (dy / span) * reach);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = `bold ${Math.max(9, 10 / drawZoom)}px monospace`;
        ctx.fillStyle = "#006b57";
        const degrees = Math.abs(hoverSnap.lock.angleDeg) % 180 === 0 ? Math.abs(hoverSnap.lock.angleDeg) : hoverSnap.lock.angleDeg;
        ctx.fillText(`${hoverSnap.lock.mode === "ortho" ? "Ortho" : "Polar"} ${degrees}°`, head[0] + 12 / drawZoom, head[1] + 16 / drawZoom);
        ctx.restore();
      }

      // Snapping visual indicator: the shape says what was found.
      if (hoverSnap && hoverSnap.snapped && s.snappingEnabled && (s.tool !== "none" || calibrationCaptureActive)) {
        const sp = to(hoverSnap.point.x, hoverSnap.point.y);
        const kind = hoverSnap.kind ?? "markup";
        const sz = 7 / drawZoom;
        ctx.save();
        ctx.strokeStyle = "#ff007f";
        ctx.fillStyle = "rgba(255, 0, 127, 0.18)";
        ctx.lineWidth = 1.8 / drawZoom;
        ctx.beginPath();
        if (kind === "midpoint") {
          ctx.moveTo(sp[0], sp[1] - sz); ctx.lineTo(sp[0] + sz, sp[1] + sz * 0.8); ctx.lineTo(sp[0] - sz, sp[1] + sz * 0.8); ctx.closePath();
        } else if (kind === "intersection") {
          ctx.moveTo(sp[0] - sz, sp[1] - sz); ctx.lineTo(sp[0] + sz, sp[1] + sz);
          ctx.moveTo(sp[0] + sz, sp[1] - sz); ctx.lineTo(sp[0] - sz, sp[1] + sz);
        } else if (kind === "perpendicular") {
          ctx.moveTo(sp[0] - sz, sp[1] + sz); ctx.lineTo(sp[0] - sz, sp[1] - sz); ctx.lineTo(sp[0] + sz, sp[1] - sz);
          ctx.moveTo(sp[0] - sz, sp[1]); ctx.lineTo(sp[0], sp[1]); ctx.lineTo(sp[0], sp[1] - sz);
        } else if (kind === "nearest") {
          ctx.moveTo(sp[0] - sz, sp[1] - sz); ctx.lineTo(sp[0] + sz, sp[1] - sz); ctx.lineTo(sp[0] - sz, sp[1] + sz); ctx.lineTo(sp[0] + sz, sp[1] + sz); ctx.closePath();
        } else if (kind === "endpoint") {
          ctx.rect(sp[0] - sz, sp[1] - sz, sz * 2, sz * 2);
        } else {
          ctx.moveTo(sp[0], sp[1] - sz); ctx.lineTo(sp[0] + sz, sp[1]); ctx.lineTo(sp[0], sp[1] + sz); ctx.lineTo(sp[0] - sz, sp[1]); ctx.closePath();
        }
        if (kind !== "intersection" && kind !== "perpendicular") ctx.fill();
        ctx.stroke();
        const names: Record<string, string> = {
          endpoint: "Endpoint", midpoint: "Midpoint", intersection: "Intersection", perpendicular: "Perpendicular", nearest: "Nearest on line", markup: "Point", vertex: "Point",
        };
        ctx.font = `bold ${Math.max(9, 10 / drawZoom)}px monospace`;
        ctx.fillStyle = navy ? "#7fdbff" : "#050b14";
        ctx.fillText(
          `${names[kind] ?? "Snap"}  ${hoverSnap.point.x.toFixed(2)}, ${hoverSnap.point.y.toFixed(2)}${sourceMode === "overlay" ? " pt" : " m"}`,
          sp[0] + sz * 1.6,
          sp[1] - sz * 0.6,
        );
        ctx.restore();
      }

      if (calibrationPoints.length > 0) {
        const visiblePoints = calibrationPoints.slice(0, 2).map((point) => to(point.x, point.y));
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        if (visiblePoints.length === 2) {
          ctx.strokeStyle = "#ffb000";
          ctx.lineWidth = 3 / drawZoom;
          ctx.setLineDash([8 / drawZoom, 5 / drawZoom]);
          ctx.beginPath();
          ctx.moveTo(visiblePoints[0][0], visiblePoints[0][1]);
          ctx.lineTo(visiblePoints[1][0], visiblePoints[1][1]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        visiblePoints.forEach(([x, y], index) => {
          ctx.fillStyle = "#ffb000";
          ctx.strokeStyle = navy ? PAL.navy : "#ffffff";
          ctx.lineWidth = 2 / drawZoom;
          ctx.beginPath();
          ctx.arc(x, y, 7 / drawZoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = navy ? PAL.navy : "#3a2500";
          ctx.font = `bold ${10 / drawZoom}px monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(index + 1), x, y + 0.5 / drawZoom);
        });
        ctx.restore();
      }
    };

    const draw = () => drawScene(ctx);
    draw();
    setScopeDraw(() => (context: CanvasRenderingContext2D, frame: ScopeFrame) => drawScene(context, frame));
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);

    return () => {
      canvas.removeEventListener("wheel", onWheel);
      ro.disconnect();
    };
  }, [
    paintSource,
    scopeZoom,
    s.skin,
    s.markups,
    s.job.runs,
    vertexPreview,
    areaPreview,
    s.job.annotations,
    s.job.gates,
    s.pending,
    s.sheet,
    s.showSrc,
    s.showBld,
    s.showRoof,
    s.showMan,
    s.snappingEnabled,
    s.tool,
    s.scaleM,
    interactive,
    sourceMode,
    sourceBounds,
    legacyReadOnly,
    calibrationCaptureActive,
    calibrationPoints,
    selectedRunId,
    selectedAreaId,
    onMoveAreaVertex,
    editMode,
    selectedVertexIndex,
    hoverSnap,
    zoom,
    pan,
    s.floors,
  ]);

  const placementActive = interactive && !legacyReadOnly && (calibrationCaptureActive || s.tool !== "none") && !(sourceMode === "overlay" && !sourceBounds);
  const kbClient = (cursor: CanvasCursor) => {
    const canvas = ref.current!, r = canvas.getBoundingClientRect();
    return { clientX: r.left + cursor.x * r.width / canvas.clientWidth, clientY: r.top + cursor.y * r.height / canvas.clientHeight };
  };
  /** The same pointer event a mouse makes at the cross-hair, so snapping, the ortho lock and every placement rule are the click's own. */
  const replay = (type: "pointermove" | "pointerdown" | "pointerup", cursor: CanvasCursor) => {
    ref.current?.dispatchEvent(new window.PointerEvent(type, { ...kbClient(cursor), bubbles: true, cancelable: true, button: 0, buttons: type === "pointerdown" ? 1 : 0, pointerId: 1, pointerType: "mouse", isPrimary: true }));
  };
  useEffect(() => {
    // A shape finished (Enter on the same spot, or a shape tool's last click) leaves no points in progress: say so instead of the last placement.
    const finished = Boolean(kbCursor) && kbPendingBefore.current > 0 && s.pending.length === 0 && !calibrationCaptureActive;
    kbPendingBefore.current = s.pending.length;
    if (finished) kbPlaced.current = null;
    if (!kbCursor || !ref.current) return;
    const world = toWorld(kbClient(kbCursor));
    const point = hoverSnap?.point ?? world;
    const placed = kbPlaced.current;
    const purpose = placed?.purpose ?? (calibrationCaptureActive ? "calibration" : "measure");
    const points = purpose === "calibration" ? calibrationPoints : s.pending;
    const last = placed ? points[points.length - 2] ?? null : points[points.length - 1] ?? null;
    // After a placement, say where the point went (the snapped spot), not where the cross-hair is.
    const placedPoint = placed && points.length === placed.count ? points[points.length - 1] : null;
    // Say "placed" only when the point was really recorded (the second calibration point ends the capture and records the scale evidence).
    const confirmed = Boolean(placed) && (placedPoint !== null || (placed!.purpose === "calibration" && placed!.count === 2 && !calibrationCaptureActive));
    setKbAnnouncement((finished ? "No points in progress: the shape is finished. " : "") + describeCursor({ point: placedPoint ?? point, snapped: placedPoint ? false : Boolean(hoverSnap?.snapped), snapKind: hoverSnap?.kind ?? null,
      metresPerUnit: s.currentCalibration?.locked ? s.currentCalibration.metresPerUnit : null, lastPoint: last,
      axisScales: s.currentCalibration?.locked ? s.currentCalibration.axisScales ?? null : null,
      purpose, pointsSoFar: placed?.count ?? points.length, placed: confirmed }));
  }, [kbCursor, kbTick, hoverSnap, s.pending.length, calibrationPoints.length, calibrationCaptureActive, s.currentCalibration?.locked]);

  return (
    <div className="relative h-full w-full select-none">
      <canvas
        ref={ref}
        data-highlighted-entity={selectedAreaId ?? selectedRunId ?? undefined}
        data-canvas-shortcut-scope="true"
        aria-label={calibrationCaptureActive ? "Select calibration points on plan" : "Plan drawing canvas"}
        tabIndex={0}
        aria-describedby={keyboardHelpId}
        data-keyboard-cursor={kbCursor ? `${kbCursor.x},${kbCursor.y}` : undefined}
        onKeyDown={(e) => {
          const intent = keyboardIntent(e, { cursor: kbCursor, movedSincePlace: kbMoved.current, placementActive });
          if (intent.kind === "move") {
            e.preventDefault(); e.stopPropagation();
            const canvas = ref.current; if (!canvas) return;
            const next = moveCursor(kbCursor, intent.dx, intent.dy, { width: canvas.clientWidth, height: canvas.clientHeight });
            kbMoved.current = true; kbPlaced.current = null;
            setKbCursor(next); replay("pointermove", next);
          } else if (intent.kind === "place" && kbCursor) {
            e.preventDefault(); e.stopPropagation();
            kbPlaced.current = { purpose: calibrationCaptureActive ? "calibration" : "measure",
              count: (calibrationCaptureActive ? calibrationPoints.length : useStudio.getState().pending.length) + 1 };
            replay("pointerdown", kbCursor); replay("pointerup", kbCursor);
            kbMoved.current = false; setKbTick((tick) => tick + 1);
          } else if (intent.kind === "cancel") {
            // The cross-hair goes; Escape then reaches the studio as it always has and cancels the points in progress.
            setKbCursor(null); kbMoved.current = false; kbPlaced.current = null;
            setKbAnnouncement("Cross-hair removed. Points in progress are cancelled.");
          }
        }}
        className={`plan-keyboard-canvas block h-full w-full touch-none ${
          calibrationCaptureActive
            ? "cursor-crosshair"
            : !interactive || s.tool === "none"
            ? isDragging
              ? "cursor-grabbing"
              : "cursor-grab"
            : "cursor-crosshair"
        }`}
        onPointerDown={(e) => {
          const canvas = ref.current;
          if (!canvas) return;
          if (document.activeElement !== canvas) canvas.focus({ preventScroll: true });
          if(sourceMode === "overlay" && !sourceBounds)return;
          const rect = canvas.getBoundingClientRect();
          if (placingScope && e.button === 0) {
            setScopeAnchor(canvasPointer(e)); setPlacingScope(false); e.preventDefault(); return;
          }
          const canvasPoint = precisePointer(e);
          const viewport: PlanCanvasViewport = {
            width: canvas.clientWidth,
            height: canvas.clientHeight,
            zoom,
            pan,
            kind: SHEETS[s.sheet]?.kind ?? "elev",
            floors: s.floors,
            sourceBounds,
          };
          const selectedRun = currentRuns.find((run) => run.id === selectedRunId);
          if (interactive && !legacyReadOnly && !calibrationCaptureActive && s.tool === "none" && e.button === 0 && !e.shiftKey) {
            const reach = 12 / pointerMagnification(e);
            const markerHit = currentMarkers.find((marker) => hitTestRunVertices(canvasPoint, { id: marker.id, points: marker.points }, viewport, reach));
            if (e.ctrlKey || e.metaKey) {
              // Group selection: any run, trace, area or marker under the pointer joins or leaves it.
              const areaPaths = currentAreas.flatMap(area => [area.points, ...(area.measurement?.holes ?? [])].filter(ring => ring.length > 0).map(ring => ({ id: area.id, points: [...ring, ring[0]] })));
              const id = markerHit?.id
                ?? hitTestFenceRuns(canvasPoint, areaPaths, viewport, 10 / pointerMagnification(e))?.runId
                ?? hitTestFenceRuns(canvasPoint, currentRuns, viewport, 10 / pointerMagnification(e))?.runId;
              if (id) { useStudio.getState().toggleMultiSelect(id); e.preventDefault(); return; }
            } else if (markerHit && !(selectedRun && hitTestRunVertices(canvasPoint, selectedRun, viewport, reach))
              && !(currentAreas.some(area => area.id === selectedAreaId) && [currentAreas.find(area => area.id === selectedAreaId)!.points, ...(currentAreas.find(area => area.id === selectedAreaId)!.measurement?.holes ?? [])].some(ring => hitTestRunVertices(canvasPoint, { id: "area", points: ring }, viewport, reach)))) {
              // A handle of the shape being edited wins over a marker underneath it.
              useStudio.getState().selectMarker(markerHit.id);
              e.preventDefault();
              return;
            }
          }
          if (interactive && !legacyReadOnly && !calibrationCaptureActive && s.tool === "none" && e.button === 0 && !e.shiftKey) {
            const selectedArea = currentAreas.find(area => area.id === selectedAreaId);
            if (selectedArea?.measurement && onMoveAreaVertex && editMode === "move") {
              const rings = [selectedArea.points, ...selectedArea.measurement.holes];
              for (let ringIndex = 0; ringIndex < rings.length; ringIndex += 1) {
                const hit = hitTestRunVertices(canvasPoint, { id: selectedArea.id, points: rings[ringIndex] }, viewport, 12 / pointerMagnification(e));
                if (!hit) continue;
                const point = rings[ringIndex][hit.vertexIndex];
                updateAreaPreview({ documentId: selectedArea.documentId, sourceSha256: selectedArea.sourceSha256, sheet: selectedArea.sheet,
                  entityId: selectedArea.id, revision: selectedArea.measurement.revision, ringIndex, vertexIndex: hit.vertexIndex, originalPoint: { ...point }, point: { ...point } });
                drag.current = { kind: "area" }; e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); return;
              }
            }
            if (onSelectArea) {
              const paths = currentAreas.flatMap(area => [area.points, ...(area.measurement?.holes ?? [])].filter(ring => ring.length > 0).map(ring => ({ id: area.id, points: [...ring, ring[0]] })));
              const hit = hitTestFenceRuns(canvasPoint, paths, viewport, 10 / pointerMagnification(e));
              if (hit) { onSelectArea(hit.runId); e.preventDefault(); return; }
            }
          }
          const vertexHit = selectedRun && (onMoveVertex || onSelectVertex)
            ? hitTestRunVertices(canvasPoint, selectedRun, viewport, 12 / pointerMagnification(e))
            : null;
          const runHit = onSelectRun
            ? hitTestFenceRuns(canvasPoint, currentRuns, viewport, 10 / pointerMagnification(e))
            : null;
          const mode = resolveTracingCanvasPointerMode({
            calibrationCaptureActive: calibrationCaptureActive && !legacyReadOnly,
            interactive: interactive && !legacyReadOnly,
            button: e.button,
            shiftKey: e.shiftKey,
            toolActive: s.tool !== "none",
            placementToolActive: s.tool === "count",
            vertexHit: Boolean(vertexHit),
            runHit: Boolean(runHit),
            vertexEditingEnabled: Boolean(onMoveVertex),
            runSelectionEnabled: Boolean(onSelectRun),
            editMode,
          });
          lastPointerMode.current = mode;
          if(sourceMode === "overlay" && sourceBounds && mode !== "pan" && !pointOnSource(toWorld(e),sourceBounds))return;
          if (mode === "calibration") {
            if (hoverSnap) setHoverSnap(null);
            {
              const frame = sourceBounds ? sourceViewport(sourceBounds, rect.width, rect.height, zoom, pan) : null;
              const world = toWorld(e);
              onCalibrationPoint?.(sourceMode === "overlay" && frame ? resolveSourcePoint(world, frame.scale, pointerMagnification(e), false).point : world);
            }
            e.preventDefault();
          } else if (mode === "move-vertex" && vertexHit) {
            if (hoverSnap) setHoverSnap(null);
            onSelectRun?.(vertexHit.runId);
            onSelectVertex?.(vertexHit.runId, vertexHit.vertexIndex);
            drag.current = {
              kind: "vertex",
              runId: vertexHit.runId,
              vertexIndex: vertexHit.vertexIndex,
            };
            const original = s.job.runs.find(run => run.id === vertexHit.runId)!;
            updateVertexPreview({ documentId: s.job.activeDocumentId, sourceSha256: activeDocument?.sha256 ?? null, sheet: s.sheet, runId: original.id,
              runRevision: original.revision ?? 1, vertexIndex: vertexHit.vertexIndex,
              originalPoint: { ...original.points[vertexHit.vertexIndex] }, point: { ...original.points[vertexHit.vertexIndex] } });
            e.currentTarget.setPointerCapture(e.pointerId);
            e.preventDefault();
          } else if (mode === "select-vertex" && vertexHit) {
            if (hoverSnap) setHoverSnap(null);
            onSelectRun?.(vertexHit.runId);
            onSelectVertex?.(vertexHit.runId, vertexHit.vertexIndex);
            e.preventDefault();
          } else if (mode === "select-run" && runHit) {
            if (hoverSnap) setHoverSnap(null);
            onSelectRun?.(runHit.runId);
            e.preventDefault();
          } else if (mode === "pan") {
            drag.current = { kind: "pan", x: e.clientX, y: e.clientY };
            setIsDragging(true);
            e.currentTarget.setPointerCapture(e.pointerId);
            e.preventDefault();
          } else {
            const st = useStudio.getState();
            if (st.tool !== "none") {
              const world=toWorld(e);
              const frame=sourceBounds?sourceViewport(sourceBounds,rect.width,rect.height,zoom,pan):null;
              const targetPoint = sourceMode === "overlay" && frame
                ? resolveSourcePoint(world, frame.scale, pointerMagnification(e), true).point
                : hoverSnap && hoverSnap.snapped && s.snappingEnabled ? hoverSnap.point : world;
              // The second press of a double click must not start a new shape right after the first finished
              // one. Pointer events carry no click count, so a repeat is a press at the same spot, just after.
              const previous = lastPress.current;
              const repeat = previous !== null && e.timeStamp - previous.t < DOUBLE_PRESS_MS
                && Math.hypot(e.clientX - previous.x, e.clientY - previous.y) < DOUBLE_PRESS_PX;
              lastPress.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
              if (!(isShapeTool(st.tool) && repeat)) st.addPoint(targetPoint);
            }
          }
        }}
        onPointerMove={(e) => {
          // A real mouse move takes over from the keyboard cross-hair.
          if (e.nativeEvent.isTrusted && kbCursor) { setKbCursor(null); kbMoved.current = false; }
          if(sourceMode === "overlay" && !sourceBounds)return;
          if (placingScope) return;
          if (calibrationCaptureActive && !legacyReadOnly) {
            const canvas = ref.current;
            const frame = canvas && sourceBounds ? sourceViewport(sourceBounds, canvas.clientWidth, canvas.clientHeight, zoom, pan) : null;
            if (frame && sourceMode === "overlay" && lineIndex) setHoverSnap(resolveSourcePoint(toWorld(e), frame.scale, pointerMagnification(e), false));
            else if (hoverSnap) setHoverSnap(null);
          } else if (drag.current?.kind === "area") {
            const point = toWorld(e), preview = areaPreviewRef.current;
            if (preview && editMode === "move" && s.tool === "none" && !legacyReadOnly &&
              (sourceMode !== "overlay" || (sourceBounds && pointOnSource(point, sourceBounds)))) updateAreaPreview({ ...preview, point });
            e.preventDefault();
          } else if (drag.current?.kind === "vertex") {
            const point = toWorld(e), preview = vertexPreviewRef.current;
            if (preview && editMode === "move" && s.tool === "none" && !legacyReadOnly &&
              (sourceMode !== "overlay" || (sourceBounds && pointOnSource(point, sourceBounds))))
              updateVertexPreview({ ...preview, point });
            e.preventDefault();
          } else if (drag.current?.kind === "pan") {
            const dx = e.clientX - drag.current.x;
            const dy = e.clientY - drag.current.y;
            s.setPan2d({ x: s.pan2d.x + dx, y: s.pan2d.y + dy });
            drag.current.x = e.clientX;
            drag.current.y = e.clientY;
          } else if (interactive && !legacyReadOnly && s.tool !== "none") {
            const w = toWorld(e);
            const canvas = ref.current;
            if (canvas) {
              const pad = 48;
              const kind = SHEETS[s.sheet]?.kind ?? "elev";
              const totalH = kind === "elev" ? (s.floors * 2.8 + 2.0) : 7.2;
              const sx_factor = (canvas.clientWidth - pad * 2) / 18;
              const sy_factor = (canvas.clientHeight - pad * 2) / totalH;
              const sc = Math.min(sx_factor, sy_factor);
              const snapRadius = 24 / (sc * zoom * pointerMagnification(e));
              const frame=sourceBounds?sourceViewport(sourceBounds,canvas.clientWidth,canvas.clientHeight,zoom,pan):null;
              const target = sourceMode === "overlay" && frame
                ? resolveSourcePoint(w, frame.scale, pointerMagnification(e), true)
                : getSnapPoint(w, s.markups, s.pending, snapRadius, s.snappingEnabled, kind, s.floors);
              setHoverSnap(target);
            }
          } else {
            if (hoverSnap) setHoverSnap(null);
          }
        }}
        onPointerLeave={() => {
          if (hoverSnap) setHoverSnap(null);
        }}
        onPointerUp={(e) => {
          const areaDrag = areaPreviewRef.current;
          if (drag.current?.kind === "area" && areaDrag) {
            const state = useStudio.getState();
            const point = sourceAreaDragCommitPoint(areaDrag, { documentId: state.job.activeDocumentId,
              sourceSha256: state.job.documents.find(doc => doc.id === state.job.activeDocumentId)?.sha256 ?? null, sheet: state.sheet,
              annotation: state.job.annotations?.find(area => area.id === areaDrag.entityId),
              allowed: editMode === "move" && state.tool === "none" && !legacyReadOnly && !state.calibrationCapture });
            if (point) onMoveAreaVertex?.(areaDrag.entityId, areaDrag.ringIndex, areaDrag.vertexIndex, point, areaDrag.revision);
          }
          updateAreaPreview(null);
          const preview = vertexPreviewRef.current;
          if (drag.current?.kind === "vertex" && preview) {
            const state = useStudio.getState();
            const point = vertexDragCommitPoint(preview, { documentId: state.job.activeDocumentId, sourceSha256: state.job.documents.find(doc => doc.id === state.job.activeDocumentId)?.sha256 ?? null, sheet: state.sheet,
              run: state.job.runs.find(run => run.id === preview.runId),
              allowed: editMode === "move" && state.tool === "none" && !legacyReadOnly && !state.calibrationCapture });
            if (point) onMoveVertex?.(preview.runId, preview.vertexIndex, point);
          }
          updateVertexPreview(null);
          if (drag.current) {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            drag.current = null;
            setIsDragging(false);
          }
        }}
        onPointerCancel={(e) => {
          updateAreaPreview(null);
          updateVertexPreview(null);
          if (drag.current) {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            drag.current = null;
            setIsDragging(false);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
        }}
        onDoubleClick={() => {
          if (interactive && !legacyReadOnly && (sourceMode !== "overlay" || sourceBounds) && !calibrationCaptureActive && lastPointerMode.current === "trace") {
            useStudio.getState().commitPending();
          }
        }}
      />

      {kbCursor && <div className="canvas-keyboard-crosshair" aria-hidden="true" style={{ left: kbCursor.x, top: kbCursor.y }} />}
      <p id={keyboardHelpId} className="canvas-keyboard-hidden">{KEYBOARD_CANVAS_HELP}</p>
      <p className={kbCursor ? "canvas-keyboard-status" : "canvas-keyboard-hidden"} role="status" aria-live="polite" data-keyboard-announcement="">{kbAnnouncement}</p>
      {precisionFrame && <PlanScope frame={precisionFrame} zoom={scopeZoom} draw={scopeDraw} />}
      <div className="plan-scope-controls">
        <button type="button" aria-label="Drawing scope" title={GLOSSARY.scope} aria-pressed={scopeEnabled}
          disabled={sourceMode === "overlay" && !sourceBounds}
          onClick={() => { setScopeEnabled(!scopeEnabled); setPlacingScope(false); }}>Scope</button>
        {scopeEnabled && <>
          <button type="button" aria-pressed={placingScope} onClick={() => setPlacingScope(!placingScope)}>Place scope</button>
          <label>Zoom <input type="range" aria-label="Drawing scope magnification" min="2" max="8" step=".01" value={scopeZoom} onChange={(e) => setScopeZoom(Number(e.target.value))} /><output>{scopeZoom.toFixed(2)}x</output></label>
        </>}
      </div>
      {scopeEnabled && <p className="plan-scope-help" role="status">{placingScope ? "Click the plan to place the scope. This click will not draw." : "Place scope, then draw inside the lens. Wheel changes magnification."}</p>}

      {/* Centered Floating Premium PDF-style Toolbar Overlay */}
      <div className="canvas-toolbar absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-navy/95 text-paper border border-white/10 backdrop-blur-md rounded-full shadow-xl px-4 py-1.5 pointer-events-auto select-none z-10 font-mono text-xs">
        {/* Page navigation */}
        <button
          onClick={() => s.setSheet(Math.max(0, s.sheet - 1))}
          disabled={s.sheet === 0}
          type="button"
          className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent text-white transition-all cursor-pointer"
          title="Previous Page"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="flex items-center justify-center min-w-[76px] text-white/90 text-center font-semibold px-1 select-none">
          Page {s.sheet + 1} / {pageCount}
        </span>
        <button
          onClick={() => s.setSheet(Math.min(pageCount - 1, s.sheet + 1))}
          disabled={s.sheet >= pageCount - 1}
          type="button"
          className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent text-white transition-all cursor-pointer"
          title="Next Page"
        >
          <ChevronRight className="size-4" />
        </button>

        <span className="w-px h-4 bg-white/20 mx-1" />

        {/* Zoom controls */}
        <button
          onClick={handleZoomOut}
          type="button"
          className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10 active:bg-white/20 text-white transition-all cursor-pointer"
          title="Zoom Out"
        >
          <ZoomOut className="size-3.5" />
        </button>
        <span className="flex items-center justify-center min-w-[42px] text-white/90 text-center font-semibold px-1">
          {Math.round(zoom * 100)}%
        </span>
        <button
          onClick={handleZoomIn}
          type="button"
          className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10 active:bg-white/20 text-white transition-all cursor-pointer"
          title="Zoom In"
        >
          <ZoomIn className="size-3.5" />
        </button>
        <button
          onClick={handleReset}
          type="button"
          className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10 active:bg-white/20 text-white transition-all cursor-pointer"
          title="Reset View"
        >
          <Maximize className="size-3.5" />
        </button>

        <span className="w-px h-4 bg-white/20 mx-1" />

        {/* Vector Snapping toggle */}
        <button
          onClick={() => s.toggleSnapping(s.job.id)}
          aria-pressed={s.snappingEnabled}
          type="button"
          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            s.snappingEnabled ? "bg-amber-400 text-navy font-bold shadow-sm" : "text-white/70 hover:bg-white/10 hover:text-white"
          }`}
          title="Toggle Vector Snapping (S)"
        >
          <Magnet className="size-3" />
          <span>Snap {s.snappingEnabled ? "ON" : "OFF"}</span>
        </button>

        <span className="w-px h-4 bg-white/20 mx-1" />

        {/* Layer visibility toggles */}
        <button
          onClick={() => s.toggle("showSrc", s.job.id)}
          aria-pressed={s.showSrc}
          type="button"
          className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            s.showSrc ? "bg-cyan text-navy" : "text-white/70 hover:bg-white/10 hover:text-white"
          }`}
          title="Toggle PDF Vector Layer"
        >
          Vectors
        </button>
        <button
          onClick={() => s.toggle("showMan", s.job.id)}
          aria-pressed={s.showMan}
          type="button"
          className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            s.showMan ? "bg-manual text-navy" : "text-white/70 hover:bg-white/10 hover:text-white"
          }`}
          title="Toggle Manual Markup Layer"
        >
          Manual
        </button>
      </div>
    </div>
  );
}
