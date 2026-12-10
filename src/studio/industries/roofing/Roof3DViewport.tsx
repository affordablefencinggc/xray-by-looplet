import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Point2D, Point3D, Roof3DFace, RoofTakeoffSummary } from "./roofGeometry.ts";
import { computeRoofFaceBattenPositions } from "./flashingSchedules.ts";

export type Roof3DMode = "solid" | "framing" | "wireframe" | "exploded";
export type RoofBattenType = "bluescope-tophat-40mm" | "timber-batten";

export interface Roof3DViewportProps {
  takeoff: RoofTakeoffSummary;
  selectedFaceId?: string | null;
  onSelectFace?: (faceId: string | null) => void;
  height?: number;
  initialMode?: Roof3DMode;
  battenType?: RoofBattenType;
  battenSpacingMm?: number;
  eavesOverhangMm?: number;
  showSpeedbrace?: boolean;
  jurisdiction?: "AU" | "NZ";
  onBattenTypeChange?: (next: RoofBattenType) => void;
  onBattenSpacingChange?: (nextMm: number) => void;
  onEavesOverhangChange?: (nextMm: number) => void;
  onSpeedbraceChange?: (next: boolean) => void;
  title?: string;
}

const EDGE_HEX: Record<string, number> = {
  hip: 0xf59e0b,
  valley: 0x06b6d4,
  ridge: 0xa855f7,
  eave: 0x10b981,
  rake: 0xf43f5e,
  boundary: 0xaea493,
  abutment: 0x3b82f6,
};

const WALL_HEIGHT_M = 2.7;

/** Convert Z-up roof coordinates (m) to Y-up Three.js world coordinates (m) lifted to wall plate height. */
function toWorld(p: Point3D, zOffset = 0): THREE.Vector3 {
  return new THREE.Vector3(p[0], p[2] + WALL_HEIGHT_M + zOffset, -p[1]);
}

/** Map a 2D unfolded face coordinate (u, v) back to 3D roof space [x, y, z]. */
function fromUnfolded2D(face: Roof3DFace, u: number, v: number, normalOffsetM = 0): Point3D {
  const { origin, uAxis, vAxis } = face.unfolded2D;
  const n = face.normal;
  return [
    origin[0] + u * uAxis[0] + v * vAxis[0] + n[0] * normalOffsetM,
    origin[1] + u * uAxis[1] + v * vAxis[1] + n[1] * normalOffsetM,
    origin[2] + u * uAxis[2] + v * vAxis[2] + n[2] * normalOffsetM,
  ];
}

/**
 * Intersect a constant-coordinate line (axis === "u" -> u = c, axis === "v" -> v = c)
 * against a simple (possibly non-convex) 2D polygon and return clipped interior segments.
 */
function clipLineToPolygon2D(
  poly: readonly Point2D[],
  axis: "u" | "v",
  coord: number
): Array<[Point2D, Point2D]> {
  const hits: number[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const aMain = axis === "u" ? a[0] : a[1];
    const bMain = axis === "u" ? b[0] : b[1];
    const aCross = axis === "u" ? a[1] : a[0];
    const bCross = axis === "u" ? b[1] : b[0];
    if ((aMain <= coord && bMain > coord) || (bMain <= coord && aMain > coord)) {
      const t = (coord - aMain) / (bMain - aMain);
      hits.push(aCross + t * (bCross - aCross));
    }
  }
  hits.sort((x, y) => x - y);
  const segs: Array<[Point2D, Point2D]> = [];
  for (let i = 0; i + 1 < hits.length; i += 2) {
    const c0 = hits[i];
    const c1 = hits[i + 1];
    if (c1 - c0 < 0.08) continue;
    if (axis === "u") {
      segs.push([
        [coord, c0],
        [coord, c1],
      ]);
    } else {
      segs.push([
        [c0, coord],
        [c1, coord],
      ]);
    }
  }
  return segs;
}

/** Point-in-polygon test in 2D (even-odd ray cast; works for convex & concave polygons). */
function pointInPoly2D(poly: readonly Point2D[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Clip an arbitrary 2D segment (p0 -> p1) against a simple polygon, returning interior sub-segments. */
function clipSegmentToPolygon2D(
  poly: readonly Point2D[],
  p0: Point2D,
  p1: Point2D
): Array<[Point2D, Point2D]> {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const ts: number[] = [0, 1];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const denom = dx * ey - dy * ex;
    if (Math.abs(denom) < 1e-9) continue;
    const t = ((a[0] - p0[0]) * ey - (a[1] - p0[1]) * ex) / denom;
    const u = ((a[0] - p0[0]) * dy - (a[1] - p0[1]) * dx) / denom;
    if (t > 1e-6 && t < 1 - 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
      ts.push(t);
    }
  }
  ts.sort((a, b) => a - b);
  const segs: Array<[Point2D, Point2D]> = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    const t0 = ts[i];
    const t1 = ts[i + 1];
    if (t1 - t0 < 1e-4) continue;
    const tm = (t0 + t1) * 0.5;
    const mx = p0[0] + tm * dx;
    const my = p0[1] + tm * dy;
    if (pointInPoly2D(poly, mx, my)) {
      const q0: Point2D = [p0[0] + t0 * dx, p0[1] + t0 * dy];
      const q1: Point2D = [p0[0] + t1 * dx, p0[1] + t1 * dy];
      if (Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) >= 0.45) {
        segs.push([q0, q1]);
      }
    }
  }
  return segs;
}

