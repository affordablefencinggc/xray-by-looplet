import * as THREE from "three";

/**
 * Deterministic Van der Corput / Halton low-discrepancy sequence in [0, 1)
 * used for jittered sub-pixel anti-aliasing and soft solar-disk penumbra shadows.
 */
export function halton(index: number, base: number): number {
  let i = Math.max(1, Math.floor(index));
  let f = 1;
  let r = 0;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}

/** Returns centered sub-pixel offset in [-0.5, 0.5) for sample index (1-based). */
export function haltonSubpixelJitter(sampleIndex: number): [number, number] {
  return [halton(sampleIndex, 2) - 0.5, halton(sampleIndex, 3) - 0.5];
}

/**
 * Computes a soft solar-disk angular jitter around the primary sun direction for
 * natural penumbra shadow edges while keeping sun distance exact.
 */
export function sunDiskJitterOffset(
  baseOffset: readonly [number, number, number],
  sampleIndex: number,
  coneDegrees = 1.4,
): [number, number, number] {
  const [bx, by, bz] = baseOffset;
  const dist = Math.hypot(bx, by, bz);
  if (dist < 1e-6 || sampleIndex <= 1) return [bx, by, bz];

  const r = Math.sqrt(halton(sampleIndex, 5));
  const angle = halton(sampleIndex, 7) * Math.PI * 2;
  const maxSpread = Math.tan((coneDegrees * Math.PI) / 180) * dist;
  const u = r * Math.cos(angle) * maxSpread;
  const v = r * Math.sin(angle) * maxSpread;

  // Construct orthonormal basis perpendicular to baseOffset
  const nx = bx / dist;
  const ny = by / dist;
  const nz = bz / dist;
  const refX = Math.abs(ny) < 0.9 ? 0 : 1;
  const refY = Math.abs(ny) < 0.9 ? 1 : 0;
  const refZ = 0;
  // tx = cross(n, ref)
  let tx = ny * refZ - nz * refY;
  let ty = nz * refX - nx * refZ;
  let tz = nx * refY - ny * refX;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;
  // ux = cross(n, t)
  const ux = ny * tz - nz * ty;
  const uy = nz * tx - nx * tz;
  const uz = nx * ty - ny * tx;

  const jx = bx + tx * u + ux * v;
  const jy = by + ty * u + uy * v;
  const jz = bz + tz * u + uz * v;
  const jDist = Math.hypot(jx, jy, jz) || 1;
  const scale = dist / jDist;
  return [jx * scale, jy * scale, jz * scale];
}

export type StudioStillOptions = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  center: THREE.Vector3;
  width: number;
  height: number;
  samples: number;
  metadataStamp: string;
  onProgress: (completed: number, total: number) => void;
  signal?: AbortSignal;
};

export type StudioStillResult = {
  dataUrl: string;
  width: number;
  height: number;
  samples: number;
  elapsedMs: number;
};

/**
 * Renders a progressive multi-sample anti-aliased + soft-penumbra studio still
 * directly from the live Three.js Present Mode scene (100% geometry-faithful, zero AI,
 * zero Blender, cancellable between every sample).
 */
export async function renderProgressiveStudioStill(
  opts: StudioStillOptions,
): Promise<StudioStillResult | null> {
  const { renderer, scene, camera, sun, center, width, height, samples, metadataStamp, onProgress, signal } = opts;
  const startedAt = performance.now();
  const totalSamples = Math.max(1, Math.min(32, Math.round(samples)));

  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPixelRatio = renderer.getPixelRatio();
  const prevAspect = camera.aspect;
  const prevSunPos = sun.position.clone();
  const baseSunOffset: [number, number, number] = [
    prevSunPos.x - center.x,
    prevSunPos.y - center.y,
    prevSunPos.z - center.z,
  ];

  const accum = new Float32Array(width * height * 4);
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = width;
  sampleCanvas.height = height;
  const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
  if (!sampleCtx) return null;

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;

    for (let s = 1; s <= totalSamples; s++) {
      if (signal?.aborted) return null;

      // Sub-pixel Halton camera jitter for crisp supersampled edges
      const [jx, jy] = s === 1 ? [0, 0] : haltonSubpixelJitter(s);
      camera.setViewOffset(width, height, jx, jy, width, height);
      camera.updateProjectionMatrix();

      // Soft solar-disk penumbra jitter on shadow map
      const [sx, sy, sz] = sunDiskJitterOffset(baseSunOffset, s, 1.35);
      sun.position.set(center.x + sx, center.y + sy, center.z + sz);
      sun.shadow.needsUpdate = true;

      renderer.render(scene, camera);
      sampleCtx.drawImage(renderer.domElement, 0, 0, width, height);
      const frame = sampleCtx.getImageData(0, 0, width, height).data;
      for (let i = 0; i < accum.length; i++) {
        accum[i] += frame[i]!;
      }

      onProgress(s, totalSamples);
      // Yield cleanly to browser UI thread so Cancel clicks respond immediately
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    if (signal?.aborted) return null;

    // Average accumulated samples into crisp output canvas
    const outImg = sampleCtx.createImageData(width, height);
    const inv = 1 / totalSamples;
    for (let i = 0; i < accum.length; i += 4) {
      outImg.data[i] = Math.min(255, Math.round(accum[i]! * inv));
      outImg.data[i + 1] = Math.min(255, Math.round(accum[i + 1]! * inv));
      outImg.data[i + 2] = Math.min(255, Math.round(accum[i + 2]! * inv));
      outImg.data[i + 3] = 255;
    }
    sampleCtx.putImageData(outImg, 0, 0);

    // Subtle bottom-right architectural proof stamp (engine, samples, revision, no-AI guarantee)
    if (metadataStamp) {
      const padX = Math.round(width * 0.016);
      const padY = Math.round(height * 0.018);
      const fontSize = Math.max(13, Math.round(height * 0.015));
      sampleCtx.font = `600 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
      const textW = sampleCtx.measureText(metadataStamp).width;
      const boxW = textW + 24;
      const boxH = fontSize + 14;
      const bx = width - boxW - padX;
      const by = height - boxH - padY;
      sampleCtx.fillStyle = "rgba(15, 23, 42, 0.72)";
      sampleCtx.fillRect(bx, by, boxW, boxH);
      sampleCtx.fillStyle = "rgba(248, 250, 252, 0.94)";
      sampleCtx.textBaseline = "middle";
      sampleCtx.fillText(metadataStamp, bx + 12, by + boxH * 0.5);
    }

    return {
      dataUrl: sampleCanvas.toDataURL("image/png"),
      width,
      height,
      samples: totalSamples,
      elapsedMs: Math.round(performance.now() - startedAt),
    };
  } finally {
    camera.clearViewOffset();
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    sun.position.copy(prevSunPos);
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(prevSize.x, prevSize.y, false);
    renderer.render(scene, camera);
  }
}
