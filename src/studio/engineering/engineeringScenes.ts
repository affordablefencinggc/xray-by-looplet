import * as THREE from "three";
import type { EngineeringSceneBuildContext, EngineeringSceneHint } from "./EngineeringThreeViewport";
import type { Point3D as SurveyPoint3D, ContourSegment } from "../geospatialSurvey";
import type { CorridorStationInput, RoadCorridorReport } from "../specialistAssets";
import type { FrameAnalysisResult } from "../industries/structural/frameAnalysis";
import type { CamMoveInput } from "../manufacturingCad";

// ---------------------------------------------------------------------------
// Shared Architectural Cartographic Elevation Ramp (Creek Sage -> Meadow -> Sandstone -> Terracotta Ridge)
// ---------------------------------------------------------------------------
function elevationColor(t: number): THREE.Color {
  const c = Math.max(0, Math.min(1, t));
  const col = new THREE.Color();
  if (c < 0.35) {
    col.lerpColors(new THREE.Color(0x527f70), new THREE.Color(0x88ab7d), c / 0.35);
  } else if (c < 0.72) {
    col.lerpColors(new THREE.Color(0x88ab7d), new THREE.Color(0xd5bd8e), (c - 0.35) / 0.37);
  } else {
    col.lerpColors(new THREE.Color(0xd5bd8e), new THREE.Color(0xb86b49), (c - 0.72) / 0.28);
  }
  return col;
}

// ---------------------------------------------------------------------------
// 1. GEOSPATIAL 3D TIN TERRAIN, CONTOURS, SURVEY MONUMENTS & DATUM PLANE (Module G)
// ---------------------------------------------------------------------------
export interface LidarPointReturn {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** ASPRS LiDAR class: 2=Ground, 3=Low Veg, 5=High Veg, 6=Building/Structure */
  readonly classification: 2 | 3 | 5 | 6;
  readonly intensity: number;
}

export type LidarColorMode = "classification" | "elevation" | "intensity";

export interface GeospatialTinSceneParams {
  vertices: readonly SurveyPoint3D[];
  triangles: readonly (readonly [number, number, number])[];
  contours: readonly ContourSegment[];
  datumZ: number;
  verticalExaggeration: number;
  showContours: boolean;
  showDatumPlane: boolean;
  showTinSurface?: boolean;
  showLidarCloud?: boolean;
  lidarPoints?: readonly LidarPointReturn[];
  lidarColorMode?: LidarColorMode;
  lidarPointSize?: number;
}

export function buildGeospatialTinScene(
  ctx: EngineeringSceneBuildContext,
  params: GeospatialTinSceneParams
): EngineeringSceneHint {
  const { root, style } = ctx;
  const {
    vertices,
    triangles,
    contours,
    datumZ,
    verticalExaggeration,
    showContours,
    showDatumPlane,
    showTinSurface = true,
    showLidarCloud = false,
    lidarPoints = [],
    lidarColorMode = "classification",
    lidarPointSize = 0.24,
  } = params;

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const v of vertices) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const zSpan = Math.max(0.5, maxZ - minZ);
  const toVec = (x: number, y: number, z: number) =>
    new THREE.Vector3(x - cx, (z - minZ) * verticalExaggeration + 0.4, -(y - cy));

  // Build vertex-colored TIN surface BufferGeometry from exact constrained triangles
  const positions: number[] = [];
  const colors: number[] = [];
  for (const [i0, i1, i2] of triangles) {
    const tri = [vertices[i0], vertices[i1], vertices[i2]];
    for (const p of tri) {
      const w = toVec(p.x, p.y, p.z);
      positions.push(w.x, w.y, w.z);
      const col = elevationColor((p.z - minZ) / zSpan);
      colors.push(col.r, col.g, col.b);
    }
  }

  const tinGeom = new THREE.BufferGeometry();
  tinGeom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  tinGeom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  tinGeom.computeVertexNormals();

  // Solid / X-Ray TIN Surface
  if (showTinSurface) {
    const tinMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
      transparent: style !== "solid",
      opacity: style === "solid" ? 0.94 : style === "xray" ? 0.42 : 0.14,
    });
    const tinMesh = new THREE.Mesh(tinGeom, tinMat);
    tinMesh.receiveShadow = true;
    tinMesh.castShadow = true;
    root.add(tinMesh);

    // Crisp TIN Triangulation Wireframe Overlay (architectural charcoal on warm paper — zero dark-navy!)
    const wireMat = new THREE.MeshBasicMaterial({
      color: style === "wireframe" ? 0x26221c : 0x3b352c,
      wireframe: true,
      transparent: true,
      opacity: style === "wireframe" ? 0.85 : style === "xray" ? 0.42 : 0.14,
    });
    const wireMesh = new THREE.Mesh(tinGeom.clone(), wireMat);
    wireMesh.position.y = 0.012;
    root.add(wireMesh);
  }

  // SOLID WATERTIGHT GEOLOGICAL BLOCK SKIRT — Extrude perimeter edges straight down to baseY = 0!
  // Eliminates any hollow gap under ridges and removes the old dark-navy flat slab.
  const baseY = 0;
  const edgeCounts = new Map<string, { a: number; b: number; count: number }>();
  for (const [i0, i1, i2] of triangles) {
    for (const [u, v] of [
      [i0, i1],
      [i1, i2],
      [i2, i0],
    ] as const) {
      const k = u < v ? `${u}:${v}` : `${v}:${u}`;
      const existing = edgeCounts.get(k);
      if (existing) existing.count += 1;
      else edgeCounts.set(k, { a: u, b: v, count: 1 });
    }
  }
  const skirtPos: number[] = [];
  const skirtCols: number[] = [];
  const topSoilCol = new THREE.Color(0xcab99f);
  const deepRockCol = new THREE.Color(0x9a8870);
  for (const { a, b, count } of edgeCounts.values()) {
    if (count !== 1) continue; // Boundary edge only
    const va = vertices[a];
    const vb = vertices[b];
    const tA = toVec(va.x, va.y, va.z);
    const tB = toVec(vb.x, vb.y, vb.z);
    const bA = new THREE.Vector3(tA.x, baseY, tA.z);
    const bB = new THREE.Vector3(tB.x, baseY, tB.z);
    skirtPos.push(
      tA.x, tA.y, tA.z,
      bA.x, bA.y, bA.z,
      bB.x, bB.y, bB.z,
      tA.x, tA.y, tA.z,
      bB.x, bB.y, bB.z,
      tB.x, tB.y, tB.z
    );
    skirtCols.push(
      topSoilCol.r, topSoilCol.g, topSoilCol.b,
      deepRockCol.r, deepRockCol.g, deepRockCol.b,
      deepRockCol.r, deepRockCol.g, deepRockCol.b,
      topSoilCol.r, topSoilCol.g, topSoilCol.b,
      deepRockCol.r, deepRockCol.g, deepRockCol.b,
      topSoilCol.r, topSoilCol.g, topSoilCol.b
    );
  }
  if (skirtPos.length > 0 && showTinSurface && style !== "wireframe") {
    const skirtGeom = new THREE.BufferGeometry();
    skirtGeom.setAttribute("position", new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeom.setAttribute("color", new THREE.Float32BufferAttribute(skirtCols, 3));
    skirtGeom.computeVertexNormals();
    const skirtMesh = new THREE.Mesh(
      skirtGeom,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
        side: THREE.DoubleSide,
        transparent: style === "xray",
        opacity: style === "xray" ? 0.38 : 0.98,
      })
    );
    skirtMesh.receiveShadow = true;
    root.add(skirtMesh);
  }

  // Extracted 3D Contour Isolines draped directly on the TIN at exact zLevel!
  if (showContours && contours.length > 0) {
    const minorPts: number[] = [];
    const majorPts: number[] = [];
    for (const seg of contours) {
      const a = toVec(seg.start.x, seg.start.y, seg.zLevel);
      const b = toVec(seg.end.x, seg.end.y, seg.zLevel);
      a.y += 0.032;
      b.y += 0.032;
      const isMajor = Math.abs(Math.round(seg.zLevel) - seg.zLevel) < 1e-4;
      const target = isMajor ? majorPts : minorPts;
      target.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    if (minorPts.length > 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(minorPts, 3));
      root.add(
        new THREE.LineSegments(
          g,
          new THREE.LineBasicMaterial({ color: 0x5c4f3d, transparent: true, opacity: 0.55 })
        )
      );
    }
    if (majorPts.length > 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(majorPts, 3));
      root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x261d14 })));
    }
  }

  // Translucent Cut / Fill Design Datum Plane
  if (showDatumPlane) {
    const datumY = (datumZ - minZ) * verticalExaggeration + 0.4;
    const planeW = maxX - minX + 1.5;
    const planeD = maxY - minY + 1.5;
    const datumMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(planeW, planeD),
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        roughness: 0.2,
      })
    );
    datumMesh.rotation.x = -Math.PI / 2;
    datumMesh.position.y = datumY;
    root.add(datumMesh);

    const border = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(planeW, planeD)),
      new THREE.LineBasicMaterial({ color: 0x38bdf8 })
    );
    border.rotation.x = -Math.PI / 2;
    border.position.y = datumY + 0.01;
    root.add(border);
  }

  // Survey Control Monuments / Prism Beacons on key sample vertices
  const monumentIndices = [0, Math.floor(vertices.length / 4), Math.floor(vertices.length / 2), Math.floor((3 * vertices.length) / 4), vertices.length - 1];
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.3 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xfaf8f3, roughness: 0.4 });
  for (const idx of monumentIndices) {
    const p = vertices[idx];
    if (!p) continue;
    const base = toVec(p.x, p.y, p.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.35, 10), poleMat);
    pole.position.set(base.x, base.y + 0.675, base.z);
    root.add(pole);

    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), beaconMat);
    prism.position.set(base.x, base.y + 1.45, base.z);
    root.add(prism);
  }

  // 3D Classified LiDAR Point Cloud Overlay (G-08 Point Cloud Index -> THREE.Points)
  if (showLidarCloud && lidarPoints.length > 0) {
    const ptPositions = new Float32Array(lidarPoints.length * 3);
    const ptColors = new Float32Array(lidarPoints.length * 3);
    const colGround = new THREE.Color(0x92400e);
    const colLowVeg = new THREE.Color(0x65a30d);
    const colHighVeg = new THREE.Color(0x15803d);
    const colBuilding = new THREE.Color(0x0284c7);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < lidarPoints.length; i++) {
      const lp = lidarPoints[i];
      const w = toVec(lp.x, lp.y, lp.z);
      ptPositions[i * 3] = w.x;
      ptPositions[i * 3 + 1] = w.y + 0.06;
      ptPositions[i * 3 + 2] = w.z;

      if (lidarColorMode === "elevation") {
        tmpCol.copy(elevationColor((lp.z - minZ) / Math.max(1, zSpan + 4.5)));
      } else if (lidarColorMode === "intensity") {
        const g = Math.max(0.12, Math.min(0.95, lp.intensity));
        tmpCol.setRGB(g * 0.72, g * 0.86, g);
      } else {
        if (lp.classification === 6) tmpCol.copy(colBuilding);
        else if (lp.classification === 5) tmpCol.copy(colHighVeg);
        else if (lp.classification === 3) tmpCol.copy(colLowVeg);
        else tmpCol.copy(colGround);
      }
      ptColors[i * 3] = tmpCol.r;
      ptColors[i * 3 + 1] = tmpCol.g;
      ptColors[i * 3 + 2] = tmpCol.b;
    }

    const cloudGeom = new THREE.BufferGeometry();
    cloudGeom.setAttribute("position", new THREE.BufferAttribute(ptPositions, 3));
    cloudGeom.setAttribute("color", new THREE.BufferAttribute(ptColors, 3));
    const cloudMat = new THREE.PointsMaterial({
      size: lidarPointSize,
      vertexColors: true,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.94,
    });
    const pointsMesh = new THREE.Points(cloudGeom, cloudMat);
    root.add(pointsMesh);
  }

  return { cameraDir: [0.78, 0.62, 0.78], gridSize: 50, gridDivisions: 25, distanceFactor: 1.85 };
}

