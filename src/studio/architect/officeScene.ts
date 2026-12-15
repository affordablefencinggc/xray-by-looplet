import * as T from "three";
import { createTowerLevel } from "./officeTower.ts";
import { createPlaza } from "./officePlaza.ts";
import { createMeetingDoor, enclosure, eyeCamera, type WalkHudState } from "./officeWalk.ts";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import study from "../../../engine/fixtures/cad/office-review.json";

import { createLighting, studioFloor } from "./officeLighting.ts";

const phase = study.after;
export type OfficePhaseLike = {
  services: ReadonlyArray<{
    id: string;
    zone: string;
    label: string;
    trade: string | null;
    status: string;
    lengthMm: number | null;
    bends?: number | null;
    size?: number[];
    start?: number[];
    end?: number[];
    points?: number[][] | null;
    nearestPrevious?: { id?: string; gapMm?: number | null } | null;
  }>;
  obstacles: ReadonlyArray<{
    id: string;
    box: number[][];
  }>;
};
export const trades = {
  hvac: "#168bff",
  electrical: "#ffb318",
  plumbing: "#20d7b8",
  fire: "#ff3541",
};
export type Trade = keyof typeof trades;
export const riser = phase.services.find((r) => r.zone === "Shaft")!;
export const riserFor = (activePhase: OfficePhaseLike = phase) =>
  activePhase.services.find((r) => r.zone === "Shaft") ?? riser;
export const levelName = (n: number) => "L" + String(n).padStart(2, "0");
export const levelRuns = (n: number, activePhase: OfficePhaseLike = phase) =>
  activePhase.services.filter((s) => s.zone.startsWith(levelName(n) + "-"));
export const obstacleAt = (n: number, activePhase: OfficePhaseLike = phase) =>
  activePhase.obstacles.find((o) => o.id.startsWith(levelName(n)));
const storeys = phase.zones.filter((z) => z.id.endsWith("-W"));
const [width, depth, height] = phase.bounds[1].map((n) => n / 1000);
const rise = height / storeys.length;
const centre = (level: number) =>
  new T.Vector3(width / 2, level ? (level - 0.5) * rise : height / 2, depth / 2);
const point = ([x, y, z]: readonly number[]) => new T.Vector3(x, z, y).multiplyScalar(0.001);
export type Display = {
  level: number;
  shell: boolean;
  focus: Trade | null;
  dusk: boolean;
  furnished: boolean;
  walk: boolean;
  phase?: OfficePhaseLike;
};

