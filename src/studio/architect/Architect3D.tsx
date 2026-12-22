import { useEffect, useRef } from "react";
import { createSiteScene, type SiteScene } from "../siteScene.ts";
import { useSiteBackdrop } from "../SiteBackdrop";
import type { SavedStudy } from "./serviceStudy.ts";
import { serviceLegs } from "./serviceRouteGeometry.ts";
import * as T from "three";
import { SURFACE_APPEARANCES, surfaceMaterialKey } from './surfaceAppearance';
import { useState } from "react";
import { useStudio } from "../store";
import { createFirstPersonNavigation, walkHoldHandlers } from "../FirstPersonNavigation";
import { attachOrbitKeyboard } from "../orbitKeyboard";
import { composeDesignPng, designImageFooter, designImageName } from "./designImage";
import { BLANK_VIEW_MESSAGE, canvasIsBlank } from "../canvasBlank";
import type { NavigationMode } from "../navigationMovement";
import type { WalkStart } from "../WalkStartDialog";
import { ArchitectWalkStart } from "./ArchitectWalkStart";
import { bindWalkViewer } from "../walkFromHere";
import { createWalkCollisionWorld, type WalkCollisionWorld } from "../walkCollision";
import { ROOF_BLOCKS_START_MESSAGE, ROOF_KIND, roofBlocksWalkStart } from "./walkLevels";
import { createWalkDoors, type WalkDoorState } from "../WalkDoors";
import { WalkDoorPrompt } from "../WalkDoorPrompt";
import { createFirstPersonArm } from "../FirstPersonArm";
import { resolveServicePoint } from "./servicePoints";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { roofCoveringLiftMm, trussChordTopMm, trussPostTopMm } from "./roofClearance";
import { wallSolids, roofElevationAt, roofFaces, roofTrims, slabHasSlope, slabPolygonsWithVoids, slabTopElevationAt, stairOpeningsByLevel, stairSteps, stairFootprint, fireStairDoorConfig, isFireIsolatedStair, elevatorFootprint, elevatorServedLevels, elevatorVerticalExtent, shaftDoorOpening, shaftWallRings, type Polygon } from "./geometry";
import { effectiveOpeningType, effectivePanelCount, isOpeningGlazed } from "./openingLibrary.ts";
import { Earcut } from "three/src/extras/Earcut.js";
import { unit, add, mul, wallThickness, type ArchitectProject, type Point } from "./model";
import { LIFECYCLE_APPEARANCE, LIFECYCLE_STATUSES, lifecycleElementCounts } from "./lifecycleAppearance.ts";
import type { LifecycleStatus } from "./lifecycle.ts";
import { useMemo } from "react";
import { ModelVisibilityControls } from "../ModelVisibilityControls.tsx";
import { EMPTY_MODEL_VISIBILITY, alterationStageFacets, collectVisibilityFacets, readStoredModelVisibility, visibilityFacet, visibleObjectIds, writeStoredModelVisibility, type ModelVisibility, type VisibilityFacet, type VisibilityObject } from "../modelVisibility.ts";
import { createModelSection, modelSectionPlanes, readStoredModelSection, sectionCapSurfaces, threeSectionPlanes, writeStoredModelSection, type ModelBounds, type ModelSection } from "../modelSection.ts";
import { ModelSectionControls } from "../ModelSectionControls.tsx";
import { computeSunPosition, SITE_LATITUDE_PRESETS, type SunSkyInput } from "./sunSky.ts";
import { buildDesignedScene } from "./designedScene.ts";
import {
  DEFAULT_FRAME_FINISH,
  DEFAULT_GLASS_STYLE,
  FRAME_FINISHES,
  GLASS_STYLES,
  applyArchitecturalFrameFinish,
  applyArchitecturalGlassStyle,
  createCoastalSkyEnvironment,
  type FrameFinishId,
  type GlassStyleId,
} from "../architecturalGlass.ts";
import { effectiveFrameFinish, effectiveGlassStyle, loadAppearance, saveAppearance } from "../buildingAppearance.ts";
import { computeCreaseNormals } from "../meshNormals.ts";

/** #227: Inset a closed outer slab ring inward by `insetMm` for rendering only so slab edges never Z-fight stacked exterior walls. */
function insetOuterSlabRing(ring: Point[], insetMm: number): Point[] {
  if (ring.length < 3 || insetMm <= 0) return ring;
  const open = ring.length > 1 && Math.hypot(ring[0]![0] - ring[ring.length - 1]![0], ring[0]![1] - ring[ring.length - 1]![1]) < 0.001
    ? ring.slice(0, -1)
    : ring;
  if (open.length < 3) return ring;
  const area = signedPlanArea(open);
  if (Math.abs(area) < 1e5) return ring; // skip tiny polygons (< 0.1 m²)
  const sign = area > 0 ? 1 : -1;
  const n = open.length;
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const prev = open[(i - 1 + n) % n]!;
    const curr = open[i]!;
    const next = open[(i + 1) % n]!;
    const e1x = curr[0] - prev[0], e1y = curr[1] - prev[1];
    const e2x = next[0] - curr[0], e2y = next[1] - curr[1];
    const l1 = Math.hypot(e1x, e1y), l2 = Math.hypot(e2x, e2y);
    if (l1 < 1 || l2 < 1) return ring;
    // Inward unit normals for CCW (sign=1: (-dy, dx)) or CW (sign=-1: (dy, -dx))
    const n1x = (-e1y / l1) * sign, n1y = (e1x / l1) * sign;
    const n2x = (-e2y / l2) * sign, n2y = (e2x / l2) * sign;
    const bx = n1x + n2x, by = n1y + n2y;
    const bLen = Math.hypot(bx, by);
    if (bLen < 1e-4) {
      out.push([curr[0] + n1x * insetMm, curr[1] + n1y * insetMm]);
      continue;
    }
    const ux = bx / bLen, uy = by / bLen;
    const denom = Math.max(0.35, ux * n1x + uy * n1y);
    const miter = Math.min(insetMm * 2.5, insetMm / denom);
    out.push([curr[0] + ux * miter, curr[1] + uy * miter]);
  }
  // Guard against inversion on narrow slivers.
  const newArea = signedPlanArea(out);
  if (Math.sign(newArea) !== Math.sign(area) || Math.abs(newArea) < Math.abs(area) * 0.25) return ring;
  return out;
}

type Architect3DScope = { projectId: string; revision: number; generation: number };
type ProjectScoped<T> = { projectId: string; value: T };
type ProjectRevisionScoped<T> = { projectId: string; revision: number; value: T };

function architectVisibilityObjects(project: ArchitectProject): VisibilityObject[] {
  const facetsFor = (kind: string, label: string, status: string | null | undefined, layers: readonly string[] = []): VisibilityFacet[] => {
    const facets: VisibilityFacet[] = [];
    const kindFacet = visibilityFacet("kind", kind, label);
    if (kindFacet) facets.push(kindFacet);
    for (const layer of layers) {
      const layerFacet = visibilityFacet("layer", layer, layer);
      if (layerFacet) facets.push(layerFacet);
    }
    facets.push(...alterationStageFacets(status));
    return facets;
  };
  return [
    ...project.walls.map((wall) => ({ id: wall.id, facets: facetsFor("wall", "Walls", wall.lifecycle?.status, wall.layers.map((layer) => layer.name)) })),
    ...project.openings.filter((opening) => opening.kind !== "void").map((opening) => ({ id: opening.id, facets: facetsFor("opening", "Openings", opening.lifecycle?.status) })),
    ...(project.skylights ?? []).map((sk) => ({ id: sk.id, facets: facetsFor("opening", "Skylights", sk.lifecycle?.status) })),
    ...project.slabs.map((slab) => ({ id: slab.id, facets: facetsFor("slab", "Slabs", slab.lifecycle?.status) })),
    ...project.roofs.map((roof) => ({ id: roof.id, facets: facetsFor("roof", "Roofs", roof.lifecycle?.status) })),
    ...(project.stairs ?? []).map((st) => ({ id: st.id, facets: facetsFor("slab", "Stairs", st.lifecycle?.status) })),
    ...(project.elevators ?? []).map((el) => ({ id: el.id, facets: facetsFor("wall", "Elevators", el.lifecycle?.status) })),
    ...(project.columns ?? []).map((c) => ({ id: c.id, facets: facetsFor("wall", "Columns", c.lifecycle?.status) })),
    ...(project.beams ?? []).map((b) => ({ id: b.id, facets: facetsFor("wall", "Beams", b.lifecycle?.status) })),
    ...(project.balustrades ?? []).map((b) => ({ id: b.id, facets: facetsFor("opening", "Balustrades", b.lifecycle?.status) })),
    ...(project.servicePoints ?? []).map((sp) => ({ id: sp.id, facets: facetsFor("opening", "Services", sp.lifecycle?.status) })),
    ...(project.footings ?? []).map((ft) => ({ id: ft.id, facets: facetsFor("slab", "Footings", ft.lifecycle?.status) })),
    ...(project.trusses ?? []).map((tr) => ({ id: tr.id, facets: facetsFor("roof", "Trusses", tr.lifecycle?.status) })),
  ];
}