// ---------------------------------------------------------------------------
// 2. CIVIL 3D CANTILEVER RETAINING WALL, REBAR CAGE, DRAINAGE & SOIL WEDGE (Module L)
// ---------------------------------------------------------------------------
export interface CivilRetainingWallSceneParams {
  retainedHeightM: number;
  wallLengthM: number;
  stemThicknessM: number;
  footingWidthM: number;
  footingDepthM: number;
  showSoilCutaway: boolean;
  showRebar: boolean;
}

export function buildCivilRetainingWallScene(
  ctx: EngineeringSceneBuildContext,
  params: CivilRetainingWallSceneParams
): EngineeringSceneHint {
  const { root, style } = ctx;
  const H = Math.max(0.8, params.retainedHeightM);
  const L = Math.max(4, params.wallLengthM);
  const tStem = Math.max(0.2, params.stemThicknessM);
  const wFoot = Math.max(0.9, params.footingWidthM);
  const dFoot = Math.max(0.25, params.footingDepthM);
  const toeW = wFoot * 0.28;
  const heelW = wFoot - toeW - tStem;
  const shearKeyD = 0.32;

  // Center along Z = [-L/2, L/2]; X = cross-section (toe at -X, heel & backfill at +X)
  const stemCenterX = -wFoot / 2 + toeW + tStem / 2;
  const footingTopY = dFoot + shearKeyD;

  const concreteMat = new THREE.MeshStandardMaterial({
    color: style === "wireframe" ? 0x26221c : 0xc7beb0,
    roughness: 0.82,
    metalness: 0.05,
    transparent: style !== "solid",
    opacity: style === "solid" ? 0.96 : style === "xray" ? 0.28 : 0.12,
    wireframe: style === "wireframe",
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: style === "wireframe" ? 0x26221c : 0x3b352c,
    transparent: true,
    opacity: style === "wireframe" ? 0.85 : 0.6,
  });

  const addConcreteBox = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const geom = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geom, concreteMat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geom), edgeMat);
    edges.position.copy(mesh.position);
    root.add(edges);
  };

  // Footing slab + Cantilever Stem + Underside Shear Key
  addConcreteBox(wFoot, dFoot, L, 0, shearKeyD + dFoot / 2, 0);
  addConcreteBox(tStem, H, L, stemCenterX, footingTopY + H / 2, 0);
  addConcreteBox(tStem + 0.12, shearKeyD, L, stemCenterX, shearKeyD / 2, 0);

  // REAL 3D REINFORCING STEEL REBAR CAGE (crimson steel bars!)
  if (params.showRebar || style !== "solid") {
    const rebarMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.35,
      metalness: 0.65,
      emissive: style === "wireframe" ? 0x991b1b : 0x000000,
      emissiveIntensity: style === "wireframe" ? 0.45 : 0,
    });
    const barRadius = 0.016;
    const barSpacing = 0.45;
    const backBarX = stemCenterX + tStem / 2 - 0.05;
    const frontBarX = stemCenterX - tStem / 2 + 0.05;
    const footBottomBarY = shearKeyD + 0.07;
    const footTopBarY = footingTopY - 0.06;

    // Vertical main flexural tension bars + L-hooks into heel & toe
    for (let z = -L / 2 + 0.25; z <= L / 2 - 0.2; z += barSpacing) {
      // Back-face main tension vertical bar
      const vBack = new THREE.Mesh(new THREE.CylinderGeometry(barRadius, barRadius, H + dFoot - 0.12, 8), rebarMat);
      vBack.position.set(backBarX, footBottomBarY + (H + dFoot - 0.12) / 2, z);
      root.add(vBack);

      // Front-face nominal vertical bar
      const vFront = new THREE.Mesh(new THREE.CylinderGeometry(barRadius * 0.85, barRadius * 0.85, H + dFoot - 0.14, 8), rebarMat);
      vFront.position.set(frontBarX, footBottomBarY + (H + dFoot - 0.14) / 2, z);
      root.add(vFront);

      // Footing transverse top & bottom bars
      const fTop = new THREE.Mesh(new THREE.CylinderGeometry(barRadius, barRadius, wFoot - 0.12, 8), rebarMat);
      fTop.rotation.z = Math.PI / 2;
      fTop.position.set(0, footTopBarY, z);
      root.add(fTop);

      const fBot = new THREE.Mesh(new THREE.CylinderGeometry(barRadius, barRadius, wFoot - 0.12, 8), rebarMat);
      fBot.rotation.z = Math.PI / 2;
      fBot.position.set(0, footBottomBarY, z);
      root.add(fBot);
    }

    // Longitudinal horizontal distribution bars along stem & footing
    const levels = Math.max(3, Math.floor(H / 0.35));
    for (let i = 0; i <= levels; i++) {
      const y = footingTopY + 0.15 + (i / levels) * (H - 0.25);
      const hBar = new THREE.Mesh(new THREE.CylinderGeometry(barRadius * 0.8, barRadius * 0.8, L - 0.14, 8), rebarMat);
      hBar.rotation.x = Math.PI / 2;
      hBar.position.set(backBarX - 0.025, y, 0);
      root.add(hBar);
    }
  }

  // Free-Draining 20mm Crushed Aggregate Drainage Blanket + Perforated Ø100mm Ag-Pipe + Weepholes
  const drainW = 0.36;
  const drainX = stemCenterX + tStem / 2 + drainW / 2;
  const gravelMat = new THREE.MeshStandardMaterial({
    color: 0x60a5fa,
    roughness: 0.9,
    transparent: true,
    opacity: style === "wireframe" ? 0.22 : 0.45,
    wireframe: style === "wireframe",
  });
  const gravelMesh = new THREE.Mesh(new THREE.BoxGeometry(drainW, H - 0.15, L - 0.1), gravelMat);
  gravelMesh.position.set(drainX, footingTopY + (H - 0.15) / 2, 0);
  root.add(gravelMesh);

  // Perforated Ø100mm Blue Ag-Pipe
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35, metalness: 0.15 });
  const agPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, L + 0.4, 16), pipeMat);
  agPipe.rotation.x = Math.PI / 2;
  agPipe.position.set(drainX, footingTopY + 0.12, 0);
  root.add(agPipe);

  // Weepholes through stem every 1.8m
  const weepMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
  for (let z = -L / 2 + 1.0; z <= L / 2 - 0.8; z += 1.8) {
    const weep = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, tStem + 0.12, 10), weepMat);
    weep.rotation.z = Math.PI / 2;
    weep.position.set(stemCenterX, footingTopY + 0.22, z);
    root.add(weep);
  }

  // Retained Compacted Backfill Soil Mass & Topsoil Turf Cap (Cutaway on ends so section shows cleanly!)
  if (params.showSoilCutaway) {
    const soilDepthX = Math.max(2.2, heelW + 1.6);
    const soilStartX = stemCenterX + tStem / 2 + drainW;
    const soilH = H - 0.12;
    const soilMat = new THREE.MeshStandardMaterial({
      color: 0xa98467,
      roughness: 0.95,
      transparent: true,
      opacity: style === "solid" ? 0.58 : style === "xray" ? 0.25 : 0.1,
      wireframe: style === "wireframe",
    });
    const soil = new THREE.Mesh(new THREE.BoxGeometry(soilDepthX, soilH, L * 0.96), soilMat);
    soil.position.set(soilStartX + soilDepthX / 2, footingTopY + soilH / 2, 0);
    soil.receiveShadow = true;
    root.add(soil);

    // Top turf cap
    const turf = new THREE.Mesh(
      new THREE.BoxGeometry(soilDepthX + drainW, 0.1, L * 0.96),
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        roughness: 0.85,
        transparent: style !== "solid",
        opacity: style === "solid" ? 0.82 : 0.3,
        wireframe: style === "wireframe",
      })
    );
    turf.position.set(stemCenterX + tStem / 2 + (soilDepthX + drainW) / 2, footingTopY + soilH + 0.05, 0);
    root.add(turf);

    // Lower finished forecourt ground in front of toe
    const foreW = 1.8;
    const foreTurf = new THREE.Mesh(
      new THREE.BoxGeometry(foreW, 0.16, L * 0.96),
      new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        roughness: 0.85,
        transparent: true,
        opacity: style === "wireframe" ? 0.15 : 0.65,
      })
    );
    foreTurf.position.set(stemCenterX - tStem / 2 - foreW / 2, footingTopY + 0.04, 0);
    root.add(foreTurf);

    // Coulomb active soil failure plane overlay (amber glowing translucent ramp)
    const heelX = wFoot / 2;
    const wedgeRunX = Math.min(soilDepthX + heelW, H * 0.62);
    const wedgeGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(heelX, shearKeyD, -L * 0.48),
      new THREE.Vector3(heelX, shearKeyD, L * 0.48),
      new THREE.Vector3(heelX + wedgeRunX, footingTopY + soilH, L * 0.48),
      new THREE.Vector3(heelX, shearKeyD, -L * 0.48),
      new THREE.Vector3(heelX + wedgeRunX, footingTopY + soilH, L * 0.48),
      new THREE.Vector3(heelX + wedgeRunX, footingTopY + soilH, -L * 0.48),
    ]);
    wedgeGeom.computeVertexNormals();
    root.add(
      new THREE.Mesh(
        wedgeGeom,
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
        })
      )
    );
  }

  return { cameraDir: [-0.72, 0.46, 0.82], gridSize: 24, gridDivisions: 24, distanceFactor: 1.85 };
}

