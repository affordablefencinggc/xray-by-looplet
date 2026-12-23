/**
 * Universal Room-Aware 3D Interior Fit-Out & Walkthrough Targets for ANY ArchitectProject
 * (whether built from a Starter Template or drafted from scratch).
 *
 * Uses the same procedural visual language as `officeKit.ts` / `officeWorkstations.ts` /
 * `officeLounge.ts` (warm timber, slate monitors, dark ergonomic seating, linear pendants,
 * vertical timber privacy slats, indoor plants) so every user gets the exact same rich
 * studio interior feel on their OWN building — strictly illustrative and never counted
 * in takeoff, BOM, or quotes.
 */
import * as T from "three";
import type { ArchitectProject } from "./model.ts";

export type RoomFitoutCategory =
  | "workstations"
  | "meeting"
  | "lounge"
  | "kitchen"
  | "bedroom"
  | "reception"
  | "generic";

export type RoomWalkTarget = {
  id: string;
  label: string;
  levelId: string;
  levelName: string;
  category: RoomFitoutCategory;
  /** Eye-level camera start point in Three.js world metres (Y-up). */
  eye: [number, number, number];
  /** Target point to look toward in Three.js world metres. */
  lookAt: [number, number, number];
  /** Clear interior footprint width (X) and depth (Z) in metres. */
  sizeM: [number, number];
  /** Floor elevation in metres. */
  floorY: number;
  /** Ceiling height in metres. */
  ceilingH: number;
};

export function classifyRoomCategory(rawName: string): RoomFitoutCategory {
  const n = rawName.trim().toLowerCase();
  if (/meeting|boardroom|conf/.test(n)) return "meeting";
  if (/desk|open plan|workstation|studio|office|study/.test(n)) return "workstations";
  if (/lounge|living|family|media|retreat|breakout/.test(n)) return "lounge";
  if (/kitchen|dining|pantry|alfresco/.test(n)) return "kitchen";
  if (/bed|master|main|guest/.test(n)) return "bedroom";
  if (/reception|entry|foyer|lobby/.test(n)) return "reception";
  return "generic";
}

function estimateRoomHalfExtents(
  project: ArchitectProject,
  levelId: string,
  cxMm: number,
  cyMm: number,
): [number, number] {
  let minDistX = 2800;
  let minDistY = 2400;
  for (const w of project.walls) {
    if (w.levelId !== levelId) continue;
    const [ax, ay] = w.a;
    const [bx, by] = w.b;
    const dx = Math.abs(bx - ax);
    const dy = Math.abs(by - ay);
    // Vertical wall segment: constrains X distance if Y overlaps room centroid
    if (dx < 250 && dy > 600) {
      const loY = Math.min(ay, by) - 200;
      const hiY = Math.max(ay, by) + 200;
      if (cyMm >= loY && cyMm <= hiY) {
        const dist = Math.abs((ax + bx) * 0.5 - cxMm);
        if (dist > 450 && dist < minDistX) minDistX = dist;
      }
    }
    // Horizontal wall segment: constrains Y distance if X overlaps room centroid
    if (dy < 250 && dx > 600) {
      const loX = Math.min(ax, bx) - 200;
      const hiX = Math.max(ax, bx) + 200;
      if (cxMm >= loX && cxMm <= hiX) {
        const dist = Math.abs((ay + by) * 0.5 - cyMm);
        if (dist > 450 && dist < minDistY) minDistY = dist;
      }
    }
  }
  const halfW = Math.max(1.1, Math.min(4.2, (minDistX - 280) * 0.001));
  const halfD = Math.max(1.0, Math.min(3.6, (minDistY - 280) * 0.001));
  return [halfW, halfD];
}

/**
 * Computes first-person walkthrough camera targets for every named room in any ArchitectProject.
 * Falls back cleanly to the building slab/wall centroid if the user hasn't placed room labels yet.
 */
