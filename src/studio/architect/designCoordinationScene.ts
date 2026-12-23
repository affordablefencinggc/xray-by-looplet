import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { ArchitectProject } from "./model.ts";
import { resolveServicePoint } from "./servicePoints.ts";
import type { RoutingSpec, parseServiceRoutingResult } from "./serviceRouting.ts";
import { buildProjectInteriorFitout, type RoomWalkTarget } from "./interiorStaging.ts";

export const MEP_TRADES = {
  hvac: "#168bff",
  electrical: "#ffb318",
  plumbing: "#20d7b8",
  fire: "#ff3541",
} as const;
export type MepTrade = keyof typeof MEP_TRADES;

export type RoutingResultLike = ReturnType<typeof parseServiceRoutingResult>;

export type ProjectedCallout = {
  id: string;
  trade: MepTrade | "obstacle";
  title: string;
  value: string;
  note: string;
  x: number;
  y: number;
  visible: boolean;
  blocked?: boolean;
};

export type DesignCoordinationDisplay = {
  project: ArchitectProject;
  spec: RoutingSpec;
  result: RoutingResultLike | null;
  levelId: string; // "all" or level.id
  shell: boolean;
  fitout: boolean;
  focus: MepTrade | null;
  dusk: boolean;
  labels: boolean;
};

// Coordinate convention: engine X -> Three X, engine Z (elevation) -> Three Y, engine Y (plan down) -> Three Z.
const toWorld = (p: readonly number[]) =>
  new T.Vector3((p[0] ?? 0) * 0.001, (p[2] ?? 0) * 0.001, (p[1] ?? 0) * 0.001);

function disposeObjectTree(root: T.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof T.Mesh || obj instanceof T.Line || obj instanceof T.LineSegments) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) m?.dispose();
    }
  });
}