// ---------------------------------------------------------------------------
// 3. CIVIL INFRASTRUCTURE 3D ROAD CORRIDOR, CUT BATTERS & FILL EMBANKMENTS (Module Y)
// ---------------------------------------------------------------------------
export interface RoadCorridorSceneParams {
  stations: readonly CorridorStationInput[];
  report: RoadCorridorReport;
}

export function buildRoadCorridorScene(
  ctx: EngineeringSceneBuildContext,
  params: RoadCorridorSceneParams
): EngineeringSceneHint {
  const { root, style } = ctx;
  const { stations, report } = params;

  // Subdivide stations into fine slices for crisp smooth cut-to-fill zero-crossing transition!
  interface Slice {
    x: number; // world X along alignment (scaled 1:5 so 200m -> 40m studio span)
    roadY: number;
    groundY: number;
    halfW: number;
    batterWidth: number;
    cutFill: number;
  }

  const totalLen = Math.max(10, report.totalLengthM);
  const scaleAlong = 36 / totalLen; // map 200m road cleanly to 36 world units
  const scaleVert = 1.35; // subtle vertical exaggeration for readable batters
  const scaleCross = 0.55;

  const slices: Slice[] = [];
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    const rA = report.stations[i];
    const rB = report.stations[i + 1];
    const steps = 16;
    for (let s = 0; s <= (i === stations.length - 2 ? steps : steps - 1); s++) {
      const t = s / steps;
      const ch = a.chainageM + (b.chainageM - a.chainageM) * t;
      const roadElev = rA.elevationM + (rB.elevationM - rA.elevationM) * t;
      const cf = a.cutFillDepthM + (b.cutFillDepthM - a.cutFillDepthM) * t;
      const w = a.roadWidthM + (b.roadWidthM - a.roadWidthM) * t;
      const bat = a.batterSlopeHPerV + (b.batterSlopeHPerV - a.batterSlopeHPerV) * t;
      const roadY = (roadElev + 3.0) * scaleVert;
      // Positive cutFillDepthM means natural ground is ABOVE road (CUT); negative means BELOW road (FILL)
      const groundY = roadY + cf * scaleVert;
      slices.push({
        x: (ch - totalLen / 2) * scaleAlong,
        roadY,
        groundY,
        halfW: (w / 2) * scaleCross,
        batterWidth: Math.max(0.4, Math.abs(cf) * bat * scaleCross),
        cutFill: cf,
      });
    }
  }

  const addQuadRibbon = (
    p00: THREE.Vector3,
    p01: THREE.Vector3,
    p11: THREE.Vector3,
    p10: THREE.Vector3,
    posArr: number[]
  ) => {
    posArr.push(
      p00.x, p00.y, p00.z,
      p01.x, p01.y, p01.z,
      p11.x, p11.y, p11.z,
      p00.x, p00.y, p00.z,
      p11.x, p11.y, p11.z,
      p10.x, p10.y, p10.z
    );
  };

  const roadPos: number[] = [];
  const cutPos: number[] = [];
  const fillPos: number[] = [];
  const natGroundPos: number[] = [];
  const centerLinePts: THREE.Vector3[] = [];
  const leftEdgePts: THREE.Vector3[] = [];
  const rightEdgePts: THREE.Vector3[] = [];

  for (let i = 0; i < slices.length; i++) {
    const cur = slices[i];
    centerLinePts.push(new THREE.Vector3(cur.x, cur.roadY + 0.04, 0));
    leftEdgePts.push(new THREE.Vector3(cur.x, cur.roadY + 0.04, -cur.halfW + 0.18));
    rightEdgePts.push(new THREE.Vector3(cur.x, cur.roadY + 0.04, cur.halfW - 0.18));

    if (i === slices.length - 1) break;
    const nxt = slices[i + 1];

    // Asphalt carriageway quad
    addQuadRibbon(
      new THREE.Vector3(cur.x, cur.roadY, -cur.halfW),
      new THREE.Vector3(cur.x, cur.roadY, cur.halfW),
      new THREE.Vector3(nxt.x, nxt.roadY, nxt.halfW),
      new THREE.Vector3(nxt.x, nxt.roadY, -nxt.halfW),
      roadPos
    );

    // Left & right cut batters OR fill embankments
    const isCut = (cur.cutFill + nxt.cutFill) * 0.5 >= 0;
    const target = isCut ? cutPos : fillPos;
    // Left slope
    addQuadRibbon(
      new THREE.Vector3(cur.x, cur.roadY, -cur.halfW),
      new THREE.Vector3(cur.x, cur.groundY, -cur.halfW - cur.batterWidth),
      new THREE.Vector3(nxt.x, nxt.groundY, -nxt.halfW - nxt.batterWidth),
      new THREE.Vector3(nxt.x, nxt.roadY, -nxt.halfW),
      target
    );
    // Right slope
    addQuadRibbon(
      new THREE.Vector3(cur.x, cur.roadY, cur.halfW),
      new THREE.Vector3(nxt.x, nxt.roadY, nxt.halfW),
      new THREE.Vector3(nxt.x, nxt.groundY, nxt.halfW + nxt.batterWidth),
      new THREE.Vector3(cur.x, cur.groundY, cur.halfW + cur.batterWidth),
      target
    );

    // Flanking natural ground beyond daylight hinge
    const outerZ = 9.5;
    addQuadRibbon(
      new THREE.Vector3(cur.x, cur.groundY, -cur.halfW - cur.batterWidth),
      new THREE.Vector3(cur.x, cur.groundY, -outerZ),
      new THREE.Vector3(nxt.x, nxt.groundY, -outerZ),
      new THREE.Vector3(nxt.x, nxt.groundY, -nxt.halfW - nxt.batterWidth),
      natGroundPos
    );
    addQuadRibbon(
      new THREE.Vector3(cur.x, cur.groundY, cur.halfW + cur.batterWidth),
      new THREE.Vector3(nxt.x, nxt.groundY, nxt.halfW + nxt.batterWidth),
      new THREE.Vector3(nxt.x, nxt.groundY, outerZ),
      new THREE.Vector3(cur.x, cur.groundY, outerZ),
      natGroundPos
    );
  }

  const addSurface = (positions: number[], color: number, opacity = 0.94, wireframeOnly = false) => {
    if (positions.length === 0) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.78,
        metalness: 0.08,
        side: THREE.DoubleSide,
        transparent: opacity < 1 || style !== "solid",
        opacity: style === "wireframe" ? 0.2 : style === "xray" ? opacity * 0.55 : opacity,
        wireframe: wireframeOnly || style === "wireframe",
      })
    );
    m.receiveShadow = true;
    m.castShadow = true;
    root.add(m);
    if (style !== "solid") {
      root.add(
        new THREE.Mesh(
          g.clone(),
          new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.65 })
        )
      );
    }
  };

  addSurface(roadPos, 0x36322d, 0.98);
  addSurface(cutPos, 0xd97706, 0.92); // Amber-terracotta cut batters
  addSurface(fillPos, 0x059669, 0.92); // Emerald compacted fill embankments
  addSurface(natGroundPos, 0xb8afa0, 0.32); // Translucent warm stone natural ground reference

  // Road centerline (amber) & warm ivory edge lines
  root.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(centerLinePts),
      new THREE.LineBasicMaterial({ color: 0xfacc15 })
    )
  );
  const edgeLineMat = new THREE.LineBasicMaterial({ color: 0xfaf8f3 });
  root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(leftEdgePts), edgeLineMat));
  root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rightEdgePts), edgeLineMat));

  // Cross-section station ribs every 4th slice
  const ribMat = new THREE.LineBasicMaterial({
    color: style === "wireframe" ? 0x075985 : 0x26221c,
    transparent: true,
    opacity: 0.55,
  });
  for (let i = 0; i < slices.length; i += 4) {
    const s = slices[i];
    const pts = [
      new THREE.Vector3(s.x, s.groundY, -s.halfW - s.batterWidth),
      new THREE.Vector3(s.x, s.roadY, -s.halfW),
      new THREE.Vector3(s.x, s.roadY, s.halfW),
      new THREE.Vector3(s.x, s.groundY, s.halfW + s.batterWidth),
    ];
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ribMat));
  }

  return { cameraDir: [0.68, 0.52, 0.85], gridSize: 48, gridDivisions: 24, distanceFactor: 1.75 };
}