export function computeRoomWalkTargets(
  project: ArchitectProject,
  levelId = "all",
): RoomWalkTarget[] {
  const levelMap = new Map(project.levels.map((l) => [l.id, l]));
  const matchesLevel = (lid?: string) => levelId === "all" || !lid || lid === levelId;

  const targets: RoomWalkTarget[] = [];
  for (const room of project.roomTags ?? []) {
    if (!matchesLevel(room.levelId)) continue;
    const name = (room.name || "").trim();
    if (!name || /^(wc|bath|ensuite|powder|laundry|hall|corridor|stair|store|comms|garage)/i.test(name)) {
      continue;
    }
    const lv = levelMap.get(room.levelId);
    const floorY = (lv?.elevation ?? 0) * 0.001;
    const ceilingH = Math.max(2.4, (lv?.height ?? 2700) * 0.001);
    const [halfW, halfD] = estimateRoomHalfExtents(project, room.levelId, room.point[0], room.point[1]);
    const cx = room.point[0] * 0.001;
    const cz = room.point[1] * 0.001;
    const eyeY = floorY + 1.62;
    const camOffsetZ = Math.min(halfD * 0.68, 2.2);
    const camOffsetX = Math.min(halfW * 0.45, 1.4);

    targets.push({
      id: room.id,
      label: name.length > 18 ? `${name.slice(0, 17)}…` : name,
      levelId: room.levelId,
      levelName: lv?.name ?? "Ground",
      category: classifyRoomCategory(name),
      eye: [cx - camOffsetX, eyeY, cz + camOffsetZ],
      lookAt: [cx + camOffsetX * 0.35, floorY + 1.18, cz - halfD * 0.35],
      sizeM: [halfW * 2, halfD * 2],
      floorY,
      ceilingH,
    });
  }

  // Fallback for scratch buildings without room labels yet
  if (targets.length === 0) {
    const activeLevel =
      (levelId !== "all" ? levelMap.get(levelId) : project.levels[0]) ?? {
        id: "default",
        name: "Ground",
        elevation: 0,
        height: 2700,
      };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const w of project.walls) {
      if (levelId !== "all" && w.levelId !== levelId) continue;
      minX = Math.min(minX, w.a[0], w.b[0]);
      maxX = Math.max(maxX, w.a[0], w.b[0]);
      minY = Math.min(minY, w.a[1], w.b[1]);
      maxY = Math.max(maxY, w.a[1], w.b[1]);
    }
    const cx = Number.isFinite(minX) ? ((minX + maxX) * 0.5) * 0.001 : 5;
    const cz = Number.isFinite(minY) ? ((minY + maxY) * 0.5) * 0.001 : 4;
    const floorY = activeLevel.elevation * 0.001;
    const ceilingH = Math.max(2.4, (activeLevel.height || 2700) * 0.001);
    targets.push({
      id: "building-center",
      label: activeLevel.name,
      levelId: activeLevel.id,
      levelName: activeLevel.name,
      category: "generic",
      eye: [cx - 1.6, floorY + 1.62, cz + 2.0],
      lookAt: [cx + 0.8, floorY + 1.25, cz - 1.2],
      sizeM: [
        Number.isFinite(minX) ? Math.max(3, (maxX - minX) * 0.001 - 0.8) : 6,
        Number.isFinite(minY) ? Math.max(3, (maxY - minY) * 0.001 - 0.8) : 5,
      ],
      floorY,
      ceilingH,
    });
  }

  return targets.slice(0, 8);
}

type BoxSpec = { x: number; y: number; z: number; w: number; h: number; d: number; color: string; emissive?: boolean };
type CylSpec = { x: number; y: number; z: number; rTop: number; rBot: number; h: number; color: string };

function pushBox(list: BoxSpec[], x: number, y: number, z: number, w: number, h: number, d: number, color: string, emissive = false) {
  list.push({ x, y, z, w, h, d, color, emissive });
}

