import { useEffect, useRef } from "react";
import * as T from "three";
import { SURFACE_APPEARANCES, surfaceMaterialKey } from './surfaceAppearance';
import { useState } from "react";
import { useStudio } from "../store";
import { createFirstPersonNavigation } from "../FirstPersonNavigation";
import { attachOrbitKeyboard } from "../orbitKeyboard";
import { composeDesignPng, designImageFooter, designImageName } from "./designImage";
import { BLANK_VIEW_MESSAGE, canvasIsBlank } from "../canvasBlank";
import type { NavigationMode } from "../navigationMovement";
import type { WalkStart } from "../WalkStartDialog";
import { ArchitectWalkStart } from "./ArchitectWalkStart";
import { createWalkCollisionWorld, type WalkCollisionWorld } from "../walkCollision";
import { ROOF_BLOCKS_START_MESSAGE, ROOF_KIND, roofBlocksWalkStart } from "./walkLevels";
import { createWalkDoors, type WalkDoorState } from "../WalkDoors";
import { WalkDoorPrompt } from "../WalkDoorPrompt";
import { createFirstPersonArm } from "../FirstPersonArm";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { wallSolids, roofElevationAt, roofFaces, roofTrims, slabHasSlope, slabPolygonsWithVoids, slabTopElevationAt, stairFootprint, stairMetrics, type Polygon } from "./geometry";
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
    ...(project.columns ?? []).map((c) => ({ id: c.id, facets: facetsFor("wall", "Columns", c.lifecycle?.status) })),
    ...(project.beams ?? []).map((b) => ({ id: b.id, facets: facetsFor("wall", "Beams", b.lifecycle?.status) })),
    ...(project.balustrades ?? []).map((b) => ({ id: b.id, facets: facetsFor("opening", "Balustrades", b.lifecycle?.status) })),
  ];
}