// ---------------------------------------------------------------------------
// 4. STRUCTURAL 3D STEEL I-BEAM FRAME, P-DELTA DEFLECTION & MOMENT ENVELOPE (Module S)
// ---------------------------------------------------------------------------
export interface StructuralFrame3DParams {
  result: FrameAnalysisResult;
  heightM: number;
  axialLoadKn: number;
}

function createIBeamSectionShape(depth: number, flangeW: number, webT: number, flangeT: number): THREE.Shape {
  const hd = depth / 2;
  const hw = flangeW / 2;
  const hwt = webT / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, -hd + flangeT);
  shape.lineTo(hwt, -hd + flangeT);
  shape.lineTo(hwt, hd - flangeT);
  shape.lineTo(hw, hd - flangeT);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.lineTo(-hw, hd - flangeT);
  shape.lineTo(-hwt, hd - flangeT);
  shape.lineTo(-hwt, -hd + flangeT);
  shape.lineTo(-hw, -hd + flangeT);
  shape.closePath();
  return shape;
}

export function buildStructuralFrame3DScene(
  ctx: EngineeringSceneBuildContext,
  params: StructuralFrame3DParams
): EngineeringSceneHint {
  const { root, style } = ctx;
  const { result, heightM, axialLoadKn } = params;
  const L = Math.max(1.5, heightM);

  // Concrete pedestal pier + Steel baseplate + 4 Hold-Down Anchor Bolts
  const pier = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.45, 1.1),
    new THREE.MeshStandardMaterial({
      color: 0xc7beb0,
      roughness: 0.85,
      wireframe: style === "wireframe",
      transparent: style !== "solid",
      opacity: style === "solid" ? 0.95 : 0.35,
    })
  );
  pier.position.set(0, 0.225, 0);
  pier.receiveShadow = true;
  root.add(pier);

  const basePlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.04, 0.54),
    new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.4, metalness: 0.7 })
  );
  basePlate.position.set(0, 0.47, 0);
  root.add(basePlate);

  const boltMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.8 });
  for (const bx of [-0.22, 0.22]) {
    for (const bz of [-0.18, 0.18]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 8), boltMat);
      bolt.position.set(bx, 0.51, bz);
      root.add(bolt);
    }
  }

  // Undeformed Ghost Reference Wide-Flange Column (310UB40 I-Beam extruded straight up)
  const iShape = createIBeamSectionShape(0.31, 0.165, 0.014, 0.022);
  const undeformedGeom = new THREE.ExtrudeGeometry(iShape, { depth: L, bevelEnabled: false });
  undeformedGeom.rotateX(-Math.PI / 2);
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x6b6256,
    wireframe: true,
    transparent: true,
    opacity: 0.32,
  });
  const ghostCol = new THREE.Mesh(undeformedGeom, ghostMat);
  ghostCol.position.set(0, 0.49, 0);
  root.add(ghostCol);

  // Live Deflected 2nd-Order P-Delta Structural Steel Column (segmented along exact Euler-Bernoulli cubic!)
  const visualMaxDefl = Math.min(0.85, Math.max(0.18, (result.secondOrderDisplacementMm / 1000) * 32));
  const segs = 18;
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.36,
    metalness: 0.68,
    wireframe: style === "wireframe",
    transparent: style === "xray",
    opacity: style === "xray" ? 0.55 : 0.96,
  });

  const segHeight = L / segs;
  const segGeom = new THREE.ExtrudeGeometry(iShape, { depth: segHeight * 1.03, bevelEnabled: false });
  segGeom.rotateX(-Math.PI / 2);

  const momentPos: number[] = [];
  const mMax = Math.max(1, result.secondOrderMomentKnM);
  const momentMaxW = 1.45;

  for (let i = 0; i < segs; i++) {
    const xi0 = i / segs;
    const xi1 = (i + 1) / segs;
    const xiM = (xi0 + xi1) / 2;
    const x0 = visualMaxDefl * 0.5 * xi0 * xi0 * (3 - xi0);
    const x1 = visualMaxDefl * 0.5 * xi1 * xi1 * (3 - xi1);
    const y0 = 0.49 + xi0 * L;
    const y1 = 0.49 + xi1 * L;
    const slope = (x1 - x0) / (y1 - y0);

    const piece = new THREE.Mesh(segGeom, steelMat);
    piece.position.set((x0 + x1) / 2, y0, 0);
    piece.rotation.z = -Math.atan(slope);
    piece.castShadow = true;
    root.add(piece);

    // 3D Bending Moment Ribbon M2(x) projecting on -X side of deflected column
    const deltaTipM = result.secondOrderDisplacementMm / 1000;
    const mAt = (xi: number) => {
      const sh = 0.5 * xi * xi * (3 - xi);
      return result.firstOrderMomentKnM * (1 - xi) + axialLoadKn * (deltaTipM - deltaTipM * sh);
    };
    const w0 = (mAt(xi0) / mMax) * momentMaxW;
    const w1 = (mAt(xi1) / mMax) * momentMaxW;
    momentPos.push(
      x0 - 0.22, y0, 0,
      x0 - 0.22 - w0, y0, 0,
      x1 - 0.22 - w1, y1, 0,
      x0 - 0.22, y0, 0,
      x1 - 0.22 - w1, y1, 0,
      x1 - 0.22, y1, 0
    );
    void xiM;
  }

  // Glowing Amber 3D Bending Moment Envelope Fin
  const momGeom = new THREE.BufferGeometry();
  momGeom.setAttribute("position", new THREE.Float32BufferAttribute(momentPos, 3));
  momGeom.computeVertexNormals();
  root.add(
    new THREE.Mesh(
      momGeom,
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
      })
    )
  );
  root.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(momGeom, 12),
      new THREE.LineBasicMaterial({ color: 0xfbbf24 })
    )
  );

  // 3D Applied Lateral Load Vector (H, cyan) & Axial Compression Vector (P, crimson) at tip
  const tipX = visualMaxDefl;
  const tipY = 0.49 + L;
  const hArrow = new THREE.ArrowHelper(
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(tipX - 1.35, tipY, 0),
    1.15,
    0x06b6d4,
    0.26,
    0.16
  );
  root.add(hArrow);

  const pArrow = new THREE.ArrowHelper(
    new THREE.Vector3(0, -1, 0),
    new THREE.Vector3(tipX, tipY + 1.25, 0),
    1.05,
    0xf43f5e,
    0.26,
    0.16
  );
  root.add(pArrow);

  return { cameraDir: [0.65, 0.35, 0.95], gridSize: 12, gridDivisions: 24, distanceFactor: 2.15 };
}

