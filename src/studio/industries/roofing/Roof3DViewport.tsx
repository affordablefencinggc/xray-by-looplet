import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Point2D, Point3D, Roof3DFace, RoofTakeoffSummary } from "./roofGeometry.ts";

export type Roof3DMode = "solid" | "framing" | "wireframe" | "exploded";

export interface Roof3DViewportProps {
  takeoff: RoofTakeoffSummary;
  selectedFaceId?: string | null;
  onSelectFace?: (faceId: string | null) => void;
  height?: number;
  initialMode?: Roof3DMode;
  title?: string;
}

const EDGE_HEX: Record<string, number> = {
  hip: 0xf59e0b,
  valley: 0x06b6d4,
  ridge: 0xa855f7,
  eave: 0x10b981,
  rake: 0xf43f5e,
  boundary: 0x94a3b8,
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

export function Roof3DViewport({
  takeoff,
  selectedFaceId = null,
  onSelectFace,
  height = 460,
  initialMode = "framing",
  title = "Interactive Three.js 3D Roof Structural & Cladding Model",
}: Roof3DViewportProps) {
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
  const [webglError, setWebglError] = useState<string | null>(null);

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
    scene.background = new THREE.Color(mode === "wireframe" ? 0x0f172a : 0xeef1f5);

    const camera = new THREE.PerspectiveCamera(40, width / h, 0.1, 400);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.49;
    controlsRef.current = controls;

    // Studio Lighting
    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, mode === "wireframe" ? 0.9 : 1.15));
    const sun = new THREE.DirectionalLight(0xfffbeb, mode === "wireframe" ? 0.6 : 1.35);
    sun.position.set(16, 26, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xbae6fd, 0.45);
    rim.position.set(-14, 10, -16);
    scene.add(rim);

    // Architectural metric grid & ground plane
    const grid = new THREE.GridHelper(
      36,
      36,
      mode === "wireframe" ? 0x334155 : 0x94a3b8,
      mode === "wireframe" ? 0x1e293b : 0xcbd5e1
    );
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

    // 1. Building Wall Envelope underneath eaves (inferred from eave perimeter edges)
    const wallGroup = new THREE.Group();
    const eaveEdges = takeoff.edges.filter((e) => e.kind === "eave");
    const wallMat = new THREE.MeshStandardMaterial({
      color: mode === "wireframe" ? 0x334155 : 0xf4f0e8,
      roughness: 0.85,
      metalness: 0.05,
      transparent: true,
      opacity: mode === "wireframe" ? 0.16 : 0.78,
      side: THREE.DoubleSide,
    });
    const wallEdgeMat = new THREE.LineBasicMaterial({
      color: mode === "wireframe" ? 0x475569 : 0x94a3b8,
      transparent: true,
      opacity: mode === "wireframe" ? 0.5 : 0.65,
    });
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0xa47148,
      roughness: 0.7,
    });

    for (const edge of eaveEdges) {
      const aTop = toWorld(edge.start, -0.06);
      const bTop = toWorld(edge.end, -0.06);
      const aBot = new THREE.Vector3(aTop.x, 0, aTop.z);
      const bBot = new THREE.Vector3(bTop.x, 0, bTop.z);
      const segLen = aBot.distanceTo(bBot);
      if (segLen < 0.05) continue;

      // Inset wall slightly behind eaves overhang (0.35m) toward building centroid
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

      // Top wall plate timber
      const plate = createMemberMesh(aTop, bTop, 0.09, 0.09, plateMat);
      if (plate) wallGroup.add(plate);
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
      color: mode === "wireframe" ? 0x64748b : 0xe2be8a,
      roughness: 0.75,
      wireframe: mode === "wireframe",
    });

    // Primary structural members along ridges, hips, valleys, rakes, eaves fascia
    for (const edge of takeoff.edges) {
      const col = EDGE_HEX[edge.kind] ?? 0x94a3b8;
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

    // Clipped Common & Jack Rafters (every 0.60m) + Roof Battens (every 0.90m) per face!
    const rafterLinesMat = new THREE.LineBasicMaterial({
      color: mode === "wireframe" ? 0xf59e0b : 0x9a6332,
      transparent: true,
      opacity: mode === "wireframe" ? 0.85 : 0.65,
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
        const startB = (battenAxis === "u" ? minU : minV) + 0.25;
        const endB = (battenAxis === "u" ? maxU : maxV) - 0.15;
        const bSpacing = 0.9;
        for (let c = startB; c <= endB; c += bSpacing) {
          const segs = clipLineToPolygon2D(poly2D, battenAxis, c);
          for (const [p0, p1] of segs) {
            const w0 = toWorld(fromUnfolded2D(face, p0[0], p0[1], -0.005));
            const w1 = toWorld(fromUnfolded2D(face, p1[0], p1[1], -0.005));
            if (mode === "wireframe") {
              framingGroup.add(
                new THREE.Line(
                  new THREE.BufferGeometry().setFromPoints([w0, w1]),
                  new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
                )
              );
            } else {
              const batten = createMemberMesh(w0, w1, 0.035, 0.04, battenMat);
              if (batten) framingGroup.add(batten);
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
            ? 0x1e293b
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
        color: mode === "wireframe" ? 0x64748b : 0x2c3e4c,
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
  }, [takeoff, mode, showRafters, showBattens, selectedFaceId, height, onSelectFace]);

  return (
    <div
      data-roof-3d-viewport="true"
      style={{
        borderRadius: "10px",
        border: "1px solid var(--color-line, #cbd5e1)",
        overflow: "hidden",
        background: mode === "wireframe" ? "#0f172a" : "#eef1f5",
        position: "relative",
      }}
    >
      {/* Top Studio Controls Bar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          padding: "8px 12px",
          background: mode === "wireframe" ? "#1e293b" : "#f8fafc",
          borderBottom: "1px solid var(--color-line, #cbd5e1)",
          color: mode === "wireframe" ? "#f1f5f9" : "#0f172a",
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
                border: "1px solid " + (mode === id ? "#0284c7" : "#94a3b8"),
                background: mode === id ? "#0284c7" : mode === "wireframe" ? "#0f172a" : "#ffffff",
                color: mode === id ? "#ffffff" : mode === "wireframe" ? "#e2e8f0" : "#1e293b",
                fontWeight: mode === id ? 600 : 500,
                cursor: "pointer",
                fontSize: "11px",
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
            Rafters @ 600
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={showBattens}
              onChange={(e) => setShowBattens(e.target.checked)}
            />
            Battens @ 900
          </label>
          <span style={{ opacity: 0.4 }}>|</span>
          {(["iso", "plan", "front"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCameraPreset(preset)}
              style={{
                padding: "3px 8px",
                borderRadius: "5px",
                border: "1px solid #94a3b8",
                background: mode === "wireframe" ? "#0f172a" : "#ffffff",
                color: mode === "wireframe" ? "#e2e8f0" : "#1e293b",
                cursor: "pointer",
                fontSize: "11px",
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
        <div style={{ padding: "16px", color: "#b91c1c", fontSize: "12px" }} role="alert">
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
          background: mode === "wireframe" ? "#0f172a" : "#f8fafc",
          borderTop: "1px solid var(--color-line, #cbd5e1)",
          color: mode === "wireframe" ? "#cbd5e1" : "#334155",
          fontSize: "11px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
          <span><b style={{ color: "#f59e0b" }}>■</b> Hip Rafters</span>
          <span><b style={{ color: "#06b6d4" }}>■</b> Valley Troughs</span>
          <span><b style={{ color: "#a855f7" }}>■</b> Ridge Beams</span>
          <span><b style={{ color: "#10b981" }}>■</b> Eaves / Fascia</span>
          <span><b style={{ color: "#c68b53" }}>■</b> Timber Rafters &amp; Battens</span>
        </div>
        <span>Drag to orbit · Scroll to zoom · Right-drag to pan · Click roof face to inspect</span>
      </div>
    </div>
  );
}