function buildDesignMeshGroup(
  project: ArchitectProject,
  spec: RoutingSpec,
  result: RoutingResultLike | null,
  levelId: string,
  shell: boolean,
  fitout: boolean,
  focus: MepTrade | null,
  dusk: boolean,
): {
  group: T.Group;
  bounds: T.Box3;
  calloutAnchors: Array<{
    id: string;
    trade: MepTrade | "obstacle";
    title: string;
    value: string;
    note: string;
    world: T.Vector3;
    blocked?: boolean;
  }>;
} {
  const group = new T.Group();
  const bounds = new T.Box3();
  const calloutAnchors: Array<{
    id: string;
    trade: MepTrade | "obstacle";
    title: string;
    value: string;
    note: string;
    world: T.Vector3;
    blocked?: boolean;
  }> = [];

  const levelMap = new Map(project.levels.map((l) => [l.id, l]));
  const matchesLevel = (lid?: string) => levelId === "all" || !lid || lid === levelId;

  // 1. Slabs (real building floor plates)
  const slabMat = new T.MeshStandardMaterial({
    color: dusk ? "#1f3140" : "#d8dee4",
    roughness: 0.78,
    metalness: 0.14,
  });
  const slabEdgeMat = new T.LineBasicMaterial({
    color: dusk ? "#4ecdc4" : "#5a7688",
    transparent: true,
    opacity: dusk ? 0.42 : 0.55,
  });

  for (const slab of project.slabs) {
    if (!matchesLevel(slab.levelId) || slab.points.length < 3) continue;
    const elev = (levelMap.get(slab.levelId)?.elevation ?? 0) + (slab.offset ?? 0);
    const thick = Math.max(80, slab.thickness || 150) * 0.001;
    const shape = new T.Shape();
    slab.points.forEach((pt, idx) => {
      const x = pt[0] * 0.001;
      const z = pt[1] * 0.001;
      if (idx === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new T.Mesh(geo, slabMat.clone());
    mesh.position.y = elev * 0.001 - thick;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
    const edges = new T.LineSegments(new T.EdgesGeometry(geo), slabEdgeMat.clone());
    edges.position.copy(mesh.position);
    group.add(edges);
    bounds.expandByObject(mesh);
  }
  slabMat.dispose();
  slabEdgeMat.dispose();

  // 2. Walls (architectural translucent cutaway when shell=true so MEP runs shine through cleanly)
  if (shell) {
    for (const wall of project.walls) {
      if (!matchesLevel(wall.levelId)) continue;
      const elev = (levelMap.get(wall.levelId)?.elevation ?? 0) * 0.001;
      const h = Math.max(0.5, (wall.height || 2700) * 0.001);
      const thick = Math.max(
        0.09,
        (wall.layers.reduce((sum, l) => sum + (l.thickness || 0), 0) || 150) * 0.001,
      );
      const ax = wall.a[0] * 0.001;
      const az = wall.a[1] * 0.001;
      const bx = wall.b[0] * 0.001;
      const bz = wall.b[1] * 0.001;
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.02) continue;
      const geo = new T.BoxGeometry(len, h, thick);
      const mat = new T.MeshPhysicalMaterial({
        color: dusk ? "#2a4154" : "#cfd7df",
        roughness: 0.35,
        metalness: 0.12,
        transparent: true,
        opacity: dusk ? 0.24 : 0.28,
        depthWrite: false,
      });
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set((ax + bx) * 0.5, elev + h * 0.5, (az + bz) * 0.5);
      mesh.rotation.y = -Math.atan2(bz - az, bx - ax);
      group.add(mesh);

      const wire = new T.LineSegments(
        new T.EdgesGeometry(geo),
        new T.LineBasicMaterial({
          color: dusk ? "#73a7c4" : "#64748b",
          transparent: true,
          opacity: dusk ? 0.36 : 0.42,
        }),
      );
      wire.position.copy(mesh.position);
      wire.rotation.copy(mesh.rotation);
      group.add(wire);
      bounds.expandByObject(mesh);
    }
  }

  // 3. Structural Columns & Beams (highlighted in amber-bronze so duct/pipe clearances read immediately)
  for (const col of project.columns ?? []) {
    if (!matchesLevel(col.levelId)) continue;
    const elev = (levelMap.get(col.levelId)?.elevation ?? 0) * 0.001;
    const h = Math.max(0.5, (col.heightMm || 2700) * 0.001);
    const w = Math.max(0.1, (col.widthMm || 200) * 0.001);
    const d = Math.max(0.1, (col.depthMm || 200) * 0.001);
    const geo = new T.BoxGeometry(w, h, d);
    const mat = new T.MeshStandardMaterial({
      color: dusk ? "#708596" : "#8b9aa8",
      roughness: 0.52,
      metalness: 0.35,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(col.center[0] * 0.001, elev + h * 0.5, col.center[1] * 0.001);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    bounds.expandByObject(mesh);
  }

  for (const beam of project.beams ?? []) {
    if (!matchesLevel(beam.levelId)) continue;
    const elev = (levelMap.get(beam.levelId)?.elevation ?? 0) * 0.001;
    const beamZ = elev + (beam.elevationMm || 2400) * 0.001;
    const w = Math.max(0.1, (beam.widthMm || 200) * 0.001);
    const depth = Math.max(0.12, (beam.depthMm || 300) * 0.001);
    const ax = beam.a[0] * 0.001;
    const az = beam.a[1] * 0.001;
    const bx = beam.b[0] * 0.001;
    const bz = beam.b[1] * 0.001;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05) continue;
    const geo = new T.BoxGeometry(len, depth, w);
    const mat = new T.MeshStandardMaterial({
      color: "#d97736",
      emissive: "#5c2708",
      emissiveIntensity: dusk ? 0.35 : 0.12,
      roughness: 0.45,
      metalness: 0.38,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set((ax + bx) * 0.5, beamZ - depth * 0.5, (az + bz) * 0.5);
    mesh.rotation.y = -Math.atan2(bz - az, bx - ax);
    mesh.castShadow = true;
    group.add(mesh);
    bounds.expandByObject(mesh);
  }

  // 4. Placed Design Service Points (glowing fixture beacons)
  for (const sp of project.servicePoints ?? []) {
    if (!matchesLevel(sp.levelId)) continue;
    try {
      const resolved = resolveServicePoint(project, sp);
      const px = resolved.position[0] * 0.001;
      const pz = resolved.position[1] * 0.001;
      const py = (resolved.baseZMm + Math.max(250, resolved.meshHeightMm * 0.5)) * 0.001;
      const geo = new T.SphereGeometry(0.11, 14, 12);
      const mat = new T.MeshStandardMaterial({
        color: "#67f5d4",
        emissive: "#10b981",
        emissiveIntensity: dusk ? 0.85 : 0.35,
        roughness: 0.25,
        metalness: 0.3,
      });
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set(px, py, pz);
      group.add(mesh);
      bounds.expandByPoint(mesh.position);
    } catch {
      // Ignore unresolvable service point during preview
    }
  }

  // 5. Manual Routing Obstacles
  for (const obs of spec.obstacles) {
    const a = toWorld(obs.box[0]);
    const b = toWorld(obs.box[1]);
    const dim = b.clone().sub(a).max(new T.Vector3(0.05, 0.05, 0.05));
    const mid = a.clone().lerp(b, 0.5);
    const geo = new T.BoxGeometry(dim.x, dim.y, dim.z);
    const mat = new T.MeshStandardMaterial({
      color: "#ff5c47",
      emissive: "#7a1414",
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.62,
      roughness: 0.4,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.position.copy(mid);
    group.add(mesh);
    bounds.expandByObject(mesh);
    calloutAnchors.push({
      id: `obs-${obs.id}`,
      trade: "obstacle",
      title: `Obstacle · ${obs.id}`,
      value: `${Math.round(dim.x * 1000)}×${Math.round(dim.z * 1000)} mm`,
      note: "Keep-out zone",
      world: mid.clone(),
    });
  }

  // 6. Routing Zone Bounds Wireframe (subtle dashed architectural envelope)
  const zMin = toWorld(spec.bounds[0]);
  const zMax = toWorld(spec.bounds[1]);
  const zDim = zMax.clone().sub(zMin).max(new T.Vector3(0.2, 0.2, 0.2));
  const zMid = zMin.clone().lerp(zMax, 0.5);
  const zoneGeo = new T.BoxGeometry(zDim.x, zDim.y, zDim.z);
  const zoneWire = new T.LineSegments(
    new T.EdgesGeometry(zoneGeo),
    new T.LineBasicMaterial({
      color: dusk ? "#38bdf8" : "#0284c7",
      transparent: true,
      opacity: dusk ? 0.22 : 0.28,
    }),
  );
  zoneWire.position.copy(zMid);
  zoneGeo.dispose();
  group.add(zoneWire);
  bounds.expandByPoint(zMin);
  bounds.expandByPoint(zMax);

  // 7. Live Python-Routed 3D Pipes & Ducts (or Draft start -> end preview vectors before first Calculate)
  const solvedMap = new Map(result?.report.services.map((s) => [s.id, s]) ?? []);

  for (const svc of spec.services) {
    const trade = svc.trade as MepTrade;
    const hex = MEP_TRADES[trade] ?? "#20d7b8";
    const dimmed = focus !== null && focus !== trade;
    const opacity = dimmed ? 0.14 : 1;
    const solved = solvedMap.get(svc.id);
    const isDuct = trade === "hvac" || trade === "electrical";

    const pipeMat = new T.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: dimmed ? 0.04 : dusk ? 0.34 : 0.12,
      roughness: isDuct ? 0.34 : 0.26,
      metalness: isDuct ? 0.42 : 0.55,
      transparent: dimmed,
      opacity,
    });
    const collarMat = new T.MeshStandardMaterial({
      color: new T.Color(hex).multiplyScalar(0.45),
      roughness: 0.45,
      metalness: 0.6,
      transparent: dimmed,
      opacity,
    });

    const startW = toWorld(svc.start);
    const endW = toWorld(svc.end);

    if (solved && solved.status === "routed" && solved.points && solved.points.length >= 2) {
      const pts = solved.points.map((p) => toWorld([p[0], p[1], p[2]]));
      const sx = Math.max(0.055, svc.size[0] * 0.001);
      const sy = Math.max(0.055, svc.size[2] * 0.001);
      const sz = Math.max(0.055, svc.size[1] * 0.001);
      const radius = Math.max(0.032, Math.min(sx, sy, sz) * 0.5);

      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]!;
        const b = pts[i]!;
        const delta = b.clone().sub(a);
        const len = delta.length();
        if (len < 0.002) continue;
        const mid = a.clone().lerp(b, 0.5);

        if (isDuct) {
          const dx = Math.abs(delta.x) > 0.002 ? len + sx : sx;
          const dy = Math.abs(delta.y) > 0.002 ? len + sy : sy;
          const dz = Math.abs(delta.z) > 0.002 ? len + sz : sz;
          const seg = new T.Mesh(new T.BoxGeometry(dx, dy, dz), pipeMat.clone());
          seg.position.copy(mid);
          seg.castShadow = true;
          group.add(seg);
          // Collar ring at midpoint of longer segments
          if (len > 0.9) {
            const cGeo =
              Math.abs(delta.x) >= Math.abs(delta.z) && Math.abs(delta.x) >= Math.abs(delta.y)
                ? new T.BoxGeometry(0.045, sy + 0.035, sz + 0.035)
                : Math.abs(delta.z) >= Math.abs(delta.y)
                  ? new T.BoxGeometry(sx + 0.035, sy + 0.035, 0.045)
                  : new T.BoxGeometry(sx + 0.035, 0.045, sz + 0.035);
            const collar = new T.Mesh(cGeo, collarMat.clone());
            collar.position.copy(mid);
            group.add(collar);
          }
        } else {
          const cylGeo = new T.CylinderGeometry(radius, radius, len, 14);
          const cyl = new T.Mesh(cylGeo, pipeMat.clone());
          cyl.position.copy(mid);
          cyl.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.clone().normalize());
          cyl.castShadow = true;
          group.add(cyl);
          // Elbow joint sphere at vertex
          const joint = new T.Mesh(new T.SphereGeometry(radius * 1.18, 12, 10), collarMat.clone());
          joint.position.copy(b);
          group.add(joint);
        }
      }

      // Terminal caps at start and end
      for (const term of [pts[0]!, pts.at(-1)!]) {
        const cap = new T.Mesh(new T.SphereGeometry(Math.max(0.075, radius * 1.35), 14, 12), pipeMat.clone());
        cap.position.copy(term);
        group.add(cap);
      }

      const midIdx = Math.floor(pts.length / 2);
      const anchorPt = pts[midIdx - 1]!.clone().lerp(pts[midIdx]!, 0.5);
      calloutAnchors.push({
        id: svc.id,
        trade,
        title: `${trade.toUpperCase()} · ${svc.id}`,
        value: `${(solved.lengthMm ?? 0).toLocaleString("en-AU")} mm`,
        note: solved.bends ? `${solved.bends} ${solved.bends === 1 ? "bend" : "bends"}` : "Straight run",
        world: anchorPt,
      });
    } else if (solved && solved.status === "blocked") {
      // Blocked terminals marked clearly with high-visibility warning nodes + dashed line
      for (const term of [startW, endW]) {
        const marker = new T.Mesh(
          new T.OctahedronGeometry(0.16, 0),
          new T.MeshStandardMaterial({
            color: "#ff4757",
            emissive: "#ff1e38",
            emissiveIntensity: 0.75,
            roughness: 0.25,
          }),
        );
        marker.position.copy(term);
        group.add(marker);
      }
      const lineGeo = new T.BufferGeometry().setFromPoints([startW, endW]);
      const line = new T.Line(
        lineGeo,
        new T.LineDashedMaterial({ color: "#ff5c6c", dashSize: 0.25, gapSize: 0.18 }),
      );
      line.computeLineDistances();
      group.add(line);
      calloutAnchors.push({
        id: svc.id,
        trade,
        title: `${trade.toUpperCase()} · ${svc.id}`,
        value: "Blocked",
        note: solved.reason ?? "No clear path",
        world: startW.clone().lerp(endW, 0.5),
        blocked: true,
      });
    } else {
      // Unsolved draft guide line + terminal pins
      const draftLineGeo = new T.BufferGeometry().setFromPoints([startW, endW]);
      const draftLine = new T.Line(
        draftLineGeo,
        new T.LineDashedMaterial({
          color: hex,
          dashSize: 0.28,
          gapSize: 0.2,
          transparent: true,
          opacity: dimmed ? 0.12 : 0.72,
        }),
      );
      draftLine.computeLineDistances();
      group.add(draftLine);
      for (const term of [startW, endW]) {
        const pin = new T.Mesh(new T.SphereGeometry(0.095, 12, 10), pipeMat.clone());
        pin.position.copy(term);
        group.add(pin);
      }
      calloutAnchors.push({
        id: svc.id,
        trade,
        title: `${trade.toUpperCase()} · ${svc.id}`,
        value: "Draft",
        note: "Click Route in Python",
        world: startW.clone().lerp(endW, 0.5),
      });
    }

    pipeMat.dispose();
    collarMat.dispose();
  }

  // 7. Illustrative room-aware interior fit-out (same visual kit as OfficeViewport, excluded from takeoff)
  if (fitout) {
    const staged = buildProjectInteriorFitout(project, levelId, dusk);
    if (staged.itemCount > 0) {
      group.add(staged.group);
    }
  }

  // Fallback bounds if completely empty project
  if (bounds.isEmpty()) {
    bounds.set(new T.Vector3(0, 0, 0), new T.Vector3(10, 3, 8));
  }

  return { group, bounds, calloutAnchors };
}

export function createDesignCoordinationScene(
  canvas: HTMLCanvasElement,
  onCallouts: (items: ProjectedCallout[]) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(40, 1.6, 0.1, 400);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.49;

  const hemi = new T.HemisphereLight("#c9e7ff", "#1a2833", 1.15);
  const key = new T.DirectionalLight("#fff5e6", 1.85);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  const rim = new T.DirectionalLight("#5bc8ff", 0.65);
  scene.add(hemi, key, rim);

  const grid = new T.GridHelper(48, 48, "#2d5a68", "#1a303c");
  grid.position.y = -0.02;
  scene.add(grid);

  let contentGroup: T.Group | null = null;
  let calloutAnchors: Array<{
    id: string;
    trade: MepTrade | "obstacle";
    title: string;
    value: string;
    note: string;
    world: T.Vector3;
    blocked?: boolean;
  }> = [];
  let currentBounds = new T.Box3(new T.Vector3(0, 0, 0), new T.Vector3(10, 3, 8));
  let hasFitted = false;
  let showLabels = true;
  let rafId = 0;
  let disposed = false;

  // First-person Step-Inside walkthrough state (WASD + drag to look, same feel as OfficeViewport)
  let walking = false;
  let walkYaw = 0;
  let walkPitch = 0;
  let walkFloorY = 0;
  let draggingLook = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  const pressedKeys = new Set<string>();
  const euler = new T.Euler(0, 0, 0, "YXZ");
  let lastFrameTs = performance.now();

  const applyWalkOrientation = () => {
    euler.set(walkPitch, walkYaw, 0, "YXZ");
    camera.quaternion.setFromEuler(euler);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (!walking || e.button !== 0) return;
    draggingLook = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!walking || !draggingLook) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    walkYaw -= dx * 0.0045;
    walkPitch = Math.max(-1.15, Math.min(1.15, walkPitch - dy * 0.0038));
    applyWalkOrientation();
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!draggingLook) return;
    draggingLook = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!walking) return;
    if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      pressedKeys.add(e.code);
      e.preventDefault();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    pressedKeys.delete(e.code);
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  const resize = () => {
    const rect = canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect?.width ?? canvas.clientWidth ?? 800));
    const h = Math.max(240, Math.round(rect?.height ?? canvas.clientHeight ?? 520));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  const fitCamera = () => {
    const center = new T.Vector3();
    const size = new T.Vector3();
    currentBounds.getCenter(center);
    currentBounds.getSize(size);
    const span = Math.max(5, size.length());
    controls.target.copy(center);
    camera.position.set(center.x + span * 0.92, center.y + span * 0.72, center.z + span * 1.02);
    key.position.set(center.x + span * 1.1, center.y + span * 1.5, center.z + span * 0.9);
    rim.position.set(center.x - span * 0.9, center.y + span * 0.7, center.z - span * 0.8);
    grid.position.set(center.x, currentBounds.min.y - 0.02, center.z);
    controls.update();
  };

  const projectCallouts = () => {
    if (!showLabels || calloutAnchors.length === 0) {
      onCallouts([]);
      return;
    }
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const projected: ProjectedCallout[] = [];
    for (const item of calloutAnchors.slice(0, 12)) {
      const v = item.world.clone().project(camera);
      const visible = v.z >= -1 && v.z <= 1 && v.x >= -0.96 && v.x <= 0.96 && v.y >= -0.9 && v.y <= 0.9;
      let px = Math.round(((v.x + 1) * 0.5) * w);
      let py = Math.round(((1 - v.y) * 0.5) * h);
      // Gentle vertical de-overlap so floating callouts remain readable when routes cross
      for (let pass = 0; pass < 4; pass++) {
        const hit = projected.find(
          (other) => other.visible && Math.abs(other.x - px) < 150 && Math.abs(other.y - py) < 46,
        );
        if (!hit) break;
        py = hit.y - 48 < 44 ? hit.y + 48 : hit.y - 48;
      }
      px = Math.max(84, Math.min(w - 84, px));
      py = Math.max(46, Math.min(h - 14, py));
      projected.push({
        id: item.id,
        trade: item.trade,
        title: item.title,
        value: item.value,
        note: item.note,
        x: px,
        y: py,
        visible,
        blocked: item.blocked,
      });
    }
    onCallouts(projected);
  };

  let lastCalloutEmit = 0;
  const loop = (ts: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.08, Math.max(0.001, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    if (walking) {
      const forward = (pressedKeys.has("KeyW") || pressedKeys.has("ArrowUp") ? 1 : 0) -
        (pressedKeys.has("KeyS") || pressedKeys.has("ArrowDown") ? 1 : 0);
      const strafe = (pressedKeys.has("KeyD") || pressedKeys.has("ArrowRight") ? 1 : 0) -
        (pressedKeys.has("KeyA") || pressedKeys.has("ArrowLeft") ? 1 : 0);
      if (forward !== 0 || strafe !== 0) {
        const speed = 2.6 * dt;
        const dirF = new T.Vector3(-Math.sin(walkYaw), 0, -Math.cos(walkYaw));
        const dirR = new T.Vector3(Math.cos(walkYaw), 0, -Math.sin(walkYaw));
        camera.position.addScaledVector(dirF, forward * speed);
        camera.position.addScaledVector(dirR, strafe * speed);
        camera.position.y = walkFloorY + 1.62;
      }
    } else {
      controls.update();
    }
    renderer.render(scene, camera);
    if (ts - lastCalloutEmit > 80) {
      lastCalloutEmit = ts;
      projectCallouts();
    }
  };

  const ro = new ResizeObserver(resize);
  if (canvas.parentElement) ro.observe(canvas.parentElement);
  resize();
  rafId = requestAnimationFrame(loop);

  return {
    update(display: DesignCoordinationDisplay) {
      showLabels = display.labels;
      scene.background = new T.Color(display.dusk ? "#0b1721" : "#e9eff5");
      hemi.intensity = display.dusk ? 0.95 : 1.35;
      key.intensity = display.dusk ? 1.65 : 2.1;
      grid.visible = !walking;

      if (contentGroup) {
        scene.remove(contentGroup);
        disposeObjectTree(contentGroup);
        contentGroup = null;
      }

      const built = buildDesignMeshGroup(
        display.project,
        display.spec,
        display.result,
        display.levelId,
        display.shell,
        display.fitout,
        display.focus,
        display.dusk,
      );
      contentGroup = built.group;
      currentBounds = built.bounds;
      calloutAnchors = built.calloutAnchors;
      scene.add(contentGroup);

      if (!hasFitted) {
        hasFitted = true;
        fitCamera();
      }
      renderer.render(scene, camera);
      projectCallouts();
    },
    stepInside(target: RoomWalkTarget) {
      walking = true;
      controls.enabled = false;
      grid.visible = false;
      walkFloorY = target.floorY;
      camera.fov = 62;
      camera.updateProjectionMatrix();
      camera.position.set(target.eye[0], target.eye[1], target.eye[2]);
      const look = new T.Vector3(target.lookAt[0], target.lookAt[1], target.lookAt[2]);
      const dir = look.sub(camera.position).normalize();
      walkYaw = Math.atan2(-dir.x, -dir.z);
      walkPitch = Math.asin(Math.max(-0.85, Math.min(0.85, dir.y)));
      applyWalkOrientation();
      renderer.render(scene, camera);
    },
    exitWalk() {
      walking = false;
      draggingLook = false;
      pressedKeys.clear();
      controls.enabled = true;
      grid.visible = true;
      camera.fov = 40;
      camera.updateProjectionMatrix();
      fitCamera();
      renderer.render(scene, camera);
    },
    fit: fitCamera,
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      ro.disconnect();
      controls.dispose();
      if (contentGroup) {
        scene.remove(contentGroup);
        disposeObjectTree(contentGroup);
      }
      grid.geometry.dispose();
      const gMat = Array.isArray(grid.material) ? grid.material : [grid.material];
      gMat.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
