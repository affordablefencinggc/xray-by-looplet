// Writes fixtures/render-fixture.png (a synthetic scene, 640x480) and fixtures/render-noise-large.png (incompressible noise, used for the large-image case).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePng } from "./png-tools.mjs";
const dir = join(import.meta.dirname, "..", "fixtures");
const scene = (x, y) => {
  if (x > 160 && x < 480 && y > 216 && y < 408) return x > 288 && x < 352 && y > 298 ? [90, 60, 40] : [200, 190, 170];
  if (y < 216 && y > 106 && Math.abs(x - 320) < (y - 106) * 2.2 && y > 106) return [150, 60, 50];
  return [120 + Math.floor(y * 90 / 480), 170 + Math.floor(y * 60 / 480), 230 - Math.floor(y * 40 / 480)];
};
writeFileSync(join(dir, "render-fixture.png"), encodePng(640, 480, scene));
// Noise from a fixed seeded generator (mulberry32), so the file is the same every time: 1500 x 1500 x 3 bytes of entropy, about 6.7 MB as a PNG, about 9 million base64 characters.
let seed = 0x9e3779b9; const next = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (t ^ (t >>> 14)) >>> 0; };
writeFileSync(join(dir, "render-noise-large.png"), encodePng(1500, 1500, () => [next() & 255, next() & 255, next() & 255]));
console.log("ok");