function architectModelBounds(project: ArchitectProject): ModelBounds {
  const planPoints = [
    ...project.walls.flatMap((wall) => [wall.a, wall.b]),
    ...project.slabs.flatMap((slab) => slab.points),
    ...project.roofs.flatMap((roof) => roof.points),
    ...(project.columns ?? []).map((col) => col.center),
  ];
  const x = planPoints.map((point) => point[0] / 1000), z = planPoints.map((point) => point[1] / 1000);
  const levels: ArchitectProject["levels"] = project.levels.length ? project.levels : [{ id: "section-fallback", name: "Ground", elevation: 0, height: 2700 }];
  const slabElevRange = (slab: ArchitectProject["slabs"][number]) => {
    const lvlElev = levels.find((level) => level.id === slab.levelId)?.elevation ?? 0;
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
    ...project.walls.map((wall) => ((levels.find((level) => level.id === wall.levelId)?.elevation ?? 0) + wall.height) / 1000),
    ...project.slabs.map((slab) => slabElevRange(slab).max),
    ...(project.columns ?? []).map((col) => ((levels.find((level) => level.id === col.levelId)?.elevation ?? 0) + col.heightMm) / 1000),
    ...project.roofs.map((roof) => ((levels.find((level) => level.id === roof.levelId)?.elevation ?? 0) + roof.offset + roof.eaves + roof.fasciaHeight) / 1000),
    ...levels.map((level) => (level.elevation + level.height) / 1000),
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
    return g;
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
  g.computeVertexNormals();
  return g;
}
export function Architect3D({
  project,
  levelId,
  selected,
  onSelect,
  roofVisible,
  fitToken,
}: {
  project: ArchitectProject;
  levelId: string;
  selected: string | null;
  onSelect: (id: string) => void;
  roofVisible: boolean;
  fitToken: number;
}) {
  const [sceneScope, setSceneScope] = useState<Architect3DScope | null>(null);
  const [modeState, setModeState] = useState<ProjectScoped<NavigationMode> | null>(null);
  const [captureState, setCaptureState] = useState<ProjectScoped<"locked" | "drag" | null> | null>(null);
  const [walkPickerState, setWalkPickerState] = useState<Architect3DScope | null>(null);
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
      update: (scope: Architect3DScope, p: ArchitectProject, l: string, s: string | null, r: boolean, lifecycleColors: boolean, visibility: ModelVisibility, section: ModelSection) => boolean;
      fit: (scope: Architect3DScope) => boolean;
      navigate: (scope: Architect3DScope, mode: "fly" | "walk", start?: WalkStart) => Promise<void>;
      capture: (scope: Architect3DScope) => Promise<boolean>;
      stop: (scope: Architect3DScope) => boolean;
      interactDoor: (scope: Architect3DScope) => boolean;
      png: (scope: Architect3DScope) => string | null;
      applySun: (input: SunSkyInput) => void;
      render4k: (scope: Architect3DScope, input: SunSkyInput) => { ok: boolean; width: number; height: number; summary: string; error?: string };
    } | null>(null),
    pick = useRef({ projectId: project.id, onSelect });
  pick.current = { projectId: project.id, onSelect };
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
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.domElement.setAttribute("aria-label", "Live architectural 3D model");
    renderer.domElement.setAttribute("role", "application");
    el.appendChild(renderer.domElement);
    const scene = new T.Scene();
    scene.background = new T.Color("#e4e6e9");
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
    let roofBlocksStart: ((start: WalkStart) => boolean) | null = null;
    let doors: ReturnType<typeof createWalkDoors> | null = null;
    let arm: ReturnType<typeof createFirstPersonArm> | null = null;
    let currentDoorState: WalkDoorState | null = null;
    let currentSceneScope: Architect3DScope | null = null;
    let visibleEntityIds = new Set<string>();
    const navigationBounds = new T.Box3();
    let floorElevation = 0;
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
        renderer.render(scene, camera);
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
          controls.target.copy(camera.position).addScaledVector(camera.getWorldDirection(new T.Vector3()), 3);
          controls.update();
        }
        setModeState({ projectId: scope.projectId, value: next });
      },
    });
    const fit = (scope: Architect3DScope) => {
      if (!sceneIsCurrent(scope)) return false;
      navigation?.stop();
      const b = new T.Box3().setFromObject(group);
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
    const clear = () => {
      group.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) m.dispose();
        }
      });
      group.clear();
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
    ) {
      if (!scopeIsCurrentRef.current(scope)) return false;
      const priorSceneScope = currentSceneScope;
      currentSceneScope = scope;
      navigation?.stop();
      doors?.dispose(); doors = null; walkWorld = null; roofBlocksStart = null; currentDoorState = null;
      clear();
      visibleEntityIds = visibleObjectIds(architectVisibilityObjects(p), visibility);
      const solids: T.Mesh[] = [], supports: T.Mesh[] = [];
      const doorLeaves: Parameters<typeof createWalkDoors>[0]["doors"][number][] = [];
      const mesh = (g: T.BufferGeometry, id: string, color: string, opacity = 1, roughness = 0.7, metalness = opacity < 1 ? 0.1 : 0, lifecycleStatus?: LifecycleStatus | null) => {
        const visibleColor = id === s
          ? "#bd7053"
          : showLifecycleColors && lifecycleStatus !== null
            ? LIFECYCLE_APPEARANCE[lifecycleStatus ?? "unassigned"].color
            : color;
        const material = new T.MeshStandardMaterial({
            color: visibleColor,
            roughness,
            metalness,
            opacity,
            transparent: opacity < 1,
            depthWrite: opacity === 1,
            side: T.DoubleSide,
          }),
          m = new T.Mesh(g, material);
        m.userData.entityId = id;
        m.visible = visibleEntityIds.has(id);
        m.castShadow = opacity === 1;
        m.receiveShadow = true;
        group.add(m);
        solids.push(m);
        return m;
      };
      const wallsById = new Map(p.walls.map((wall) => [wall.id, wall]));
      for (const solid of wallSolids(p).filter(
        (w) => w.kind !== "void" && (l === "all" || w.levelId === l),
      ))
        for (const poly of solid.polygons) {
          const wall = wallsById.get(solid.wallId);
          const layerColor =
            solid.hatch === "brick"
              ? "#a87058"
              : solid.hatch === "timber"
                ? "#c9b38f"
                : solid.hatch === "concrete"
                  ? "#b6b8b3"
                  : solid.hatch === "insulation"
                    ? "#d8d1a8"
                    : "#e6e2d8";
          mesh(
            extrude(poly, solid.bottom, solid.top, solid.topAt),
            solid.wallId,
            layerColor,
            1,
            solid.hatch === "brick" ? 0.85 : 0.72,
            0,
            wall?.lifecycle?.status,
          );
        }
      for (const slab of p.slabs.filter((s) => l === "all" || s.levelId === l)) {
        const levelElev = (p.levels.find((lv) => lv.id === slab.levelId) ?? p.levels[0]!).elevation;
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
        for (const polyRings of slabPolygonsWithVoids(slab, p)) {
          supports.push(
            mesh(
              extrude(polyRings, elevation - slab.thickness, elevation, topAt, bottomAt),
              slab.id,
              appearance.color,
              appearance.opacity,
              appearance.roughness,
              appearance.metalness,
              slab.lifecycle?.status,
            ),
          );
        }
      }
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
      for (const o of p.openings) {
        if (o.kind === "void") continue; // Wall solids retain the cut; there is no fixture or interactive leaf.
        const w = wallsById.get(o.wallId)!;
        if (l !== "all" && w.levelId !== l) continue;
        const y = p.levels.find((l) => l.id === w.levelId)!.elevation + o.sill,
          d = unit(w.a, w.b),
          a = add(w.a, mul(d, o.offset - o.width / 2)),
          b = add(a, mul(d, o.width));
        const oType = effectiveOpeningType(o);
        const panels = effectivePanelCount(o);
        const glazed = isOpeningGlazed(o);
        beam(a, add(a, mul(d, 40)), y, o.height, wallThickness(w), o.id, "#58666b", 1, o.lifecycle?.status);
        beam(add(b, mul(d, -40)), b, y, o.height, wallThickness(w), o.id, "#58666b", 1, o.lifecycle?.status);
        beam(a, b, y + o.height - 40, 40, wallThickness(w), o.id, "#58666b", 1, o.lifecycle?.status);
        if (oType === "cased-opening") {
          // Open walk-through cased opening — no leaf or glazing
        } else if (o.kind === "window" || glazed) {
          if (o.kind === "window") {
            beam(a, b, y, 40, wallThickness(w), o.id, "#58666b", 1, o.lifecycle?.status);
          } else {
            // Sliding/stacker/bifold sill track
            beam(a, b, y, 25, wallThickness(w), o.id, "#4c585d", 1, o.lifecycle?.status);
          }
          const count = Math.max(1, panels);
          for (let k = 1; k < count; k++) {
            const mPt = add(a, mul(d, (o.width * k) / count));
            beam(add(mPt, mul(d, -18)), add(mPt, mul(d, 18)), y + 30, o.height - 70, Math.min(48, wallThickness(w)), o.id, "#58666b", 1, o.lifecycle?.status);
          }
          beam(
            add(a, mul(d, 40)),
            add(b, mul(d, -40)),
            y + (o.kind === "window" ? 40 : 25),
            o.height - (o.kind === "window" ? 80 : 65),
            14,
            o.id,
            "#8cc0cf",
            0.42,
            null,
          );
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
      }
      // CR-07: 3D Skylights, Roof Windows & Operable Louvred Sunroofs pitched flush on roof plane
      if (roofs)
        for (const sk of (p.skylights ?? []).filter((item) => l === "all" || item.levelId === l)) {
          const lvl = p.levels.find((lv) => lv.id === sk.levelId) ?? p.levels[0]!;
          const ang = ((sk.angleDeg ?? 0) * Math.PI) / 180;
          const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
          const hw = sk.width / 2, hl = sk.length / 2;
          const corners: Point[] = [
            [sk.center[0] - dx * hw - nx * hl, sk.center[1] - dy * hw - ny * hl],
            [sk.center[0] + dx * hw - nx * hl, sk.center[1] + dy * hw - ny * hl],
            [sk.center[0] + dx * hw + nx * hl, sk.center[1] + dy * hw + ny * hl],
            [sk.center[0] - dx * hw + nx * hl, sk.center[1] - dy * hw + ny * hl],
          ];
          const zAt = (pt: Point) => (lvl.elevation + (roofElevationAt(p, sk.levelId, pt, 300) ?? lvl.height) + 45) / 1000;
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
          // Frame curb perimeter
          for (let i = 0; i < 4; i++) {
            const cA = corners[i]!, cB = corners[(i + 1) % 4]!;
            const avgZ = (zAt(cA) + zAt(cB)) * 500;
            beam(cA, cB, avgZ - 35, 70, 55, sk.id, "#3c474c", 1, sk.lifecycle?.status);
          }
        }
      // CR-10: 3D Stairs, Columns, Beams & Balustrades
      for (const st of (p.stairs ?? []).filter((item) => l === "all" || item.levelId === l)) {
        const lvlElev = p.levels.find((lv) => lv.id === st.levelId)?.elevation ?? 0;
        const fp = stairFootprint(st);
        const metrics = stairMetrics(st);
        for (let i = 0; i < metrics.riserCount; i++) {
          const t0 = i / metrics.riserCount, t1 = (i + 1) / metrics.riserCount;
          const stepQuad: Point[] = [
            [fp[0]![0] + (fp[1]![0] - fp[0]![0]) * t0, fp[0]![1] + (fp[1]![1] - fp[0]![1]) * t0],
            [fp[0]![0] + (fp[1]![0] - fp[0]![0]) * t1, fp[0]![1] + (fp[1]![1] - fp[0]![1]) * t1],
            [fp[3]![0] + (fp[2]![0] - fp[3]![0]) * t1, fp[3]![1] + (fp[2]![1] - fp[3]![1]) * t1],
            [fp[3]![0] + (fp[2]![0] - fp[3]![0]) * t0, fp[3]![1] + (fp[2]![1] - fp[3]![1]) * t0],
          ];
          supports.push(mesh(extrude([stepQuad], lvlElev + i * metrics.riserHeightMm, lvlElev + (i + 1) * metrics.riserHeightMm), st.id, "#b59168", 1, 0.72, 0, st.lifecycle?.status));
        }
      }
      for (const col of (p.columns ?? []).filter((item) => l === "all" || item.levelId === l)) {
        const lvlElev = p.levels.find((lv) => lv.id === col.levelId)?.elevation ?? 0;
        const hw = col.widthMm / 2, hd = col.depthMm / 2;
        const g =
          col.shape === "round"
            ? (() => {
                const cyl = new T.CylinderGeometry(hw / 1000, hw / 1000, col.heightMm / 1000, 20);
                cyl.translate(col.center[0] / 1000, (lvlElev + col.heightMm / 2) / 1000, col.center[1] / 1000);
                return cyl;
              })()
            : extrude(
                [[[col.center[0] - hw, col.center[1] - hd], [col.center[0] + hw, col.center[1] - hd], [col.center[0] + hw, col.center[1] + hd], [col.center[0] - hw, col.center[1] + hd]]],
                lvlElev,
                lvlElev + col.heightMm,
              );
        mesh(g, col.id, col.shape.startsWith("steel") ? "#586875" : "#8d867c", 1, 0.55, col.shape.startsWith("steel") ? 0.5 : 0.05, col.lifecycle?.status);
      }
      for (const bm of (p.beams ?? []).filter((item) => l === "all" || item.levelId === l)) {
        const lvlElev = (p.levels.find((lv) => lv.id === bm.levelId)?.elevation ?? 0) + bm.elevationMm;
        beam(bm.a, bm.b, lvlElev, bm.depthMm, bm.widthMm, bm.id, "#586875", 1, bm.lifecycle?.status);
      }
      for (const bal of (p.balustrades ?? []).filter((item) => l === "all" || item.levelId === l)) {
        const lvlElev = (p.levels.find((lv) => lv.id === bal.levelId)?.elevation ?? 0) + (bal.offsetMm ?? 0);
        beam(bal.a, bal.b, lvlElev, bal.heightMm, bal.style === "glass" ? 16 : 45, bal.id, bal.style === "glass" ? "#8cc0cf" : "#4b555c", bal.style === "glass" ? 0.42 : 1, bal.lifecycle?.status);
      }
      if (roofs)
        for (const r of p.roofs.filter((r) => l === "all" || r.levelId === l)) {
          const y = p.levels.find((l) => l.id === r.levelId)!.elevation + r.offset;
          for (const f of roofFaces(r)) {
            const positions = [];
            for (let i = 1; i < f.points.length - 1; i++)
              for (const k of [0, i, i + 1])
                positions.push(
                  f.points[k][0] / 1000,
                  (y + f.heights[k]) / 1000,
                  f.points[k][1] / 1000,
                );
            const g = new T.BufferGeometry();
            g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
            g.computeVertexNormals();
            mesh(g, r.id, "#677175", 1, 0.7, 0, r.lifecycle?.status).userData.kind = ROOF_KIND;
            const crease = new T.LineSegments(
              new T.EdgesGeometry(g, 15),
              new T.LineBasicMaterial({ color: "#b4bdbb", transparent: true, opacity: 0.55 }),
            );
            crease.userData.entityId = r.id;
            crease.visible = visibleEntityIds.has(r.id);
            group.add(crease);
          }
        }
      if (roofs)
        for (const r of p.roofs.filter((r) => l === "all" || r.levelId === l)) {
          const y = p.levels.find((l) => l.id === r.levelId)!.elevation + r.offset;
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
      const sectionData = modelSectionPlanes(section);
      const clipping = threeSectionPlanes(section);
      const sourceMeshes = group.children.filter((object): object is T.Mesh => object instanceof T.Mesh && !object.userData.sectionCap);
      let sectionCapCount = 0;
      for (const object of group.children) {
        const materials = object instanceof T.Mesh || object instanceof T.LineSegments
          ? Array.isArray(object.material) ? object.material : [object.material]
          : [];
        for (const material of materials) { material.clippingPlanes = clipping; material.clipShadows = true; material.needsUpdate = true; }
      }
      if (sectionData.length) for (const object of sourceMeshes) {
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
          group.add(cap);
          sectionCapCount++;
        }
      }
      const b = new T.Box3().setFromObject(group);
      walkWorld = createWalkCollisionWorld({ solids: () => solids, supports: () => supports });
      roofBlocksStart = (start) => roofBlocksWalkStart({ solids, supports, feet: new T.Vector3(start.x, start.elevation, start.z) });
      doors = createWalkDoors({
        doors: doorLeaves,
        camera,
        canvas: renderer.domElement,
        solids: () => solids,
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
      renderer.domElement.dataset.meshCount = String(group.children.length);
      renderer.domElement.dataset.sectionCapCount = String(sectionCapCount);
      renderer.domElement.dataset.selected = s ?? "";
      renderer.domElement.dataset.lifecycleColors = showLifecycleColors ? "on" : "off";
      const renderedIds = new Set<string>();
      for (const object of group.children) if (object.visible && typeof object.userData.entityId === "string") renderedIds.add(object.userData.entityId);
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
    let down = [0, 0];
    const pointerDown = (e: PointerEvent) => {
        down = [e.clientX, e.clientY];
      },
      pointerUp = (e: PointerEvent) => {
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
        const hit = ray.intersectObjects(group.children).find((candidate) => candidate.object.visible && typeof candidate.object.userData.entityId === "string" && visibleEntityIds.has(candidate.object.userData.entityId));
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
      update,
      fit,
      navigate: (scope, mode, start) =>
        sceneIsCurrent(scope)
          ? navigation!.start(mode, start).catch((error) => {
              // A walk start the roof alone refuses says so, instead of the plain "no clear landing".
              if (mode === "walk" && start && roofBlocksStart?.(start)) throw Error(ROOF_BLOCKS_START_MESSAGE);
              throw error;
            })
          : Promise.reject(Error("The active project changed before navigation could start.")),
      capture: (scope) =>
        sceneIsCurrent(scope)
          ? navigation!.capture()
          : Promise.resolve(false),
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
        renderer.render(scene, camera);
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
      // CR-16: Apply real astronomical sun direction, shadows, and sky tone
      applySun: (input: SunSkyInput) => {
        const s = computeSunPosition(input);
        const box = new T.Box3().setFromObject(group);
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
          renderer.render(scene, camera);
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
      detachKeyboard();
      navigation?.dispose();
      doors?.dispose();
      arm?.dispose();
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      clear();
      ground.geometry.dispose();
      groundMat.dispose();
      gradeGrid.geometry.dispose();
      const gradeMats = Array.isArray(gradeGrid.material) ? gradeGrid.material : [gradeGrid.material];
      for (const m of gradeMats) m.dispose();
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
    );
    if (updated && scopeIsCurrentRef.current(scope)) setSceneScope(scope);
  }, [project, levelId, selected, roofVisible, lifecycleColorsState, visibility, section]);
  useEffect(() => {
    const scope = createArchitect3DScope(project, scopeGeneration.current);
    if (scopeIsCurrentRef.current(scope)) api.current?.fit(scope);
  }, [fitToken, project]);
  useEffect(() => {
    api.current?.applySun(sunConfig);
  }, [sunConfig, sceneScope]);
  const activeSceneScope = architect3DScopedStateForProject(sceneScope, project.id);
  const sceneReady = Boolean(activeSceneScope && scopeIsCurrentRef.current(activeSceneScope));
  const mode = architect3DScopedStateForProject(modeState, project.id)?.value ?? "orbit";
  const capture = architect3DScopedStateForProject(captureState, project.id)?.value ?? null;
  const walkFloor = architect3DScopedStateForProject(walkFloorState, project.id)?.value ?? null;
  const walkPicker = architect3DScopedStateForProject(walkPickerState, project.id);
  const navigationError = architect3DScopedStateForProject(navigationErrorState, project.id)?.value ?? null;
  const activeDoorState = architect3DScopedStateForProject(doorState, project.id)?.value ?? null;
  const lifecycleColorsEnabled =
    architect3DScopedStateForProject(lifecycleColorsState, project.id)?.value ?? true;
  function currentInteractionScope() {
    return activeSceneScope && scopeIsCurrentRef.current(activeSceneScope)
      ? activeSceneScope
      : null;
  }
  function navigate(next: "fly" | "walk", start?: WalkStart) {
    const scope = currentInteractionScope();
    if (!scope) return;
    setWalkPickerState(null);
    setNavigationErrorState(null);
    void navigateArchitect3DInScope(
      scope,
      (candidate) => scopeIsCurrentRef.current(candidate),
      () =>
        api.current?.navigate(scope, next, start) ??
        Promise.reject(Error("The 3D viewer is not ready for this project.")),
      (error) => {
        if (scopeIsCurrentRef.current(scope))
          setNavigationErrorState({
            projectId: scope.projectId,
            value: error instanceof Error ? error.message : String(error),
          });
      },
    );
  }
  const lifecycleCounts = lifecycleElementCounts(project, levelId, roofVisible);
  return <div className="architect-3d">
    <div
      className="architect-3d-render"
      ref={host}
      aria-busy={!sceneReady}
      aria-hidden={!sceneReady}
      style={sceneReady ? undefined : { visibility: "hidden" }}
    />
    <div className="arch-navigation" aria-label="Architectural 3D navigation">
      <button
        disabled={!sceneReady}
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
      {mode !== "orbit" && capture === "drag" && <button onClick={() => {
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
      <p className="architect-3d-caption">WASD move · {capture === "locked" ? "mouse look" : "drag to look · Capture mouse for free look"} · Shift faster · Esc or Orbit to exit{mode === "fly" ? " · Space/Ctrl altitude" : " · solid boundaries · E opens doors"}</p>
    </div>}
    {navigationError && <p role="alert" className="architect-3d-caption">{navigationError}</p>}
    {walkPicker && <ArchitectWalkStart
      project={project}
      initialLevel={levelId}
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