// ---------------------------------------------------------------------------
// 5. MANUFACTURING 3D PARAMETRIC MACHINED PLATE & CNC G-CODE TOOLPATH (Module M)
// ---------------------------------------------------------------------------
export interface CamStepoverMovesParams {
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  holeDiameterMm: number;
  stepoverPct: number;
  toolDiameterMm?: number;
}

export interface CamStepoverMovesResult {
  moves: CamMoveInput[];
  passInsetsMm: number[];
  stepoverMm: number;
}

/**
 * Generate multi-pass inward-stepping CNC contour/pocket toolpath loops based on radial stepover %
 * of a Ø10 mm carbide endmill, followed by a centre through-bore plunge.
 */
export function generateCamStepoverToolpathMoves({
  lengthMm,
  widthMm,
  thicknessMm,
  holeDiameterMm,
  stepoverPct,
  toolDiameterMm = 10,
}: CamStepoverMovesParams): CamStepoverMovesResult {
  const clampedPct = Math.max(20, Math.min(85, stepoverPct));
  const stepoverMm = Math.round(((toolDiameterMm * clampedPct) / 100) * 100) / 100;
  const outerInset = 16;
  const maxPocketInset = Math.min(
    Math.min(lengthMm, widthMm) * 0.36,
    widthMm / 2 - Math.max(12, holeDiameterMm / 2) - toolDiameterMm * 0.5
  );

  const passInsetsMm: number[] = [outerInset];
  if (maxPocketInset > outerInset + stepoverMm * 0.5) {
    let nextInset = outerInset + stepoverMm;
    while (nextInset <= maxPocketInset + 1e-6 && passInsetsMm.length < 10) {
      passInsetsMm.push(Math.round(nextInset * 100) / 100);
      nextInset += stepoverMm;
    }
  }

  const moves: CamMoveInput[] = [{ type: "rapid", x: outerInset, y: outerInset, z: 25 }];
  for (let idx = 0; idx < passInsetsMm.length; idx++) {
    const inset = passInsetsMm[idx];
    const x0 = inset;
    const x1 = lengthMm - inset;
    const y0 = inset;
    const y1 = widthMm - inset;
    if (idx === 0) {
      moves.push({ type: "feed", x: x0, y: y0, z: -4, feedMmMin: 650 });
    } else {
      moves.push({ type: "feed", x: x0, y: y0, z: -4 });
    }
    moves.push({ type: "feed", x: x1, y: y0, z: -4 });
    moves.push({ type: "feed", x: x1, y: y1, z: -4 });
    moves.push({ type: "feed", x: x0, y: y1, z: -4 });
    moves.push({ type: "feed", x: x0, y: y0, z: -4 });
  }

  const lastInset = passInsetsMm[passInsetsMm.length - 1];
  const cx = lengthMm / 2;
  const cy = widthMm / 2;
  moves.push(
    { type: "rapid", x: lastInset, y: lastInset, z: 25 },
    { type: "rapid", x: cx, y: cy, z: 25 },
    { type: "feed", x: cx, y: cy, z: -thicknessMm, feedMmMin: 320 },
    { type: "rapid", x: cx, y: cy, z: 25 }
  );

  return { moves, passInsetsMm, stepoverMm };
}

export interface CamPartToolpathSceneParams {
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  holeDiameterMm: number;
  filletRadiusMm: number;
  moves: readonly CamMoveInput[];
  plateValid: boolean;
  stepoverPct?: number;
}