// Batch recurring pieces so orbiting does not submit a draw call per rail, fin or coupling.
class Parts {
  private matrices: T.Matrix4[] = [];
  private colours: string[] = [];
  add(colour: string, x: number, y: number, z: number, w: number, h: number, d: number, axis = 1) {
    const matrix = new T.Matrix4();
    if (axis === 0) matrix.makeRotationZ(Math.PI / 2);
    if (axis === 2) matrix.makeRotationX(Math.PI / 2);
    this.matrices.push(matrix.scale(new T.Vector3(w, h, d)).setPosition(x, y, z));
    this.colours.push(colour);
  }
  bind(group: T.Group, geometry: T.BufferGeometry, material: T.Material) {
    if (!this.matrices.length) return;
    const mesh = new T.InstancedMesh(geometry, material, this.matrices.length);
    this.matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new T.Color(this.colours[i]));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function texture(draw: (ctx: CanvasRenderingContext2D) => void) {
  const image = document.createElement("canvas");
  image.width = 1200;
  image.height = 800;
  draw(image.getContext("2d")!);
  const map = new T.CanvasTexture(image);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function cutaway(box: T.BoxGeometry, metal: T.Material) {
  const group = new T.Group(),
    frame = new Parts();
  const { map, interior } = studioFloor();
  const finish = new T.Mesh(
    new T.PlaneGeometry(width, depth),
    new T.MeshPhongMaterial({ map, shininess: 8, specular: 0x11100e }),
  );
  finish.rotation.x = -Math.PI / 2;
  finish.position.set(width / 2, 0.001, depth / 2);
  finish.receiveShadow = true;
  group.add(finish);
  const silver = "#d2d2ce",
    steel = "#4a5863",
    dark = "#23323c";
  const slab = new Parts();
  slab.add(silver, 6, -0.14, 4, 12, 0.28, 8);
  slab.add(steel, 6, -0.31, 4, 11.94, 0.075, 7.94);
  slab.add(dark, 6, -0.37, 4, 11.8, 0.05, 7.8);
  slab.bind(group, box, metal);
  group.children.at(-1)!.name = "slab";
  for (const z of [0, 8]) frame.add(silver, 6, -0.088, z, 12, 0.155, 0.052);
  for (const x of [0, 12]) frame.add(silver, x, -0.088, 4, 0.052, 0.155, 8);
  for (const x of [0.24, 6, 11.76])
    for (const z of [0.24, 7.76]) {
      // Keep the front of the model open for inspection.
      if (x === 6 && z > 4) continue;
      if (x > 10 && z > 4) {
        frame.add(silver, x, 0.09, z, 0.32, 0.18, 0.32);
        frame.add(steel, x, 0.185, z, 0.34, 0.01, 0.34);
        continue;
      }
      frame.add(silver, x, 1.65, z, 0.32, 3.3, 0.32);
      for (const h of [0.06, 3.19]) frame.add(steel, x, h, z, 0.39, 0.12, 0.39);
      frame.add(steel, x, 1.64, z + 0.162, 0.18, 3.02, 0.008);
    }
  const glass = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.69,
    side: T.DoubleSide,
    depthWrite: false,
  });
  for (const side of [true, false]) {
    const span = side ? depth : width;
    const wall = new T.Mesh(new T.PlaneGeometry(span, 3.02), glass);
    // The return corner shares a single continuous crop of the panorama.
    const uv = wall.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setX(i, (side ? 0 : 0.4) + (uv.getX(i) * span) / (width + depth));
    wall.position.set(side ? 0.074 : span / 2, 1.61, side ? span / 2 : 0.074);
    if (side) wall.rotation.y = Math.PI / 2;
    group.add(wall);
    const strip = (
      colour: string,
      p: number,
      h: number,
      w: number,
      t: number,
      d: number,
      off = 0.08,
    ) => frame.add(colour, side ? off : p, h, side ? p : off, side ? d : w, t, side ? w : d);
    for (let i = 0; i <= span; i++) {
      strip(dark, i, 1.61, 0.056, 3.19, 0.145);
      strip(steel, i, 1.61, 0.032, 3.19, 0.16);
    }
    for (const h of [0.09, 2.72, 3.17]) strip(steel, span / 2, h, span, 0.058, 0.15);
    strip(silver, span / 2, 3.19, span, 0.15, 0.24);
    strip(dark, span / 2, 0.12, span, 0.24, 0.23);
    for (let h = 2.8; h < 3.16; h += 0.1) strip(silver, span / 2, h, span, 0.026, 0.19, -0.05);
    for (let i = 1; i < span; i++) strip(steel, i, -0.14, 0.014, 0.28, 0.009, side ? width : depth);
  }
  frame.bind(group, box, metal);
  return { shell: group, finish: finish.material, interior, glass };
}

