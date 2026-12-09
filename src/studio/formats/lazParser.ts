/**
 * Compressed ASPRS LAZ (.laz) point-cloud decoder powered by lazy-loaded `laz-perf` WASM.
 * Falls back transparently to the native uncompressed LAS parser when a .laz file has
 * uncompressed point records. Zero initial bundle cost: WASM is fetched only on demand.
 */

import { parseLasPointCloud } from "./universalModelLoader.ts";

const MAX_RENDER_POINTS = 250_000;

interface LazPerfModule {
  _malloc(size: number): number;
  _free(ptr: number): void;
  HEAPU8: Uint8Array;
  LASZip: new () => {
    open(ptr: number, length: number): void;
    getPoint(outPtr: number): void;
    delete(): void;
  };
}

let lazPerfPromise: Promise<LazPerfModule> | null = null;

async function getLazPerf(): Promise<LazPerfModule> {
  if (!lazPerfPromise) {
    lazPerfPromise = (async () => {
      const { createLazPerf } = await import("laz-perf");
      if (typeof window !== "undefined") {
        // Resolve the hashed WASM URL emitted by Vite so it loads cleanly on dev, Vercel, and Tauri
        const wasmUrlMod = await import("laz-perf/lib/web/laz-perf.wasm?url");
        const wasmUrl = wasmUrlMod.default;
        return (await createLazPerf({
          locateFile: () => wasmUrl,
        })) as unknown as LazPerfModule;
      }
      return (await createLazPerf()) as unknown as LazPerfModule;
    })();
  }
  return lazPerfPromise;
}

export async function parseLazPointCloud(bytes: Uint8Array): Promise<{
  positions: Float32Array;
  colors: Float32Array;
  totalPoints: number;
  wasCompressed: boolean;
}> {
  if (bytes.byteLength < 227) throw new Error("LAZ file header is truncated.");
  const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
  if (magic !== "LASF") throw new Error("Not a valid ASPRS LAZ/LAS file (missing LASF header).");

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rawFormat = view.getUint8(104);
  const isCompressed = (rawFormat & 0x80) !== 0;

  if (!isCompressed) {
    const plain = parseLasPointCloud(bytes);
    return { ...plain, wasCompressed: false };
  }

  const pointDataFormat = rawFormat & 0x3f;
  const recordLength = view.getUint16(105, true);
  let totalPoints = view.getUint32(107, true);
  if (totalPoints === 0 && bytes.byteLength >= 255) {
    const lo = view.getUint32(247, true);
    const hi = view.getUint32(251, true);
    totalPoints = hi * 0x100000000 + lo;
  }
  const scaleX = view.getFloat64(131, true) || 0.001;
  const scaleY = view.getFloat64(139, true) || 0.001;
  const scaleZ = view.getFloat64(147, true) || 0.001;
  const offX = view.getFloat64(155, true);
  const offY = view.getFloat64(163, true);
  const offZ = view.getFloat64(171, true);

  if (recordLength < 12 || totalPoints <= 0) {
    throw new Error("LAZ point record header is invalid or empty.");
  }

  const rgbOffset =
    pointDataFormat === 2
      ? 20
      : pointDataFormat === 3 || pointDataFormat === 5
        ? 28
        : pointDataFormat === 7 || pointDataFormat === 8
          ? 30
          : -1;

  const lp = await getLazPerf();
  const filePtr = lp._malloc(bytes.byteLength);
  const ptPtr = lp._malloc(Math.max(recordLength, 64));
  const laszip = new lp.LASZip();

  try {
    lp.HEAPU8.set(bytes, filePtr);
    laszip.open(filePtr, bytes.byteLength);

    const stride = Math.max(1, Math.ceil(totalPoints / MAX_RENDER_POINTS));
    const outCount = Math.ceil(totalPoints / stride);
    const rawPts = new Float64Array(outCount * 3);
    const colors = new Float32Array(outCount * 3);
    const ptView = new DataView(lp.HEAPU8.buffer, ptPtr, recordLength);

    let minX = Infinity, minY = Infinity, minZ = Infinity, maxZ = -Infinity;
    let k = 0;

    for (let i = 0; i < totalPoints; i++) {
      laszip.getPoint(ptPtr);
      if (i % stride !== 0 || k >= outCount) continue;

      const x = ptView.getInt32(0, true) * scaleX + offX;
      const y = ptView.getInt32(4, true) * scaleY + offY;
      const z = ptView.getInt32(8, true) * scaleZ + offZ;
      rawPts[k * 3] = x;
      rawPts[k * 3 + 1] = y;
      rawPts[k * 3 + 2] = z;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;

      if (rgbOffset >= 0 && rgbOffset + 6 <= recordLength) {
        colors[k * 3] = ptView.getUint16(rgbOffset, true) / 65535;
        colors[k * 3 + 1] = ptView.getUint16(rgbOffset + 2, true) / 65535;
        colors[k * 3 + 2] = ptView.getUint16(rgbOffset + 4, true) / 65535;
      } else {
        colors[k * 3] = -1;
      }
      k++;
    }

    const zSpan = Math.max(0.01, maxZ - minZ);
    const positions = new Float32Array(k * 3);
    for (let i = 0; i < k; i++) {
      positions[i * 3] = rawPts[i * 3]! - minX;
      positions[i * 3 + 1] = rawPts[i * 3 + 2]! - minZ;
      positions[i * 3 + 2] = -(rawPts[i * 3 + 1]! - minY);
      if (colors[i * 3]! < 0) {
        const t = (rawPts[i * 3 + 2]! - minZ) / zSpan;
        colors[i * 3] = 0.16 + 0.65 * t;
        colors[i * 3 + 1] = 0.44 + 0.36 * (1 - Math.abs(t - 0.5) * 2);
        colors[i * 3 + 2] = 0.56 - 0.34 * t;
      }
    }

    return {
      positions,
      colors: colors.subarray(0, k * 3),
      totalPoints,
      wasCompressed: true,
    };
  } finally {
    laszip.delete();
    lp._free(ptPtr);
    lp._free(filePtr);
  }
}
