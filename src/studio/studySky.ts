import * as THREE from "three";
import { skyAtmosphereForPreset } from "./presentEnvironment";
import type { PresentTimePresetId } from "./presentMode";

/** A seamless sky for the low street camera. The tree band facing the house
 * supplies parallax-free distant reflections, never model or quantity data. */
export function studySky(time: PresentTimePresetId, garden: boolean) {
  const sky = skyAtmosphereForPreset(time);
  const canvas = document.createElement("canvas");
  const w = canvas.width = 2048;
  const h = canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, sky.zenithColor);
  gradient.addColorStop(.36, sky.zenithColor);
  gradient.addColorStop(.455, sky.midSkyColor);
  gradient.addColorStop(.5, sky.horizonColor);
  gradient.addColorStop(.515, sky.groundColor);
  gradient.addColorStop(1, sky.groundColor);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  let seed = 501;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const values = Float32Array.from({ length: 65536 }, random);
  function noise(x: number, y: number) {
    const a = Math.floor(x), b = Math.floor(y);
    const u = x - a, v = y - b;
    const at = (i: number, j: number) => values[(i & 255) + ((j & 255) << 8)]!;
    return (at(a,b)*(1-u) + at(a+1,b)*u)*(1-v) + (at(a,b+1)*(1-u) + at(a+1,b+1)*u)*v;
  }
  const strip = ctx.getImageData(0, 360, w, 150);
  for (let y = 0; y < 150; y++) {
    for (let x = 0; x < w; x++) {
      const t = y + 8 * Math.sin(x * Math.PI / 128) + 7 * noise(x / 32, y / 34);
      const n = noise(x / 64, t / 14) * .5 + noise(x / 16, t / 7) * .3 + noise(x / 8, t / 2) * .2;
      const alpha = Math.min(.58, Math.max(0, n - .44) * sky.cloudAlpha * 2.65) * Math.sin(y * Math.PI / 150);
      const k = (y*w + x)*4;
      for (let i = k; i < k+3; i++) strip.data[i] += (255 - strip.data[i]!) * alpha;
    }
  }
  ctx.putImageData(strip, 0, 360);

  // +Z is behind the camera in Three's equirectangular projection.
  if (garden) {
    for (let i = 0; i < 19; i++) {
      const x = w*.66 + i*21 + 8*random();
      const y = 440 + 55*random();
      ctx.strokeStyle = "#393e31";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 541);
      ctx.lineTo(x-5, y);
      ctx.stroke();
      for (let j = 0; j < 14; j++) {
        const cx = x + 52*random()-26, cy = y + 48*random()-24;
        ctx.lineWidth = .8;
        ctx.beginPath();
        ctx.moveTo(x-2, y+34);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        for (let leaf = 0; leaf < 75; leaf++) {
          ctx.fillStyle = ["#273528", "#434d31", "#687546", "#313e33"][Math.floor(random()*4)]!;
          ctx.fillRect(cx + 22*(random()-.5), cy + 14*(random()-.5), 1+random()*3, 1+random()*2);
        }
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
