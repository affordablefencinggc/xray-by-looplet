import * as T from "three";
import panorama from "./office-manhattan.jpg";
import { createInterior } from "./officeKit.ts";

function swatch() {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 800;
  const ctx = canvas.getContext("2d")!;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return { ctx, map };
}

// Coordinate-seeded procedural materials for the floor and daylight skyline.
function noise() {
  let seed = 5381;
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export function studioFloor() {
  const { ctx: c, map } = swatch(),
    next = noise();
  c.fillStyle = "#74563c";
  c.fillRect(0, 0, 1200, 800);
  for (let z = 0; z < 800; z += 16) {
    for (let x = -Math.round(next() * 171); x < 1200; x += 172) {
      c.fillStyle = ["#ceab84", "#c6a37d", "#d2b491", "#c19972", "#c9a987"][Math.floor(next() * 5)];
      c.fillRect(x, z, 171.4, 15.5);
      for (let i = 0; i < 24; i++) {
        c.fillStyle = i % 3 ? "#41240812" : "#ffdfb129";
        c.fillRect(x + next() * 38, z + next() * 15, 45 + next() * 85, 0.7);
      }
    }
  }
  // Alternating carpet tiles in the two bays and a woven inset in the meeting room.
  for (const [x, z, w, h] of [
    [163, 29, 477, 336],
    [163, 419, 477, 347],
    [823, 65, 351, 445],
  ]) {
    c.save();
    c.fillStyle = "#867964";
    c.fillRect(x - 2, z - 2, w + 4, h + 4);
    c.beginPath();
    c.rect(x, z, w, h);
    c.clip();
    for (let a = 0; a < w; a += 50)
      for (let b = 0; b < h; b += 50) {
        c.fillStyle = x > 800 ? "#9f9a8b" : (a + b) % 100 === 0 ? "#82878a" : "#878b8d";
        c.fillRect(x + a, z + b, 50, 50);
        c.fillStyle = "#f2f4f21a";
        for (let i = 0; i < 24; i++) {
          const cross = (a + b) % 100 === 0;
          c.fillRect(
            x + a + (cross ? 0 : i * 2),
            z + b + (cross ? i * 2 : 0),
            cross ? 50 : 1,
            cross ? 1 : 50,
          );
        }
      }
    for (let i = 0; i < 30000; i++) {
      c.fillStyle = i % 2 ? "#38332920" : "#ffffff1b";
      c.fillRect(x + next() * w, z + next() * h, 1, 1);
    }
    c.restore();
  }
  for (const side of [false, true]) {
    const g = c.createLinearGradient(0, 0, side ? 0 : 108, side ? 108 : 0);
    g.addColorStop(0, "#202131cc");
    g.addColorStop(0.4, "#171f3044");
    g.addColorStop(1, "#19273800");
    c.fillStyle = g;
    c.fillRect(0, 0, 1200, 800);
  }
  for (const x of [24, 600, 1176])
    for (const y of [24, 776]) {
      if (x === 600 && y === 776) continue;
      const g = c.createRadialGradient(x, y, 13, x, y, 72);
      g.addColorStop(0, "#161c2c9e");
      g.addColorStop(1, "#161c2c00");
      c.fillStyle = g;
      c.fillRect(x - 72, y - 72, 144, 144);
    }
  const interior = createInterior(c);
  return { interior, map };
}

export function skyline(dusk: boolean) {
  const { ctx: c, map } = swatch(),
    next = noise();
  const sky = c.createLinearGradient(0, 0, 0, 800);
  for (const [i, col] of (dusk
    ? ["#111c42", "#314f88", "#f0a379", "#7f7284", "#21314a"]
    : ["#68a0c3", "#a8d8e9", "#ffeece", "#bed2d9", "#829caf"]
  ).entries())
    sky.addColorStop(i / 4, col);
  c.fillStyle = sky;
  c.fillRect(0, 0, 1200, 800);
  for (let layer = 0; layer < 3; layer++) {
    for (let x = 0; x < 1200;) {
      const w = Math.round(32 + next() * (60 + layer * 23)),
        y = Math.round(315 + layer * 160 - next() * 200);
      const face = dusk ? ["#495475", "#283c5c", "#142b44"] : ["#bdd0d9", "#9ab4c1", "#698ea1"];
      c.fillStyle = face[layer];
      c.fillRect(x, y, w, 810 - y);
      c.fillRect(x + w * 0.15, y - 14, w * 0.5, 18);
      if (next() > 0.64) c.fillRect(x + w * 0.2, y - 59, 2, 54);
      c.fillStyle = "#1829414f";
      c.fillRect(x + w * 0.67, y, w * 0.33, 810 - y);
      const pitch = layer * 5 + 9;
      for (let j = y + 9; j < 800; j += pitch)
        for (let i = x + 5; i < x + w - 6; i += pitch * 0.69) {
          c.fillStyle = dusk
            ? next() > 0.75
              ? "#ffe2a7c8"
              : "#b7e9ff1a"
            : next() > 0.75
              ? "#ffeabc91"
              : "#e6f5ff61";
          c.fillRect(i, j, pitch * 0.45, pitch * 0.54);
        }
      x += w + Math.round(next() * 23);
    }
  }
  c.transform(1, 0, -0.43, 1, 0, 0);
  for (const x of [100, 200, 266, 791, 1240, 1310]) {
    c.fillStyle = "#ffffff08";
    c.fillRect(x, 0, x === 266 ? 194 : 27, 800);
  }
  return map;
}

// Keep the shadow caster fixed in model space on orbit. These presets are for display,
// not a geolocated sun-path or illumination calculation.
export function createLighting(scene: T.Scene, ready: () => void) {
  const sun = new T.DirectionalLight();
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 42 });
  sun.shadow.normalBias = 0.009;
  sun.shadow.bias = -0.00014;
  sun.shadow.radius = 2.1;
  const fill = new T.HemisphereLight(0xddecff, 0xd2c5ba);
  const rim = new T.DirectionalLight(0xc8e6ff);
  rim.position.set(2, 6, 7);
  const pools = [
    [4, 1.77],
    [4, 5.82],
    [9.88, 2.87],
    [9.56, 6.52],
  ].map(([x, z]) => {
    const lamp = new T.PointLight(0xffcb85, 0, 4.68, 1.7);
    lamp.position.set(x, 2.19, z);
    return lamp;
  });
  scene.add(sun, sun.target, fill, rim, ...pools);
  const day = skyline(false);
  day.wrapS = T.MirroredRepeatWrapping;
  let closed = false,
    available = false;
  const night = new T.TextureLoader().load(
    panorama,
    () => {
      if (closed) {
        night.dispose();
        return;
      }
      available = true;
      ready();
    },
    undefined,
    () => {
      if (!closed) ready();
    },
  );
  night.colorSpace = T.SRGBColorSpace;
  night.wrapS = T.MirroredRepeatWrapping;
  night.anisotropy = 4;
  return {
    position(base: number, dusk: boolean, withShadows: boolean) {
      sun.position.set(-2.8, base + 11.2, 9);
      sun.target.position.set(6, base + 1.4, 4);
      sun.color.set(dusk ? 0x91bbff : 0xffdec0);
      sun.intensity = dusk ? 1.16 : 2.16;
      rim.intensity = dusk ? 0.97 : 0.78;
      fill.intensity = dusk ? 0.76 : 1.46;
      sun.castShadow = withShadows;
      for (const lamp of pools) {
        lamp.position.y = base + 2.19;
        lamp.intensity = withShadows ? (dusk ? 8.05 : 1.25) : dusk ? 11 : 1.25;
      }
      return dusk && available ? night : day;
    },
    photo() {
      return available;
    },
    dispose() {
      closed = true;
      day.dispose();
      night.dispose();
      sun.shadow.dispose();
    },
  };
}