export function buildCamPartToolpathScene(
  ctx: EngineeringSceneBuildContext,
  params: CamPartToolpathSceneParams
): EngineeringSceneHint {
  const { root, style } = ctx;
  // Scale 10mm = 1 world unit so 200x100x10mm plate sits nicely at 20x10x1 units
  const s = 0.1;
  const L = params.lengthMm * s;
  const W = params.widthMm * s;
  const T = params.thicknessMm * s;
  const R = Math.min(params.filletRadiusMm * s, Math.min(L, W) * 0.46);
  const holeR = Math.min((params.holeDiameterMm / 2) * s, Math.min(L, W) * 0.45);

  // Build true 2D rounded-corner plate with circular through-bore hole
  const shape = new THREE.Shape();
  shape.moveTo(R, 0);
  shape.lineTo(L - R, 0);
  shape.absarc(L - R, R, R, -Math.PI / 2, 0, false);
  shape.lineTo(L, W - R);
  shape.absarc(L - R, W - R, R, 0, Math.PI / 2, false);
  shape.lineTo(R, W);
  shape.absarc(R, W - R, R, Math.PI / 2, Math.PI, false);
  shape.lineTo(0, R);
  shape.absarc(R, R, R, Math.PI, Math.PI * 1.5, false);

  if (params.plateValid && holeR > 0.05) {
    const hole = new THREE.Path();
    hole.absarc(L / 2, W / 2, holeR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const plateGeom = new THREE.ExtrudeGeometry(shape, {
    depth: T,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 32,
  });
  // Lay flat on XZ plane: CNC X -> world X, CNC Y -> world -Z, CNC Z -> world Y (top surface at Y = T)
  plateGeom.rotateX(-Math.PI / 2);
  plateGeom.translate(-L / 2, 0.5, W / 2);

  const plateMat = new THREE.MeshStandardMaterial({
    color: params.plateValid ? 0xb8afa0 : 0x8f352f,
    roughness: 0.28,
    metalness: 0.82,
    wireframe: style === "wireframe",
    transparent: style === "xray",
    opacity: style === "xray" ? 0.45 : 0.98,
  });
  const plateMesh = new THREE.Mesh(plateGeom, plateMat);
  plateMesh.castShadow = true;
  plateMesh.receiveShadow = true;
  root.add(plateMesh);

  root.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(plateGeom, 24),
      new THREE.LineBasicMaterial({ color: style === "wireframe" ? 0x075985 : 0x26221c })
    )
  );

  // CNC Vise Fixture Parallels under plate
  const viseMat = new THREE.MeshStandardMaterial({ color: 0x33302c, roughness: 0.6, metalness: 0.5 });
  for (const zOff of [-W * 0.38, W * 0.38]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(L + 1.2, 0.5, 0.8), viseMat);
    bar.position.set(0, 0.25, zOff);
    root.add(bar);
  }

  // 3D CNC G-Code Toolpath Overlay (Z=0 is top of stock -> world Y = 0.5 + T)
  const effectiveMoves =
    params.stepoverPct !== undefined && params.moves.length <= 12
      ? generateCamStepoverToolpathMoves({
          lengthMm: params.lengthMm,
          widthMm: params.widthMm,
          thicknessMm: params.thicknessMm,
          holeDiameterMm: params.holeDiameterMm,
          stepoverPct: params.stepoverPct,
        }).moves
      : params.moves;

  const toCncWorld = (xMm: number, yMm: number, zMm: number) =>
    new THREE.Vector3(xMm * s - L / 2, 0.5 + T + zMm * s, W / 2 - yMm * s);

  const rapidPts: number[] = [];
  const feedPts: number[] = [];
  const surfaceTracePts: number[] = [];
  const topSurfaceY = 0.5 + T + 0.06;
  let prev = toCncWorld(0, 0, 25);
  let activeTip = prev.clone();

  for (const move of effectiveMoves) {
    const next = toCncWorld(move.x, move.y, move.z);
    if (move.type === "rapid") {
      rapidPts.push(prev.x, prev.y, prev.z, next.x, next.y, next.z);
    } else {
      feedPts.push(prev.x, prev.y, prev.z, next.x, next.y, next.z);
      // Also project cutting contour onto the top surface so the pocket/contour pass is crisp in Solid 3D
      if (Math.hypot(next.x - prev.x, next.z - prev.z) > 0.05) {
        surfaceTracePts.push(prev.x, topSurfaceY, prev.z, next.x, topSurfaceY, next.z);
      }
      activeTip = next.clone();
    }
    prev = next;
  }

  if (rapidPts.length > 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(rapidPts, 3));
    const lines = new THREE.LineSegments(
      g,
      new THREE.LineDashedMaterial({ color: 0x06b6d4, dashSize: 0.35, gapSize: 0.2 })
    );
    lines.computeLineDistances();
    root.add(lines);
  }

  if (feedPts.length > 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(feedPts, 3));
    root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf59e0b })));
  }

  if (surfaceTracePts.length > 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(surfaceTracePts, 3));
    root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xfbbf24 })));
    // Milled pocket channel outline slightly inset on top surface
    const groovePts: THREE.Vector3[] = [];
    for (let i = 0; i < surfaceTracePts.length; i += 6) {
      const a = new THREE.Vector3(surfaceTracePts[i], topSurfaceY - 0.01, surfaceTracePts[i + 2]);
      const b = new THREE.Vector3(surfaceTracePts[i + 3], topSurfaceY - 0.01, surfaceTracePts[i + 5]);
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.05, a.distanceTo(b)),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.3 })
      );
      seg.position.addVectors(a, b).multiplyScalar(0.5);
      seg.lookAt(b);
      root.add(seg);
      groovePts.push(a, b);
    }
    void groovePts;
  }

  // 3D Carbide Endmill Cutter & Spindle Collet at active cutting point
  const cutter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 2.2, 16),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 })
  );
  cutter.position.set(activeTip.x, activeTip.y + 1.1, activeTip.z);
  root.add(cutter);

  const collet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.55, 1.8, 20),
    new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.35, metalness: 0.75 })
  );
  collet.position.set(activeTip.x, activeTip.y + 3.0, activeTip.z);
  root.add(collet);

  return { cameraDir: [0.7, 0.65, 0.8], gridSize: 32, gridDivisions: 32, distanceFactor: 1.9 };
}

// ---------------------------------------------------------------------------
// 6. MULTI-STOREY HIGH-RISE BUILDING 3D CUTAWAY (Archicad / Revit Section-Box Parity)
// ---------------------------------------------------------------------------
export interface HighRiseBuilding3DParams {
  storeys: number;
  sliceLevel: number;
  floorToFloorM: number;
  cutawayPct: number; // 0 = closed curtain wall, 55 = crisp Archicad-style corner cutaway
  hasSprinklers: boolean;
  showMepRisers: boolean;
  showFacade: boolean;
}