/** Build a rectangular timber/steel structural member box oriented along segment a -> b. */
function createMemberMesh(
  a: THREE.Vector3,
  b: THREE.Vector3,
  widthM: number,
  depthM: number,
  material: THREE.Material
): THREE.Mesh | null {
  const dir = new THREE.Vector3().subVectors(b, a);
  const length = dir.length();
  if (length < 0.03) return null;
  const geom = new THREE.BoxGeometry(widthM, depthM, length);
  const mesh = new THREE.Mesh(geom, material);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  mesh.position.copy(mid);
  const upHint = Math.abs(dir.clone().normalize().y) > 0.96
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 1, 0);
  const m = new THREE.Matrix4().lookAt(b, a, upHint);
  mesh.quaternion.setFromRotationMatrix(m);
  return mesh;
}

/**
 * Build a true extruded BlueScope 40mm Steel Top-Hat (Ω-profile) roof batten
 * seated flush on the sloped timber rafters with its flat crest supporting the sheeting.
 */
function createTopHatBattenMesh(
  a: THREE.Vector3,
  b: THREE.Vector3,
  slopeNormalWorld: THREE.Vector3,
  material: THREE.Material
): THREE.Mesh | null {
  const axisZ = new THREE.Vector3().subVectors(b, a);
  const length = axisZ.length();
  if (length < 0.04) return null;
  axisZ.normalize();

  // True Ω top-hat cross-section (76mm overall flange width × 40mm height, slight visual gauge for crisp WebGL framing)
  const shape = new THREE.Shape();
  const fw = 0.042; // half outer flange width
  const bw = 0.025; // half inner web base width
  const cw = 0.017; // half top crest width
  const h = 0.042;  // 40mm Topspan profile height
  const t = 0.006;  // visible steel flange/web gauge in 3D

  shape.moveTo(-fw, 0);
  shape.lineTo(-bw, 0);
  shape.lineTo(-cw, h);
  shape.lineTo(cw, h);
  shape.lineTo(bw, 0);
  shape.lineTo(fw, 0);
  shape.lineTo(fw, t);
  shape.lineTo(bw + t * 0.6, t);
  shape.lineTo(cw + t * 0.5, h + t);
  shape.lineTo(-cw - t * 0.5, h + t);
  shape.lineTo(-bw - t * 0.6, t);
  shape.lineTo(-fw, t);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.copy(a);

  // Build orthonormal frame: Z = batten run (a -> b), Y = slope normal (up out of roof plane), X = Y × Z
  const axisY = slopeNormalWorld.clone().normalize();
  const axisX = new THREE.Vector3().crossVectors(axisY, axisZ).normalize();
  const correctedY = new THREE.Vector3().crossVectors(axisZ, axisX).normalize();
  const basis = new THREE.Matrix4().makeBasis(axisX, correctedY, axisZ);
  mesh.quaternion.setFromRotationMatrix(basis);
  return mesh;
}