function services(
  level: number,
  box: T.BoxGeometry,
  pipe: T.CylinderGeometry,
  metal: T.Material,
  activePhase: OfficePhaseLike = phase,
) {
  const group = new T.Group();
  const base = (level - 1) * rise;
  const activeRiser = riserFor(activePhase);
  const addBatch = (trade: string, blocks: Parts, tubes: Parts) => {
    const runs = new T.Group();
    runs.name = trade;
    blocks.bind(runs, box, metal);
    tubes.bind(runs, pipe, metal);
    group.add(runs);
  };
  for (const row of [...levelRuns(level, activePhase), activeRiser]) {
    const blocks = new Parts(),
      tubes = new Parts();
    const tradeKey = (row.trade ?? "plumbing") as Trade;
    const colour = trades[tradeKey] ?? trades.plumbing;
    const route = row === activeRiser ? "riser" : tradeKey;
    if (!("points" in row) || !row.points) {
      // Mark the two terminals. There is deliberately no inferred connecting line.
      for (const terminal of [row.start, row.end]) {
        if (!terminal) continue;
        const { x, y, z } = point(terminal);
        tubes.add(colour, x, y, z, 0.24, 0.08, 0.24);
        tubes.add("#461f2a", x, y + 0.044, z, 0.15, 0.016, 0.15);
      }
    } else
      for (let i = 1; i < row.points.length; i++) {
        const a = point(row.points[i - 1]),
          b = point(row.points[i]);
        // Partition the single shaft reservation at floor boundaries without adding connectors.
        if (row === activeRiser) {
          a.y = Math.max(base, a.y);
          b.y = Math.min(base + rise, b.y);
        }
        const delta = b.clone().sub(a),
          length = delta.length(),
          dir = delta.normalize();
        const axis = dir.x ? 0 : dir.z ? 2 : 1;
        const { x, y, z } = a.clone().lerp(b, 0.5);
        const [w, h, d] = point(row.size ?? [100, 100, 100]).toArray();
        const duct = tradeKey === "hvac" || tradeKey === "electrical";
        const tint = new T.Color(colour);
        const light = "#" + tint.clone().lerp(new T.Color(0xffffff), 0.35).getHexString();
        const dark = "#" + tint.multiplyScalar(0.36).getHexString();
        if (duct) {
          const dx = w + Math.abs(b.x - a.x),
            dz = d + Math.abs(b.z - a.z);
          blocks.add(colour, x, y, z, dx, h, dz);
          for (const k of [-1, 1])
            blocks.add(
              light,
              x + (axis === 2 ? k * w * 0.42 : 0),
              y + h / 2,
              z + (axis === 0 ? k * d * 0.42 : 0),
              axis === 0 ? dx : 0.018,
              0.019,
              axis === 2 ? dz : 0.018,
            );
        } else {
          tubes.add(colour, x, y, z, w, length, w, axis);
        }
        const count = Math.max(1, Math.ceil(length / (row.trade === "electrical" ? 0.6 : 1.28)));
        for (let j = 0; j <= count; j++) {
          if (row === activeRiser && (j === 0 || j === count)) continue;
          const p = a.clone().lerp(b, j / count);
          if (duct) {
            blocks.add(
              dark,
              p.x,
              p.y,
              p.z,
              axis === 0 ? 0.048 : w + 0.035,
              h + 0.032,
              axis === 2 ? 0.048 : d + 0.035,
            );
            blocks.add(
              light,
              p.x,
              p.y,
              p.z,
              axis === 0 ? 0.022 : w + 0.042,
              h + 0.044,
              axis === 2 ? 0.022 : d + 0.042,
            );
          } else {
            tubes.add(dark, p.x, p.y, p.z, w * 1.35, 0.115, w * 1.35, axis);
            tubes.add(light, p.x, p.y, p.z, w * 1.38, 0.064, w * 1.38, axis);
          }
        }
      }
    addBatch(route, blocks, tubes);
  }
  const obstacles = new Parts();
  for (const {
    box: [lo, hi],
    id,
  } of activePhase.obstacles.filter((o) => o.id.startsWith(levelName(level)))) {
    const a = point(lo),
      b = point(hi),
      dim = b.clone().sub(a),
      mid = a.lerp(b, 0.5);
    const tint = id.endsWith("Beam") ? "#ff843d" : "#ff4b5a";
    obstacles.add(tint, mid.x, mid.y, mid.z, dim.x, dim.y, dim.z);
    for (let i = 1; i < 6; i += 2)
      obstacles.add(
        "#773525",
        mid.x,
        mid.y,
        b.z - (dim.z * i) / 6,
        dim.x + 0.004,
        dim.y + 0.004,
        dim.z / 8,
      );
  }
  addBatch("obstacles", obstacles, new Parts());
  return group;
}
// This screen is a texture on the meeting room wall. It reads the exact same level rows as the cutaway.
function meetingDisplay() {
  const panel = document.createElement("canvas");
  panel.width = 1024;
  panel.height = 576;
  const ctx = panel.getContext("2d")!;
  const map = new T.CanvasTexture(panel);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const screen = new T.Mesh(new T.PlaneGeometry(1.87, 1.05), new T.MeshBasicMaterial({ map }));
  screen.position.set(9.84, 1.505, 0.619);
  let previous = 0;
  function show(n: number) {
    if (n === previous) return;
    previous = n;
    const gradient = ctx.createLinearGradient(0, 0, 940, 550);
    gradient.addColorStop(0, "#1e3041");
    gradient.addColorStop(1, "#0b131d");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1024, 576);
    ctx.fillStyle = "#72edd5";
    ctx.font = "bold 32px Arial";
    ctx.fillText("X–RAY", 54, 73);
    ctx.fillStyle = "#bcc9d8";
    ctx.font = "24px Arial";
    ctx.fillText("OFFICE   /   REV B", 755, 73);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 44px Arial";
    ctx.fillText(levelName(n) + "   Services", 54, 155);
    ctx.strokeStyle = "#304359";
    ctx.lineWidth = 1.4;
    const plan = ([x, y]: number[]) => [57 + x * 0.041, 211 + y * 0.041] as const;
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 8; j++) ctx.strokeRect(57 + 41 * i, 211 + 41 * j, 41, 41);
    for (const [i, row] of levelRuns(n).entries()) {
      const colour = trades[row.trade as Trade],
        y = 231 + i * 82;
      ctx.fillStyle = colour;
      ctx.fillRect(612, y - 16, 20, 20);
      ctx.font = "bold 26px Arial";
      ctx.fillText(row.id, 654, y + 2);
      ctx.fillStyle = "#eff5ff";
      ctx.font = "26px Arial";
      ctx.textAlign = "right";
      ctx.fillText(
        row.lengthMm === null ? "Blocked" : row.lengthMm.toLocaleString("en-AU") + " mm",
        960,
        y + 2,
      );
      ctx.textAlign = "left";
      if ("points" in row && row.points) {
        ctx.lineWidth = row.trade === "hvac" ? 15 : 6;
        ctx.strokeStyle = colour;
        ctx.beginPath();
        ctx.moveTo(...plan(row.points[0]));
        for (const p of row.points.slice(1)) ctx.lineTo(...plan(p));
        ctx.stroke();
      }
    }
    const issue = obstacleAt(n);
    if (issue) {
      const [x, y] = plan(issue.box[0]),
        [x2, y2] = plan(issue.box[1]);
      ctx.fillStyle = "#ff8441";
      ctx.fillRect(x, y, x2 - x, y2 - y);
    }
    map.needsUpdate = true;
  }
  return { screen, show };
}