export function buildHighRiseBuildingScene(
  ctx: EngineeringSceneBuildContext,
  params: HighRiseBuilding3DParams
): EngineeringSceneHint {
  const { root, style } = ctx;
  const storeys = Math.max(4, Math.min(24, Math.round(params.storeys)));
  const visibleLevels = Math.max(1, Math.min(storeys, Math.round(params.sliceLevel)));
  const floorH = Math.max(2.9, Math.min(4.4, params.floorToFloorM));
  const lobbyH = floorH + 1.0;
  const cutawayFrac = Math.max(0, Math.min(1, params.cutawayPct / 100));

  const W = 22.5; // X span (3 bays x 7.5 m)
  const D = 18.0; // Z span (3 bays x 6.0 m)
  const halfW = W / 2;
  const halfD = D / 2;
  const basementH = 3.4;

  const isWire = style === "wireframe";
  const isXray = style === "xray";

  // Helper: add subtle architectural CAD edges on primary structural solids
  const addEdges = (mesh: THREE.Mesh, hex = 0x3b352c, opacity = 0.28) => {
    if (isWire) return;
    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry),
      new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity })
    );
    edge.position.copy(mesh.position);
    edge.rotation.copy(mesh.rotation);
    root.add(edge);
  };

  // Materials (Warm Architectural Studio palette — zero dark-navy)
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xd6cfc2,
    roughness: 0.9,
    wireframe: isWire,
  });
  const basementWallMat = new THREE.MeshStandardMaterial({
    color: 0xa69d8e,
    roughness: 0.85,
    wireframe: isWire,
    transparent: isXray,
    opacity: isXray ? 0.35 : 0.96,
  });
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0xd8d0c3,
    roughness: 0.78,
    wireframe: isWire,
    transparent: isXray,
    opacity: isXray ? 0.28 : 0.98,
  });
  const floorFinishMat = new THREE.MeshStandardMaterial({
    color: 0xe9dec9,
    roughness: 0.72,
    wireframe: isWire,
    transparent: isXray,
    opacity: isXray ? 0.18 : 0.96,
  });
  const columnMat = new THREE.MeshStandardMaterial({
    color: 0x8f8678,
    roughness: 0.72,
    wireframe: isWire,
    transparent: isXray,
    opacity: isXray ? 0.42 : 0.98,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x7b7265,
    roughness: 0.8,
    wireframe: isWire,
    transparent: isXray,
    opacity: isXray ? 0.32 : 0.96,
  });
  const terracottaWallMat = new THREE.MeshStandardMaterial({
    color: 0xc8724b,
    roughness: 0.78,
    wireframe: isWire,
    transparent: isXray,
    opacity: isXray ? 0.35 : 0.95,
  });
  const timberPartitionMat = new THREE.MeshStandardMaterial({
    color: 0xb98b56,
    roughness: 0.7,
    wireframe: isWire,
    transparent: isXray,
    opacity: isXray ? 0.35 : 0.95,
  });
  const plasterPartitionMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.85,
    wireframe: isWire,
    transparent: isXray,
    opacity: isXray ? 0.25 : 0.95,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8eb0be,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: isWire ? 0.12 : isXray ? 0.15 : 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
    wireframe: isWire,
  });
  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0x2f2a24,
    roughness: 0.42,
    metalness: 0.65,
    wireframe: isWire,
  });
  const spandrelMat = new THREE.MeshStandardMaterial({
    color: 0x4b453c,
    roughness: 0.55,
    metalness: 0.35,
    wireframe: isWire,
    transparent: isXray,
    opacity: isXray ? 0.28 : 0.94,
  });
  const hvacMat = new THREE.MeshStandardMaterial({
    color: 0x0d9488,
    roughness: 0.35,
    metalness: 0.4,
    wireframe: isWire,
  });
  const fireMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.35,
    metalness: 0.45,
    wireframe: isWire,
  });
  const elecMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.4,
    metalness: 0.45,
    wireframe: isWire,
  });
  const stairMat = new THREE.MeshStandardMaterial({
    color: 0xa16207,
    roughness: 0.6,
    wireframe: isWire,
  });

  // 1. Site Podium Apron & Basement Carpark Level B1 (with cutaway vehicle entry ramp)
  const siteApron = new THREE.Mesh(new THREE.BoxGeometry(W + 10, 0.35, D + 10), plinthMat);
  siteApron.position.set(0, -0.18, 0);
  siteApron.receiveShadow = true;
  root.add(siteApron);

  const basementSlab = new THREE.Mesh(new THREE.BoxGeometry(W + 2.4, 0.45, D + 2.4), basementWallMat);
  basementSlab.position.set(0, -basementH, 0);
  root.add(basementSlab);

  // Back & Left basement retaining walls (front-right left open for cutaway readability)
  const bWallBack = new THREE.Mesh(new THREE.BoxGeometry(W + 2.4, basementH, 0.4), basementWallMat);
  bWallBack.position.set(0, -basementH / 2, -halfD - 1.0);
  root.add(bWallBack);

  const bWallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.4, basementH, D + 2.4), basementWallMat);
  bWallLeft.position.set(-halfW - 1.0, -basementH / 2, 0);
  root.add(bWallLeft);

  // Inclined basement vehicle entry ramp (front-left leading down to B1)
  const rampLen = 9.5;
  const rampAngle = Math.atan2(basementH - 0.35, rampLen);
  const rampMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.24, Math.hypot(rampLen, basementH)),
    new THREE.MeshStandardMaterial({ color: 0x575047, roughness: 0.85, wireframe: isWire })
  );
  rampMesh.position.set(-halfW + 2.5, -basementH * 0.48, halfD - 2.6);
  rampMesh.rotation.x = rampAngle;
  root.add(rampMesh);
  addEdges(rampMesh, 0x26221c, 0.4);

  // Level elevations
  const levelBaseY = (lvlIndex: number): number => {
    if (lvlIndex <= 0) return 0;
    return lobbyH + (lvlIndex - 1) * floorH;
  };
  const levelHeight = (lvlIndex: number): number => (lvlIndex === 0 ? lobbyH : floorH);

  // Cutaway bounding corner on front-right quadrant (+X, +Z)
  const cutStartX = halfW - W * Math.min(0.68, cutawayFrac);
  const cutStartZ = halfD - D * Math.min(0.68, cutawayFrac);

  const colXs = [-halfW + 0.45, -halfW / 3, halfW / 3, halfW - 0.45];
  const colZs = [-halfD + 0.45, -halfD / 3, halfD / 3, halfD - 0.45];

  const coreW = 6.2;
  const coreD = 4.6;
  const coreX = -1.5;
  const coreZ = -1.2;

  // 2. Stacked Storeys (Slabs, Columns, Core, Fire Stairs, Interiors, MEP, Curtain Wall)
  for (let i = 0; i < visibleLevels; i++) {
    const y0 = levelBaseY(i);
    const h = levelHeight(i);
    const slabT = 0.24;

    // Post-tensioned floor slab + interior warm floor finish
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W, slabT, D), slabMat);
    slab.position.set(0, y0 + slabT / 2, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    root.add(slab);
    addEdges(slab, 0x4a4339, 0.26);

    const floorTop = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, 0.04, D - 0.4), floorFinishMat);
    floorTop.position.set(0, y0 + slabT + 0.02, 0);
    root.add(floorTop);

    // 4x4 Structural RC Columns
    for (const cx of colXs) {
      for (const cz of colZs) {
        // Skip interior columns inside shear core footprint
        if (Math.abs(cx - coreX) < coreW * 0.52 && Math.abs(cz - coreZ) < coreD * 0.52) continue;
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, h - slabT, 0.45), columnMat);
        col.position.set(cx, y0 + slabT + (h - slabT) / 2, cz);
        col.castShadow = true;
        root.add(col);
      }
    }

    // Central RC Shear Core (left/back/right walls — front core face cut open when cutaway > 0.25 to show lift + stairs!)
    const coreH = h - slabT;
    const coreMidY = y0 + slabT + coreH / 2;
    const wallT = 0.28;
    const cBack = new THREE.Mesh(new THREE.BoxGeometry(coreW, coreH, wallT), coreMat);
    cBack.position.set(coreX, coreMidY, coreZ - coreD / 2);
    root.add(cBack);

    const cLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, coreH, coreD), coreMat);
    cLeft.position.set(coreX - coreW / 2, coreMidY, coreZ);
    root.add(cLeft);

    const cRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, coreH, coreD), coreMat);
    cRight.position.set(coreX + coreW / 2, coreMidY, coreZ);
    root.add(cRight);

    if (cutawayFrac < 0.2) {
      const cFront = new THREE.Mesh(new THREE.BoxGeometry(coreW, coreH, wallT), coreMat);
      cFront.position.set(coreX, coreMidY, coreZ + coreD / 2);
      root.add(cFront);
    } else {
      // Exposed twin lift doors on left half of shear core + internal fire-isolated dog-leg stair flight on right half!
      const liftDoor = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, Math.min(2.2, coreH - 0.4), 0.08),
        mullionMat
      );
      liftDoor.position.set(coreX - 1.5, y0 + slabT + Math.min(2.2, coreH - 0.4) / 2, coreZ + coreD / 2 - 0.15);
      root.add(liftDoor);

      // Dog-leg fire stair ramp flight 1 & flight 2 + mid-landing
      const flightLen = Math.hypot(2.2, coreH * 0.5);
      const flightPitch = Math.atan2(coreH * 0.5, 2.2);
      const flight1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, flightLen), stairMat);
      flight1.position.set(coreX + 1.4, y0 + slabT + coreH * 0.25, coreZ + 0.1);
      flight1.rotation.x = -flightPitch;
      root.add(flight1);

      const landing = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 1.1), slabMat);
      landing.position.set(coreX + 1.4, y0 + slabT + coreH * 0.5, coreZ - coreD / 2 + 0.75);
      root.add(landing);

      const flight2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, flightLen), stairMat);
      flight2.position.set(coreX + 0.55, y0 + slabT + coreH * 0.75, coreZ + 0.1);
      flight2.rotation.x = flightPitch;
      root.add(flight2);
    }

    // Interior Architectural Fitout Partitions (visible inside sliced front-right & side bays)
    const partH = h - slabT - 0.35;
    const partY = y0 + slabT + partH / 2;
    const accentMat = i % 3 === 0 ? terracottaWallMat : i % 3 === 1 ? timberPartitionMat : plasterPartitionMat;

    // Cross partition wall in East wing
    const pEast = new THREE.Mesh(new THREE.BoxGeometry(5.6, partH, 0.16), accentMat);
    pEast.position.set(halfW - 3.8, partY, 0.4);
    root.add(pEast);

    // Feature timber/terracotta room wall in South-East cutaway zone
    const pSouth = new THREE.Mesh(new THREE.BoxGeometry(0.16, partH, 4.4), i % 2 === 0 ? timberPartitionMat : terracottaWallMat);
    pSouth.position.set(3.4, partY, halfD - 3.6);
    root.add(pSouth);

    // Interior partition in North-West bay
    const pWest = new THREE.Mesh(new THREE.BoxGeometry(4.8, partH, 0.16), plasterPartitionMat);
    pWest.position.set(-halfW + 3.4, partY, -2.2);
    root.add(pWest);

    // Ceiling MEP Distribution (HVAC trunk, Fire sprinkler main, Electrical tray)
    if (params.showMepRisers) {
      const mepY = y0 + h - 0.38;
      // Teal rectangular HVAC trunk running from core into East & South bays
      const hvacBranch = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.24, 0.48), hvacMat);
      hvacBranch.position.set(coreX + coreW / 2 + 4.4, mepY, coreZ + 0.6);
      root.add(hvacBranch);

      const hvacSouth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 6.2), hvacMat);
      hvacSouth.position.set(5.4, mepY, coreZ + 3.8);
      root.add(hvacSouth);

      // Amber electrical ceiling cable tray
      const elecTray = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.08, 0.32), elecMat);
      elecTray.position.set(coreX + coreW / 2 + 4.2, mepY + 0.14, coreZ + 1.5);
      root.add(elecTray);

      // Crimson Fire Sprinkler branch mains (toggles with hasSprinklers!)
      if (params.hasSprinklers) {
        const sprMain = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 10.0, 8), fireMat);
        sprMain.rotation.z = Math.PI / 2;
        sprMain.position.set(coreX + coreW / 2 + 4.8, mepY - 0.14, coreZ + 2.4);
        root.add(sprMain);
      }
    }

    // Glazed Curtain-Wall Facade + 950mm Solid Spandrel Bands (with Archicad-style Corner Cutaway!)
    if (params.showFacade) {
      const spandrelH = 0.92;
      const glassH = Math.max(0.8, h - spandrelH);
      const spandrelY = y0 + spandrelH / 2;
      const glassY = y0 + spandrelH + glassH / 2;

      // North (-Z) full facade
      const nSpandrel = new THREE.Mesh(new THREE.BoxGeometry(W, spandrelH, 0.16), spandrelMat);
      nSpandrel.position.set(0, spandrelY, -halfD);
      root.add(nSpandrel);
      const nGlass = new THREE.Mesh(new THREE.PlaneGeometry(W, glassH), glassMat);
      nGlass.position.set(0, glassY, -halfD);
      root.add(nGlass);

      // West (-X) full facade
      const wSpandrel = new THREE.Mesh(new THREE.BoxGeometry(0.16, spandrelH, D), spandrelMat);
      wSpandrel.position.set(-halfW, spandrelY, 0);
      root.add(wSpandrel);
      const wGlass = new THREE.Mesh(new THREE.PlaneGeometry(D, glassH), glassMat);
      wGlass.rotation.y = Math.PI / 2;
      wGlass.position.set(-halfW, glassY, 0);
      root.add(wGlass);

      // South (+Z) facade — sliced at cutStartX so front-right exposes interior rooms & stairs
      const southKeepW = Math.max(0, cutStartX - -halfW);
      if (southKeepW > 0.4) {
        const sCenterX = -halfW + southKeepW / 2;
        const sSpandrel = new THREE.Mesh(new THREE.BoxGeometry(southKeepW, spandrelH, 0.16), spandrelMat);
        sSpandrel.position.set(sCenterX, spandrelY, halfD);
        root.add(sSpandrel);
        const sGlass = new THREE.Mesh(new THREE.PlaneGeometry(southKeepW, glassH), glassMat);
        sGlass.position.set(sCenterX, glassY, halfD);
        root.add(sGlass);
      }

      // East (+X) facade — sliced at cutStartZ
      const eastKeepD = Math.max(0, cutStartZ - -halfD);
      if (eastKeepD > 0.4) {
        const eCenterZ = -halfD + eastKeepD / 2;
        const eSpandrel = new THREE.Mesh(new THREE.BoxGeometry(0.16, spandrelH, eastKeepD), spandrelMat);
        eSpandrel.position.set(halfW, spandrelY, eCenterZ);
        root.add(eSpandrel);
        const eGlass = new THREE.Mesh(new THREE.PlaneGeometry(eastKeepD, glassH), glassMat);
        eGlass.rotation.y = Math.PI / 2;
        eGlass.position.set(halfW, glassY, eCenterZ);
        root.add(eGlass);
      }

      // Architectural Vertical Mullions on visible facade faces (every 2.5 m)
      for (let mx = -halfW; mx <= halfW + 0.01; mx += 2.5) {
        const mNorth = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.18), mullionMat);
        mNorth.position.set(mx, y0 + h / 2, -halfD);
        root.add(mNorth);
        if (mx <= cutStartX + 0.05) {
          const mSouth = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.18), mullionMat);
          mSouth.position.set(mx, y0 + h / 2, halfD);
          root.add(mSouth);
        }
      }
      for (let mz = -halfD; mz <= halfD + 0.01; mz += 2.5) {
        const mWest = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.09), mullionMat);
        mWest.position.set(-halfW, y0 + h / 2, mz);
        root.add(mWest);
        if (mz <= cutStartZ + 0.05) {
          const mEast = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.09), mullionMat);
          mEast.position.set(halfW, y0 + h / 2, mz);
          root.add(mEast);
        }
      }
    }
  }

  // 3. Full-height Vertical MEP Riser Shafts (HVAC + Fire Sprinkler Wet-Riser + Electrical Busbar)
  const topVisibleY = levelBaseY(visibleLevels);
  if (params.showMepRisers) {
    const shaftH = topVisibleY + basementH;
    const shaftMidY = (topVisibleY - basementH) / 2;

    const hvacRiser = new THREE.Mesh(new THREE.BoxGeometry(0.55, shaftH, 0.55), hvacMat);
    hvacRiser.position.set(coreX + coreW / 2 + 0.48, shaftMidY, coreZ - 0.6);
    root.add(hvacRiser);

    const elecRiser = new THREE.Mesh(new THREE.BoxGeometry(0.32, shaftH, 0.32), elecMat);
    elecRiser.position.set(coreX + coreW / 2 + 0.45, shaftMidY, coreZ + 0.3);
    root.add(elecRiser);

    if (params.hasSprinklers) {
      const fireRiser = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, shaftH, 12), fireMat);
      fireRiser.position.set(coreX + coreW / 2 + 0.45, shaftMidY, coreZ + 1.15);
      root.add(fireRiser);
    }
  }

  // 4. Roof Slab, Parapet, Lift Overrun Penthouse & Rooftop Mechanical Plant (shown when unsliced at top)
  if (visibleLevels === storeys) {
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.28, D + 0.3), slabMat);
    roofSlab.position.set(0, topVisibleY + 0.14, 0);
    root.add(roofSlab);
    addEdges(roofSlab, 0x3b352c, 0.35);

    // 1.2m Architectural Roof Parapet around North & West edges (cut back on front-right cutaway)
    const pN = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 1.2, 0.28), spandrelMat);
    pN.position.set(0, topVisibleY + 0.85, -halfD);
    root.add(pN);
    const pW = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.2, D + 0.3), spandrelMat);
    pW.position.set(-halfW, topVisibleY + 0.85, 0);
    root.add(pW);

    // RC Lift-Motor Overrun Penthouse
    const overrun = new THREE.Mesh(new THREE.BoxGeometry(coreW + 0.4, 3.4, coreD + 0.4), coreMat);
    overrun.position.set(coreX, topVisibleY + 1.95, coreZ);
    overrun.castShadow = true;
    root.add(overrun);
    addEdges(overrun, 0x26221c, 0.35);

    // Twin Rooftop HVAC Cooling Chillers + Acoustic Louver Screen
    const chillerMat = new THREE.MeshStandardMaterial({ color: 0x6b6256, roughness: 0.55, metalness: 0.35, wireframe: isWire });
    for (const offsetZ of [-2.4, 1.4]) {
      const chiller = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.9, 2.2), chillerMat);
      chiller.position.set(-halfW + 4.2, topVisibleY + 1.2, offsetZ);
      root.add(chiller);
      addEdges(chiller, 0x26221c, 0.3);
    }

    // Rooftop Solar PV Array Banks (East roof wing)
    const pvMat = new THREE.MeshStandardMaterial({ color: 0x3f4c59, roughness: 0.3, metalness: 0.55, wireframe: isWire });
    for (const pz of [-5.2, -2.0, 1.2]) {
      const pv = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.1, 1.8), pvMat);
      pv.position.set(halfW - 4.4, topVisibleY + 0.65, pz);
      pv.rotation.x = 0.2;
      root.add(pv);
    }
  }

  return {
    cameraDir: [0.82, 0.48, 0.86],
    gridSize: 48,
    gridDivisions: 24,
    distanceFactor: 1.72,
  };
}