/** Build a triangulated 3D mesh for any planar (convex or non-convex) roof face. */
function createRoofFaceGeometry(face: Roof3DFace, normalOffsetM: number): THREE.BufferGeometry {
  const pts2 = face.unfolded2D.vertices2D.map(([u, v]) => new THREE.Vector2(u, v));
  const triangles = THREE.ShapeUtils.triangulateShape(pts2, []);
  const positions: number[] = [];
  const worldVerts = face.unfolded2D.vertices2D.map(([u, v]) =>
    toWorld(fromUnfolded2D(face, u, v, normalOffsetM))
  );
  for (const [i0, i1, i2] of triangles) {
    const v0 = worldVerts[i0];
    const v1 = worldVerts[i1];
    const v2 = worldVerts[i2];
    positions.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/** Intersect two 2D lines defined by point + direction; fallback to midpoint if nearly parallel. */
function intersectLines2D(
  p1: [number, number],
  d1: [number, number],
  p2: [number, number],
  d2: [number, number]
): [number, number] {
  const det = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(det) < 1e-6) {
    return [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5];
  }
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const t = (dx * d2[1] - dy * d2[0]) / det;
  return [p1[0] + t * d1[0], p1[1] + t * d1[1]];
}

export function Roof3DViewport({
  takeoff,
  selectedFaceId = null,
  onSelectFace,
  height = 460,
  initialMode = "framing",
  battenType: controlledBattenType,
  battenSpacingMm: controlledBattenSpacingMm,
  eavesOverhangMm: controlledEavesOverhangMm,
  showSpeedbrace: controlledShowSpeedbrace,
  jurisdiction = "AU",
  onBattenTypeChange,
  onBattenSpacingChange,
  onEavesOverhangChange,
  onSpeedbraceChange,
  title = "Interactive Three.js 3D Roof Structural & Cladding Model",
}: Roof3DViewportProps) {
  const isNz = jurisdiction === "NZ";
  const mountRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const boundsRef = useRef<{ center: THREE.Vector3; radius: number }>({
    center: new THREE.Vector3(0, 2.5, 0),
    radius: 10,
  });

  const [mode, setMode] = useState<Roof3DMode>(initialMode);
  const [showRafters, setShowRafters] = useState(true);
  const [showBattens, setShowBattens] = useState(true);
  const [localShowSpeedbrace, setLocalShowSpeedbrace] = useState(true);
  const [localBattenType, setLocalBattenType] = useState<RoofBattenType>("bluescope-tophat-40mm");
  const [localBattenSpacingMm, setLocalBattenSpacingMm] = useState<number>(900);
  const [localEavesOverhangMm, setLocalEavesOverhangMm] = useState<number>(450);
  const [webglError, setWebglError] = useState<string | null>(null);

  const showSpeedbrace = controlledShowSpeedbrace ?? localShowSpeedbrace;
  const setShowSpeedbrace = (next: boolean) => {
    setLocalShowSpeedbrace(next);
    onSpeedbraceChange?.(next);
  };

  const battenType = controlledBattenType ?? localBattenType;
  const battenSpacingMm = Math.min(900, Math.max(450, controlledBattenSpacingMm ?? localBattenSpacingMm));
  const eavesOverhangMm = Math.min(1200, Math.max(450, controlledEavesOverhangMm ?? localEavesOverhangMm));
  const setBattenType = (next: RoofBattenType) => {
    setLocalBattenType(next);
    onBattenTypeChange?.(next);
  };
  const setBattenSpacing = (nextMm: number) => {
    const clamped = Math.min(900, Math.max(450, nextMm));
    setLocalBattenSpacingMm(clamped);
    onBattenSpacingChange?.(clamped);
  };
  const setEavesOverhang = (nextMm: number) => {
    const clamped = Math.min(1200, Math.max(450, nextMm));
    setLocalEavesOverhangMm(clamped);
    onEavesOverhangChange?.(clamped);
  };

  const setCameraPreset = (preset: "iso" | "plan" | "front") => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const { center, radius } = boundsRef.current;
    const dist = Math.max(radius * 2.15, 11);
    if (preset === "iso") {
      cam.position.set(center.x + dist * 0.72, center.y + dist * 0.56, center.z + dist * 0.76);
    } else if (preset === "plan") {
      cam.position.set(center.x, center.y + dist * 1.35, center.z + 0.01);
    } else {
      cam.position.set(center.x, center.y + dist * 0.22, center.z + dist * 1.15);
    }
    ctrl.target.copy(center);
    ctrl.update();
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : "WebGL unavailable");
      return;
    }
    setWebglError(null);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const width = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, height);
    renderer.setSize(width, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeeeee8);

    const camera = new THREE.PerspectiveCamera(40, width / h, 0.1, 400);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.49;
    controlsRef.current = controls;

    // Warm Architectural Studio Lighting
    scene.add(new THREE.HemisphereLight(0xfaf8f3, 0x7a6f5f, mode === "wireframe" ? 0.9 : 1.15));
    const sun = new THREE.DirectionalLight(0xfffbeb, mode === "wireframe" ? 0.6 : 1.35);
    sun.position.set(16, 26, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xe8dfd0, 0.45);
    rim.position.set(-14, 10, -16);
    scene.add(rim);

    // Architectural metric grid & ground plane (warm drafting linen — zero dark-navy)
    const grid = new THREE.GridHelper(36, 36, 0xb8afa0, 0xd8d2c7);
    grid.position.y = 0;
    scene.add(grid);

    if (mode !== "wireframe") {
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(60, 60),
        new THREE.ShadowMaterial({ opacity: 0.14 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = 0.002;
      ground.receiveShadow = true;
      scene.add(ground);
    }

    const root = new THREE.Group();
    scene.add(root);

    const framingOffsetY = mode === "exploded" ? 0.75 : 0;
    const sheetingOffsetY = mode === "exploded" ? 2.15 : 0;

    // 1. Building Wall Envelope recessed INWARD by exact eavesOverhangM (450mm+ Australian truss overhang!)
    const wallGroup = new THREE.Group();
    const eaveEdges = takeoff.edges.filter((e) => e.kind === "eave");
    const overhangM = eavesOverhangMm / 1000;
    const faceById = new Map(takeoff.faces.map((f) => [f.id, f]));

    const wallMat = new THREE.MeshStandardMaterial({
      color: mode === "wireframe" ? 0x3b352c : 0xf4f0e8,
      roughness: 0.85,
      metalness: 0.05,
      transparent: true,
      opacity: mode === "wireframe" ? 0.16 : 0.82,
      side: THREE.DoubleSide,
    });
    const wallEdgeMat = new THREE.LineBasicMaterial({
      color: mode === "wireframe" ? 0x5c5347 : 0x6b6256,
      transparent: true,
      opacity: mode === "wireframe" ? 0.55 : 0.72,
    });
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0xa47148,
      roughness: 0.68,
    });
    const soffitMat = new THREE.MeshStandardMaterial({
      color: 0xe8e1d3,
      roughness: 0.8,
      transparent: true,
      opacity: mode === "solid" ? 0.85 : 0.22,
      side: THREE.DoubleSide,
    });

    // Compute exact inward offset line for every eave edge using its parent slope's horizontal inward normal
    type OffsetEave = {
      start: Point3D;
      end: Point3D;
      offsetPt: [number, number];
      dir: [number, number];
      inward: [number, number];
      riseAtWall: number;
    };
    const offsetEaves: OffsetEave[] = eaveEdges.map((edge) => {
      const f = faceById.get(edge.planeIds[0]);
      // Horizontal component of -face.normal points strictly INWARD into the building
      let ix = f ? -f.normal[0] : 0;
      let iy = f ? -f.normal[1] : 0;
      const inLen = Math.hypot(ix, iy);
      if (inLen > 1e-4) {
        ix /= inLen;
        iy /= inLen;
      } else {
        const ex = edge.end[0] - edge.start[0];
        const ey = edge.end[1] - edge.start[1];
        const el = Math.hypot(ex, ey) || 1;
        ix = -ey / el;
        iy = ex / el;
      }
      const dx = edge.end[0] - edge.start[0];
      const dy = edge.end[1] - edge.start[1];
      const dl = Math.hypot(dx, dy) || 1;
      const pitchRad = f ? (f.pitchDegrees * Math.PI) / 180 : 0.39;
      return {
        start: edge.start,
        end: edge.end,
        offsetPt: [edge.start[0] + ix * overhangM, edge.start[1] + iy * overhangM],
        dir: [dx / dl, dy / dl],
        inward: [ix, iy],
        riseAtWall: overhangM * Math.tan(pitchRad),
      };
    });

    // Helper: mitered inward offset point at any eave corner shared by two eave edges
    const ptKey = (p: Point3D) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
    const eavesAtCorner = new Map<string, OffsetEave[]>();
    for (const oe of offsetEaves) {
      const ks = ptKey(oe.start);
      const ke = ptKey(oe.end);
      eavesAtCorner.set(ks, [...(eavesAtCorner.get(ks) ?? []), oe]);
      eavesAtCorner.set(ke, [...(eavesAtCorner.get(ke) ?? []), oe]);
    }

    const resolveInsetCorner = (p: Point3D, oe: OffsetEave): [number, number] => {
      const incident = eavesAtCorner.get(ptKey(p)) ?? [oe];
      const other = incident.find((cand) => cand !== oe && Math.abs(cand.dir[0] * oe.dir[1] - cand.dir[1] * oe.dir[0]) > 0.1);
      if (other) {
        return intersectLines2D(oe.offsetPt, oe.dir, other.offsetPt, other.dir);
      }
      return [p[0] + oe.inward[0] * overhangM, p[1] + oe.inward[1] * overhangM];
    };

    for (const oe of offsetEaves) {
      const [wx0, wy0] = resolveInsetCorner(oe.start, oe);
      const [wx1, wy1] = resolveInsetCorner(oe.end, oe);
      // Wall double top plate sits beneath the truss heel at z = oe.riseAtWall - 0.14
      const plateZ = Math.max(0, oe.riseAtWall - 0.14);
      const aTop = toWorld([wx0, wy0, plateZ], 0);
      const bTop = toWorld([wx1, wy1, plateZ], 0);
      const aBot = new THREE.Vector3(aTop.x, 0, aTop.z);
      const bBot = new THREE.Vector3(bTop.x, 0, bTop.z);
      if (aBot.distanceTo(bBot) < 0.05) continue;

      const wallGeom = new THREE.BufferGeometry().setFromPoints([
        aBot, bBot, bTop,
        aBot, bTop, aTop,
      ]);
      wallGeom.computeVertexNormals();
      const wallMesh = new THREE.Mesh(wallGeom, wallMat);
      wallMesh.receiveShadow = true;
      wallGroup.add(wallMesh);

      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(wallGeom, 15), wallEdgeMat);
      wallGroup.add(outline);

      // Double 90x45 top wall plate clearly visible recessed 450mm+ behind the overhanging truss tails!
      const plate = createMemberMesh(aTop, bTop, 0.09, 0.09, plateMat);
      if (plate) wallGroup.add(plate);

      // Horizontal eaves soffit panel bridging recessed wall out to overhanging fascia tail
      const eaveA = toWorld(oe.start, -0.14);
      const eaveB = toWorld(oe.end, -0.14);
      const soffitY = Math.min(eaveA.y, aTop.y);
      const sA0 = new THREE.Vector3(aTop.x, soffitY, aTop.z);
      const sB0 = new THREE.Vector3(bTop.x, soffitY, bTop.z);
      const sA1 = new THREE.Vector3(eaveA.x, soffitY, eaveA.z);
      const sB1 = new THREE.Vector3(eaveB.x, soffitY, eaveB.z);
      const soffitGeom = new THREE.BufferGeometry().setFromPoints([
        sA0, sB0, sB1,
        sA0, sB1, sA1,
      ]);
      soffitGeom.computeVertexNormals();
      if (mode !== "wireframe") {
        wallGroup.add(new THREE.Mesh(soffitGeom, soffitMat));
      }
    }
    root.add(wallGroup);

    // 2. Timber Structural Roof Framing (Rafters, Jack Rafters, Battens, Hips, Valleys, Ridges)
    const framingGroup = new THREE.Group();
    framingGroup.position.y = framingOffsetY;

    const rafterMat = new THREE.MeshStandardMaterial({
      color: mode === "wireframe" ? 0xd97706 : 0xc68b53,
      roughness: 0.72,
      metalness: 0.05,
      wireframe: mode === "wireframe",
    });
    const battenMat = new THREE.MeshStandardMaterial({
      color:
        battenType === "bluescope-tophat-40mm"
          ? mode === "wireframe"
            ? 0x075985
            : 0xd8d2c7
          : mode === "wireframe"
            ? 0x6b6256
            : 0xe2be8a,
      roughness: battenType === "bluescope-tophat-40mm" ? 0.26 : 0.75,
      metalness: battenType === "bluescope-tophat-40mm" ? 0.8 : 0.05,
      wireframe: mode === "wireframe",
    });

    // Primary structural members along ridges, hips, valleys, rakes, eaves fascia
    for (const edge of takeoff.edges) {
      const col = EDGE_HEX[edge.kind] ?? 0xaea493;
      const a = toWorld(edge.start, -0.04);
      const b = toWorld(edge.end, -0.04);
      const isPrimary = edge.kind === "ridge" || edge.kind === "hip" || edge.kind === "valley";
      const memberMat = new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.45,
        metalness: 0.25,
        emissive: mode === "wireframe" ? col : 0x000000,
        emissiveIntensity: mode === "wireframe" ? 0.35 : 0,
      });
      const member = createMemberMesh(
        a,
        b,
        isPrimary ? 0.075 : 0.055,
        isPrimary ? 0.19 : 0.16,
        memberMat
      );
      if (member) {
        member.castShadow = true;
        framingGroup.add(member);
      }

      // High-contrast crisp CAD edge line above cladding
      const lineGeom = new THREE.BufferGeometry().setFromPoints([
        toWorld(edge.start, 0.045),
        toWorld(edge.end, 0.045),
      ]);
      const lineMat = new THREE.LineBasicMaterial({ color: col });
      const cadLine = new THREE.Line(lineGeom, lineMat);
      cadLine.position.y = sheetingOffsetY - framingOffsetY;
      framingGroup.add(cadLine);
    }

    // Clipped Common & Jack Rafters (every 0.60m) + Roof Battens (every <= 900mm) per face!
    const rafterLinesMat = new THREE.LineBasicMaterial({
      color: mode === "wireframe" ? 0x7c4a1d : 0x9a6332,
      transparent: true,
      opacity: mode === "wireframe" ? 0.9 : 0.65,
    });

    for (const face of takeoff.faces) {
      const poly2D = face.unfolded2D.vertices2D;
      if (poly2D.length < 3) continue;

      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;
      for (const [u, v] of poly2D) {
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }

      // Determine which 2D axis runs along horizontal eaves vs upslope rafter direction
      const uSlopeZ = Math.abs(face.unfolded2D.uAxis[2]);
      const vSlopeZ = Math.abs(face.unfolded2D.vAxis[2]);
      const rafterAxis: "u" | "v" = vSlopeZ >= uSlopeZ ? "u" : "v";
      const battenAxis: "u" | "v" = rafterAxis === "u" ? "v" : "u";

      if (showRafters) {
        const startC = (rafterAxis === "u" ? minU : minV) + 0.35;
        const endC = (rafterAxis === "u" ? maxU : maxV) - 0.15;
        const spacing = 0.6;
        for (let c = startC; c <= endC; c += spacing) {
          const segs = clipLineToPolygon2D(poly2D, rafterAxis, c);
          for (const [p0, p1] of segs) {
            const w0 = toWorld(fromUnfolded2D(face, p0[0], p0[1], -0.07));
            const w1 = toWorld(fromUnfolded2D(face, p1[0], p1[1], -0.07));
            if (mode === "wireframe") {
              framingGroup.add(
                new THREE.Line(new THREE.BufferGeometry().setFromPoints([w0, w1]), rafterLinesMat)
              );
            } else {
              const rafter = createMemberMesh(w0, w1, 0.045, 0.14, rafterMat);
              if (rafter) {
                rafter.castShadow = true;
                framingGroup.add(rafter);
              }
            }
          }
        }
      }

      if (showBattens) {
        const minB = battenAxis === "u" ? minU : minV;
        const maxB = battenAxis === "u" ? maxU : maxV;
        const battenAxisSlopeZ =
          battenAxis === "u" ? face.unfolded2D.uAxis[2] : face.unfolded2D.vAxis[2];
        const battenCoords = computeRoofFaceBattenPositions(
          minB,
          maxB,
          battenAxisSlopeZ,
          battenSpacingMm,
          0.12,
          0.11,
        );
        const slopeNormalWorld = new THREE.Vector3(face.normal[0], face.normal[2], -face.normal[1]).normalize();
        for (const c of battenCoords) {
          const segs = clipLineToPolygon2D(poly2D, battenAxis, c);
          for (const [p0, p1] of segs) {
            const w0 = toWorld(fromUnfolded2D(face, p0[0], p0[1], 0.0));
            const w1 = toWorld(fromUnfolded2D(face, p1[0], p1[1], 0.0));
            if (mode === "wireframe") {
              framingGroup.add(
                new THREE.Line(
                  new THREE.BufferGeometry().setFromPoints([w0, w1]),
                  new THREE.LineBasicMaterial({
                    color: battenType === "bluescope-tophat-40mm" ? 0x075985 : 0x6b6256,
                    transparent: true,
                    opacity: 0.8,
                  })
                )
              );
            } else if (battenType === "bluescope-tophat-40mm") {
              const topHat = createTopHatBattenMesh(w0, w1, slopeNormalWorld, battenMat);
              if (topHat) {
                topHat.castShadow = true;
                framingGroup.add(topHat);
              }
            } else {
              const batten = createMemberMesh(w0, w1, 0.035, 0.04, battenMat);
              if (batten) framingGroup.add(batten);
            }
          }
        }
      }

      // AS 4440:2004 (AU) §4.4 Permanent Top-Chord Diagonal Steel Speedbrace (30 x 0.8 mm @ 38 deg on plan)
      // Seated directly over the timber rafters (underneath the BlueScope Topspan 40 battens),
      // anchored from ridge/apex down to the recessed external wall top plate line on both sides of every ridge.
      if (showSpeedbrace) {
        const minAlong = rafterAxis === "u" ? minU : minV;
        const maxAlong = rafterAxis === "u" ? maxU : maxV;
        const minSlope = battenAxis === "u" ? minU : minV;
        const maxSlope = battenAxis === "u" ? maxU : maxV;
        const spanAlong = maxAlong - minAlong;
        const slopeLen = maxSlope - minSlope;
        const battenAxisSlopeZ =
          battenAxis === "u" ? face.unfolded2D.uAxis[2] : face.unfolded2D.vAxis[2];
        const eaveIsMin = battenAxisSlopeZ >= 0;
        const dir = eaveIsMin ? 1 : -1;
        const eaveCoord = eaveIsMin ? minSlope : maxSlope;
        const ridgeCoord = eaveIsMin ? maxSlope : minSlope;
        const pitchRad = (Math.max(10, Math.min(45, face.pitchDegrees)) * Math.PI) / 180;
        const wallSetbackSlope = Math.min(
          slopeLen * 0.3,
          Math.max(0.38, (eavesOverhangMm / 1000) / Math.max(0.5, Math.cos(pitchRad)))
        );
        const botAnchor = eaveCoord + dir * wallSetbackSlope;
        const topAnchor = ridgeCoord - dir * 0.14;
        const braceH = Math.abs(topAnchor - botAnchor);

        if (braceH >= 0.7 && spanAlong >= 1.5) {
          // 38 deg diagonal plan angle (strictly within AS 4440:2004 Australia 30-45 deg window)
          const dx = braceH / Math.tan((38 * Math.PI) / 180);
          const to2D = (along: number, slope: number): Point2D =>
            rafterAxis === "u" ? [along, slope] : [slope, along];

          const candidateStraps: Array<[Point2D, Point2D]> = [];
          const margin = Math.min(0.85, spanAlong * 0.12);
          candidateStraps.push([
            to2D(minAlong + margin, botAnchor),
            to2D(minAlong + margin + dx, topAnchor),
          ]);
          candidateStraps.push([
            to2D(maxAlong - margin, botAnchor),
            to2D(maxAlong - margin - dx, topAnchor),
          ]);
          if (spanAlong > dx * 1.85) {
            const mid = (minAlong + maxAlong) * 0.5;
            candidateStraps.push([
              to2D(mid - dx * 0.5, botAnchor),
              to2D(mid + dx * 0.5, topAnchor),
            ]);
            candidateStraps.push([
              to2D(mid + dx * 0.5, botAnchor),
              to2D(mid - dx * 0.5, topAnchor),
            ]);
          }

          const strapMat = new THREE.MeshStandardMaterial({
            color: 0xb91c1c,
            roughness: 0.32,
            metalness: 0.65,
          });
          const strapLineMat = new THREE.LineBasicMaterial({ color: 0xb91c1c });

          for (const [sp0, sp1] of candidateStraps) {
            const clipped = clipSegmentToPolygon2D(poly2D, sp0, sp1);
            for (const [c0, c1] of clipped) {
              const w0 = toWorld(fromUnfolded2D(face, c0[0], c0[1], -0.008));
              const w1 = toWorld(fromUnfolded2D(face, c1[0], c1[1], -0.008));
              if (mode === "wireframe") {
                framingGroup.add(
                  new THREE.Line(new THREE.BufferGeometry().setFromPoints([w0, w1]), strapLineMat)
                );
              } else {
                const strap = createMemberMesh(w0, w1, 0.052, 0.014, strapMat);
                if (strap) {
                  strap.castShadow = true;
                  framingGroup.add(strap);
                }
              }
            }
          }
        }
      }
    }
    root.add(framingGroup);

    // 3. Roof Cladding Sheeting Planes + Standing-Seam Rib Lines
    const sheetingGroup = new THREE.Group();
    sheetingGroup.position.y = sheetingOffsetY;
    const interactiveMeshes: THREE.Mesh[] = [];

    for (const face of takeoff.faces) {
      const isSelected = selectedFaceId === face.id;
      const geom = createRoofFaceGeometry(face, 0.032);
      const claddingMat = new THREE.MeshStandardMaterial({
        color: isSelected
          ? 0x0ea5e9
          : mode === "wireframe"
            ? 0x524c44
            : 0x4b6373,
        roughness: 0.48,
        metalness: 0.28,
        transparent: mode !== "solid",
        opacity:
          mode === "solid"
            ? 0.94
            : mode === "exploded"
              ? 0.88
              : mode === "framing"
                ? 0.26
                : 0.08,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geom, claddingMat);
      mesh.castShadow = mode === "solid" || mode === "exploded";
      mesh.receiveShadow = true;
      mesh.userData = { faceId: face.id };
      sheetingGroup.add(mesh);
      interactiveMeshes.push(mesh);

      // Standing-seam sheet rib lines every 0.762m (standard Colorbond cover width)
      const poly2D = face.unfolded2D.vertices2D;
      const uSlopeZ = Math.abs(face.unfolded2D.uAxis[2]);
      const vSlopeZ = Math.abs(face.unfolded2D.vAxis[2]);
      const ribAxis: "u" | "v" = vSlopeZ >= uSlopeZ ? "u" : "v";
      let minC = Infinity;
      let maxC = -Infinity;
      for (const [u, v] of poly2D) {
        const val = ribAxis === "u" ? u : v;
        if (val < minC) minC = val;
        if (val > maxC) maxC = val;
      }
      const ribMat = new THREE.LineBasicMaterial({
        color: mode === "wireframe" ? 0x6b6256 : 0x3b352c,
        transparent: true,
        opacity: mode === "framing" ? 0.25 : 0.45,
      });
      for (let c = minC + 0.38; c < maxC - 0.1; c += 0.762) {
        const segs = clipLineToPolygon2D(poly2D, ribAxis, c);
        for (const [p0, p1] of segs) {
          const w0 = toWorld(fromUnfolded2D(face, p0[0], p0[1], 0.04));
          const w1 = toWorld(fromUnfolded2D(face, p1[0], p1[1], 0.04));
          sheetingGroup.add(
            new THREE.Line(new THREE.BufferGeometry().setFromPoints([w0, w1]), ribMat)
          );
        }
      }
    }
    root.add(sheetingGroup);

    // Exploded assembly dashed alignment guides from wall corners -> framing -> sheeting
    if (mode === "exploded" && eaveEdges.length > 0) {
      const seenCorners = new Set<string>();
      const guideMat = new THREE.LineDashedMaterial({
        color: 0x0284c7,
        dashSize: 0.16,
        gapSize: 0.12,
        transparent: true,
        opacity: 0.65,
      });
      for (const edge of eaveEdges) {
        const key = `${edge.start[0].toFixed(2)},${edge.start[1].toFixed(2)}`;
        if (seenCorners.has(key)) continue;
        seenCorners.add(key);
        const basePt = toWorld(edge.start, 0);
        const topPt = basePt.clone().add(new THREE.Vector3(0, sheetingOffsetY, 0));
        const g = new THREE.BufferGeometry().setFromPoints([basePt, topPt]);
        const line = new THREE.Line(g, guideMat);
        line.computeLineDistances();
        root.add(line);
      }
    }

    // Fit camera to scene bounding sphere
    const box = new THREE.Box3().setFromObject(root);
    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    const center = sphere.center.clone();
    const radius = Math.max(sphere.radius, 4);
    boundsRef.current = { center, radius };

    const dist = Math.max(radius * 2.1, 11);
    camera.position.set(center.x + dist * 0.72, center.y + dist * 0.56, center.z + dist * 0.76);
    controls.target.copy(center);
    controls.update();

    // Pointer face click raycasting
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!onSelectFace) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length > 0) {
        const fid = hits[0].object.userData?.faceId as string | undefined;
        onSelectFace(fid === selectedFaceId ? null : fid ?? null);
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    // Resize observer
    const ro = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 280);
      const nh = Math.max(container.clientHeight, height);
      camera.aspect = w / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(w, nh);
    });
    ro.observe(container);

    let raf = 0;
    const renderLoop = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(renderLoop);
    };
    renderLoop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });
      renderer.dispose();
    };
  }, [takeoff, mode, showRafters, showBattens, showSpeedbrace, battenType, battenSpacingMm, eavesOverhangMm, selectedFaceId, height, onSelectFace]);

  return (
    <div
      data-roof-3d-viewport="true"
      style={{
        borderRadius: "10px",
        border: "1px solid var(--color-line, #d4cbb8)",
        overflow: "hidden",
        background: "#eeeee8",
        position: "relative",
      }}
    >
      {/* Top Studio Controls Bar — Warm Architectural Paper Chrome */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          padding: "8px 12px",
          background: "var(--color-context-surface, #faf8f3)",
          borderBottom: "1px solid var(--color-line, #d4cbb8)",
          color: "var(--color-ink, #1c1812)",
          fontSize: "12px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
          <strong style={{ fontSize: "12px", marginRight: "4px" }}>{title}</strong>
          {(
            [
              ["framing", "X-Ray Framing"],
              ["solid", "Solid + Framing"],
              ["wireframe", "3D Wireframe"],
              ["exploded", "Exploded"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-roof-3d-mode={id}
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              style={{
                padding: "4px 10px",
                borderRadius: "6px",
                border: "1px solid " + (mode === id ? "#1c1812" : "#d4cbb8"),
                background: mode === id ? "#1c1812" : "#ffffff",
                color: mode === id ? "#faf8f3" : "#1c1812",
                fontWeight: mode === id ? 600 : 500,
                cursor: "pointer",
                fontSize: "12px",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={showRafters}
              onChange={(e) => setShowRafters(e.target.checked)}
            />
            Timber Rafters @ 600
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={showBattens}
              onChange={(e) => setShowBattens(e.target.checked)}
            />
            {battenType === "bluescope-tophat-40mm" ? "BlueScope Top-Hat" : "Timber Battens"}
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
            <input
              type="checkbox"
              data-toggle-speedbrace="true"
              checked={showSpeedbrace}
              onChange={(e) => setShowSpeedbrace(e.target.checked)}
            />
            {isNz ? "NZS 3604:2011 Roof Bracing (30×0.8mm)" : "AS 4440 Speedbrace (30×0.8mm)"}
          </label>
          <select
            aria-label="Roof batten material"
            value={battenType}
            onChange={(e) => setBattenType(e.target.value as RoofBattenType)}
            style={{
              padding: "3px 6px",
              borderRadius: "5px",
              border: "1px solid #d4cbb8",
              background: "#ffffff",
              color: "#1c1812",
              fontSize: "12px",
            }}
          >
            <option value="bluescope-tophat-40mm">
              {isNz ? "40mm Steel Top-Hat (NZ)" : "BlueScope 40mm Steel Top-Hat (AU)"}
            </option>
            <option value="timber-batten">{isNz ? "SG8 Timber Purlin/Batten" : "MGP10 Timber Batten"}</option>
          </select>
          <select
            aria-label="Colorbond batten spacing"
            value={battenSpacingMm}
            onChange={(e) => setBattenSpacing(Number(e.target.value))}
            style={{
              padding: "3px 6px",
              borderRadius: "5px",
              border: "1px solid #d4cbb8",
              background: "#ffffff",
              color: "#1c1812",
              fontSize: "12px",
            }}
          >
            <option value={900}>{isNz ? "@ 900mm max (MRM COP)" : "@ 900mm max (Colorbond)"}</option>
            <option value={750}>{isNz ? "@ 750mm (High/Very High)" : "@ 750mm (End/High Wind)"}</option>
            <option value={600}>{isNz ? "@ 600mm (Extra High/SED)" : "@ 600mm (Cyclonic)"}</option>
          </select>
          <select
            aria-label="Truss eaves overhang"
            value={eavesOverhangMm}
            onChange={(e) => setEavesOverhang(Number(e.target.value))}
            style={{
              padding: "3px 6px",
              borderRadius: "5px",
              border: "1px solid #d4cbb8",
              background: "#ffffff",
              color: "#1c1812",
              fontSize: "12px",
            }}
          >
            <option value={450}>{isNz ? "Eaves 450mm (NZ Std)" : "Eaves 450mm (AU Std)"}</option>
            <option value={600}>Eaves 600mm</option>
            <option value={750}>Eaves 750mm</option>
            <option value={900}>Eaves 900mm</option>
          </select>
          <span style={{ opacity: 0.4 }}>|</span>
          {(["iso", "plan", "front"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCameraPreset(preset)}
              style={{
                padding: "3px 8px",
                borderRadius: "5px",
                border: "1px solid #d4cbb8",
                background: "#ffffff",
                color: "#1c1812",
                cursor: "pointer",
                fontSize: "12px",
                textTransform: "capitalize",
              }}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {/* WebGL Canvas Container */}
      <div
        ref={mountRef}
        style={{ width: "100%", height: `${height}px`, position: "relative" }}
      />

      {webglError && (
        <div style={{ padding: "16px", color: "#8f352f", fontSize: "12px" }} role="alert">
          3D WebGL renderer unavailable: {webglError}
        </div>
      )}

      {/* Bottom Legend & Orbit Hint */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          padding: "6px 12px",
          background: "var(--color-context-surface, #faf8f3)",
          borderTop: "1px solid var(--color-line, #d4cbb8)",
          color: "var(--color-muted, #6b6256)",
          fontSize: "12px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", color: "var(--color-ink, #1c1812)" }}>
          <span><b style={{ color: "#d97706" }}>■</b> Hip Rafters</span>
          <span><b style={{ color: "#0e7490" }}>■</b> Valley Troughs</span>
          <span><b style={{ color: "#7c3aed" }}>■</b> Ridge Beams</span>
          <span><b style={{ color: "#15803d" }}>■</b> Eaves / Fascia ({eavesOverhangMm}mm overhang)</span>
          <span><b style={{ color: "#c68b53" }}>■</b> {isNz ? "SG8 Timber Rafters" : "MGP10 Timber Rafters"}</span>
          <span>
            <b style={{ color: "#b91c1c" }}>■</b>{" "}
            {isNz ? "NZS 3604:2011 Diagonal Bracing (30×0.8mm @ 38°)" : "AS 4440 Diagonal Speedbrace (30×0.8mm @ 38°)"}
          </span>
          <span>
            <b style={{ color: battenType === "bluescope-tophat-40mm" ? "#6b6256" : "#e2be8a" }}>■</b>{" "}
            {battenType === "bluescope-tophat-40mm"
              ? isNz
                ? `40mm Steel Top-Hat Battens (@ ${battenSpacingMm}mm ≤ 900mm max)`
                : `BlueScope 40mm Steel Top-Hat Battens (@ ${battenSpacingMm}mm ≤ 900mm max)`
              : `Timber Battens (@ ${battenSpacingMm}mm)`}
          </span>
        </div>
        <span>Drag to orbit · Scroll to zoom · Right-drag to pan · Click roof face to inspect</span>
      </div>
    </div>
  );
}