// Keep label boxes at the margins and move only the projection onto the model during orbit.
// CSS places each flag in a distinct slot. No leader is drawn to a clipped anchor.
function projectLabels(host: HTMLElement, camera: T.Camera, w: number, h: number) {
  const labels = host.querySelectorAll<HTMLElement>(".on-pin");
  const updates = Array.from(labels, (pin) => {
    const world = point(pin.dataset.xyz!.split(",").map(Number)).project(camera);
    const x = ((world.x + 1) * w) / 2,
      y = ((1 - world.y) * h) / 2;
    const flag = pin.lastElementChild as HTMLElement;
    const left = flag.offsetLeft,
      top = flag.offsetTop,
      right = left + flag.offsetWidth,
      bottom = top + flag.offsetHeight;
    const x1 = Math.max(left, Math.min(x, right)),
      y1 = Math.max(top, Math.min(y, bottom));
    const clipped = x < 7 || y < 7 || x > w - 7 || y > h - 7 || flag.offsetWidth === 0;
    return { pin, x, y, x1, y1, clipped };
  });
  for (const { pin, x, y, x1, y1, clipped } of updates) {
    pin.style.visibility = clipped ? "hidden" : "visible";
    if (clipped) continue;
    pin.querySelector("path")!.setAttribute("d", `M${x1},${y1} L${x},${y}`);
    for (const mark of pin.querySelectorAll("circle")) {
      mark.setAttribute("cx", String(x));
      mark.setAttribute("cy", String(y));
    }
  }
}

