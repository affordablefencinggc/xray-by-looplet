import * as THREE from "three";

const DEFAULT_CREASE_ANGLE_DEG = 32;

/**
 * Rebuilds vertex normals on a Three.js BufferGeometry with crease-angle splitting.
 *
 * Adjacent faces meeting at an angle <= `creaseAngleDeg` share smoothly averaged
 * area-weighted vertex normals (silky curved walls, cylindrical columns, rounded
 * balcony cantilevers). Faces meeting above `creaseAngleDeg` (e.g. 90° slab caps,
 * wall corners, window reveals) get split vertices with razor-sharp hard normals,
 * eliminating diagonal Gouraud shading smears on extruded architectural geometry.
 */
export function computeCreaseNormals(
  geometry: THREE.BufferGeometry,
  creaseAngleDeg = DEFAULT_CREASE_ANGLE_DEG,
): THREE.BufferGeometry {
  const posAttr = geometry.getAttribute("position");
  if (!posAttr || posAttr.count < 3) {
    geometry.computeVertexNormals();
    return geometry;
  }

  const indexAttr = geometry.getIndex();
  const uvAttr = geometry.getAttribute("uv") ?? null;
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (triCount <= 0) {
    geometry.computeVertexNormals();
    return geometry;
  }

  const cosThreshold = Math.cos(
    (Math.max(0, Math.min(180, creaseAngleDeg)) * Math.PI) / 180,
  );

  // 1. Collect per-triangle raw indices and compute area-weighted + unit face normals.
  const triVerts = new Uint32Array(triCount * 3);
  const faceAreaNormals = new Float32Array(triCount * 3);
  const faceUnitNormals = new Float32Array(triCount * 3);
  const triValid = new Uint8Array(triCount);

  // Group triangles by quantized spatial position key so split-but-coincident curved faces smooth seamlessly.
  const posBuckets = new Map<string, number[]>();
  const vertPosKey = new Array<string>(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const qx = Math.round(posAttr.getX(i) * 1e4);
    const qy = Math.round(posAttr.getY(i) * 1e4);
    const qz = Math.round(posAttr.getZ(i) * 1e4);
    vertPosKey[i] = `${qx},${qy},${qz}`;
  }

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    triVerts[t * 3] = i0;
    triVerts[t * 3 + 1] = i1;
    triVerts[t * 3 + 2] = i2;

    const ax = posAttr.getX(i0);
    const ay = posAttr.getY(i0);
    const az = posAttr.getZ(i0);
    const bx = posAttr.getX(i1);
    const by = posAttr.getY(i1);
    const bz = posAttr.getZ(i1);
    const cx = posAttr.getX(i2);
    const cy = posAttr.getY(i2);
    const cz = posAttr.getZ(i2);

    const e1x = bx - ax;
    const e1y = by - ay;
    const e1z = bz - az;
    const e2x = cx - ax;
    const e2y = cy - ay;
    const e2z = cz - az;

    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);

    if (len > 1e-10) {
      triValid[t] = 1;
      faceAreaNormals[t * 3] = nx;
      faceAreaNormals[t * 3 + 1] = ny;
      faceAreaNormals[t * 3 + 2] = nz;
      faceUnitNormals[t * 3] = nx / len;
      faceUnitNormals[t * 3 + 1] = ny / len;
      faceUnitNormals[t * 3 + 2] = nz / len;
    } else {
      triValid[t] = 0;
      faceUnitNormals[t * 3 + 1] = 1;
    }

    // Register this triangle in each corner's spatial bucket
    for (let c = 0; c < 3; c++) {
      const vi = c === 0 ? i0 : c === 1 ? i1 : i2;
      const key = vertPosKey[vi]!;
      let list = posBuckets.get(key);
      if (!list) {
        list = [];
        posBuckets.set(key, list);
      }
      list.push(t);
    }
  }

  // 2. Emit deduplicated indexed (position, normal, uv) vertices with crease-split normals.
  const outPositions: number[] = [];
  const outNormals: number[] = [];
  const outUvs: number[] | null = uvAttr ? [] : null;
  const outIndices: number[] = [];
  const dedup = new Map<string, number>();

  for (let t = 0; t < triCount; t++) {
    if (!triValid[t]) continue;
    const unx = faceUnitNormals[t * 3]!;
    const uny = faceUnitNormals[t * 3 + 1]!;
    const unz = faceUnitNormals[t * 3 + 2]!;

    for (let c = 0; c < 3; c++) {
      const vi = triVerts[t * 3 + c]!;
      const pKey = vertPosKey[vi]!;
      const neighbors = posBuckets.get(pKey)!;

      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (let k = 0; k < neighbors.length; k++) {
        const nt = neighbors[k]!;
        if (!triValid[nt]) continue;
        const dot =
          unx * faceUnitNormals[nt * 3]! +
          uny * faceUnitNormals[nt * 3 + 1]! +
          unz * faceUnitNormals[nt * 3 + 2]!;
        if (dot >= cosThreshold - 1e-6) {
          sx += faceAreaNormals[nt * 3]!;
          sy += faceAreaNormals[nt * 3 + 1]!;
          sz += faceAreaNormals[nt * 3 + 2]!;
        }
      }

      const sLen = Math.hypot(sx, sy, sz);
      const fnx = sLen > 1e-10 ? sx / sLen : unx;
      const fny = sLen > 1e-10 ? sy / sLen : uny;
      const fnz = sLen > 1e-10 ? sz / sLen : unz;

      const qnx = Math.round(fnx * 1e3);
      const qny = Math.round(fny * 1e3);
      const qnz = Math.round(fnz * 1e3);
      const uvKey = uvAttr
        ? `,${Math.round(uvAttr.getX(vi) * 1e4)},${Math.round(uvAttr.getY(vi) * 1e4)}`
        : "";
      const vKey = `${pKey}|${qnx},${qny},${qnz}${uvKey}`;

      let outIdx = dedup.get(vKey);
      if (outIdx === undefined) {
        outIdx = outPositions.length / 3;
        dedup.set(vKey, outIdx);
        outPositions.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
        outNormals.push(fnx, fny, fnz);
        if (outUvs && uvAttr) {
          outUvs.push(uvAttr.getX(vi), uvAttr.getY(vi));
        }
      }
      outIndices.push(outIdx);
    }
  }

  if (outIndices.length === 0) {
    geometry.computeVertexNormals();
    return geometry;
  }

  geometry.setAttribute("position", new THREE.Float32BufferAttribute(outPositions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(outNormals, 3));
  if (outUvs) {
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(outUvs, 2));
  }
  geometry.setIndex(outIndices);
  return geometry;
}