function architectModelBounds(project: ArchitectProject): ModelBounds {
  const planPoints = [
    ...project.walls.flatMap((wall) => [wall.a, wall.b]),
    ...project.slabs.flatMap((slab) => slab.points),
    ...project.roofs.flatMap((roof) => roof.points),
    ...(project.columns ?? []).map((col) => col.center),
    ...(project.elevators ?? []).flatMap((el) => elevatorFootprint(el)),
  ];
  const x = planPoints.map((point) => point[0] / 1000), z = planPoints.map((point) => point[1] / 1000);
  const levels: ArchitectProject["levels"] = project.levels.length ? project.levels : [{ id: "section-fallback", name: "Ground", elevation: 0, height: 2700 }];
  const levelElevById = new Map(levels.map((level) => [level.id, level.elevation]));
  const slabElevRange = (slab: ArchitectProject["slabs"][number]) => {
    const lvlElev = levelElevById.get(slab.levelId) ?? 0;
    if (slab.vertexElevationsMm?.length === slab.points.length) {
      return {
        min: (lvlElev + Math.min(...slab.vertexElevationsMm) - slab.thickness) / 1000,
        max: (lvlElev + Math.max(...slab.vertexElevationsMm)) / 1000,
      };
    }
    return {
      min: (lvlElev + slab.offset - slab.thickness) / 1000,
      max: (lvlElev + slab.offset) / 1000,
    };
  };
  const bottom = Math.min(...levels.map((level) => level.elevation / 1000), ...project.slabs.map((slab) => slabElevRange(slab).min));
  const top = Math.max(
    ...project.walls.map((wall) => ((levelElevById.get(wall.levelId) ?? 0) + wall.height) / 1000),
    ...project.slabs.map((slab) => slabElevRange(slab).max),
    ...(project.columns ?? []).map((col) => ((levelElevById.get(col.levelId) ?? 0) + col.heightMm) / 1000),
    ...project.roofs.map((roof) => ((levelElevById.get(roof.levelId) ?? 0) + roof.offset + roof.eaves + roof.fasciaHeight) / 1000),
    ...levels.map((level) => (level.elevation + level.height) / 1000),
    ...(project.elevators ?? []).map((el) => elevatorVerticalExtent(project, el).overrunTopMm / 1000),
  );
  const safeBounds = (values: number[]) => {
    const min = values.length ? Math.min(...values) : 0, max = values.length ? Math.max(...values) : 1;
    return max > min ? [min, max] as const : [min - 0.5, max + 0.5] as const;
  };
  const [minX, maxX] = safeBounds(x), [minY, maxY] = safeBounds([bottom, top]), [minZ, maxZ] = safeBounds(z);
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

/** Capture the exact project scene that owns a WebGL interaction or delayed result. */
export function createArchitect3DScope(
  project: Pick<ArchitectProject, "id" | "revision">,
  generation: number,
): Architect3DScope {
  return { projectId: project.id, revision: project.revision, generation };
}

/**
 * Lightweight geometry fingerprint so filtered views of the same revision (such as
 * progressive Live Assistant drafting via filterProjectForDrafting) never collide in
 * Architect3D's duplicate-update guard while secondary UI hydration still short-circuits.
 */
export function architect3DGeometrySignature(
  p: Pick<
    ArchitectProject,
    | "levels"
    | "walls"
    | "slabs"
    | "openings"
    | "roofs"
    | "stairs"
    | "elevators"
    | "columns"
    | "beams"
    | "balustrades"
    | "skylights"
    | "servicePoints"
    | "footings"
    | "trusses"
  >,
): string {
  return [
    p.levels.map((x) => `${x.id}:${x.elevation}:${x.height}`).join(","),
    p.walls.map((x) => x.id).join(","),
    p.slabs.map((x) => x.id).join(","),
    p.openings.map((x) => x.id).join(","),
    p.roofs.map((x) => x.id).join(","),
    (p.stairs ?? []).map((x) => x.id).join(","),
    (p.elevators ?? []).map((x) => x.id).join(","),
    (p.columns ?? []).map((x) => x.id).join(","),
    (p.beams ?? []).map((x) => x.id).join(","),
    (p.balustrades ?? []).map((x) => x.id).join(","),
    (p.skylights ?? []).map((x) => x.id).join(","),
    (p.servicePoints ?? []).map((x) => x.id).join(","),
    (p.footings ?? []).map((x) => x.id).join(","),
    (p.trusses ?? []).map((x) => x.id).join(","),
  ].join(";");
}

/** Never render a project-local 3D control state in a different project. */
export function architect3DScopedStateForProject<T extends { projectId: string }>(
  value: T | null,
  projectId: string,
): T | null {
  return value?.projectId === projectId ? value : null;
}

/** Reject outgoing-project callbacks before React has necessarily received the new props. */
export function architect3DScopeIsCurrent(
  scope: Architect3DScope,
  currentProject: Pick<ArchitectProject, "id" | "revision">,
  activeProjectId: string,
  generation: number,
  mounted: boolean,
): boolean {
  return (
    mounted &&
    scope.projectId === activeProjectId &&
    scope.projectId === currentProject.id &&
    scope.revision === currentProject.revision &&
    scope.generation === generation
  );
}

/**
 * A first-person navigation promise can finish after its source project has
 * changed. Keep its result and error outside the incoming project.
 */
export async function navigateArchitect3DInScope(
  scope: Architect3DScope,
  isCurrent: (scope: Architect3DScope) => boolean,
  navigate: () => Promise<void>,
  writeError: (error: unknown) => void,
): Promise<boolean> {
  try {
    await navigate();
    return isCurrent(scope);
  } catch (error) {
    if (!isCurrent(scope)) return false;
    writeError(error);
    return false;
  }
}

/** A Three hit is already in metres, including the slab offset or the precise height of a tread. */
export function architectWalkPoint(
  point: { x: number; y: number; z: number }, floor: string | undefined, normalY: number,
  ray: { x: number; z: number },
): WalkStart | null {
  if (!floor || normalY < 0.65 || ![point.x, point.y, point.z, normalY, ray.x, ray.z].every(Number.isFinite)) return null;
  return { x: point.x, elevation: point.y, z: point.z, level: floor,
    yaw: Math.hypot(ray.x, ray.z) > 1e-6 ? Math.atan2(-ray.x, -ray.z) : 0 };
}

function signedPlanArea(ring: Point[]): number {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!, b = ring[(i + 1) % ring.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

function planTriCross(flat: number[], a: number, b: number, c: number): number {
  return (flat[b * 2]! - flat[a * 2]!) * (flat[c * 2 + 1]! - flat[a * 2 + 1]!) - (flat[b * 2 + 1]! - flat[a * 2 + 1]!) * (flat[c * 2]! - flat[a * 2]!);
}

function extrude(
  poly: Polygon,
  bottom: number,
  top: number,
  topAt?: (pt: Point) => number,
  bottomAt?: (pt: Point) => number,
) {
  if (!topAt && !bottomAt) {
    const shape = new T.Shape(poly[0].map(([x, y]) => new T.Vector2(x / 1000, -y / 1000)));
    for (const h of poly.slice(1))
      shape.holes.push(new T.Path(h.map(([x, y]) => new T.Vector2(x / 1000, -y / 1000))));
    const g = new T.ExtrudeGeometry(shape, { depth: (top - bottom) / 1000, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, bottom / 1000, 0);
    return computeCreaseNormals(g, 32);
  }
  // CR-06 / #170: Exact sloped-top / sloped-slab prism geometry matching per-vertex elevations with outward normals.
  const flat: number[] = [];
  const holes: number[] = [];
  const rings: Point[][] = [];
  poly.forEach((rawRing, idx) => {
    const open =
      rawRing.length > 1 && Math.hypot(rawRing[0]![0] - rawRing[rawRing.length - 1]![0], rawRing[0]![1] - rawRing[rawRing.length - 1]![1]) < 0.001
        ? rawRing.slice(0, -1)
        : rawRing;
    if (open.length < 3) return;
    const wantCcw = idx === 0;
    const ring = (signedPlanArea(open) > 0) === wantCcw ? open : [...open].reverse();
    if (idx > 0) holes.push(flat.length / 2);
    rings.push(ring);
    for (const [x, y] of ring) flat.push(x, y);
  });
  const count = flat.length / 2;
  const positions: number[] = [];
  const indices: number[] = [];
  const bottomZs: number[] = [];
  for (let i = 0; i < count; i++) {
    const x = flat[i * 2]!, y = flat[i * 2 + 1]!;
    const zBot = bottomAt ? bottomAt([x, y]) : bottom;
    const zTop = Math.max(zBot + 1, topAt ? topAt([x, y]) : top);
    bottomZs.push(zBot);
    positions.push(x / 1000, zTop / 1000, y / 1000);
  }
  const bottomBase = count;
  for (let i = 0; i < count; i++) {
    positions.push(flat[i * 2]! / 1000, bottomZs[i]! / 1000, flat[i * 2 + 1]! / 1000);
  }
  const tris = Earcut.triangulate(flat, holes.length ? holes : undefined, 2);
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i]!, b = tris[i + 1]!, c = tris[i + 2]!;
    const up = planTriCross(flat, a, b, c) < 0;
    indices.push(a, up ? b : c, up ? c : b);
    indices.push(bottomBase + a, bottomBase + (up ? c : b), bottomBase + (up ? b : c));
  }
  let offset = 0;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = offset + i;
      const b = offset + ((i + 1) % ring.length);
      indices.push(bottomBase + a, b, bottomBase + b, bottomBase + a, a, b);
    }
    offset += ring.length;
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  return computeCreaseNormals(g, 32);
}
export function Architect3D({
  serviceStudy,
  project,
  levelId,
  selected,
  onSelect,
  roofVisible,
  fitToken,
  active,
  onActivate,
  zoomLinked = false,
  onToggleZoomLink,
  zoomCommand = null,
  onUserZoomStep,
  onSnapshotCaptured,
  dcrColors = null,
  dcrCounts = null,
}: {
  serviceStudy?: SavedStudy | null;
  project: ArchitectProject;
  levelId: string;
  selected: string | null;
  onSelect: (id: string) => void;
  roofVisible: boolean;
  fitToken: number;
  active?: boolean;
  onActivate?: () => void;
  zoomLinked?: boolean;
  onToggleZoomLink?: () => void;
  zoomCommand?: { token: number; factor: number } | null;
  onUserZoomStep?: (factor: number) => void;
  onSnapshotCaptured?: (dataUrl: string, label: string) => void;
  dcrColors?: ReadonlyMap<string, string> | null;
  dcrCounts?: { safe: number; warn: number; fail: number; total: number } | null;
}) {
  const siteView = useSiteBackdrop(project.id);
  const [hiddenToolsFor, setHiddenToolsFor] = useState<string | null>(null);
  const [sceneScope, setSceneScope] = useState<Architect3DScope | null>(null);
  const [modeState, setModeState] = useState<ProjectScoped<NavigationMode> | null>(null);
  const [captureState, setCaptureState] = useState<ProjectScoped<"locked" | "drag" | null> | null>(null);
  const [walkPickerState, setWalkPickerState] = useState<(Architect3DScope & { preferredLevel?: string; reason?: string }) | null>(null);
  const [navigationErrorState, setNavigationErrorState] = useState<ProjectScoped<string> | null>(null);
  const [walkFloorState, setWalkFloorState] = useState<ProjectScoped<string> | null>(null);
  const [doorState, setDoorState] = useState<ProjectScoped<WalkDoorState | null> | null>(null);
  const [lifecycleColorsState, setLifecycleColorsState] = useState<ProjectScoped<boolean> | null>(null);
  const [visibilityState, setVisibilityState] = useState<ProjectRevisionScoped<ModelVisibility> | null>(null);
  const sectionBounds = useMemo(() => architectModelBounds(project), [project]);
  const [sectionState, setSectionState] = useState<ProjectRevisionScoped<ModelSection> | null>(null);
  const [visibilitySaveWarning, setVisibilitySaveWarning] = useState<string | null>(null);
  const [sectionSaveWarning, setSectionSaveWarning] = useState<string | null>(null);
  // CR-16: Astronomical sun/sky settings (default 10:00 am on 21 June winter solstice at Hobart/Claremont -42.8°)
  const [sunConfig, setSunConfig] = useState<SunSkyInput>({
    dateIso: "2026-06-21",
    hourLocal: 10,
    latitudeDeg: -42.8,
    northAngleDeg: 0,
  });
  const [glassStyle, setGlassStyle] = useState<GlassStyleId>(() =>
    typeof window !== "undefined" ? effectiveGlassStyle(loadAppearance(window.localStorage, project.id)) : DEFAULT_GLASS_STYLE,
  );
  const [frameFinish, setFrameFinish] = useState<FrameFinishId>(() =>
    typeof window !== "undefined" ? effectiveFrameFinish(loadAppearance(window.localStorage, project.id)) : DEFAULT_FRAME_FINISH,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = loadAppearance(window.localStorage, project.id);
    setGlassStyle(effectiveGlassStyle(saved));
    setFrameFinish(effectiveFrameFinish(saved));
  }, [project.id]);
  const [render4kNotice, setRender4kNotice] = useState<string | null>(null);
  const sunState = useMemo(() => computeSunPosition(sunConfig), [sunConfig]);
  const visibilityScopeMatches = visibilityState?.projectId === project.id && visibilityState.revision === project.revision;
  const visibility = visibilityScopeMatches ? visibilityState.value : EMPTY_MODEL_VISIBILITY;
  const sectionScopeMatches = sectionState?.projectId === project.id && sectionState.revision === project.revision;
  const section = sectionScopeMatches ? sectionState.value : createModelSection(sectionBounds);
  const visibilityObjects = useMemo(() => architectVisibilityObjects(project), [project]);
  const visibilityFacets = useMemo(() => collectVisibilityFacets(visibilityObjects), [visibilityObjects]);
  const latest = useRef(project);
  const mounted = useRef(true);
  const scopeGeneration = useRef(0);
  const scopeIsCurrentRef = useRef<(scope: Architect3DScope) => boolean>(() => false);
  latest.current = project;
  scopeIsCurrentRef.current = (scope) =>
    architect3DScopeIsCurrent(
      scope,
      latest.current,
      useStudio.getState().job.id,
      scopeGeneration.current,
      mounted.current,
    );
  const host = useRef<HTMLDivElement>(null),
    api = useRef<{
      update: (scope: Architect3DScope, p: ArchitectProject, l: string, s: string | null, r: boolean, lifecycleColors: boolean, visibility: ModelVisibility, section: ModelSection, study?: SavedStudy | null, dcrMap?: ReadonlyMap<string, string> | null) => boolean;
      fit: (scope: Architect3DScope) => boolean;
      zoomBy: (factor: number) => boolean;
      setWheelZoomEnabled: (enabled: boolean) => void;
      navigate: (scope: Architect3DScope, mode: "fly" | "walk", start?: WalkStart) => Promise<void>;
      capture: (scope: Architect3DScope) => Promise<boolean>;
      holdWalk: (scope: Architect3DScope, direction: "KeyW" | "KeyS", down: boolean) => void;
      stop: (scope: Architect3DScope) => boolean;
      interactDoor: (scope: Architect3DScope) => boolean;
      png: (scope: Architect3DScope) => string | null;
      snapshotDataUrl: (scope: Architect3DScope) => { ok: true; dataUrl: string; label: string } | { ok: false; error: string };
      site: SiteScene;
      applySun: (input: SunSkyInput) => void;
      applyGlazing: (glass: GlassStyleId, frame: FrameFinishId) => void;
      render4k: (scope: Architect3DScope, input: SunSkyInput) => { ok: boolean; width: number; height: number; summary: string; error?: string };
    } | null>(null),
    pick = useRef({ projectId: project.id, onSelect }),
    viewportCallbacks = useRef({ active: active ?? true, zoomLinked, onUserZoomStep, onActivate });
  pick.current = { projectId: project.id, onSelect };
  viewportCallbacks.current = { active: active ?? true, zoomLinked, onUserZoomStep, onActivate };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      scopeGeneration.current += 1;
    };
  }, []);
  useEffect(() => {
    const el = host.current!;
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.localClippingEnabled = true;
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.domElement.setAttribute("aria-label", "Live architectural 3D model");
    renderer.domElement.setAttribute("role", "application");
    el.appendChild(renderer.domElement);
    const scene = new T.Scene();
    scene.background = new T.Color("#e4e6e9");
    const coastalSkyEnv = createCoastalSkyEnvironment(T, renderer);
    if (coastalSkyEnv) scene.environment = coastalSkyEnv.envMap;
    const camera = new T.PerspectiveCamera(38, 1, 0.05, 2000),
      controls = new OrbitControls(camera, renderer.domElement),
      group = new T.Group();
    scene.add(group);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.maxPolarAngle = Math.PI * 0.49;
    const hemi = new T.HemisphereLight("#ffffff", "#96968c", 2.2),
      sun = new T.DirectionalLight("#fff7e7", 3);
    sun.position.set(-12, 22, 15);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 100 });
    sun.shadow.normalBias = 0.025;
    scene.add(hemi, sun, sun.target);
    const groundMat = new T.MeshStandardMaterial({ color: "#e3e4df", roughness: 1 });
    const ground = new T.Mesh(new T.PlaneGeometry(2000, 2000), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.3;
    ground.receiveShadow = true;
    scene.add(ground);
    // #157: FFL 0.000 grade datum grid shown whenever any level or foundation extends below grade.
    const gradeGrid = new T.GridHelper(240, 48, "#5e7a56", "#a8baa0");
    gradeGrid.position.y = 0.004;
    gradeGrid.visible = false;
    scene.add(gradeGrid);
    let frame = 0,
      disposed = false,
      initial = true;
    let navigation: ReturnType<typeof createFirstPersonNavigation> | null = null;
    let syncKeyHint = () => {};
    let shownLevel = "all", shownRoof = true;
    let walkWorld: WalkCollisionWorld | null = null;
    let walkReturn: { scope: Architect3DScope; position: T.Vector3; target: T.Vector3; near: number } | null = null;
    let roofBlocksStart: ((start: WalkStart) => boolean) | null = null;
    let doors: ReturnType<typeof createWalkDoors> | null = null;
    let arm: ReturnType<typeof createFirstPersonArm> | null = null;
    let currentDoorState: WalkDoorState | null = null;
    let currentSceneScope: Architect3DScope | null = null;
    let visibleEntityIds = new Set<string>();
    const navigationBounds = new T.Box3();
    let floorElevation = 0;
    // #159: Shared material pool + per-level Three.js Group cache so edits on 1,000+ element / 40+ level
    // models only rebuild the single modified level instead of tearing down and re-extruding the entire building.
    const sharedMaterials = new Map<string, T.MeshStandardMaterial>();
    const defaultGlassMaterial = new T.MeshPhysicalMaterial({ side: T.DoubleSide });
    defaultGlassMaterial.userData.siteGlass = true;
    applyArchitecturalGlassStyle(T, defaultGlassMaterial, DEFAULT_GLASS_STYLE);
    const defaultFrameMaterial = new T.MeshStandardMaterial({ side: T.DoubleSide });
    applyArchitecturalFrameFinish(defaultFrameMaterial, DEFAULT_FRAME_FINISH);
    const overrideGlassMaterials = new Map<GlassStyleId, T.MeshPhysicalMaterial>();
    const overrideFrameMaterials = new Map<FrameFinishId, T.MeshStandardMaterial>();
    const getArchitecturalGlassMat = (override?: GlassStyleId | null) => {
      if (!override) return defaultGlassMaterial;
      let mat = overrideGlassMaterials.get(override);
      if (!mat) {
        mat = new T.MeshPhysicalMaterial({ side: T.DoubleSide });
        mat.userData.siteGlass = true;
        applyArchitecturalGlassStyle(T, mat, override);
        overrideGlassMaterials.set(override, mat);
      }
      return mat;
    };
    const getArchitecturalFrameMat = (override?: FrameFinishId | null) => {
      if (!override) return defaultFrameMaterial;
      let mat = overrideFrameMaterials.get(override);
      if (!mat) {
        mat = new T.MeshStandardMaterial({ side: T.DoubleSide });
        applyArchitecturalFrameFinish(mat, override);
        overrideFrameMaterials.set(override, mat);
      }
      return mat;
    };
    const sharedCreaseMaterial = new T.LineBasicMaterial({ color: "#b4bdbb", transparent: true, opacity: 0.55 });
    const getSharedMaterial = (color: string, opacity: number, roughness: number, metalness: number, polygonOffset = false) => {
      const key = `${color}|${opacity}|${roughness}|${metalness}|${polygonOffset ? 1 : 0}`;
      let mat = sharedMaterials.get(key);
      if (!mat) {
        mat = new T.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          opacity,
          transparent: opacity < 1,
          depthWrite: opacity === 1,
          side: T.DoubleSide,
          polygonOffset,
          polygonOffsetFactor: polygonOffset ? 2 : 0,
          polygonOffsetUnits: polygonOffset ? 2 : 0,
        });
        mat.userData.siteGlass = opacity === 0.42;
        sharedMaterials.set(key, mat);
      }
      return mat;
    };
    type CachedLevel3D = {
      sig: string;
      group: T.Group;
      solids: T.Mesh[];
      supports: T.Mesh[];
      doorLeaves: Parameters<typeof createWalkDoors>[0]["doors"][number][];
      box: T.Box3;
      meshCount: number;
      renderedIds: string[];
    };
    const levelGroups = new Map<string, CachedLevel3D>();
    const sectionCapGroup = new T.Group();
    const servicesGroup = new T.Group();
    scene.add(servicesGroup);
    function clearServices() {
      disposeObjectGeometries(servicesGroup, true);
      servicesGroup.clear();
    }
    let lastUpdateSig = "";
    let lastSceneBounds = new T.Box3();
    const disposeObjectGeometries = (root: T.Object3D, disposeMaterials = false) => {
      root.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          o.geometry.dispose();
          if (disposeMaterials && o.material !== sharedCreaseMaterial) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              if (!Array.from(sharedMaterials.values()).includes(m as T.MeshStandardMaterial)) {
                m.dispose();
              }
            }
          }
        }
      });
    };
    const sceneIsCurrent = (scope: Architect3DScope) =>
      currentSceneScope?.projectId === scope.projectId &&
      currentSceneScope.revision === scope.revision &&
      currentSceneScope.generation === scope.generation &&
      scopeIsCurrentRef.current(scope);
    const render = () => {
        frame = 0;
        if (disposed) return;
        if (!currentSceneScope || !scopeIsCurrentRef.current(currentSceneScope)) return;
        const moving = navigation && navigation.mode !== "orbit" ? navigation.tick() : controls.update();
        const doorMoving = doors?.tick(navigation?.mode === "walk" && renderer.domElement.dataset.navigationTransition === "idle");
        arm?.tick(navigation?.mode === "walk" ? currentDoorState : null);
        // #227: Scale perspective camera near/far with orbit distance for maximum 24-bit depth precision on tall towers.
        if (!navigation || navigation.mode === "orbit") {
          const orbitDist = camera.position.distanceTo(controls.target);
          const nextNear = Math.max(0.08, Math.min(2.5, orbitDist * 0.003));
          const nextFar = Math.max(1200, orbitDist * 8);
          if (Math.abs(camera.near - nextNear) > 0.02 || Math.abs(camera.far - nextFar) > 50) {
            camera.near = nextNear;
            camera.far = nextFar;
            camera.updateProjectionMatrix();
          }
        }
        site.draw(() => renderer.render(scene, camera));
        renderer.domElement.dataset.cameraPosition = camera.position.toArray().join(",");
        renderer.domElement.dataset.frameCount = String(
          Number(renderer.domElement.dataset.frameCount ?? 0) + 1,
        );
        if (moving || doorMoving) invalidate();
      },
      invalidate = () => {
        if (
          currentSceneScope &&
          scopeIsCurrentRef.current(currentSceneScope) &&
          !frame &&
          !disposed
        )
          frame = requestAnimationFrame(render);
      };
    const site = createSiteScene({
      scene, renderer, ground, sun, hemi, materials: sharedMaterials, invalidate,
      bounds: () => {
        const c = lastSceneBounds.getCenter(new T.Vector3()), s = lastSceneBounds.getSize(new T.Vector3());
        return { x: c.x, y: c.z, width: s.x, depth: s.z, grade: ground.position.y };
      },
    });
    controls.addEventListener("change", invalidate);
    arm = createFirstPersonArm({ scene, camera, canvas: renderer.domElement, invalidate });
    navigation = createFirstPersonNavigation({
      canvas: renderer.domElement, camera, bounds: navigationBounds,
      floor: () => floorElevation, invalidate,
      onCaptureChange(next) {
        const scope = currentSceneScope;
        if (!scope || !sceneIsCurrent(scope)) return;
        setCaptureState({ projectId: scope.projectId, value: next });
      },
      walkWorld: () => walkWorld,
      onInteract: () => {
        const scope = currentSceneScope;
        if (!scope || !sceneIsCurrent(scope)) return;
        doors?.interact();
      },
      interactionBusy: () => {
        const scope = currentSceneScope;
        return Boolean(scope && sceneIsCurrent(scope) && doors?.busy);
      },
      onChange(next) {
        const scope = currentSceneScope;
        if (!scope || !sceneIsCurrent(scope)) return;
        controls.enabled = next === "orbit";
        syncKeyHint();
        if (next === "orbit") {
          if (walkReturn && sceneIsCurrent(walkReturn.scope)) {
            camera.position.copy(walkReturn.position);
            controls.target.copy(walkReturn.target);
            camera.near = walkReturn.near;
            camera.updateProjectionMatrix();
          } else controls.target.copy(camera.position).addScaledVector(camera.getWorldDirection(new T.Vector3()), 3);
          walkReturn = null;
          controls.update();
        } else if (next === "walk") {
          camera.near = 0.05;
          camera.updateProjectionMatrix();
        }
        setModeState({ projectId: scope.projectId, value: next });
      },
    });
    const fit = (scope: Architect3DScope) => {
      if (!sceneIsCurrent(scope)) return false;
      navigation?.stop();
      const b = lastSceneBounds.isEmpty() ? new T.Box3().setFromObject(group) : lastSceneBounds.clone();
      if (b.isEmpty()) {
        b.min.set(0, 0, 0);
        b.max.set(9, 2.7, 6);
      }
      const c = b.getCenter(new T.Vector3()),
        s = b.getSize(new T.Vector3()),
        dist =
          (Math.max(s.x / camera.aspect, s.z, s.y, 3) /
            Math.tan(T.MathUtils.degToRad(camera.fov / 2))) *
          0.9;
      camera.far = Math.max(2000, dist * 8);
      camera.updateProjectionMatrix();
      camera.position.copy(c).add(new T.Vector3(0.85, 0.85, 1.15).normalize().multiplyScalar(dist));
      // A far limit, so a long wheel zoom out cannot lose the model: six times the fitted distance. A near limit too: the radius of the sphere round the model, so orbiting about its centre
      // never takes the camera inside the building (pan moves the centre; Fit puts it back).
      controls.minDistance = Math.max(0.4, b.getBoundingSphere(new T.Sphere()).radius);
      controls.maxDistance = dist * 6;
      controls.target.copy(c);
      camera.lookAt(c);
      controls.update();
      invalidate();
      return true;
    };
    const zoomBy = (factor: number) => {
      if (disposed || !Number.isFinite(factor) || factor <= 0) return false;
      const offset = camera.position.clone().sub(controls.target);
      const curDist = offset.length();
      if (curDist < 1e-6) return false;
      const minD = Math.max(0.4, controls.minDistance || 0.4);
      const maxD = Math.max(minD + 1, controls.maxDistance || 2000);
      const nextDist = Math.min(maxD, Math.max(minD, curDist * factor));
      offset.setLength(nextDist);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      invalidate();
      return true;
    };
    // Wheel discipline: zoom 3D only when this viewport is active (clicking inside activates it); otherwise allow normal page scrolling.
    controls.enableZoom = false;
    const onCanvasWheel = (e: WheelEvent) => {
      if (navigation && navigation.mode !== "orbit") return;
      if (!viewportCallbacks.current.active) return;
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      zoomBy(factor);
      if (viewportCallbacks.current.zoomLinked) {
        viewportCallbacks.current.onUserZoomStep?.(factor);
      }
    };
    renderer.domElement.addEventListener("wheel", onCanvasWheel, { passive: false });
    const clear = () => {
      clearServices();
      for (const cached of levelGroups.values()) {
        disposeObjectGeometries(cached.group, false);
        cached.group.clear();
      }
      levelGroups.clear();
      disposeObjectGeometries(sectionCapGroup, true);
      sectionCapGroup.clear();
      group.clear();
      lastUpdateSig = "";
      lastSceneBounds = new T.Box3();
    };
    function update(
      scope: Architect3DScope,
      p: ArchitectProject,
      l: string,
      s: string | null,
      roofs: boolean,
      showLifecycleColors: boolean,
      visibility: ModelVisibility,
      section: ModelSection,
      study?: SavedStudy | null,
      dcrMap?: ReadonlyMap<string, string> | null,
    ) {
      if (!scopeIsCurrentRef.current(scope)) return false;
      const priorSceneScope = currentSceneScope;
      currentSceneScope = scope;
      const sectionData = modelSectionPlanes(section);
      const clipping = threeSectionPlanes(section);
      const visKey = JSON.stringify(visibility);
      const secKey = sectionData.length ? JSON.stringify(section) : "none";
      const dcrKey = dcrMap && dcrMap.size > 0 ? Array.from(dcrMap.entries()).map(([k, v]) => `${k}:${v}`).join(",") : "";
      const geomSig = architect3DGeometrySignature(p);
      const fullSig = `${p.id}|${p.revision}|${geomSig}|${l}|${s ?? ""}|${roofs ? 1 : 0}|${showLifecycleColors ? 1 : 0}|${visKey}|${secKey}|${study ? JSON.stringify(study.routes) : ""}|${dcrKey}`;
      // Skip duplicate rebuilds fired on the same project revision by secondary state hydration effects.
      if (fullSig === lastUpdateSig && priorSceneScope?.projectId === scope.projectId) {
        invalidate();
        return sceneIsCurrent(scope);
      }
      navigation?.stop();
      doors?.dispose(); doors = null; walkWorld = null; roofBlocksStart = null; currentDoorState = null;

      visibleEntityIds = visibleObjectIds(architectVisibilityObjects(p), visibility);
      const wallsById = new Map(p.walls.map((wall) => [wall.id, wall]));
      const allSolids = wallSolids(p);
      const solidsByLevel = new Map<string, typeof allSolids>();
      for (const solid of allSolids) {
        if (solid.kind === "void") continue;
        const arr = solidsByLevel.get(solid.levelId);
        if (arr) arr.push(solid);
        else solidsByLevel.set(solid.levelId, [solid]);
      }
      const targetLevels = l === "all" ? p.levels : p.levels.filter((lv) => lv.id === l);
      const targetLevelIds = new Set(targetLevels.map((lv) => lv.id));

      // Dispose and detach any cached level groups no longer shown (or after switching projects).
      if (priorSceneScope?.projectId !== scope.projectId) {
        for (const cached of levelGroups.values()) {
          disposeObjectGeometries(cached.group, false);
          cached.group.clear();
        }
        levelGroups.clear();
        group.clear();
      } else {
        for (const [cachedId, cached] of levelGroups) {
          if (!targetLevelIds.has(cachedId)) {
            group.remove(cached.group);
            disposeObjectGeometries(cached.group, false);
            cached.group.clear();
            levelGroups.delete(cachedId);
          }
        }
      }

      // Group elements by level in one O(N) pass so each level builds an independent cacheable Three.js Group.
      const wallsByLv = new Map<string, ArchitectProject["walls"]>();
      for (const w of p.walls) { const arr = wallsByLv.get(w.levelId); if (arr) arr.push(w); else wallsByLv.set(w.levelId, [w]); }
      const slabsByLv = new Map<string, ArchitectProject["slabs"]>();
      for (const sl of p.slabs) { const arr = slabsByLv.get(sl.levelId); if (arr) arr.push(sl); else slabsByLv.set(sl.levelId, [sl]); }
      const openingsByLv = new Map<string, ArchitectProject["openings"]>();
      for (const o of p.openings) {
        if (o.kind === "void") continue;
        const w = wallsById.get(o.wallId);
        if (!w) continue;
        const arr = openingsByLv.get(w.levelId);
        if (arr) arr.push(o);
        else openingsByLv.set(w.levelId, [o]);
      }
      const skylightsByLv = new Map<string, NonNullable<ArchitectProject["skylights"]>>();
      for (const sk of p.skylights ?? []) { const arr = skylightsByLv.get(sk.levelId); if (arr) arr.push(sk); else skylightsByLv.set(sk.levelId, [sk]); }
      const stairsByLv = new Map<string, NonNullable<ArchitectProject["stairs"]>>();
      const stairOpenings = stairOpeningsByLevel(p);
      for (const st of p.stairs ?? []) { const arr = stairsByLv.get(st.levelId); if (arr) arr.push(st); else stairsByLv.set(st.levelId, [st]); }
      const elevatorsByLv = new Map<string, Array<{ el: NonNullable<ArchitectProject["elevators"]>[number]; idx: number; count: number }>>();
      for (const el of p.elevators ?? []) {
        const served = elevatorServedLevels(p, el);
        for (let i = 0; i < served.length; i++) {
          const lvId = served[i]!.id;
          const arr = elevatorsByLv.get(lvId);
          const item = { el, idx: i, count: served.length };
          if (arr) arr.push(item);
          else elevatorsByLv.set(lvId, [item]);
        }
      }
      const colsByLv = new Map<string, NonNullable<ArchitectProject["columns"]>>();
      for (const col of p.columns ?? []) { const arr = colsByLv.get(col.levelId); if (arr) arr.push(col); else colsByLv.set(col.levelId, [col]); }
      const beamsByLv = new Map<string, NonNullable<ArchitectProject["beams"]>>();
      for (const bm of p.beams ?? []) { const arr = beamsByLv.get(bm.levelId); if (arr) arr.push(bm); else beamsByLv.set(bm.levelId, [bm]); }
      const balsByLv = new Map<string, NonNullable<ArchitectProject["balustrades"]>>();
      for (const bal of p.balustrades ?? []) { const arr = balsByLv.get(bal.levelId); if (arr) arr.push(bal); else balsByLv.set(bal.levelId, [bal]); }
      const spsByLv = new Map<string, NonNullable<ArchitectProject["servicePoints"]>>();
      for (const sp of p.servicePoints ?? []) { const arr = spsByLv.get(sp.levelId); if (arr) arr.push(sp); else spsByLv.set(sp.levelId, [sp]); }
      const footingsByLv = new Map<string, NonNullable<ArchitectProject["footings"]>>();
      for (const ft of p.footings ?? []) { const arr = footingsByLv.get(ft.levelId); if (arr) arr.push(ft); else footingsByLv.set(ft.levelId, [ft]); }
      const trussesByLv = new Map<string, NonNullable<ArchitectProject["trusses"]>>();
      for (const tr of p.trusses ?? []) { const arr = trussesByLv.get(tr.levelId); if (arr) arr.push(tr); else trussesByLv.set(tr.levelId, [tr]); }
      const roofsByLv = new Map<string, ArchitectProject["roofs"]>();
      for (const rf of p.roofs) { const arr = roofsByLv.get(rf.levelId); if (arr) arr.push(rf); else roofsByLv.set(rf.levelId, [rf]); }

      const allRenderSolids: T.Mesh[] = [];
      const allRenderSupports: T.Mesh[] = [];
      const allDoorLeaves: Parameters<typeof createWalkDoors>[0]["doors"][number][] = [];
      const totalBox = new T.Box3();
      let totalMeshCount = 0;
      const renderedIds = new Set<string>();

      for (const lv of targetLevels) {
        const lvWalls = wallsByLv.get(lv.id) ?? [];
        const lvSlabs = slabsByLv.get(lv.id) ?? [];
        const lvOpenings = openingsByLv.get(lv.id) ?? [];
        const lvSkylights = roofs ? (skylightsByLv.get(lv.id) ?? []) : [];
        const lvStairs = stairsByLv.get(lv.id) ?? [];
        const lvElevators = elevatorsByLv.get(lv.id) ?? [];
        const lvCols = colsByLv.get(lv.id) ?? [];
        const lvBeams = beamsByLv.get(lv.id) ?? [];
        const lvBals = balsByLv.get(lv.id) ?? [];
        const lvSps = spsByLv.get(lv.id) ?? [];
        const lvFootings = footingsByLv.get(lv.id) ?? [];
        const lvTrusses = roofs ? (trussesByLv.get(lv.id) ?? []) : [];
        const lvRoofs = roofs ? (roofsByLv.get(lv.id) ?? []) : [];
        const lvEntityIds: string[] = [
          ...lvWalls.map((x) => x.id),
          ...lvSlabs.map((x) => x.id),
          ...lvOpenings.map((x) => x.id),
          ...lvSkylights.map((x) => x.id),
          ...lvStairs.map((x) => x.id),
          ...lvElevators.map((x) => x.el.id),
          ...lvCols.map((x) => x.id),
          ...lvBeams.map((x) => x.id),
          ...lvBals.map((x) => x.id),
          ...lvSps.map((x) => x.id),
          ...lvFootings.map((x) => x.id),
          ...lvTrusses.map((x) => x.id),
          ...lvRoofs.map((x) => x.id),
        ];
        const lvSelected = s && lvEntityIds.includes(s) ? s : "";
        const lvVisMask = lvEntityIds.map((id) => (visibleEntityIds.has(id) ? "1" : "0")).join("");
        const lvSig = [
          lv.id,
          lv.elevation,
          lv.height,
          roofs ? 1 : 0,
          showLifecycleColors ? 1 : 0,
          dcrKey ? "dcr:" + dcrKey.length + ":" + dcrKey.slice(0, 64) : "",
          lvSelected,
          lvVisMask,
          JSON.stringify(lvWalls),
          JSON.stringify(lvSlabs),
          JSON.stringify(lvOpenings),
          JSON.stringify(lvSkylights),
          JSON.stringify(lvStairs),
          JSON.stringify(lvElevators.map((x) => [x.el, x.idx, x.count])),
          JSON.stringify(lvCols),
          JSON.stringify(lvBeams),
          JSON.stringify(lvBals),
          JSON.stringify(lvSps),
          JSON.stringify(lvFootings),
          JSON.stringify(lvTrusses),
          JSON.stringify(lvRoofs),
          JSON.stringify(stairOpenings.get(lv.id) ?? []),
        ].join("#");

        let cached = levelGroups.get(lv.id);
        if (!cached || cached.sig !== lvSig) {
          if (cached) {
            group.remove(cached.group);
            disposeObjectGeometries(cached.group, false);
            cached.group.clear();
          }
          const lvGroup = new T.Group();
          lvGroup.name = `level-${lv.id}`;
          const solids: T.Mesh[] = [];
          const supports: T.Mesh[] = [];
          const doorLeaves: Parameters<typeof createWalkDoors>[0]["doors"][number][] = [];
          const lvRendered = new Set<string>();
          let lvMeshCount = 0;

          const mesh = (g: T.BufferGeometry, id: string, color: string, opacity = 1, roughness = 0.7, metalness = opacity < 1 ? 0.1 : 0, lifecycleStatus?: LifecycleStatus | null, polygonOffset = false) => {
            const dcrHex = dcrMap && dcrMap.size > 0 ? dcrMap.get(id) : undefined;
            const dcrModeActive = Boolean(dcrMap && dcrMap.size > 0);
            const visibleColor = id === s
              ? "#bd7053"
              : dcrHex
                ? dcrHex
                : showLifecycleColors && lifecycleStatus !== null
                  ? LIFECYCLE_APPEARANCE[lifecycleStatus ?? "unassigned"].color
                  : color;
            // X-Ray skeleton effect: when DCR heat-map is ON, ghost non-structural envelope/slabs so
            // glowing green/amber/crimson columns, transfer beams & bored piers shine right through!
            const effectiveOpacity = dcrHex ? 1 : dcrModeActive ? Math.min(opacity, 0.2) : opacity;
            const effectiveRoughness = dcrHex ? 0.42 : roughness;
            const material = getSharedMaterial(visibleColor, effectiveOpacity, effectiveRoughness, metalness, polygonOffset);
            const m = new T.Mesh(g, material);
            m.userData.entityId = id;
            m.userData.levelId = lv.id;
            m.visible = visibleEntityIds.has(id);
            m.castShadow = effectiveOpacity === 1;
            m.receiveShadow = true;
            lvGroup.add(m);
            lvMeshCount += 1;
            if (m.visible) lvRendered.add(id);
            solids.push(m);
            return m;
          };
          const beamWithMaterial = (
            a: Point,
            b: Point,
            bottom: number,
            height: number,
            thickness: number,
            id: string,
            material: T.Material,
            castShadow = true,
          ) => {
            const g = new T.BoxGeometry(
              Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000,
              height / 1000,
              thickness / 1000,
            );
            g.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0]));
            g.translate((a[0] + b[0]) / 2000, (bottom + height / 2) / 1000, (a[1] + b[1]) / 2000);
            const m = new T.Mesh(g, material);
            m.userData.entityId = id;
            m.userData.levelId = lv.id;
            m.visible = visibleEntityIds.has(id);
            m.castShadow = castShadow;
            m.receiveShadow = true;
            lvGroup.add(m);
            lvMeshCount += 1;
            if (m.visible) lvRendered.add(id);
            solids.push(m);
            return m;
          };
          const beam = (
            a: Point,
            b: Point,
            bottom: number,
            height: number,
            thickness: number,
            id: string,
            color: string,
            opacity = 1,
            lifecycleStatus?: LifecycleStatus | null,
          ) => {
            const g = new T.BoxGeometry(
              Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000,
              height / 1000,
              thickness / 1000,
            );
            g.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0]));
            g.translate((a[0] + b[0]) / 2000, (bottom + height / 2) / 1000, (a[1] + b[1]) / 2000);
            return mesh(g, id, color, opacity, 0.7, opacity < 1 ? 0.1 : 0, lifecycleStatus);
          };

          const curtainWallFrameDrawn = new Set<string>();
          for (const solid of solidsByLevel.get(lv.id) ?? []) {
            const wall = wallsById.get(solid.wallId);
            const wallHasGlass = Boolean(wall?.layers.some((l) => l.hatch === "glass" || /curtain\s*wall|glazing/i.test(l.name)));
            const isGlassLayer = solid.hatch === "glass" || /curtain\s*wall|glazing/i.test(solid.name);
            // #228: On curtain walls, render the aluminium mullion frame assembly as open architectural mullions & transoms rather than an opaque backing block.
            if (wallHasGlass && !isGlassLayer && /mullion|frame/i.test(solid.name)) {
              if (wall && !curtainWallFrameDrawn.has(wall.id)) {
                curtainWallFrameDrawn.add(wall.id);
                const wLen = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
                const wDir = unit(wall.a, wall.b);
                const mullThick = Math.min(110, Math.max(45, wallThickness(wall) * 0.72));
                const mullWidth = 50;
                const bays = Math.max(1, Math.round(wLen / 1500));
                const bot = lv.elevation;
                const h = wall.height;
                // Bottom & top rails + architectural slab-edge spandrel band + mid transom
                beam(wall.a, wall.b, bot, 55, mullThick, wall.id, "#2e3840", 1, wall.lifecycle?.status);
                beam(wall.a, wall.b, bot + Math.max(0, h - 55), 55, mullThick, wall.id, "#2e3840", 1, wall.lifecycle?.status);
                if (h >= 2400) {
                  beam(wall.a, wall.b, bot + Math.max(0, h - 300), 260, mullThick + 12, wall.id, "#27333d", 1, wall.lifecycle?.status);
                }
                if (h > 1800) {
                  beam(wall.a, wall.b, bot + Math.round(h * 0.5), 40, mullThick, wall.id, "#2e3840", 1, wall.lifecycle?.status);
                }
                // Vertical mullions at 1.5 m bays
                for (let bi = 0; bi <= bays; bi++) {
                  const pos = Math.min(wLen, Math.max(0, (wLen * bi) / bays));
                  const p0 = add(wall.a, mul(wDir, Math.max(0, pos - mullWidth / 2)));
                  const p1 = add(wall.a, mul(wDir, Math.min(wLen, pos + mullWidth / 2)));
                  if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) >= 5) {
                    beam(p0, p1, bot, h, mullThick, wall.id, "#2e3840", 1, wall.lifecycle?.status);
                  }
                }
              }
              continue;
            }
            for (const poly of solid.polygons) {
              const layerColor = isGlassLayer
                ? "#74b9d8"
                : solid.hatch === "brick"
                  ? "#a87058"
                  : solid.hatch === "timber"
                    ? "#c9b38f"
                    : solid.hatch === "concrete"
                      ? "#b6b8b3"
                      : solid.hatch === "insulation"
                        ? "#d8d1a8"
                        : "#e6e2d8";
              const opacity = isGlassLayer ? 0.42 : 1;
              const roughness = isGlassLayer ? 0.08 : solid.hatch === "brick" ? 0.85 : 0.72;
              const metalness = isGlassLayer ? 0.35 : 0;
              mesh(
                extrude(poly, solid.bottom, solid.top, solid.topAt),
                solid.wallId,
                layerColor,
                opacity,
                roughness,
                metalness,
                isGlassLayer ? null : wall?.lifecycle?.status,
              );
            }
          }
          for (const slab of lvSlabs) {
            const levelElev = lv.elevation;
            const elevation = levelElev + slab.offset;
            const sloped = slabHasSlope(slab);
            const topAt = sloped ? slabTopElevationAt(slab, levelElev) : undefined;
            const bottomAt = topAt ? (pt: Point) => topAt(pt) - slab.thickness : undefined;
            const appearance =
              slab.slabType === "timber-deck"
                ? { color: "#9c7248", opacity: 1, roughness: 0.78, metalness: 0 }
                : slab.slabType === "pool"
                  ? { color: "#4da3c4", opacity: 0.72, roughness: 0.15, metalness: 0.1 }
                  : SURFACE_APPEARANCES[surfaceMaterialKey(slab.material)];
            const shouldInset = !sloped && slab.slabType !== "timber-deck" && slab.slabType !== "paving" && lvWalls.length > 0;
            const zClear = !sloped && slab.thickness > 10 ? 0.5 : 0;
            for (const polyRings of slabPolygonsWithVoids(slab, p, stairOpenings)) {
              const renderRings = shouldInset && polyRings.length > 0
                ? [insetOuterSlabRing(polyRings[0]!, 4), ...polyRings.slice(1)]
                : polyRings;
              supports.push(
                mesh(
                  extrude(renderRings, elevation - slab.thickness + zClear, elevation - zClear, topAt, bottomAt),
                  slab.id,
                  appearance.color,
                  appearance.opacity,
                  appearance.roughness,
                  appearance.metalness,
                  slab.lifecycle?.status,
                  true,
                ),
              );
            }
          }
          for (const o of lvOpenings) {
            const w = wallsById.get(o.wallId)!;
            const y = lv.elevation + o.sill,
              d = unit(w.a, w.b),
              a = add(w.a, mul(d, o.offset - o.width / 2)),
              b = add(a, mul(d, o.width));
            const oType = effectiveOpeningType(o);
            const panels = effectivePanelCount(o);
            const glazed = isOpeningGlazed(o);
            const isSelected = o.id === s;
            const frameMat = isSelected
              ? getSharedMaterial("#bd7053", 1, 0.5, 0.2)
              : getArchitecturalFrameMat(o.frameFinish ?? null);
            const glassMat = getArchitecturalGlassMat(o.glassStyle ?? null);
            const revealDepth = Math.max(wallThickness(w), 120);
            beamWithMaterial(a, add(a, mul(d, 44)), y, o.height, revealDepth, o.id, frameMat, true);
            beamWithMaterial(add(b, mul(d, -44)), b, y, o.height, revealDepth, o.id, frameMat, true);
            beamWithMaterial(a, b, y + o.height - 44, 44, revealDepth, o.id, frameMat, true);
            if (oType === "cased-opening") {
              // Open walk-through cased opening — no leaf or glazing
            } else if (o.kind === "window" || glazed) {
              if (o.kind === "window") {
                beamWithMaterial(a, b, y, 44, revealDepth + 24, o.id, frameMat, true);
              } else {
                beamWithMaterial(a, b, y, 25, revealDepth, o.id, frameMat, true);
              }
              const count = Math.max(1, panels);
              const innerY = y + (o.kind === "window" ? 44 : 25);
              const innerH = Math.max(80, o.height - (o.kind === "window" ? 88 : 69));
              for (let k = 1; k < count; k++) {
                const mPt = add(a, mul(d, (o.width * k) / count));
                beamWithMaterial(add(mPt, mul(d, -22)), add(mPt, mul(d, 22)), innerY, innerH, Math.min(58, revealDepth * 0.6), o.id, frameMat, true);
              }
              const innerA = add(a, mul(d, 44));
              const innerB = add(b, mul(d, -44));
              if (innerH > 260) {
                beamWithMaterial(innerA, innerB, innerY, 24, 44, o.id, frameMat, true);
                beamWithMaterial(innerA, innerB, innerY + innerH - 24, 24, 44, o.id, frameMat, true);
              }
              beamWithMaterial(innerA, innerB, innerY, innerH, 14, o.id, glassMat, false);
            } else if (oType === "garage-sectional") {
              beam(add(a, mul(d, 40)), add(b, mul(d, -40)), y + 5, o.height - 45, 45, o.id, "#b7b3a9", 1, o.lifecycle?.status);
            } else {
              const hinge = o.hinge === "left" ? a : b;
              const leaf = beam(add(a, mul(d, 40)), add(b, mul(d, -40)), y + 5, o.height - 45, 40, o.id, "#c6c1b6", 1, o.lifecycle?.status);
              if (visibleEntityIds.has(o.id) && oType === "hinged") {
                doorLeaves.push({
                  id: o.id,
                  label: "Door",
                  meshes: [leaf],
                  motion: "swing",
                  hinge: new T.Vector3(hinge[0] / 1000, y / 1000, hinge[1] / 1000),
                  swingAngle: (o.hinge === "left" ? -1 : 1) * (o.swing === "in" ? 1 : -1) * Math.PI / 2,
                });
              }
            }
            // Slice 9: Exterior vertical privacy batten screen slats when requested
            if (o.privacyScreen && o.privacyScreen !== "none") {
              const normal: Point = [-d[1], d[0]];
              const offsetOut = revealDepth / 2 + 45;
              const spacing = 90;
              const battenW = 28;
              const battenCount = Math.max(2, Math.floor((o.width - 80) / spacing));
              const startOffset = (o.width - (battenCount - 1) * spacing) / 2;
              const battenMat = getSharedMaterial(
                o.privacyScreen === "vertical-timber-battens" ? "#8a6342" : "#202428",
                1,
                o.privacyScreen === "vertical-timber-battens" ? 0.62 : 0.46,
                o.privacyScreen === "vertical-timber-battens" ? 0.04 : 0.56,
              );
              for (let bi = 0; bi < battenCount; bi++) {
                const cPt = add(add(a, mul(d, startOffset + bi * spacing)), mul(normal, offsetOut));
                beamWithMaterial(
                  add(cPt, mul(d, -battenW / 2)),
                  add(cPt, mul(d, battenW / 2)),
                  y + 20,
                  Math.max(100, o.height - 40),
                  55,
                  o.id,
                  battenMat,
                  true,
                );
              }
            }
          }
          for (const sk of lvSkylights) {
            const ang = ((sk.angleDeg ?? 0) * Math.PI) / 180;
            const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
            const hw = sk.width / 2, hl = sk.length / 2;
            const corners: Point[] = [
              [sk.center[0] - dx * hw - nx * hl, sk.center[1] - dy * hw - ny * hl],
              [sk.center[0] + dx * hw - nx * hl, sk.center[1] + dy * hw - ny * hl],
              [sk.center[0] + dx * hw + nx * hl, sk.center[1] + dy * hw + ny * hl],
              [sk.center[0] - dx * hw + nx * hl, sk.center[1] - dy * hw + ny * hl],
            ];
            const zAt = (pt: Point) => (lv.elevation + (roofElevationAt(p, sk.levelId, pt, 300) ?? lv.height) + 45) / 1000;
            const pos = [
              corners[0]![0] / 1000, zAt(corners[0]!), corners[0]![1] / 1000,
              corners[1]![0] / 1000, zAt(corners[1]!), corners[1]![1] / 1000,
              corners[2]![0] / 1000, zAt(corners[2]!), corners[2]![1] / 1000,
              corners[0]![0] / 1000, zAt(corners[0]!), corners[0]![1] / 1000,
              corners[2]![0] / 1000, zAt(corners[2]!), corners[2]![1] / 1000,
              corners[3]![0] / 1000, zAt(corners[3]!), corners[3]![1] / 1000,
            ];
            const g = new T.BufferGeometry();
            g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
            g.computeVertexNormals();
            mesh(g, sk.id, sk.kind === "sunroof-louvre" ? "#556166" : "#7ec4de", sk.kind === "sunroof-louvre" ? 0.88 : 0.48, 0.2, 0.15, sk.lifecycle?.status);
            for (let i = 0; i < 4; i++) {
              const cA = corners[i]!, cB = corners[(i + 1) % 4]!;
              const avgZ = (zAt(cA) + zAt(cB)) * 500;
              beam(cA, cB, avgZ - 35, 70, 55, sk.id, "#3c474c", 1, sk.lifecycle?.status);
            }
          }
          for (const st of lvStairs) {
            const fireIso = isFireIsolatedStair(st);
            const stepColor = fireIso ? "#8f969c" : "#b59168";
            for (const step of stairSteps(st, lv.elevation)) {
              supports.push(mesh(extrude([step.ring], step.bottom, step.top), st.id, stepColor, 1, 0.72, 0, st.lifecycle?.status));
            }
            if (fireIso) {
              const fp = stairFootprint(st);
              const { doorSide, doorWidthMm, doorCenterOffsetMm, encT } = fireStairDoorConfig(st);
              const coreH = Math.max(st.riseMm, lv.height);
              for (const ring of shaftWallRings(fp, encT, doorSide, doorWidthMm, doorCenterOffsetMm)) {
                solids.push(mesh(extrude([ring], lv.elevation, lv.elevation + coreH), st.id, "#7f878e", 0.92, 0.78, 0.04, st.lifecycle?.status));
              }
              const door = shaftDoorOpening(fp, doorSide, doorWidthMm, doorCenterOffsetMm, encT);
              if (coreH > 2140) {
                const inward = mul(door.outward, -encT);
                solids.push(mesh(extrude([[door.a, door.b, add(door.b, inward), add(door.a, inward)]], lv.elevation + 2100, lv.elevation + coreH), st.id, "#7f878e", 0.92, 0.78, 0.04, st.lifecycle?.status));
              }
              const leafIn = mul(door.outward, -50);
              mesh(extrude([[door.a, door.b, add(door.b, leafIn), add(door.a, leafIn)]], lv.elevation, lv.elevation + Math.min(2100, coreH)), st.id, "#a83232", 1, 0.45, 0.25, st.lifecycle?.status);
            }
          }
          for (const { el, idx, count } of lvElevators) {
            const outer = elevatorFootprint(el, 0);
            const wallT = el.wallThicknessMm ?? 200;
            const doorSide = el.doorSide ?? "south";
            const doorW = el.doorWidthMm ?? 1100;
            const doorH = el.doorHeightMm ?? 2100;
            const door = shaftDoorOpening(outer, doorSide, doorW);
            const shaftColor = el.kind === "fire-fighter" || el.kind === "stretcher" ? "#7b848c" : "#6f7a84";
            for (const ring of shaftWallRings(outer, wallT, doorSide, doorW)) {
              solids.push(mesh(extrude([ring], lv.elevation, lv.elevation + lv.height), el.id, shaftColor, 0.95, 0.72, 0.08, el.lifecycle?.status));
            }
            if (lv.height > doorH + 40) {
              const inward = mul(door.outward, -wallT);
              solids.push(mesh(extrude([[door.a, door.b, add(door.b, inward), add(door.a, inward)]], lv.elevation + doorH, lv.elevation + lv.height), el.id, shaftColor, 0.95, 0.72, 0.08, el.lifecycle?.status));
            }
            const leafIn = mul(door.outward, -55);
            mesh(extrude([[door.a, door.b, add(door.b, leafIn), add(door.a, leafIn)]], lv.elevation, lv.elevation + Math.min(doorH, lv.height)), el.id, "#b9c4cc", 1, 0.28, 0.65, el.lifecycle?.status);
            if (idx === 0 && (el.pitDepthMm ?? 1500) > 0) {
              const pitBottom = lv.elevation - (el.pitDepthMm ?? 1500);
              for (const ring of shaftWallRings(outer, wallT)) {
                solids.push(mesh(extrude([ring], pitBottom, lv.elevation), el.id, "#687078", 1, 0.85, 0, el.lifecycle?.status));
              }
            }
            if (idx === count - 1 && (el.overrunMm ?? 3800) > 0) {
              const overTop = lv.elevation + lv.height + (el.overrunMm ?? 3800);
              for (const ring of shaftWallRings(outer, wallT)) {
                solids.push(mesh(extrude([ring], lv.elevation + lv.height, overTop), el.id, "#6c767f", 1, 0.72, 0.06, el.lifecycle?.status));
              }
              solids.push(mesh(extrude([outer], overTop, overTop + 250), el.id, "#586168", 1, 0.75, 0.06, el.lifecycle?.status));
            }
            const carIdx = Math.min(el.carLevelIndex ?? 0, count - 1);
            if (idx === carIdx) {
              const cabFp = elevatorFootprint(el, wallT + 120);
              mesh(extrude([cabFp], lv.elevation + 20, lv.elevation + Math.min(2400, lv.height - 200)), el.id, "#4b5a68", 1, 0.35, 0.55, el.lifecycle?.status);
            }
          }
          for (const col of lvCols) {
            const hw = col.widthMm / 2, hd = col.depthMm / 2;
            const g =
              col.shape === "round"
                ? (() => {
                    const cyl = new T.CylinderGeometry(hw / 1000, hw / 1000, col.heightMm / 1000, 16);
                    cyl.translate(col.center[0] / 1000, (lv.elevation + col.heightMm / 2) / 1000, col.center[1] / 1000);
                    return cyl;
                  })()
                : (() => {
                    const box = new T.BoxGeometry(col.widthMm / 1000, col.heightMm / 1000, col.depthMm / 1000);
                    box.translate(col.center[0] / 1000, (lv.elevation + col.heightMm / 2) / 1000, col.center[1] / 1000);
                    return box;
                  })();
            mesh(g, col.id, col.shape.startsWith("steel") ? "#586875" : "#8d867c", 1, 0.55, col.shape.startsWith("steel") ? 0.5 : 0.05, col.lifecycle?.status);
          }
          for (const bm of lvBeams) {
            beam(bm.a, bm.b, lv.elevation + bm.elevationMm, bm.depthMm, bm.widthMm, bm.id, "#586875", 1, bm.lifecycle?.status);
          }
          for (const bal of lvBals) {
            beam(bal.a, bal.b, lv.elevation + (bal.offsetMm ?? 0), bal.heightMm, bal.style === "glass" ? 16 : 45, bal.id, bal.style === "glass" ? "#8cc0cf" : "#4b555c", bal.style === "glass" ? 0.42 : 1, bal.lifecycle?.status);
          }
          // S2: Building service points in Design 3D
          for (const sp of lvSps) {
            const r = resolveServicePoint(p, sp);
            const hM = Math.max(0.08, r.meshHeightMm / 1000);
            const wM = Math.max(0.07, r.widthMm / 1000);
            const dM = Math.max(0.07, r.depthMm / 1000);
            const cy = (r.baseZMm + r.meshHeightMm / 2) / 1000;
            const g =
              sp.type === "downpipe" || sp.type === "hot-water-unit" || sp.type === "garden-tap"
                ? new T.CylinderGeometry(wM / 2, wM / 2, hM, 14)
                : new T.BoxGeometry(wM, hM, dM);
            const yaw = Math.atan2(r.tangent[1], r.tangent[0]);
            if (sp.type !== "downpipe" && sp.type !== "hot-water-unit" && sp.type !== "garden-tap") {
              g.rotateY(-yaw);
            }
            g.translate(r.position[0] / 1000, cy, r.position[1] / 1000);
            mesh(g, sp.id, r.meta.colorHex, 1, 0.55, sp.type === "downpipe" || sp.type === "meter-box" ? 0.25 : 0.08, sp.lifecycle?.status);
          }
          // S4: Structural footings/piers (extending below level FFL) & roof trusses in Design 3D
          for (const ft of lvFootings) {
            const topY = lv.elevation - 100;
            if ((ft.kind === "strip-footing" || ft.kind === "edge-beam") && ft.a && ft.b) {
              beam(ft.a, ft.b, topY - ft.heightMm, ft.heightMm, ft.widthMm, ft.id, "#7f878c", 1, ft.lifecycle?.status);
            } else if (ft.center) {
              const hM = Math.max(0.15, ft.heightMm / 1000);
              const wM = Math.max(0.15, ft.widthMm / 1000);
              const dM = Math.max(0.15, ft.depthMm / 1000);
              const g =
                ft.shape === "round" || ft.kind === "pier-footing"
                  ? new T.CylinderGeometry(wM / 2, wM / 2, hM, 16)
                  : new T.BoxGeometry(wM, hM, dM);
              g.translate(ft.center[0] / 1000, (topY - ft.heightMm / 2) / 1000, ft.center[1] / 1000);
              mesh(g, ft.id, "#7a8288", 1, 0.85, 0, ft.lifecycle?.status);
            }
          }
          for (const tr of lvTrusses) {
            const baseZ = lv.elevation + tr.elevationMm;
            const spanMm = Math.hypot(tr.b[0] - tr.a[0], tr.b[1] - tr.a[1]);
            if (spanMm < 400) continue;
            // Bottom chord, kept under the roof covering along its whole length (the ends sit on the wall line, where the roof is lowest)
            const chordTopMm = lv.elevation + trussChordTopMm(p, tr);
            beam(tr.a, tr.b, chordTopMm - 90, 90, 45, tr.id, "#b58b52", 1, tr.lifecycle?.status);
            // Apex king-post strut, capped under the roof covering at its own position (hips and ridges are lower than the nominal rise)
            const mid: Point = [(tr.a[0] + tr.b[0]) / 2, (tr.a[1] + tr.b[1]) / 2];
            const riseMm = (tr.kind === "skillion" ? spanMm : spanMm / 2) * Math.tan((tr.pitchDeg * Math.PI) / 180);
            const postTopMm = lv.elevation + trussPostTopMm(p, tr, tr.elevationMm + riseMm);
            const postHeightMm = postTopMm - chordTopMm;
            if (postHeightMm >= 100) {
              const postG = new T.BoxGeometry(0.045, postHeightMm / 1000, 0.09);
              postG.translate(mid[0] / 1000, (chordTopMm + postHeightMm / 2) / 1000, mid[1] / 1000);
              mesh(postG, tr.id, "#b58b52", 1, 0.78, 0, tr.lifecycle?.status);
            }
          }
          for (const r of lvRoofs) {
            const y = lv.elevation + r.offset + roofCoveringLiftMm(p, r);
            for (const f of roofFaces(r)) {
              const positions = [];
              for (let i = 1; i < f.points.length - 1; i++)
                for (const k of [0, i, i + 1])
                  positions.push(f.points[k][0] / 1000, (y + f.heights[k]) / 1000, f.points[k][1] / 1000);
              const g = new T.BufferGeometry();
              g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
              g.computeVertexNormals();
              mesh(g, r.id, "#677175", 1, 0.7, 0, r.lifecycle?.status).userData.kind = ROOF_KIND;
              const crease = new T.LineSegments(new T.EdgesGeometry(g, 15), sharedCreaseMaterial);
              crease.userData.entityId = r.id;
              crease.visible = visibleEntityIds.has(r.id);
              lvGroup.add(crease);
              lvMeshCount += 1;
            }
            for (const trim of roofTrims(r)) {
              const positions: number[] = [];
              for (const face of trim.faces)
                for (let i = 1; i < face.length - 1; i++)
                  for (const k of [0, i, i + 1])
                    positions.push(face[k][0] / 1000, (y + face[k][1]) / 1000, face[k][2] / 1000);
              const g = new T.BufferGeometry();
              g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
              g.computeVertexNormals();
              mesh(g, r.id, trim.kind === "fascia" ? "#b4b8af" : "#617073", 1, 0.7, 0, r.lifecycle?.status).userData.kind = ROOF_KIND;
            }
          }
          const lvBox = new T.Box3().setFromObject(lvGroup);
          cached = {
            sig: lvSig,
            group: lvGroup,
            solids,
            supports,
            doorLeaves,
            box: lvBox,
            meshCount: lvMeshCount,
            renderedIds: [...lvRendered],
          };
          levelGroups.set(lv.id, cached);
          group.add(lvGroup);
        } else if (cached.group.parent !== group) {
          group.add(cached.group);
        }

        for (const m of cached.solids) allRenderSolids.push(m);
        for (const m of cached.supports) allRenderSupports.push(m);
        for (const d of cached.doorLeaves) allDoorLeaves.push(d);
        if (!cached.box.isEmpty()) totalBox.union(cached.box);
        totalMeshCount += cached.meshCount;
        for (const id of cached.renderedIds) renderedIds.add(id);
      }

      // Apply clipping planes once across the shared material pool (O(10) materials instead of O(1000) meshes).
      const materials = sharedMaterials.values();
      for (const material of materials) { material.clippingPlanes = clipping; material.clipShadows = true; material.needsUpdate = true; }
      sharedCreaseMaterial.clippingPlanes = clipping;
      sharedCreaseMaterial.needsUpdate = true;

      // Rebuild section caps only when active section planes exist.
      if (sectionCapGroup.parent === group) group.remove(sectionCapGroup);
      disposeObjectGeometries(sectionCapGroup, true);
      sectionCapGroup.clear();
      let sectionCapCount = 0;
      if (sectionData.length) {
        for (const object of allRenderSolids) {
          if (!object.visible) continue;
          const position = object.geometry.getAttribute("position");
          const positions = Array.from(position.array as ArrayLike<number>);
          const indices = object.geometry.index?.array ? Array.from(object.geometry.index.array) : Array.from({ length: position.count }, (_, index) => index);
          for (const surface of sectionCapSurfaces(positions, indices, sectionData)) {
            const geometry = new T.BufferGeometry();
            geometry.setAttribute("position", new T.Float32BufferAttribute(surface.positions, 3));
            geometry.setIndex(surface.indices);
            geometry.computeVertexNormals();
            const sourceMaterial = Array.isArray(object.material) ? object.material[0]! : object.material;
            const material = sourceMaterial.clone();
            material.side = T.DoubleSide;
            material.clippingPlanes = clipping.filter((_, index) => index !== surface.planeIndex);
            material.needsUpdate = true;
            const cap = new T.Mesh(geometry, material);
            cap.name = "section-cap";
            cap.userData.sectionCap = true;
            cap.userData.entityId = object.userData.entityId;
            cap.frustumCulled = false;
            cap.renderOrder = 1;
            sectionCapGroup.add(cap);
            sectionCapCount++;
          }
        }
        if (sectionCapCount > 0) group.add(sectionCapGroup);
      }

      // Review envelopes have no collision or support role in walk mode and never intercept picking.
      clearServices();
      const legs = study ? serviceLegs(study, p.levels, l) : [];
      for (const leg of legs) {
        const material = new T.MeshStandardMaterial({ color: leg.colour, clippingPlanes: clipping });
        const mesh = new T.Mesh(new T.BoxGeometry(...leg.size), material);
        mesh.position.set(...leg.centre);
        mesh.name = leg.id;
        servicesGroup.add(mesh);
      }
      if (legs.length) totalBox.expandByObject(servicesGroup);
      renderer.domElement.dataset.serviceLegs = String(legs.length);
      lastUpdateSig = fullSig;
      lastSceneBounds = totalBox.clone();
      const b = totalBox;
      const solids = allRenderSolids, supports = allRenderSupports;
      for (const support of supports) support.userData.walkSupport = true;
      walkWorld = createWalkCollisionWorld({ solids: () => solids, supports: () => supports });
      roofBlocksStart = (start) => roofBlocksWalkStart({ solids, supports, feet: new T.Vector3(start.x, start.elevation, start.z) });
      doors = createWalkDoors({
        doors: allDoorLeaves,
        camera,
        canvas: renderer.domElement,
        solids: () => allRenderSolids,
        onChange: (state) => {
          if (!sceneIsCurrent(scope)) return;
          currentDoorState = state;
          setDoorState({ projectId: scope.projectId, value: state });
        },
        invalidate,
      });
      // #157: Draw the grade plane at FFL 0 (translucent with a visible grade grid) and allow orbiting below ground whenever any level or structure sits below FFL 0.
      const hasBelowGrade =
        p.levels.some((lv) => lv.elevation < -1) || (!b.isEmpty() && b.min.y < -0.5);
      if (hasBelowGrade) {
        ground.position.y = -0.01;
        groundMat.color.set("#b9cca9");
        groundMat.transparent = true;
        groundMat.opacity = 0.34;
        groundMat.depthWrite = false;
        groundMat.side = T.DoubleSide;
        groundMat.needsUpdate = true;
        gradeGrid.visible = true;
        const cCenter = b.isEmpty() ? new T.Vector3(0, 0, 0) : b.getCenter(new T.Vector3());
        gradeGrid.position.set(cCenter.x, 0.004, cCenter.z);
        controls.maxPolarAngle = Math.PI * 0.96;
      } else {
        ground.position.y = b.isEmpty() ? -0.3 : Math.min(0, b.min.y - 0.01);
        groundMat.color.set("#e3e4df");
        groundMat.transparent = false;
        groundMat.opacity = 1;
        groundMat.depthWrite = true;
        groundMat.side = T.FrontSide;
        groundMat.needsUpdate = true;
        gradeGrid.visible = false;
        controls.maxPolarAngle = Math.PI * 0.49;
      }
      renderer.domElement.dataset.gradePlaneY = String(Number(ground.position.y.toFixed(3)));
      renderer.domElement.dataset.belowGradeMode = hasBelowGrade ? "on" : "off";
      renderer.domElement.dataset.maxPolarAngle = String(Number(controls.maxPolarAngle.toFixed(3)));
      navigationBounds.copy(b);
      if (b.isEmpty()) navigationBounds.set(new T.Vector3(0, 0, 0), new T.Vector3(9, 2.7, 6));
      shownLevel = l; shownRoof = roofs;
      const nextFloor = (p.levels.find((level) => level.id === l) ?? p.levels[0]).elevation / 1000;
      if (nextFloor !== floorElevation) navigation?.stop();
      floorElevation = nextFloor;
      renderer.domElement.dataset.projectRevision = String(p.revision);
      renderer.domElement.dataset.projectId = scope.projectId;
      renderer.domElement.dataset.meshCount = String(totalMeshCount + sectionCapCount);
      renderer.domElement.dataset.sectionCapCount = String(sectionCapCount);
      renderer.domElement.dataset.selected = s ?? "";
      renderer.domElement.dataset.lifecycleColors = showLifecycleColors ? "on" : "off";
      renderer.domElement.dataset.visibleObjectIds = JSON.stringify([...renderedIds].sort());
      if (initial || priorSceneScope?.projectId !== scope.projectId) {
        initial = false;
        fit(scope);
      }
      invalidate();
      return sceneIsCurrent(scope);
    }
    const resize = () => {
      const r = el.getBoundingClientRect();
      renderer.setSize(Math.max(r.width, 1), Math.max(r.height, 1));
      camera.aspect = Math.max(r.width, 1) / Math.max(r.height, 1);
      camera.updateProjectionMatrix();
      invalidate();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    const unbindWalk = bindWalkViewer(renderer.domElement, (x, y) => {
      const scope = currentSceneScope, world = walkWorld;
      if (!scope || !sceneIsCurrent(scope) || !world || navigation?.mode !== "orbit") return null;
      const r = renderer.domElement.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const ray = new T.Raycaster();
      camera.updateMatrixWorld();
      group.updateMatrixWorld(true);
      ray.setFromCamera(new T.Vector2((x - r.left) * 2 / r.width - 1, 1 - (y - r.top) * 2 / r.height), camera);
      const hit = ray.intersectObjects(group.children, true).find(({ object, point }) =>
        object instanceof T.Mesh && object.visible && visibleEntityIds.has(object.userData.entityId) &&
        !(object.material as T.Material).clippingPlanes?.some(plane => plane.distanceToPoint(point) < 0));
      const floor = hit?.object.userData.levelId;
      const point = hit?.face && hit.object.userData.walkSupport
        ? architectWalkPoint(hit.point, floor, hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y, ray.ray.direction)
        : null;
      return () => {
        if (!sceneIsCurrent(scope) || world !== walkWorld || navigation?.mode !== "orbit") return;
        if (!point) {
          setNavigationErrorState(null);
          setWalkPickerState({ ...scope, preferredLevel: floor, reason: "Choose a clear floor surface on the plan to start walking." });
          return;
        }
        navigate("walk", point, scope);
      };
    });
    let down = [0, 0];
    const pointerDown = (e: PointerEvent) => {
        down = [e.clientX, e.clientY];
        viewportCallbacks.current.onActivate?.();
      },
      pointerUp = (e: PointerEvent) => {
        if (e.button !== 0) return;
        const scope = currentSceneScope;
        if (!scope || !sceneIsCurrent(scope)) return;
        if (navigation?.mode !== "orbit") return;
        if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
        const r = renderer.domElement.getBoundingClientRect(),
          ray = new T.Raycaster();
        ray.setFromCamera(
          new T.Vector2(
            ((e.clientX - r.left) / r.width) * 2 - 1,
            (-(e.clientY - r.top) / r.height) * 2 + 1,
          ),
          camera,
        );
        const hit = ray.intersectObjects(group.children, true).find((candidate) => candidate.object.visible && typeof candidate.object.userData.entityId === "string" && visibleEntityIds.has(candidate.object.userData.entityId));
        if (
          hit &&
          pick.current.projectId === scope.projectId &&
          scopeIsCurrentRef.current(scope)
        )
          pick.current.onSelect(hit.object.userData.entityId);
      };
    renderer.domElement.addEventListener("pointerdown", pointerDown);
    renderer.domElement.addEventListener("pointerup", pointerUp);
    api.current = {
      site,
      update,
      fit,
      zoomBy,
      setWheelZoomEnabled: (enabled) => {
        controls.enableZoom = false;
        renderer.domElement.dataset.viewportActive = enabled ? "true" : "false";
      },
      navigate: (scope, mode, start) => {
        if (!sceneIsCurrent(scope)) return Promise.reject(Error("The active project changed before navigation could start."));
        if (mode === "walk" && navigation?.mode === "orbit") {
          walkReturn = { scope, position: camera.position.clone(), target: controls.target.clone(), near: camera.near };
        }
        return navigation!.start(mode, start).catch((error) => {
          if (walkReturn?.scope === scope) walkReturn = null;
          // A walk start the roof alone refuses says so, instead of the plain "no clear landing".
          if (mode === "walk" && start && roofBlocksStart?.(start)) throw Error(ROOF_BLOCKS_START_MESSAGE);
          throw error;
        });
      },
      capture: (scope) =>
        sceneIsCurrent(scope)
          ? navigation!.capture()
          : Promise.resolve(false),
      holdWalk: (scope, direction, down) => {
        if (sceneIsCurrent(scope)) navigation?.holdWalk(direction, down);
      },
      stop: (scope) => {
        if (!sceneIsCurrent(scope)) return false;
        navigation?.stop();
        return true;
      },
      interactDoor: (scope) => {
        if (!sceneIsCurrent(scope)) return false;
        doors?.interact();
        return true;
      },
      // R-14: the 3D view as an image, with a footer that names the design, level and revision and says it is not for construction.
      png: (scope) => {
        if (!sceneIsCurrent(scope)) return "The 3D view changed while the image was being made. Try again.";
        site.draw(() => renderer.render(scene, camera));
        if (canvasIsBlank(renderer.domElement)) return BLANK_VIEW_MESSAGE;
        const p = latest.current, level = p.levels.find((candidate) => candidate.id === shownLevel);
        const output = composeDesignPng(renderer.domElement, designImageFooter({ name: p.name, revision: p.designRevision, levelLabel: shownLevel === "all" ? "All levels" : level ? `${level.name} (FFL ${(level.elevation / 1000).toFixed(3)} m)` : "Level", walls: p.walls.length, openings: p.openings.length, roofVisible: shownRoof }), renderer.getPixelRatio());
        if (!output) return "The image export canvas is unavailable.";
        const anchor = document.createElement("a");
        anchor.download = designImageName(p.name);
        anchor.href = output.toDataURL("image/png");
        anchor.click();
        return null;
      },
      snapshotDataUrl: (scope) => {
        if (!sceneIsCurrent(scope)) return { ok: false, error: "The 3D view changed while capturing the snapshot. Try again." };
        site.draw(() => renderer.render(scene, camera));
        if (canvasIsBlank(renderer.domElement)) return { ok: false, error: BLANK_VIEW_MESSAGE };
        const p = latest.current, level = p.levels.find((candidate) => candidate.id === shownLevel);
        const levelLabel = shownLevel === "all" ? "All levels" : level ? level.name : "Level";
        const output = composeDesignPng(renderer.domElement, designImageFooter({ name: p.name, revision: p.designRevision, levelLabel, walls: p.walls.length, openings: p.openings.length, roofVisible: shownRoof }), renderer.getPixelRatio());
        if (!output) return { ok: false, error: "The snapshot canvas is unavailable." };
        return { ok: true, dataUrl: output.toDataURL("image/png"), label: `3D Model · ${levelLabel}` };
      },
      applyGlazing: (nextGlass: GlassStyleId, nextFrame: FrameFinishId) => {
        applyArchitecturalGlassStyle(T, defaultGlassMaterial, nextGlass);
        applyArchitecturalFrameFinish(defaultFrameMaterial, nextFrame);
        invalidate();
      },
      // CR-16: Apply real astronomical sun direction, shadows, and sky tone
      applySun: (input: SunSkyInput) => {
        const s = computeSunPosition(input);
        const box = lastSceneBounds.isEmpty() ? new T.Box3().setFromObject(group) : lastSceneBounds;
        const center = box.isEmpty() ? new T.Vector3(5, 1.5, 4) : box.getCenter(new T.Vector3());
        sun.position.set(center.x + s.sunPosition[0], center.y + s.sunPosition[1], center.z + s.sunPosition[2]);
        sun.target.position.copy(center);
        sun.target.updateMatrixWorld();
        sun.color.set(s.sunColor);
        sun.intensity = s.sunIntensity;
        hemi.intensity = s.hemiIntensity;
        scene.background = new T.Color(s.skyColor);
        invalidate();
      },
      // CR-16: Browser-native 4K (3840 × 2160) PNG architectural render export
      render4k: (scope, input) => {
        if (!sceneIsCurrent(scope)) return { ok: false, width: 0, height: 0, summary: "", error: "The 3D view changed while rendering. Try again." };
        const s = computeSunPosition(input);
        const prevSize = new T.Vector2();
        renderer.getSize(prevSize);
        const prevRatio = renderer.getPixelRatio();
        const prevAspect = camera.aspect;
        try {
          const targetW = 3840;
          const targetH = 2160;
          renderer.setPixelRatio(1);
          renderer.setSize(targetW, targetH, false);
          camera.aspect = targetW / targetH;
          camera.updateProjectionMatrix();
          site.draw(() => renderer.render(scene, camera));
          if (canvasIsBlank(renderer.domElement)) {
            return { ok: false, width: targetW, height: targetH, summary: s.summary, error: BLANK_VIEW_MESSAGE };
          }
          const dataUrl = renderer.domElement.toDataURL("image/png");
          const a = document.createElement("a");
          a.download = `${(latest.current.name || "xray-design").replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase()}-4k-3840x2160.png`;
          a.href = dataUrl;
          a.click();
          return { ok: true, width: targetW, height: targetH, summary: `Exported 3840×2160 PNG (${s.summary})` };
        } catch (err) {
          return { ok: false, width: 0, height: 0, summary: s.summary, error: err instanceof Error ? err.message : "4K WebGL render failed." };
        } finally {
          renderer.setPixelRatio(prevRatio);
          renderer.setSize(Math.max(1, prevSize.x), Math.max(1, prevSize.y), false);
          camera.aspect = prevAspect;
          camera.updateProjectionMatrix();
          invalidate();
        }
      },
    };
    // R-14: the canvas takes focus, and orbit, pan, zoom and fit work from the keyboard while the orbit controls own the view (not during fly or walk).
    const detachKeyboard = attachOrbitKeyboard({ canvas: renderer.domElement, camera: () => camera, controls: () => controls, fit: () => { const scope = currentSceneScope; if (scope) fit(scope); }, invalidate, hintBottomPx: 100, active: () => controls.enabled });
    syncKeyHint = detachKeyboard.sync;
    resize();
    return () => {
      disposed = true;
      unbindWalk();
      renderer.domElement.removeEventListener("wheel", onCanvasWheel);
      renderer.domElement.removeEventListener("pointerdown", pointerDown);
      renderer.domElement.removeEventListener("pointerup", pointerUp);
      detachKeyboard();
      navigation?.dispose();
      doors?.dispose();
      arm?.dispose();
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      clear();
      for (const m of sharedMaterials.values()) m.dispose();
      sharedMaterials.clear();
      defaultGlassMaterial.dispose();
      defaultFrameMaterial.dispose();
      for (const m of overrideGlassMaterials.values()) m.dispose();
      overrideGlassMaterials.clear();
      for (const m of overrideFrameMaterials.values()) m.dispose();
      overrideFrameMaterials.clear();
      coastalSkyEnv?.dispose();
      sharedCreaseMaterial.dispose();
      ground.geometry.dispose();
      groundMat.dispose();
      gradeGrid.geometry.dispose();
      const gradeMats = Array.isArray(gradeGrid.material) ? gradeGrid.material : [gradeGrid.material];
      for (const m of gradeMats) m.dispose();
      site.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      currentSceneScope = null;
      api.current = null;
    };
  }, []);
  useEffect(() => {
    // Hide and invalidate Project A before any Project B effect can repaint the
    // canvas or keep a picker, captured mouse state, or door prompt alive.
    scopeGeneration.current += 1;
    setSceneScope(null);
    setModeState(null);
    setCaptureState(null);
    setWalkPickerState(null);
    setNavigationErrorState(null);
    setDoorState(null);
    setLifecycleColorsState(null);
  }, [project.id]);
  useEffect(() => {
    let stored = EMPTY_MODEL_VISIBILITY;
    try { stored = readStoredModelVisibility(window.localStorage, project.id, project.revision); } catch { /* storage may be unavailable in this browser */ }
    setVisibilityState({ projectId: project.id, revision: project.revision, value: stored });
    setVisibilitySaveWarning(null);
  }, [project.id, project.revision]);
  useEffect(() => {
    let stored = createModelSection(sectionBounds);
    try { stored = readStoredModelSection(window.localStorage, project.id, project.revision, sectionBounds); } catch { /* storage may be unavailable in this browser */ }
    setSectionState({ projectId: project.id, revision: project.revision, value: stored });
    setSectionSaveWarning(null);
  }, [project.id, project.revision, sectionBounds]);
  useEffect(() => {
    if (!visibilityScopeMatches || !visibilityState) return;
    let saved = false;
    try { saved = writeStoredModelVisibility(window.localStorage, project.id, project.revision, visibilityState.value); } catch { saved = false; }
    setVisibilitySaveWarning(saved ? null : "Visibility filters could not be saved in this browser.");
  }, [visibilityState, visibilityScopeMatches, project.id, project.revision]);
  useEffect(() => {
    if (!sectionScopeMatches || !sectionState) return;
    let saved = false;
    try { saved = writeStoredModelSection(window.localStorage, project.id, project.revision, sectionState.value); } catch { saved = false; }
    setSectionSaveWarning(saved ? null : "Section settings could not be saved in this browser.");
  }, [sectionState, sectionScopeMatches, project.id, project.revision]);
  useEffect(() => {
    const scope = createArchitect3DScope(project, scopeGeneration.current);
    if (!scopeIsCurrentRef.current(scope)) return;
    const updated = api.current?.update(
      scope,
      project,
      levelId,
      selected,
      roofVisible,
      architect3DScopedStateForProject(lifecycleColorsState, project.id)?.value ?? true,
      visibility,
      section,
      serviceStudy,
      dcrColors,
    );
    if (updated && scopeIsCurrentRef.current(scope)) setSceneScope(scope);
  }, [project, levelId, selected, roofVisible, lifecycleColorsState, visibility, section, serviceStudy, dcrColors]);
  useEffect(() => {
    const scope = createArchitect3DScope(project, scopeGeneration.current);
    if (scopeIsCurrentRef.current(scope)) api.current?.fit(scope);
  }, [fitToken, project]);
  useEffect(() => {
    api.current?.applySun(sunConfig);
  }, [sunConfig, sceneScope]);
  useEffect(() => {
    api.current?.applyGlazing(glassStyle, frameFinish);
  }, [glassStyle, frameFinish, sceneScope]);
  useEffect(() => {
    api.current?.setWheelZoomEnabled(active ?? true);
  }, [active]);
  useEffect(() => {
    if (!zoomCommand) return;
    api.current?.zoomBy(zoomCommand.factor);
  }, [zoomCommand]);
  const activeSceneScope = architect3DScopedStateForProject(sceneScope, project.id);
  const sceneReady = Boolean(activeSceneScope && scopeIsCurrentRef.current(activeSceneScope));
  useEffect(() => {
    api.current?.site.set(sceneReady ? siteView.value : null, siteView.report);
  }, [sceneReady, siteView.value, siteView.report, project.id]);
  const mode = architect3DScopedStateForProject(modeState, project.id)?.value ?? "orbit";
  const capture = architect3DScopedStateForProject(captureState, project.id)?.value ?? null;
  const walkFloor = architect3DScopedStateForProject(walkFloorState, project.id)?.value ?? null;
  const walkPicker = walkPickerState && scopeIsCurrentRef.current(walkPickerState) ? walkPickerState : null;
  const navigationError = architect3DScopedStateForProject(navigationErrorState, project.id)?.value ?? null;
  const activeDoorState = architect3DScopedStateForProject(doorState, project.id)?.value ?? null;
  const lifecycleColorsEnabled =
    architect3DScopedStateForProject(lifecycleColorsState, project.id)?.value ?? true;
  function currentInteractionScope() {
    return activeSceneScope && scopeIsCurrentRef.current(activeSceneScope)
      ? activeSceneScope
      : null;
  }
  function navigate(next: "fly" | "walk", start?: WalkStart, pickedScope?: Architect3DScope) {
    const scope = pickedScope ?? currentInteractionScope();
    if (!scope || !scopeIsCurrentRef.current(scope)) return;
    if (pickedScope && start) {
      const name = latest.current.levels.find(level => level.id === start.level)?.name ?? "this floor";
      setWalkFloorState({ projectId: scope.projectId, value: `${name} · floor at ${start.elevation.toFixed(3)} m` });
    }
    setWalkPickerState(null);
    setNavigationErrorState(null);
    void navigateArchitect3DInScope(
      scope,
      (candidate) => scopeIsCurrentRef.current(candidate),
      () =>
        api.current?.navigate(scope, next, start) ??
        Promise.reject(Error("The 3D viewer is not ready for this project.")),
      (error) => {
        if (pickedScope && scopeIsCurrentRef.current(scope)) {
          setWalkPickerState({ ...scope, preferredLevel: start?.level, reason: error instanceof Error ? error.message : String(error) });
          return;
        }
        if (scopeIsCurrentRef.current(scope))
          setNavigationErrorState({
            projectId: scope.projectId,
            value: error instanceof Error ? error.message : String(error),
          });
      },
    );
  }
  const lifecycleCounts = lifecycleElementCounts(project, levelId, roofVisible);
  const toolsFolded = hiddenToolsFor === project.id || !!siteView.focused;
  const triggerZoom3d = (factor: number) => {
    onActivate?.();
    api.current?.zoomBy(factor);
    if (zoomLinked) onUserZoomStep?.(factor);
  };
  return <div
    className={`architect-3d ${active ? "arch-viewport-active" : ""}`}
    data-viewport="3d"
    data-tools-hidden={toolsFolded || mode !== "orbit" ? "true" : "false"}
    data-navigating={mode !== "orbit" ? "true" : "false"}
    data-viewport-active={active ? "true" : "false"}
    onPointerDown={() => onActivate?.()}
  >
    <div
      className="architect-3d-render"
      ref={host}
      aria-busy={!sceneReady}
      aria-hidden={!sceneReady}
      style={sceneReady ? undefined : { visibility: "hidden" }}
    />
    <div className="arch-viewport-overlay-controls" data-testid="viewport-3d-controls" aria-label="3D view zoom and snapshot controls">
      <button
        type="button"
        disabled={!sceneReady}
        data-testid="zoom-out-3d"
        aria-label="Zoom out 3D view"
        title="Zoom out 3D view"
        onClick={(e) => { e.stopPropagation(); triggerZoom3d(1.18); }}
      >−</button>
      <button
        type="button"
        disabled={!sceneReady}
        data-testid="zoom-in-3d"
        aria-label="Zoom in 3D view"
        title="Zoom in 3D view"
        onClick={(e) => { e.stopPropagation(); triggerZoom3d(0.84); }}
      >+</button>
      {onToggleZoomLink && (
        <button
          type="button"
          data-testid="zoom-link-toggle-3d"
          aria-pressed={zoomLinked}
          aria-label={zoomLinked ? "Unlink 2D and 3D zoom" : "Link 2D and 3D zoom"}
          title={zoomLinked ? "Zoom linked across 2D and 3D (click to unlink)" : "Link zoom across 2D and 3D screens"}
          onClick={(e) => { e.stopPropagation(); onToggleZoomLink(); }}
        >{zoomLinked ? "Linked" : "Link"}</button>
      )}
      {onSnapshotCaptured && (
        <button
          type="button"
          disabled={!sceneReady}
          data-testid="snapshot-3d-btn"
          aria-label="Save 3D snapshot to Snapshots folder"
          title="Save a 3D snapshot to the project Snapshots folder"
          onClick={(e) => {
            e.stopPropagation();
            const scope = currentInteractionScope();
            if (!scope) return;
            const snap = api.current?.snapshotDataUrl(scope);
            if (snap?.ok) {
              onSnapshotCaptured(snap.dataUrl, snap.label);
              setNavigationErrorState(null);
            } else if (snap && !snap.ok) {
              setNavigationErrorState({ projectId: scope.projectId, value: snap.error });
            }
          }}
        >Snap</button>
      )}
    </div>
    <span className="arch-viewport-focus-hint" data-testid="viewport-3d-focus-badge">
      {active ? "3D active · scroll zooms" : "Click 3D view to scroll-zoom"}
    </span>
    <div className="arch-navigation" aria-label="Architectural 3D navigation">
      <button
        disabled={!sceneReady}
        className="arch-return"
        aria-pressed={mode === "orbit"}
        onClick={() => {
          const scope = currentInteractionScope();
          if (scope) api.current?.stop(scope);
        }}
      >Orbit</button>
      <button disabled={!sceneReady} aria-pressed={mode === "fly"} onClick={() => navigate("fly")}>Fly</button>
      <button
        disabled={!sceneReady}
        aria-pressed={mode === "walk"}
        onClick={() => {
          const scope = currentInteractionScope();
          if (!scope || !api.current?.stop(scope) || !scopeIsCurrentRef.current(scope)) return;
          setWalkPickerState(scope);
        }}
      >Walk-through</button>
      <button
        disabled={!sceneReady}
        aria-label="Download design PNG"
        onClick={() => {
          const scope = currentInteractionScope();
          if (!scope) return;
          const problem = api.current?.png(scope);
          setNavigationErrorState(problem ? { projectId: scope.projectId, value: problem } : null);
        }}
      >PNG</button>
      <button
        disabled={!sceneReady}
        data-testid="export-4k-render-btn"
        aria-label="Export 4K viewport image 3840x2160 PNG"
        onClick={() => {
          const scope = currentInteractionScope();
          if (!scope) return;
          const res = api.current?.render4k(scope, sunConfig);
          if (res?.ok) {
            setRender4kNotice(res.summary);
            setNavigationErrorState(null);
          } else if (res?.error) {
            setNavigationErrorState({ projectId: scope.projectId, value: res.error });
          }
        }}
      >4K viewport image</button>
      <button
        type="button"
        disabled={!sceneReady || (!project.walls.length && !project.slabs.length && !project.roofs.length)}
        data-testid="open-in-rich-3d-btn"
        aria-label="Open design in Rich 3D viewer with materials, glazing and shadows"
        title="Open this design in Visualise > 3D viewer with PBR materials, glass reflections, sky lighting and sun shadows"
        onClick={() => {
          try {
            const scene = buildDesignedScene(project);
            const studio = useStudio.getState();
            studio.setDesignedBuilding(scene);
            studio.setPane("model");
            setNavigationErrorState(null);
          } catch (err) {
            const raw = err instanceof Error ? err.message : "";
            const isRawSchema =
              (err instanceof Error && err.name === "ZodError") ||
              /^\s*[\[{]/.test(raw) ||
              /"code"\s*:\s*"too_big"/.test(raw);
            setNavigationErrorState({
              projectId: project.id,
              value: isRawSchema
                ? "This design exceeded the Rich 3D viewer geometry limit. Try hiding extra levels or simplifying the model."
                : raw || "Could not open design in the Rich 3D viewer.",
            });
          }
        }}
      >Rich 3D viewer</button>
      {sceneReady && siteView.button}
      {mode === "orbit" && <button type="button" className="arch-fold-tools"
        aria-expanded={!toolsFolded}
        onClick={() => { siteView.unfold(); setHiddenToolsFor(toolsFolded ? null : project.id); }}>
        {toolsFolded ? "Show tools" : "Hide tools"}
      </button>}
      {mode !== "orbit" && capture === "drag" && <button className="arch-capture" onClick={() => {
        const scope = currentInteractionScope();
        if (scope) void api.current?.capture(scope);
      }}>Capture mouse</button>}
    </div>
    <details className="px-3 py-1.5 text-xs" data-testid="sun-sky-panel">
      <summary className="cursor-pointer font-semibold">
        Sun &amp; sky lighting · {sunState.summary}
      </summary>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1">
          Date
          <input
            type="date"
            aria-label="Sun date"
            value={sunConfig.dateIso}
            onChange={(e) => setSunConfig((prev) => ({ ...prev, dateIso: e.target.value || "2026-06-21" }))}
          />
        </label>
        <label className="inline-flex items-center gap-1">
          Time ({String(Math.floor(sunConfig.hourLocal)).padStart(2, "0")}:{String(Math.round((sunConfig.hourLocal % 1) * 60)).padStart(2, "0")})
          <input
            type="range"
            aria-label="Sun local hour"
            min={6}
            max={18}
            step={0.5}
            value={sunConfig.hourLocal}
            onChange={(e) => setSunConfig((prev) => ({ ...prev, hourLocal: Number(e.target.value) }))}
          />
        </label>
        <label className="inline-flex items-center gap-1">
          Site
          <select
            aria-label="Site latitude preset"
            value={String(sunConfig.latitudeDeg)}
            onChange={(e) => setSunConfig((prev) => ({ ...prev, latitudeDeg: Number(e.target.value) }))}
          >
            {SITE_LATITUDE_PRESETS.map((site) => (
              <option key={site.label} value={String(site.latitudeDeg)}>{site.label}</option>
            ))}
          </select>
        </label>
        <label className="inline-flex items-center gap-1">
          North °
          <input
            type="number"
            aria-label="Project north offset degrees"
            style={{ width: "6ch" }}
            value={sunConfig.northAngleDeg}
            onChange={(e) => setSunConfig((prev) => ({ ...prev, northAngleDeg: Number(e.target.value) || 0 }))}
          />
        </label>
        <label className="inline-flex items-center gap-1">
          Glass
          <select
            aria-label="Design 3D glass style"
            data-testid="design-3d-glass-style"
            value={glassStyle}
            onChange={(e) => {
              const next = e.target.value as GlassStyleId;
              setGlassStyle(next);
              try {
                const cur = loadAppearance(window.localStorage, project.id);
                saveAppearance(window.localStorage, project.id, { ...cur, glassStyle: next });
              } catch { /* ignore storage errors */ }
            }}
          >
            {GLASS_STYLES.map((g) => (
              <option key={g.id} value={g.id}>{g.shortLabel}</option>
            ))}
          </select>
        </label>
        <label className="inline-flex items-center gap-1">
          Frame
          <select
            aria-label="Design 3D frame finish"
            data-testid="design-3d-frame-finish"
            value={frameFinish}
            onChange={(e) => {
              const next = e.target.value as FrameFinishId;
              setFrameFinish(next);
              try {
                const cur = loadAppearance(window.localStorage, project.id);
                saveAppearance(window.localStorage, project.id, { ...cur, frameFinish: next });
              } catch { /* ignore storage errors */ }
            }}
          >
            {FRAME_FINISHES.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </label>
      </div>
      {render4kNotice && <p className="mt-1 text-emerald-800" role="status" data-testid="render-4k-status">{render4kNotice}</p>}
    </details>
    {visibilityScopeMatches && <div data-testid="architect-model-visibility">
      <ModelVisibilityControls facets={visibilityFacets} value={visibility} disabled={!sceneReady} onChange={(next) => setVisibilityState({ projectId: project.id, revision: project.revision, value: next })} />
      <p className="px-3 text-xs text-muted" data-testid="architect-visibility-phase-limit">Lifecycle filters select before/proposed membership; they do not rebuild a separate before/proposed geometry model.</p>
      {visibilityFacets.some((facet) => facet.group === "layer") && <p className="px-3 text-xs text-muted" data-testid="architect-visibility-layer-limit">Layer filters hide the owning wall assembly because this viewer draws each wall as one solid.</p>}
      {!visibilitySaveWarning && <p className="px-3 text-xs text-muted" role="status" data-testid="architect-visibility-saved">Filters are saved on this device for project revision {project.revision}.</p>}
      {visibilitySaveWarning && <p className="px-3 text-xs text-muted" role="alert" data-testid="architect-visibility-save-warning">{visibilitySaveWarning}</p>}
    </div>}
    {sectionScopeMatches && <div data-testid="architect-model-sections">
      <ModelSectionControls value={section} bounds={sectionBounds} units="m" disabled={!sceneReady} onChange={(next) => setSectionState({ projectId: project.id, revision: project.revision, value: next })} />
      {!sectionSaveWarning && <p className="px-3 text-xs text-muted" role="status" data-testid="architect-section-saved">Section settings are saved on this device for project revision {project.revision}.</p>}
      {sectionSaveWarning && <p className="px-3 text-xs text-muted" role="alert">{sectionSaveWarning}</p>}
    </div>}
    {dcrColors && dcrColors.size > 0 && dcrCounts && (
      <section
        className="architect-lifecycle-legend architect-3d-dcr-legend"
        data-testid="architect-3d-dcr-legend"
        aria-label="Structural DCR heat-map legend"
        style={{ top: "54px", right: "12px", bottom: "auto", left: "auto", maxWidth: "min(320px, calc(100% - 24px))", background: "rgba(18, 28, 24, 0.92)", color: "#f4f6f2", border: "1px solid rgba(255,255,255,0.16)" }}
      >
        <header><strong style={{ color: "#f4f6f2" }}>X-Ray DCR Heat-Map</strong></header>
        <ul>
          <li><span className="architect-lifecycle-swatch" aria-hidden="true" style={{ backgroundColor: "#15803d" }} /><span>&lt;0.70 Safe</span><b>{dcrCounts.safe}</b></li>
          <li><span className="architect-lifecycle-swatch" aria-hidden="true" style={{ backgroundColor: "#d97706" }} /><span>0.70–0.95 High</span><b>{dcrCounts.warn}</b></li>
          <li><span className="architect-lifecycle-swatch" aria-hidden="true" style={{ backgroundColor: "#dc2626" }} /><span>&gt;0.95 Fail</span><b>{dcrCounts.fail}</b></li>
        </ul>
      </section>
    )}
    <section className="architect-lifecycle-legend" aria-label="Model lifecycle status legend" aria-description="Unassigned remains distinct. Counts are visible authored elements; void openings are excluded. Selected elements use the selection highlight. Colors affect display only." data-testid="architect-lifecycle-legend">
      <header><strong>Lifecycle by element</strong><button
        type="button"
        disabled={!sceneReady}
        aria-label="Toggle lifecycle colors"
        title={lifecycleColorsEnabled ? "Lifecycle colors on" : "Lifecycle colors off"}
        aria-pressed={lifecycleColorsEnabled}
        onClick={() => {
          const scope = currentInteractionScope();
          if (!scope) return;
          setLifecycleColorsState({
            projectId: scope.projectId,
            value: !lifecycleColorsEnabled,
          });
        }}
      >{lifecycleColorsEnabled ? "Colors on" : "Colors off"}</button></header>
      <ul>{LIFECYCLE_STATUSES.map((status) => <li key={status}>
        <span className="architect-lifecycle-swatch" aria-hidden="true" style={{ backgroundColor: LIFECYCLE_APPEARANCE[status].color }} />
        <span>{LIFECYCLE_APPEARANCE[status].label}</span><b>{lifecycleCounts[status]}</b>
      </li>)}</ul>
    </section>
    {mode !== "orbit" && <div className="architect-walk-overlay">
      {mode === "walk" && walkFloor && <p className="architect-3d-floor" role="status">Walking on {walkFloor}</p>}
      {mode === "walk" && <WalkDoorPrompt state={activeDoorState} onInteract={() => {
        const scope = currentInteractionScope();
        if (scope) api.current?.interactDoor(scope);
      }} />}
      {mode === "walk" && capture === "drag" && sceneReady && (
        <div className="walk-touch" role="group" aria-label="Walking controls">
          {(["KeyW", "KeyS"] as const).map(direction => (
            <button type="button" key={direction} {...walkHoldHandlers(down => {
              const scope = currentInteractionScope();
              if (scope) api.current?.holdWalk(scope, direction, down);
            })}>{direction === "KeyW" ? "Forward" : "Back"}</button>
          ))}
          <button type="button" onClick={() => {
            const scope = currentInteractionScope();
            if (scope) api.current?.stop(scope);
          }}>Exit walk</button>
        </div>
      )}
      <p className="architect-3d-caption">{mode === "walk" && capture === "drag"
        ? "Hold Forward or Back · Drag to look · WASD to move · E opens doors"
        : <>WASD move · {capture === "locked" ? "mouse look" : "drag to look · Capture mouse for free look"} · Shift faster · Esc or Orbit to exit{mode === "fly" ? " · Space/Ctrl altitude" : " · solid boundaries · E opens doors"}</>}</p>
    </div>}
    {navigationError && <p role="alert" className="architect-3d-caption">{navigationError}</p>}
    {walkPicker && <ArchitectWalkStart
      project={project}
      initialLevel={levelId}
      preferredLevel={walkPicker.preferredLevel}
      reason={walkPicker.reason}
      onClose={() => {
        if (scopeIsCurrentRef.current(walkPicker)) setWalkPickerState(null);
      }}
      onStart={(point) => {
        if (scopeIsCurrentRef.current(walkPicker)) setWalkFloorState({ projectId: project.id, value: `${project.levels.find((level) => level.id === point.level)?.name ?? "this floor"} · floor at ${point.elevation.toFixed(3)} m` });
        if (scopeIsCurrentRef.current(walkPicker)) navigate("walk", point);
      }}
    />}
  </div>;
}