function addPlant(boxes: BoxSpec[], cyls: CylSpec[], x: number, y: number, z: number) {
  cyls.push({ x, y: y + 0.18, z, rTop: 0.16, rBot: 0.12, h: 0.36, color: "#d6cec2" });
  cyls.push({ x, y: y + 0.52, z, rTop: 0.28, rBot: 0.06, h: 0.44, color: "#3d7a55" });
  cyls.push({ x: x + 0.07, y: y + 0.66, z: z - 0.04, rTop: 0.22, rBot: 0.05, h: 0.34, color: "#4e9266" });
  pushBox(boxes, x, y + 0.36, z, 0.24, 0.04, 0.24, "#4b382a");
}

function addLinearPendant(boxes: BoxSpec[], cx: number, floorY: number, ceilingH: number, cz: number, lengthM: number) {
  const lampY = floorY + Math.min(ceilingH - 0.45, 2.45);
  pushBox(boxes, cx, lampY, cz, lengthM, 0.045, 0.08, "#222930");
  pushBox(boxes, cx, lampY - 0.028, cz, lengthM * 0.96, 0.018, 0.06, "#fff4ce", true);
  // Suspension rods
  const dropH = Math.max(0.2, floorY + ceilingH - lampY);
  const rodY = lampY + dropH * 0.5;
  pushBox(boxes, cx - lengthM * 0.38, rodY, cz, 0.015, dropH, 0.015, "#5a6670");
  pushBox(boxes, cx + lengthM * 0.38, rodY, cz, 0.015, dropH, 0.015, "#5a6670");
}

function addTimberSlatScreen(boxes: BoxSpec[], x: number, floorY: number, zStart: number, spanZ: number, height: number) {
  const count = Math.max(4, Math.min(14, Math.floor(spanZ / 0.16)));
  for (let i = 0; i < count; i++) {
    const z = zStart + (i - (count - 1) * 0.5) * 0.15;
    pushBox(boxes, x, floorY + height * 0.5, z, 0.045, height, 0.075, "#9c6f44");
  }
}

function addWorkstationPair(boxes: BoxSpec[], cx: number, floorY: number, cz: number, deskW: number) {
  // Warm timber desktop (#e8c399 matching officeKit.ts)
  pushBox(boxes, cx, floorY + 0.74, cz, deskW, 0.04, 0.76, "#e8c399");
  // Matte dark legs
  pushBox(boxes, cx - deskW * 0.44, floorY + 0.36, cz, 0.05, 0.72, 0.68, "#2b3540");
  pushBox(boxes, cx + deskW * 0.44, floorY + 0.36, cz, 0.05, 0.72, 0.68, "#2b3540");
  // Acoustic desk modesty screen
  pushBox(boxes, cx, floorY + 0.95, cz - 0.34, deskW * 0.96, 0.38, 0.035, "#5d747e");
  // Monitors + subtle architectural CAD screen glow
  const seats = deskW >= 2.3 ? [-deskW * 0.26, deskW * 0.26] : [0];
  for (const ox of seats) {
    pushBox(boxes, cx + ox, floorY + 0.96, cz - 0.18, 0.52, 0.32, 0.03, "#1f2730");
    pushBox(boxes, cx + ox, floorY + 0.96, cz - 0.16, 0.46, 0.26, 0.01, "#2a6f82", true);
    pushBox(boxes, cx + ox, floorY + 0.8, cz - 0.18, 0.05, 0.12, 0.05, "#3b4652");
    // Ergonomic chair
    pushBox(boxes, cx + ox, floorY + 0.46, cz + 0.42, 0.46, 0.06, 0.44, "#313c47");
    pushBox(boxes, cx + ox, floorY + 0.74, cz + 0.62, 0.44, 0.5, 0.06, "#3c4a57");
    pushBox(boxes, cx + ox, floorY + 0.22, cz + 0.42, 0.06, 0.42, 0.06, "#252e36");
  }
}

/**
 * Builds a clean, GPU-light illustrative interior fit-out group for ANY ArchitectProject.
 * Respects level filtering and returns both the Three.js Group and item count for diagnostics/tests.
 */