function groundPlane() {
  const map = texture((c) => {
    c.scale(1.5, 1);
    c.translate(400, 400);
    c.fillStyle = "#020911";
    c.shadowColor = "#030916";
    c.shadowBlur = 42;
    c.fillRect(-89, -60, 178, 120);
    c.shadowBlur = 0;
    c.strokeStyle = "#759bb791";
    c.lineWidth = 0.6;
    for (let i = -390; i <= 390; i += 30) {
      c.beginPath();
      c.moveTo(i, -400);
      c.lineTo(i, 400);
      c.moveTo(-400, i);
      c.lineTo(400, i);
      c.stroke();
    }
    c.globalCompositeOperation = "destination-in";
    const fade = c.createRadialGradient(0, 0, 56, 0, 0, 355);
    fade.addColorStop(0, "#000");
    fade.addColorStop(0.35, "#0006");
    fade.addColorStop(1, "#0000");
    c.fillStyle = fade;
    c.fillRect(-400, -400, 800, 800);
  });
  const grid = new T.Mesh(
    new T.PlaneGeometry(54, 54),
    new T.MeshBasicMaterial({ map, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  grid.rotation.x = -Math.PI / 2;
  grid.renderOrder = -1;
  return grid;
}

export function createOfficeScene(
  canvas: HTMLCanvasElement,
  tower: HTMLElement,
  floor: HTMLElement,
  select: (n: number) => void,
  isolate: (id: Trade | null) => void,
  onWalkHud?: (hud: WalkHudState) => void,
) {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!context) throw new Error("WebGL 2 unavailable");
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const box = new T.BoxGeometry(),
    pipe = new T.CylinderGeometry(0.5, 0.5, 1, 20);
  const metal = new T.MeshPhongMaterial({ shininess: 32, specular: 0x344258 });
  const { shell, finish, interior, glass } = cutaway(box, metal);
  const plain = new T.MeshPhongMaterial({ color: 0xacb8bf, shininess: 8 });
  const monitor = meetingDisplay();
  const meetingDoor = createMeetingDoor();
  interior.add(monitor.screen, meetingDoor);
  scene.add(interior);
  const muted = new T.MeshPhongMaterial({
    color: 0x9db7d5,
    specular: 0x25354d,
    transparent: true,
    opacity: 0.83,
    depthWrite: false,
  });
  const veil = new T.MeshPhongMaterial({
    color: 0x635c5b,
    transparent: true,
    opacity: 0.94,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const highlight = new T.MeshBasicMaterial({ color: 0x5dffff });
  const halo = new T.MeshBasicMaterial({
    color: 0x0cfff3,
    transparent: true,
    depthWrite: false,
    opacity: 0.29,
    blending: T.AdditiveBlending,
  });
  const plaza = createPlaza();
  scene.add(plaza);
  const offices = createTowerLevel();
  const cobalt = new T.MeshPhongMaterial({ shininess: 68, specular: 0x7f94b6, emissive: 0x010a11 });
  const plates = storeys.map((_, i) => {
    const structure = i === 0 ? shell : shell.clone();
    structure.position.y = rise * i;
    const routes = services(i + 1, box, pipe, cobalt);
    const suite = i === 0 ? offices : offices.clone();
    suite.position.y = i * rise;
    scene.add(suite);
    const edge = new T.Group();
    const rails = new Parts();
    for (const z of [0, depth]) rails.add("#ffffff", width / 2, -0.08, z, width + 0.18, 0.1, 0.13);
    for (const z of [0, depth])
      for (const x of [0, width]) rails.add("#ffffff", x, 1.56, z, 0.084, 3.27, 0.084);
    for (const z of [0, depth]) rails.add("#ffffff", 6, 3.2, z, 12.12, 0.08, 0.08);
    for (const x of [0, width]) rails.add("#ffffff", x, 3.2, 4, 0.08, 0.08, 8.12);
    for (const x of [0, width]) rails.add("#ffffff", x, -0.08, depth / 2, 0.22, 0.15, depth + 0.22);
    rails.bind(edge, box, highlight);
    // A shallow additive rim follows the actual perimeter, including after orbit.
    const glow = new Parts();
    for (const y of [-0.08, 3.2]) {
      for (const z of [0, depth]) glow.add("#ffffff", width / 2, y, z, width + 0.2, 0.29, 0.3);
      for (const x of [0, width]) glow.add("#ffffff", x, y, depth / 2, 0.31, 0.29, depth + 0.2);
    }
    for (const x of [0, width])
      for (const z of [0, depth]) glow.add("#ffffff", x, 1.56, z, 0.25, 3.33, 0.25);
    glow.bind(edge, box, halo);
    edge.position.y = rise * i;
    scene.add(structure, routes, edge);
    return { structure, routes, edge, suite };
  });
  const grid = groundPlane();
  const surround = enclosure(glass);
  const skyGeo = new T.CylinderGeometry(26, 26, 35, 112, 1, true);
  const uv = skyGeo.getAttribute("uv");
  // Inside-facing UVs preserve the photograph's direction. The mirrored return joins
  // the two edges of this partial panorama without an abrupt wrap at the back.
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, 1.634 - uv.getX(i) * 2, 0.53 + (uv.getY(i) - 0.5) * 1.63);
  const skyline = new T.Mesh(skyGeo, new T.MeshBasicMaterial({ side: T.BackSide }));
  scene.add(grid, surround, skyline);
  const walk = eyeCamera(floor, schedule, onWalkHud);
  renderer.shadowMap.autoUpdate = false;
  let regenerate = true;
  const light = createLighting(scene, schedule);
  let state: Display = {
    level: 4,
    shell: true,
    focus: null,
    dusk: true,
    furnished: true,
    walk: false,
  };
  let frame = 0;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function view(host: HTMLElement, full: boolean) {
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 220);
    const controls = new OrbitControls(camera, host);
    controls.minPolarAngle = full ? 0.87 : 0.07;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minZoom = 0.58;
    controls.maxZoom = 9;
    controls.zoomSpeed = 1.15;
    controls.rotateSpeed = 0.62;
    controls.addEventListener("change", schedule);
    const reset = () => {
      controls.target.copy(centre(full ? 0 : state.level));
      camera.position
        .copy(controls.target)
        .addScaledVector(
          (full ? new T.Vector3(0.98, 0.248, 1.52) : new T.Vector3(0.88, 1.16, 1.38)).normalize(),
          72,
        );
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      controls.update();
      schedule();
    };
    reset();
    const pick = (e: PointerEvent) => {
      if (state.walk) return;
      const rect = host.getBoundingClientRect();
      const tag = Array.from(host.querySelectorAll<HTMLElement>("[data-plate]")).find((t) => {
        const r = t.getBoundingClientRect();
        return (
          Math.abs(r.left + r.width / 2 - e.clientX) < 19 &&
          Math.abs(r.top + r.height / 2 - e.clientY) < 13
        );
      });
      if (tag) {
        select(Number(tag.dataset.plate));
        return;
      }
      const pointer = new T.Vector2(
        ((e.clientX - rect.left) * 2) / rect.width - 1,
        1 - ((e.clientY - rect.top) * 2) / rect.height,
      );
      const ray = new T.Raycaster();
      ray.setFromCamera(pointer, camera);
      if (!full) {
        const runs = plates[state.level - 1].routes.children.filter(
          (g) => g.visible && g.name in trades,
        );
        const hit = ray.intersectObjects(runs, true)[0];
        const id = hit?.object.parent?.name as Trade | undefined;
        isolate(id && id !== state.focus ? id : null);
        return;
      }
      // Hit-test the tower independently of which floors were visible in the last scissor pass.
      const boxes = plates.map((_, i) => {
        const bounds = new T.Box3(
          new T.Vector3(0, i * rise - 0.36, 0),
          new T.Vector3(width, (i + 1) * rise - 0.36, depth),
        );
        const hit = ray.ray.intersectBox(bounds, new T.Vector3());
        return { level: i + 1, distance: hit?.distanceTo(ray.ray.origin) ?? Infinity };
      });
      const nearest = boxes.sort((a, b) => a.distance - b.distance)[0];
      if (Number.isFinite(nearest.distance)) select(nearest.level);
    };
    let start: PointerEvent | undefined;
    const down = (e: PointerEvent) => {
      start = e.isPrimary && e.button === 0 ? e : undefined;
    };
    const up = (e: PointerEvent) => {
      if (
        start?.pointerId === e.pointerId &&
        Math.hypot(start.clientX - e.clientX, start.clientY - e.clientY) < 5
      )
        pick(e);
      start = undefined;
    };
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const offset = camera.position.clone().sub(controls.target);
      const polar = new T.Spherical().setFromVector3(offset);
      switch (e.key) {
        case "ArrowLeft":
        case "ArrowRight":
          polar.theta += e.key === "ArrowLeft" ? -0.15 : 0.15;
          break;
        case "ArrowDown":
        case "ArrowUp":
          polar.phi += e.key === "ArrowUp" ? -0.12 : 0.12;
          break;
        case "+":
        case "=":
        case "-":
          camera.zoom = T.MathUtils.clamp(
            camera.zoom * (e.key === "-" ? 0.82 : 1.22),
            controls.minZoom,
            controls.maxZoom,
          );
          break;
        case "Home":
          reset();
          break;
        default:
          return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (e.key !== "Home")
        camera.position.copy(controls.target).add(offset.setFromSpherical(polar));
      controls.update();
      schedule();
    };
    host.addEventListener("pointerdown", down);
    host.addEventListener("pointerup", up);
    host.addEventListener("keydown", key);
    host.addEventListener("dblclick", reset);
    const paint = () => {
      const w = host.clientWidth,
        h = host.clientHeight;
      if (!w || !h) return;
      const base = full ? 0 : (state.level - 1) * rise;
      grid.position.set(width / 2, base - 0.47, depth / 2);
      plaza.visible = full && state.shell;
      grid.visible = !state.walk && !plaza.visible;
      surround.visible = state.walk;
      surround.position.y = base;
      if (!full && regenerate && state.shell) {
        renderer.shadowMap.needsUpdate = true;
        regenerate = false;
      }
      const occupied = state.shell && state.furnished;
      interior.visible = occupied;
      if (occupied) {
        monitor.show(state.level);
        meetingDoor.rotation.y = walk.doorAngle();
      }
      interior.position.y = (state.level - 1) * rise;
      glass.map = light.position(
        full ? (state.level - 1) * rise : base,
        state.dusk,
        !full && state.shell,
      );
      glass.opacity = full ? 0.59 : state.walk ? 0.012 : 0.93;
      skyline.visible = state.walk;
      skyline.position.set(6, base + 1.3 + (4 - state.level) * 0.38, 4);
      skyline.material.map = glass.map;
      for (const [i, { structure, routes, edge, suite }] of plates.entries()) {
        const selected = i + 1 === state.level;
        suite.visible = full && !selected && occupied;
        structure.visible = state.shell && (full || selected);
        edge.visible = full && selected && state.shell;
        routes.visible = full || selected;
        if (!routes.visible) continue;
        for (const obj of structure.children) {
          if (obj instanceof T.InstancedMesh) {
            obj.visible = obj.name !== "slab" || !full || selected;
            obj.material = full && !selected ? muted : metal;
          } else if (obj instanceof T.Mesh) {
            if (obj.material !== glass)
              obj.material = full && !selected ? veil : occupied ? finish : plain;
          }
        }
        for (const run of routes.children)
          run.visible =
            !state.focus ||
            run.name === "obstacles" ||
            run.name === state.focus ||
            (run.name === "riser" && state.focus === riser.trade);
      }
      // Retain orbit and pan when changing floors. Framing follows the actual available pane.
      const span = full
        ? Math.max(34.6 / h, 15.25 / Math.max(1, w - 42))
        : Math.max(11.8 / h, 16.1 / w);
      const shift = full ? Math.min(21, w * 0.06) * span : 0;
      Object.assign(camera, {
        left: (-span * w) / 2 - shift,
        right: (span * w) / 2 - shift,
        top: (span * h) / 2,
        bottom: (-span * h) / 2,
      });
      camera.updateProjectionMatrix();
      const x = host.offsetLeft,
        y = canvas.clientHeight - host.offsetTop - h;
      renderer.setViewport(x, y, w, h);
      renderer.setScissor(x, y, w, h);
      if (state.walk) {
        const eye = walk.pose(w, h, base);
        renderer.render(scene, eye);
        host.dataset.camera = [...eye.position.toArray(), eye.rotation.x, eye.rotation.y]
          .map((n) => n.toFixed(3))
          .join(",");
        return;
      }
      renderer.render(scene, camera);
      host.dataset.camera = [...camera.position.toArray(), camera.zoom]
        .map((v) => v.toFixed(3))
        .join(",");
      if (full) {
        host.querySelectorAll<HTMLElement>("[data-plate]").forEach((tag) => {
          const n = Number(tag.dataset.plate);
          const p = centre(n).project(camera);
          tag.style.top = ((1 - p.y) * h) / 2 + "px";
          tag.hidden =
            n !== state.level && ((rise * camera.zoom) / span < 25 || camera.zoom > 1.65);
          tag.style.left =
            Math.max(3, ((1 + p.x) * w) / 2 - (7.3 * camera.zoom) / span - 41) + "px";
        });
      } else {
        projectLabels(host, camera, w, h);
        const tag = host.querySelector<HTMLElement>("[data-obstacle],[data-route]");
        const issue = obstacleAt(state.level);
        const run = levelRuns(state.level).find((r) => r.trade === state.focus);
        // Anchor to a real run segment. The endpoints' midpoint can be in empty space.
        const path = run && "points" in run ? run.points : null;
        const points = path?.length ? path.slice(Math.floor(path.length / 2) - 1) : issue?.box;
        if (points && tag) {
          const p = point(points[0]).lerp(point(points[1]), 0.5).project(camera);
          const x = ((1 + p.x) * w) / 2,
            y = ((1 - p.y) * h) / 2;
          tag.style.left = x + "px";
          tag.style.top = y + "px";
          tag.style.visibility = x < 62 || x > w - 62 || y < 68 || y > h ? "hidden" : "visible";
        }
      }
    };
    return {
      host,
      controls,
      camera,
      reset,
      paint,
      dispose() {
        host.removeEventListener("pointerdown", down);
        host.removeEventListener("pointerup", up);
        host.removeEventListener("keydown", key);
        host.removeEventListener("dblclick", reset);
        controls.dispose();
      },
    };
  }
  const overview = view(tower, true),
    detail = view(floor, false);
  function draw() {
    frame = 0;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h || context?.isContextLost()) return;
    const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio), Math.sqrt(6700000 / (w * h)));
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio))
      renderer.setSize(w, h, false);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    overview.paint();
    detail.paint();
    canvas.dataset.level = String(state.level);
    canvas.dataset.walk = String(state.walk);
    canvas.dataset.light = state.dusk ? "dusk" : "day";
    canvas.dataset.environment = state.dusk ? (light.photo() ? "manhattan" : "loading") : "day";
    canvas.dataset.interior = interior.visible ? "furnished" : "off";
    canvas.dataset.door = walk.doorOpen() ? "open" : "closed";
  }
  const resize = new ResizeObserver(schedule);
  for (const el of [tower, floor, canvas]) resize.observe(el);
  return {
    update(next: Display) {
      const dy = (next.level - state.level) * rise;
      detail.camera.position.y += dy;
      detail.controls.target.y += dy;
      const prevPhase = state.phase ?? phase;
      const nextPhase = next.phase ?? phase;
      if (nextPhase !== prevPhase) {
        plates.forEach((plate, i) => {
          scene.remove(plate.routes);
          plate.routes.traverse((obj) => {
            if (obj instanceof T.InstancedMesh) obj.dispose();
          });
          const rebuilt = services(i + 1, box, pipe, cobalt, nextPhase);
          plate.routes = rebuilt;
          scene.add(rebuilt);
        });
        regenerate = true;
      }
      if (
        next.level !== state.level ||
        next.furnished !== state.furnished ||
        next.focus !== state.focus ||
        next.shell !== state.shell ||
        next.walk !== state.walk
      )
        regenerate = true;
      detail.controls.enabled = !next.walk;
      walk.enable(next.walk, !next.furnished);
      state = next;
      schedule();
    },
    go: walk.go,
    toggleDoor: walk.toggleDoor,
    requestFreeLook: walk.requestFreeLook,
    reset() {
      if (state.walk) {
        walk.go("Studio");
        return;
      }
      overview.reset();
      detail.reset();
    },
    dispose() {
      resize.disconnect();
      walk.dispose();
      overview.dispose();
      detail.dispose();
      cancelAnimationFrame(frame);
      const materials = new Set<T.Material>([muted, veil, plain, highlight, metal, finish]);
      const geometries = new Set<T.BufferGeometry>();
      scene.traverse((obj) => {
        if (!(obj instanceof T.Mesh)) return;
        if (obj instanceof T.InstancedMesh) obj.dispose();
        geometries.add(obj.geometry);
        materials.add(obj.material);
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => {
        if (m !== glass && m !== skyline.material && "map" in m && m.map instanceof T.Texture)
          m.map.dispose();
        m.dispose();
      });
      light.dispose();
      renderer.dispose();
    },
  };
}