export function buildProjectInteriorFitout(
  project: ArchitectProject,
  levelId = "all",
  dusk = true,
): { group: T.Group; itemCount: number; roomCount: number } {
  const group = new T.Group();
  group.name = "illustrative-interior-fitout";

  const targets = computeRoomWalkTargets(project, levelId);
  const boxes: BoxSpec[] = [];
  const cyls: CylSpec[] = [];
  let furnishedRooms = 0;

  for (const room of targets) {
    if (room.id === "building-center" && (project.roomTags?.length ?? 0) === 0) continue;
    const cx = (room.eye[0] + room.lookAt[0]) * 0.5;
    const cz = (room.eye[2] + room.lookAt[2]) * 0.5;
    const [w, d] = room.sizeM;
    const y = room.floorY;
    const h = room.ceilingH;
    furnishedRooms += 1;

    if (room.category === "workstations") {
      const deskW = Math.min(2.8, Math.max(1.4, w * 0.58));
      addWorkstationPair(boxes, cx, y, cz - 0.35, deskW);
      if (d > 3.6) {
        addWorkstationPair(boxes, cx, y, cz + 1.05, deskW);
      }
      addTimberSlatScreen(boxes, cx - Math.min(w * 0.42, 2.2), y, cz, Math.min(2.0, d * 0.5), Math.min(2.35, h - 0.2));
      addLinearPendant(boxes, cx, y, h, cz, Math.min(2.4, deskW));
      addPlant(boxes, cyls, cx + Math.min(w * 0.38, 1.8), y, cz - Math.min(d * 0.32, 1.3));
    } else if (room.category === "meeting") {
      const tw = Math.min(2.8, Math.max(1.5, w * 0.55));
      const td = Math.min(1.25, Math.max(0.85, d * 0.32));
      // Rug + conference table
      pushBox(boxes, cx, y + 0.01, cz, tw + 1.0, 0.02, td + 1.0, dusk ? "#3c4b57" : "#c6ccd1");
      pushBox(boxes, cx, y + 0.74, cz, tw, 0.045, td, "#e4be90");
      pushBox(boxes, cx - tw * 0.34, y + 0.36, cz, 0.08, 0.72, td * 0.55, "#2b3540");
      pushBox(boxes, cx + tw * 0.34, y + 0.36, cz, 0.08, 0.72, td * 0.55, "#2b3540");
      for (const side of [-1, 1]) {
        for (const ox of [-tw * 0.28, 0, tw * 0.28]) {
          pushBox(boxes, cx + ox, y + 0.45, cz + side * (td * 0.5 + 0.3), 0.44, 0.06, 0.42, "#354452");
          pushBox(boxes, cx + ox, y + 0.7, cz + side * (td * 0.5 + 0.48), 0.42, 0.44, 0.05, "#425464");
        }
      }
      addLinearPendant(boxes, cx, y, h, cz, tw * 0.88);
      addPlant(boxes, cyls, cx + tw * 0.5 + 0.45, y, cz - td * 0.4);
    } else if (room.category === "lounge") {
      const sw = Math.min(2.8, Math.max(1.7, w * 0.54));
      // Woven rug
      pushBox(boxes, cx, y + 0.012, cz, sw + 0.9, 0.024, Math.min(2.8, d * 0.62), "#b8b0a2");
      // Sofa seat + backrest + armrests
      pushBox(boxes, cx, y + 0.24, cz - 0.55, sw, 0.42, 0.86, "#4e5c66");
      pushBox(boxes, cx, y + 0.56, cz - 0.9, sw, 0.52, 0.18, "#435059");
      pushBox(boxes, cx - sw * 0.48, y + 0.44, cz - 0.55, 0.16, 0.42, 0.86, "#435059");
      pushBox(boxes, cx + sw * 0.48, y + 0.44, cz - 0.55, 0.16, 0.42, 0.86, "#435059");
      // Timber coffee table
      pushBox(boxes, cx, y + 0.38, cz + 0.38, sw * 0.52, 0.05, 0.68, "#e8c399");
      pushBox(boxes, cx, y + 0.19, cz + 0.38, sw * 0.36, 0.34, 0.46, "#2c343d");
      addPlant(boxes, cyls, cx + sw * 0.52 + 0.32, y, cz - 0.55);
      addLinearPendant(boxes, cx, y, h, cz, Math.min(1.8, sw * 0.7));
    } else if (room.category === "kitchen") {
      const iw = Math.min(2.8, Math.max(1.6, w * 0.56));
      // Stone island bench
      pushBox(boxes, cx, y + 0.44, cz, iw, 0.88, 0.92, "#464d54");
      pushBox(boxes, cx, y + 0.9, cz, iw + 0.08, 0.05, 1.0, "#edeae4");
      // Bar stools
      for (const ox of [-iw * 0.3, 0, iw * 0.3]) {
        cyls.push({ x: cx + ox, y: y + 0.33, z: cz + 0.68, rTop: 0.16, rBot: 0.12, h: 0.66, color: "#9e7348" });
      }
      addLinearPendant(boxes, cx, y, h, cz, iw * 0.85);
    } else if (room.category === "bedroom") {
      const bw = Math.min(1.9, Math.max(1.4, w * 0.44));
      pushBox(boxes, cx, y + 0.012, cz, bw + 0.9, 0.024, 2.5, "#c4bcb0");
      // Bed base + linen mattress + timber headboard
      pushBox(boxes, cx, y + 0.22, cz, bw, 0.36, 2.05, "#8b6340");
      pushBox(boxes, cx, y + 0.48, cz + 0.04, bw - 0.08, 0.24, 1.96, "#f1eee8");
      pushBox(boxes, cx, y + 0.72, cz - 1.02, bw + 0.12, 0.92, 0.08, "#9c6f44");
      // Bedside tables
      pushBox(boxes, cx - bw * 0.5 - 0.32, y + 0.26, cz - 0.78, 0.44, 0.5, 0.42, "#d8b489");
      pushBox(boxes, cx + bw * 0.5 + 0.32, y + 0.26, cz - 0.78, 0.44, 0.5, 0.42, "#d8b489");
      addPlant(boxes, cyls, cx + bw * 0.5 + 0.55, y, cz + 0.75);
    } else {
      // Reception / Entry / Generic studio room
      const rw = Math.min(2.1, Math.max(1.2, w * 0.45));
      pushBox(boxes, cx, y + 0.52, cz, rw, 1.02, 0.65, "#9c6f44");
      pushBox(boxes, cx, y + 1.04, cz, rw + 0.06, 0.05, 0.72, "#ece8e0");
      addPlant(boxes, cyls, cx + rw * 0.5 + 0.35, y, cz);
    }
  }

  // Group boxes into clean instanced meshes by (emissive ? lit : matte) to keep draw calls tiny
  const matteBoxes = boxes.filter((b) => !b.emissive);
  const litBoxes = boxes.filter((b) => b.emissive);
  const dummy = new T.Object3D();
  const color = new T.Color();

  if (matteBoxes.length > 0) {
    const geo = new T.BoxGeometry(1, 1, 1);
    const mat = new T.MeshStandardMaterial({ roughness: 0.72, metalness: 0.08 });
    const inst = new T.InstancedMesh(geo, mat, matteBoxes.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    matteBoxes.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, color.set(b.color));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }

  if (litBoxes.length > 0) {
    const geo = new T.BoxGeometry(1, 1, 1);
    const mat = new T.MeshBasicMaterial();
    const inst = new T.InstancedMesh(geo, mat, litBoxes.length);
    litBoxes.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, color.set(b.color));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }

  for (const c of cyls) {
    const mesh = new T.Mesh(
      new T.CylinderGeometry(c.rTop, c.rBot, c.h, 12),
      new T.MeshStandardMaterial({ color: c.color, roughness: 0.76, metalness: 0.04 }),
    );
    mesh.position.set(c.x, c.y, c.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return { group, itemCount: boxes.length + cyls.length, roomCount: furnishedRooms };
}
