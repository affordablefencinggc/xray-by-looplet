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
  let tx = ny * refZ - nz * refY;
  let ty = nz * refX - nx * refZ;
  let tz = nx * refY - ny * refX;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;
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

/**
 * Computes per-channel photographic ambient-occlusion multiplier with subtle warm-cool
 * architectural crevice tinting so shadows under overhangs & reveals look natural, not muddy grey.
 */
export function computeStudioAoTint(aoValue: number, strength = 0.72): [number, number, number] {
  const clampedAo = Math.max(0, Math.min(1, aoValue));
  const k = Math.max(0, Math.min(1, strength));
  const occ = 1 - clampedAo;
  // Architectural daylight cavities absorb slightly more red than sky-lit blue
  const r = 1 - occ * k * 0.96;
  const g = 1 - occ * k * 0.93;
  const b = 1 - occ * k * 0.87;
  return [Math.max(0.28, r), Math.max(0.3, g), Math.max(0.34, b)];
}

/**
 * Applies SSAO contact shadows and subtle filmic micro-contrast polish to an RGBA image buffer
 * (pure CPU post-composite, deterministic and unit-testable).
 */
export function compositeStudioSsaoBuffer(
  rgbOut: Uint8ClampedArray,
  width: number,
  height: number,
  aoHalfBuffer: Uint8Array | null,
  aoW: number,
  aoH: number,
  aoStrength = 0.72,
): void {
  const hasAo = aoHalfBuffer !== null && aoW > 0 && aoH > 0;
  for (let y = 0; y < height; y++) {
    // WebGL readRenderTargetPixels is bottom-up, whereas Canvas2D ImageData is top-down
    const ay = hasAo ? Math.max(0, Math.min(aoH - 1, Math.floor((1 - (y + 0.5) / height) * aoH))) : 0;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      let r = rgbOut[idx]! / 255;
      let g = rgbOut[idx + 1]! / 255;
      let b = rgbOut[idx + 2]! / 255;

      if (hasAo) {
        const ax = Math.max(0, Math.min(aoW - 1, Math.floor(((x + 0.5) / width) * aoW)));
        const aoSample = aoHalfBuffer[(ay * aoW + ax) * 4]! / 255;
        const [ar, ag, ab] = computeStudioAoTint(aoSample, aoStrength);
        r *= ar;
        g *= ag;
        b *= ab;
      }

      // Gentle photographic S-curve highlight rolloff & crisp architectural contrast
      const curve = (v: number) => {
        const c = Math.max(0, Math.min(1, v));
        const s = c * c * (3 - 2 * c);
        return c * 0.84 + s * 0.16;
      };
      rgbOut[idx] = Math.min(255, Math.max(0, Math.round(curve(r) * 255)));
      rgbOut[idx + 1] = Math.min(255, Math.max(0, Math.round(curve(g) * 255)));
      rgbOut[idx + 2] = Math.min(255, Math.max(0, Math.round(curve(b) * 255)));
      rgbOut[idx + 3] = 255;
    }
  }
}

const LINEAR_DEPTH_VERT = /* glsl */ `
  varying float vViewDepth;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const LINEAR_DEPTH_FRAG = /* glsl */ `
  uniform float uNear;
  uniform float uFar;
  varying float vViewDepth;
  void main() {
    float normDepth = clamp((vViewDepth - uNear) / max(0.001, uFar - uNear), 0.0, 1.0);
    float s = normDepth * 255.0;
    float r = floor(s);
    float rem1 = (s - r) * 255.0;
    float g = floor(rem1);
    float b = floor((rem1 - g) * 255.0);
    gl_FragColor = vec4(r / 255.0, g / 255.0, b / 255.0, 1.0);
  }
`;

const SSAO_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const SSAO_FRAG = /* glsl */ `
  uniform sampler2D tDepth;
  uniform vec2 uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uFovRad;
  uniform float uAspect;
  varying vec2 vUv;

  float readLinearDepth(vec2 uv) {
    vec3 c = texture2D(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
    float normD = (c.r * 255.0 + c.g + c.b / 255.0) / 255.0;
    return uNear + normD * (uFar - uNear);
  }

  vec3 viewPosFromUv(vec2 uv, float depth) {
    float tanHalfFov = tan(uFovRad * 0.5);
    vec2 ndc = uv * 2.0 - 1.0;
    return vec3(ndc.x * uAspect * tanHalfFov * depth, ndc.y * tanHalfFov * depth, -depth);
  }

  void main() {
    float d0 = readLinearDepth(vUv);
    // Sky / background pixels stay completely unoccluded
    if (d0 >= uFar * 0.96) {
      gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
      return;
    }

    vec2 texel = 1.0 / max(uResolution, vec2(1.0));
    vec3 P = viewPosFromUv(vUv, d0);

    // Edge-respecting normal reconstruction (picks closer neighbor on each axis to prevent skyline halos)
    float dL = readLinearDepth(vUv - vec2(texel.x, 0.0));
    float dR = readLinearDepth(vUv + vec2(texel.x, 0.0));
    float dD = readLinearDepth(vUv - vec2(0.0, texel.y));
    float dU = readLinearDepth(vUv + vec2(0.0, texel.y));

    vec3 dPdx = abs(dR - d0) < abs(d0 - dL)
      ? viewPosFromUv(vUv + vec2(texel.x, 0.0), dR) - P
      : P - viewPosFromUv(vUv - vec2(texel.x, 0.0), dL);
    vec3 dPdy = abs(dU - d0) < abs(d0 - dD)
      ? viewPosFromUv(vUv + vec2(0.0, texel.y), dU) - P
      : P - viewPosFromUv(vUv - vec2(0.0, texel.y), dD);

    vec3 N = normalize(cross(dPdx, dPdy));
    if (length(N) < 0.01) N = vec3(0.0, 0.0, 1.0);

    // Interleaved hash rotation per pixel eliminates banding
    float hash = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float baseAngle = hash * 6.2831853;

    // Multi-scale architectural SSAO: tight contact cavities (0.35 m) + soffit/balcony overhangs (1.45 m)
    float occ = 0.0;
    float totalW = 0.0;
    float tanHalfFov = tan(uFovRad * 0.5);
    float pxPerMeter = uResolution.y / max(0.1, 2.0 * d0 * tanHalfFov);

    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      float angle = baseAngle + fi * 2.3999632; // Golden angle spiral
      float scaleM = i < 8 ? (0.14 + (fi / 8.0) * 0.42) : (0.58 + ((fi - 8.0) / 8.0) * 1.15);
      float screenR = clamp(scaleM * pxPerMeter, 2.0, 48.0);
      vec2 offsetUv = vec2(cos(angle), sin(angle)) * screenR * texel;
      vec2 sUv = vUv + offsetUv;
      if (sUv.x <= 0.002 || sUv.x >= 0.998 || sUv.y <= 0.002 || sUv.y >= 0.998) continue;

      float ds = readLinearDepth(sUv);
      if (ds >= uFar * 0.96) continue;
      vec3 Q = viewPosFromUv(sUv, ds);
      vec3 diff = Q - P;
      float dist = length(diff);
      if (dist < 0.01) continue;

      vec3 dir = diff / dist;
      float ndot = max(0.0, dot(N, dir) - 0.08);
      float rangeAtten = 1.0 - smoothstep(scaleM * 0.65, scaleM * 2.4, dist);
      float weight = i < 8 ? 1.25 : 0.85;
      occ += ndot * rangeAtten * weight;
      totalW += weight;
    }

    float rawAo = totalW > 0.0 ? 1.0 - clamp((occ / totalW) * 2.35, 0.0, 0.78) : 1.0;
    gl_FragColor = vec4(rawAo, rawAo, rawAo, 1.0);
  }
`;

const BILATERAL_BLUR_FRAG = /* glsl */ `
  uniform sampler2D tAo;
  uniform sampler2D tDepth;
  uniform vec2 uResolution;
  uniform float uNear;
  uniform float uFar;
  varying vec2 vUv;

  float readLinearDepth(vec2 uv) {
    vec3 c = texture2D(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
    float normD = (c.r * 255.0 + c.g + c.b / 255.0) / 255.0;
    return uNear + normD * (uFar - uNear);
  }

  void main() {
    float centerDepth = readLinearDepth(vUv);
    if (centerDepth >= uFar * 0.96) {
      gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
      return;
    }
    vec2 texel = 1.0 / max(uResolution, vec2(1.0));
    float sum = 0.0;
    float wSum = 0.0;
    float depthTol = max(0.18, centerDepth * 0.035);

    for (int dy = -2; dy <= 2; dy++) {
      for (int dx = -2; dx <= 2; dx++) {
        vec2 suv = clamp(vUv + vec2(float(dx), float(dy)) * texel, vec2(0.001), vec2(0.999));
        float sd = readLinearDepth(suv);
        float spatialW = exp(-float(dx * dx + dy * dy) * 0.22);
        float depthDiff = abs(sd - centerDepth) / depthTol;
        float rangeW = exp(-depthDiff * depthDiff * 1.8);
        float w = spatialW * rangeW;
        sum += texture2D(tAo, suv).r * w;
        wSum += w;
      }
    }
    float blurred = wSum > 0.0 ? sum / wSum : 1.0;
    gl_FragColor = vec4(blurred, blurred, blurred, 1.0);
  }
`;

/**
 * Renders a half-resolution WebGL2 depth + 16-tap multi-scale SSAO + edge-preserving bilateral blur
 * buffer directly from the live Three.js scene and camera. Pure Three.js, zero external dependencies,
 * automatically hides transparent glass meshes during the depth pass so glazing reveals occlude naturally.
 */
function renderSceneSsaoBuffer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  aoW: number,
  aoH: number,
): Uint8Array | null {
  let depthRT: THREE.WebGLRenderTarget | null = null;
  let ssaoRT: THREE.WebGLRenderTarget | null = null;
  let blurRT: THREE.WebGLRenderTarget | null = null;
  let depthMat: THREE.ShaderMaterial | null = null;
  let ssaoMat: THREE.ShaderMaterial | null = null;
  let blurMat: THREE.ShaderMaterial | null = null;
  let quadGeo: THREE.PlaneGeometry | null = null;

  const hiddenTransparent: THREE.Object3D[] = [];
  const prevOverride = scene.overrideMaterial;
  const prevBackground = scene.background;
  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);
  const prevClearAlpha = renderer.getClearAlpha();

  try {
    // Exclude transparent glazing & helper line segments from opaque contact-shadow depth buffer
    scene.traverse((obj) => {
      if (!obj.visible) return;
      if (obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
        hiddenTransparent.push(obj);
        obj.visible = false;
        return;
      }
      if (obj instanceof THREE.Mesh) {
        const mat = obj.material;
        const isGlass = Array.isArray(mat)
          ? mat.some((m) => m.transparent && m.opacity < 0.92 && !m.alphaTest)
          : Boolean(mat && mat.transparent && mat.opacity < 0.92 && !mat.alphaTest);
        if (isGlass) {
          hiddenTransparent.push(obj);
          obj.visible = false;
        }
      }
    });

    const rtOpts: THREE.RenderTargetOptions = {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
    };
    depthRT = new THREE.WebGLRenderTarget(aoW, aoH, rtOpts);
    ssaoRT = new THREE.WebGLRenderTarget(aoW, aoH, { ...rtOpts, depthBuffer: false });
    blurRT = new THREE.WebGLRenderTarget(aoW, aoH, { ...rtOpts, depthBuffer: false });

    const near = Math.max(0.05, camera.near);
    const far = Math.min(Math.max(near + 20, camera.far), 240);

    depthMat = new THREE.ShaderMaterial({
      vertexShader: LINEAR_DEPTH_VERT,
      fragmentShader: LINEAR_DEPTH_FRAG,
      uniforms: {
        uNear: { value: near },
        uFar: { value: far },
      },
      side: THREE.DoubleSide,
    });

    // Pass 1: Linear 24-bit depth buffer
    scene.background = null;
    scene.overrideMaterial = depthMat;
    renderer.setRenderTarget(depthRT);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);

    // Restore scene state immediately after depth pass
    scene.overrideMaterial = prevOverride;
    scene.background = prevBackground;

    // Pass 2: 16-tap multi-scale horizon SSAO
    const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quadGeo = new THREE.PlaneGeometry(2, 2);
    const fsScene = new THREE.Scene();

    ssaoMat = new THREE.ShaderMaterial({
      vertexShader: SSAO_VERT,
      fragmentShader: SSAO_FRAG,
      uniforms: {
        tDepth: { value: depthRT.texture },
        uResolution: { value: new THREE.Vector2(aoW, aoH) },
        uNear: { value: near },
        uFar: { value: far },
        uFovRad: { value: THREE.MathUtils.degToRad(camera.fov) },
        uAspect: { value: camera.aspect },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(quadGeo, ssaoMat);
    fsScene.add(quad);

    renderer.setRenderTarget(ssaoRT);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear(true, false, false);
    renderer.render(fsScene, ortho);

    // Pass 3: Edge-preserving 5x5 bilateral blur
    blurMat = new THREE.ShaderMaterial({
      vertexShader: SSAO_VERT,
      fragmentShader: BILATERAL_BLUR_FRAG,
      uniforms: {
        tAo: { value: ssaoRT.texture },
        tDepth: { value: depthRT.texture },
        uResolution: { value: new THREE.Vector2(aoW, aoH) },
        uNear: { value: near },
        uFar: { value: far },
      },
      depthTest: false,
      depthWrite: false,
    });
    quad.material = blurMat;

    renderer.setRenderTarget(blurRT);
    renderer.clear(true, false, false);
    renderer.render(fsScene, ortho);

    const out = new Uint8Array(aoW * aoH * 4);
    renderer.readRenderTargetPixels(blurRT, 0, 0, aoW, aoH, out);
    return out;
  } catch {
    return null;
  } finally {
    for (const obj of hiddenTransparent) obj.visible = true;
    scene.overrideMaterial = prevOverride;
    scene.background = prevBackground;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    depthRT?.dispose();
    ssaoRT?.dispose();
    blurRT?.dispose();
    depthMat?.dispose();
    ssaoMat?.dispose();
    blurMat?.dispose();
    quadGeo?.dispose();
  }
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
  tiltShift?: boolean;
  enableSsao?: boolean;
  aoStrength?: number;
  onProgress: (completed: number, total: number) => void;
  signal?: AbortSignal;
};

export type StudioStillResult = {
  dataUrl: string;
  width: number;
  height: number;
  samples: number;
  elapsedMs: number;
  ssaoApplied: boolean;
};

export const PATH_TRACE_UPSTREAM_NOTICE =
  "Built on Three.js progressive accumulation; upstream three-gpu-pathtracer (MIT) awaits offline package approval.";

/**
 * Computes a deterministic cosine-weighted Halton hemisphere direction scaled to `radius`
 * for progressive GI sky/ground bounce accumulation.
 */
export function hemisphereGiBounceOffset(
  radius: number,
  sampleIndex: number,
  hemisphereSign: 1 | -1 = 1,
): [number, number, number] {
  if (!Number.isFinite(radius) || radius <= 0) return [0, 0, 0];
  const u1 = halton(sampleIndex, 11);
  const u2 = halton(sampleIndex, 13);
  const phi = u1 * Math.PI * 2;
  const sinTheta = Math.sqrt(Math.max(0, Math.min(1, u2)));
  const cosTheta = Math.sqrt(Math.max(0, 1 - sinTheta * sinTheta));
  return [
    Math.cos(phi) * sinTheta * radius,
    cosTheta * radius * hemisphereSign,
    Math.sin(phi) * sinTheta * radius,
  ];
}

export type GeometryLockDiffMetrics = {
  width: number;
  height: number;
  geometryEdgeCount: number;
  matchedEdgeCount: number;
  edgeMatchRatio: number;
  meanEdgeDelta: number;
  maxDepthEdgeDivergence: number;
};

export type GeometryLockDiffResult = {
  metrics: GeometryLockDiffMetrics;
  overlayRgba: Uint8ClampedArray;
};

/**
 * Compares a rendered RGBA still buffer against Geometry-Lock edge & optional linear depth
 * pass buffers, returning quantitative edge-lock metrics and a visual diff overlay RGBA buffer
 * (green = locked edge aligned, amber/coral = edge divergence). Pure & deterministic.
 */
export function computeGeometryLockDiff(params: {
  renderedRgba: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
  geometryEdgesRgba: Uint8ClampedArray | Uint8Array;
  edgeWidth?: number;
  edgeHeight?: number;
  geometryDepthRgba?: Uint8ClampedArray | Uint8Array | null;
  edgeThreshold?: number;
}): GeometryLockDiffResult {
  const width = Math.max(1, Math.floor(params.width));
  const height = Math.max(1, Math.floor(params.height));
  const edgeWidth = Math.max(1, Math.floor(params.edgeWidth ?? width));
  const edgeHeight = Math.max(1, Math.floor(params.edgeHeight ?? height));
  const threshold = Math.max(0.05, Math.min(0.95, params.edgeThreshold ?? 0.22));
  const { renderedRgba, geometryEdgesRgba, geometryDepthRgba } = params;

  const count = width * height;
  const luma = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    if (o + 2 >= renderedRgba.length) break;
    luma[i] = (0.299 * renderedRgba[o]! + 0.587 * renderedRgba[o + 1]! + 0.114 * renderedRgba[o + 2]!) / 255;
  }

  const lumaAt = (x: number, y: number) => {
    const cx = x < 0 ? 0 : x >= width ? width - 1 : x;
    const cy = y < 0 ? 0 : y >= height ? height - 1 : y;
    return luma[cy * width + cx]!;
  };

  const renderEdge = new Float32Array(count);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx =
        -lumaAt(x - 1, y - 1) - 2 * lumaAt(x - 1, y) - lumaAt(x - 1, y + 1) +
        lumaAt(x + 1, y - 1) + 2 * lumaAt(x + 1, y) + lumaAt(x + 1, y + 1);
      const gy =
        -lumaAt(x - 1, y - 1) - 2 * lumaAt(x, y - 1) - lumaAt(x + 1, y - 1) +
        lumaAt(x - 1, y + 1) + 2 * lumaAt(x, y + 1) + lumaAt(x + 1, y + 1);
      renderEdge[y * width + x] = Math.min(1, Math.hypot(gx, gy) * 1.4);
    }
  }

  const geoSample = (buf: Uint8ClampedArray | Uint8Array, x: number, y: number): number => {
    const sx = Math.min(edgeWidth - 1, Math.max(0, Math.floor(((x + 0.5) / width) * edgeWidth)));
    const sy = Math.min(edgeHeight - 1, Math.max(0, Math.floor(((y + 0.5) / height) * edgeHeight)));
    const o = (sy * edgeWidth + sx) * 4;
    if (o >= buf.length) return 0;
    return buf[o]! / 255;
  };

  const overlayRgba = new Uint8ClampedArray(count * 4);
  let geometryEdgeCount = 0;
  let matchedEdgeCount = 0;
  let deltaSum = 0;
  let maxDepthEdgeDivergence = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const o = idx * 4;
      const baseR = o + 2 < renderedRgba.length ? renderedRgba[o]! : 0;
      const baseG = o + 2 < renderedRgba.length ? renderedRgba[o + 1]! : 0;
      const baseB = o + 2 < renderedRgba.length ? renderedRgba[o + 2]! : 0;

      // Subtle dimmed underlay so edge alignment pops clearly
      let outR = Math.round(baseR * 0.42);
      let outG = Math.round(baseG * 0.45);
      let outB = Math.round(baseB * 0.48);

      const gEdge = geoSample(geometryEdgesRgba, x, y);
      let localRenderEdge = renderEdge[idx]!;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = Math.min(width - 1, Math.max(0, x + dx));
          const ny = Math.min(height - 1, Math.max(0, y + dy));
          const val = renderEdge[ny * width + nx]!;
          if (val > localRenderEdge) localRenderEdge = val;
        }
      }

      if (gEdge >= threshold) {
        geometryEdgeCount++;
        const delta = Math.abs(gEdge - localRenderEdge);
        deltaSum += delta;
        const matched = localRenderEdge >= threshold * 0.45;
        if (matched) {
          matchedEdgeCount++;
          // Emerald green = geometry edge locked & verified in rendered image
          outR = Math.round(outR * 0.2 + 34 * 0.8);
          outG = Math.round(outG * 0.2 + 197 * 0.8);
          outB = Math.round(outB * 0.2 + 94 * 0.8);
        } else {
          if (geometryDepthRgba) {
            const dC = geoSample(geometryDepthRgba, x, y);
            const dR = geoSample(geometryDepthRgba, Math.min(width - 1, x + 1), y);
            const dD = geoSample(geometryDepthRgba, x, Math.min(height - 1, y + 1));
            const depthStep = Math.max(Math.abs(dC - dR), Math.abs(dC - dD));
            if (depthStep > maxDepthEdgeDivergence) maxDepthEdgeDivergence = depthStep;
          }
          // Amber-coral = edge divergence / low contrast against sky or shadow
          outR = Math.round(outR * 0.15 + 245 * 0.85);
          outG = Math.round(outG * 0.15 + 158 * 0.85);
          outB = Math.round(outB * 0.15 + 11 * 0.85);
        }
      } else if (localRenderEdge >= 0.45 && gEdge < threshold * 0.35) {
        // Rendered texture/shadow detail (subtle cyan tint)
        outR = Math.round(outR * 0.72 + 56 * 0.28);
        outG = Math.round(outG * 0.72 + 189 * 0.28);
        outB = Math.round(outB * 0.72 + 248 * 0.28);
      }

      overlayRgba[o] = outR;
      overlayRgba[o + 1] = outG;
      overlayRgba[o + 2] = outB;
      overlayRgba[o + 3] = 255;
    }
  }

  return {
    metrics: {
      width,
      height,
      geometryEdgeCount,
      matchedEdgeCount,
      edgeMatchRatio: geometryEdgeCount > 0 ? matchedEdgeCount / geometryEdgeCount : 1,
      meanEdgeDelta: geometryEdgeCount > 0 ? deltaSum / geometryEdgeCount : 0,
      maxDepthEdgeDivergence,
    },
    overlayRgba,
  };
}

function loadCanvasImageData(dataUrl: string): Promise<ImageData | null> {
  if (typeof document === "undefined" || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth || img.width || 1;
      c.height = img.naturalHeight || img.height || 1;
      const ctx = c.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0);
      resolve(ctx.getImageData(0, 0, c.width, c.height));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * Browser helper: decodes rendered beauty PNG and Geometry-Lock edge/depth PNGs,
 * runs `computeGeometryLockDiff`, and returns a PNG data URL overlay + metrics.
 */
export async function createGeometryLockDiffOverlayDataUrl(
  renderedDataUrl: string,
  edgesDataUrl: string,
  depthDataUrl?: string | null,
): Promise<{ dataUrl: string; metrics: GeometryLockDiffMetrics } | null> {
  if (typeof document === "undefined") return null;
  const [renderedImg, edgesImg, depthImg] = await Promise.all([
    loadCanvasImageData(renderedDataUrl),
    loadCanvasImageData(edgesDataUrl),
    depthDataUrl ? loadCanvasImageData(depthDataUrl) : Promise.resolve(null),
  ]);
  if (!renderedImg || !edgesImg) return null;
  const diff = computeGeometryLockDiff({
    renderedRgba: renderedImg.data,
    width: renderedImg.width,
    height: renderedImg.height,
    geometryEdgesRgba: edgesImg.data,
    edgeWidth: edgesImg.width,
    edgeHeight: edgesImg.height,
    geometryDepthRgba:
      depthImg && depthImg.width === edgesImg.width && depthImg.height === edgesImg.height ? depthImg.data : null,
  });
  const out = document.createElement("canvas");
  out.width = diff.metrics.width;
  out.height = diff.metrics.height;
  const ctx = out.getContext("2d");
  if (!ctx) return null;
  const outImg = ctx.createImageData(diff.metrics.width, diff.metrics.height);
  outImg.data.set(diff.overlayRgba);
  ctx.putImageData(outImg, 0, 0);
  return { dataUrl: out.toDataURL("image/png"), metrics: diff.metrics };
}

/**
 * Renders a progressive multi-sample anti-aliased + soft-penumbra + WebGL2 SSAO contact-shadow
 * studio still directly from the live Three.js Present Mode scene (100% geometry-faithful,
 * zero AI, zero Blender, cancellable between every sample).
 */
export async function renderProgressiveStudioStill(
  opts: StudioStillOptions,
): Promise<StudioStillResult | null> {
  const {
    renderer,
    scene,
    camera,
    sun,
    center,
    width,
    height,
    samples,
    metadataStamp,
    tiltShift = false,
    enableSsao = true,
    aoStrength = 0.72,
    onProgress,
    signal,
  } = opts;
  const startedAt = performance.now();
  const totalSamples = Math.max(1, Math.min(32, Math.round(samples)));

  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPixelRatio = renderer.getPixelRatio();
  const prevAspect = camera.aspect;
  const prevCamPos = camera.position.clone();
  const prevCamQuat = camera.quaternion.clone();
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
    camera.position.copy(prevCamPos);
    camera.quaternion.copy(prevCamQuat);
    camera.aspect = width / height;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (tiltShift) camera.projectionMatrix.elements[9] = -0.14;

    // Pre-pass: Multi-scale WebGL2 SSAO contact shadows (half-res for silky speed & zero noise)
    const aoW = Math.max(160, Math.round(width * 0.5));
    const aoH = Math.max(90, Math.round(height * 0.5));
    const aoBuffer = enableSsao ? renderSceneSsaoBuffer(renderer, scene, camera, aoW, aoH) : null;

    for (let s = 1; s <= totalSamples; s++) {
      if (signal?.aborted) return null;

      // Keep camera pose bit-for-bit frozen across every sample, applying only crisp sub-pixel Halton AA jitter
      camera.position.copy(prevCamPos);
      camera.quaternion.copy(prevCamQuat);
      const [jx, jy] = s === 1 ? [0, 0] : haltonSubpixelJitter(s);
      camera.setViewOffset(width, height, jx, jy, width, height);
      camera.updateProjectionMatrix();
      if (tiltShift) camera.projectionMatrix.elements[9] += -0.14;

      // Soft solar-disk penumbra jitter (updates shadow map on odd samples for 2x faster rendering with identical soft edges)
      if (s === 1 || s % 2 === 1) {
        const [sx, sy, sz] = sunDiskJitterOffset(baseSunOffset, Math.ceil(s / 2), 1.45);
        sun.position.set(center.x + sx, center.y + sy, center.z + sz);
        sun.shadow.needsUpdate = true;
      }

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

    // Average accumulated samples and composite WebGL2 SSAO contact shadows + photographic finish
    const outImg = sampleCtx.createImageData(width, height);
    const inv = 1 / totalSamples;
    for (let i = 0; i < accum.length; i += 4) {
      outImg.data[i] = Math.min(255, Math.round(accum[i]! * inv));
      outImg.data[i + 1] = Math.min(255, Math.round(accum[i + 1]! * inv));
      outImg.data[i + 2] = Math.min(255, Math.round(accum[i + 2]! * inv));
      outImg.data[i + 3] = 255;
    }
    compositeStudioSsaoBuffer(outImg.data, width, height, aoBuffer, aoW, aoH, aoStrength);
    sampleCtx.putImageData(outImg, 0, 0);

    // Subtle bottom-right architectural proof stamp (engine, samples, SSAO, revision, no-AI guarantee)
    if (metadataStamp) {
      const padX = Math.round(width * 0.016);
      const padY = Math.round(height * 0.018);
      const fontSize = Math.max(13, Math.round(height * 0.015));
      sampleCtx.font = `600 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
      const fullStamp = aoBuffer ? `${metadataStamp} · SSAO` : metadataStamp;
      const textW = sampleCtx.measureText(fullStamp).width;
      const boxW = textW + 24;
      const boxH = fontSize + 14;
      const bx = width - boxW - padX;
      const by = height - boxH - padY;
      sampleCtx.fillStyle = "rgba(15, 23, 42, 0.72)";
      sampleCtx.fillRect(bx, by, boxW, boxH);
      sampleCtx.fillStyle = "rgba(248, 250, 252, 0.94)";
      sampleCtx.textBaseline = "middle";
      sampleCtx.fillText(fullStamp, bx + 12, by + boxH * 0.5);
    }

    return {
      dataUrl: sampleCanvas.toDataURL("image/png"),
      width,
      height,
      samples: totalSamples,
      elapsedMs: Math.round(performance.now() - startedAt),
      ssaoApplied: aoBuffer !== null,
    };
  } finally {
    camera.position.copy(prevCamPos);
    camera.quaternion.copy(prevCamQuat);
    camera.clearViewOffset();
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    if (tiltShift) camera.projectionMatrix.elements[9] = -0.14;
    sun.position.copy(prevSunPos);
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(prevSize.x, prevSize.y, false);
    renderer.render(scene, camera);
  }
}

export type ProgressivePathTraceOptions = Omit<StudioStillOptions, "samples"> & {
  /** Sample count (typically 32 or 64; clamped to [1, 64]). Defaults to 32. */
  samples?: number;
  /** Hemisphere GI bounce fill intensity factor (0..1.5, default 0.65). */
  giBounceStrength?: number;
  /** Optional progressive preview callback invoked during accumulation. */
  onPreview?: (dataUrl: string, completed: number, total: number) => void;
};

export type ProgressivePathTraceResult = StudioStillResult & {
  engine: "Path-Trace Accumulation";
  upstreamNotice: string;
  giSamples: number;
};

/**
 * Progressive path-trace-style accumulation renderer built on existing Three.js
 * (offline-package fallback while upstream `three-gpu-pathtracer` MIT awaits approval).
 * Accumulates 32/64 samples with Halton sub-pixel AA jitter, solar-disk soft penumbra,
 * cosine-weighted hemisphere GI bounce lights, and half-res WebGL2 bilateral SSAO.
 */
export async function renderProgressivePathTraceStill(
  opts: ProgressivePathTraceOptions,
): Promise<ProgressivePathTraceResult | null> {
  const {
    renderer,
    scene,
    camera,
    sun,
    center,
    width,
    height,
    samples = 32,
    metadataStamp,
    tiltShift = false,
    enableSsao = true,
    aoStrength = 0.76,
    giBounceStrength = 0.65,
    onProgress,
    onPreview,
    signal,
  } = opts;
  if (signal?.aborted) return null;

  const startedAt = performance.now();
  const totalSamples = Math.max(1, Math.min(64, Math.round(samples)));
  const bounceFactor = Math.max(0, Math.min(1.5, giBounceStrength));

  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPixelRatio = renderer.getPixelRatio();
  const prevAspect = camera.aspect;
  const prevCamPos = camera.position.clone();
  const prevCamQuat = camera.quaternion.clone();
  const prevSunPos = sun.position.clone();
  const baseSunOffset: [number, number, number] = [
    prevSunPos.x - center.x,
    prevSunPos.y - center.y,
    prevSunPos.z - center.z,
  ];
  const bounceRadius = Math.max(12, Math.hypot(...baseSunOffset) * 0.7);

  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = width;
  sampleCanvas.height = height;
  const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
  if (!sampleCtx) return null;

  const accum = new Float32Array(width * height * 4);
  const previewImg = onPreview ? sampleCtx.createImageData(width, height) : null;

  // Temporary hemisphere GI bounce fill light jittered per sample across sky/ground hemispheres
  const giBounceLight = new THREE.DirectionalLight("#dbeafe", 0);
  giBounceLight.castShadow = false;
  giBounceLight.target.position.copy(center);
  scene.add(giBounceLight, giBounceLight.target);

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    camera.position.copy(prevCamPos);
    camera.quaternion.copy(prevCamQuat);
    camera.aspect = width / height;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (tiltShift) camera.projectionMatrix.elements[9] = -0.14;

    const aoW = Math.max(160, Math.round(width * 0.5));
    const aoH = Math.max(90, Math.round(height * 0.5));
    const aoBuffer = enableSsao ? renderSceneSsaoBuffer(renderer, scene, camera, aoW, aoH) : null;

    for (let s = 1; s <= totalSamples; s++) {
      if (signal?.aborted) return null;

      camera.position.copy(prevCamPos);
      camera.quaternion.copy(prevCamQuat);
      const [jx, jy] = s === 1 ? [0, 0] : haltonSubpixelJitter(s);
      camera.setViewOffset(width, height, jx, jy, width, height);
      camera.updateProjectionMatrix();
      if (tiltShift) camera.projectionMatrix.elements[9] += -0.14;

      // Soft solar-disk penumbra jitter
      const [sx, sy, sz] = sunDiskJitterOffset(baseSunOffset, s, 1.65);
      sun.position.set(center.x + sx, center.y + sy, center.z + sz);
      sun.shadow.needsUpdate = true;

      // Cosine-weighted hemisphere GI bounce light (alternates cool sky & warm ground bounce)
      const isSkyBounce = s % 2 === 1;
      const [bx, by, bz] = hemisphereGiBounceOffset(bounceRadius, s, isSkyBounce ? 1 : -1);
      giBounceLight.position.set(center.x + bx, center.y + by, center.z + bz);
      giBounceLight.color.set(isSkyBounce ? "#cde3ff" : "#ffe0bd");
      giBounceLight.intensity = (isSkyBounce ? 0.34 : 0.24) * bounceFactor;

      renderer.render(scene, camera);
      sampleCtx.drawImage(renderer.domElement, 0, 0, width, height);
      const frame = sampleCtx.getImageData(0, 0, width, height).data;
      for (let i = 0; i < accum.length; i++) {
        accum[i] += frame[i]!;
      }

      onProgress(s, totalSamples);
      if (onPreview && previewImg && (s === 1 || s % 4 === 0 || s === totalSamples)) {
        const inv = 1 / s;
        for (let i = 0; i < accum.length; i += 4) {
          previewImg.data[i] = Math.min(255, Math.round(accum[i]! * inv));
          previewImg.data[i + 1] = Math.min(255, Math.round(accum[i + 1]! * inv));
          previewImg.data[i + 2] = Math.min(255, Math.round(accum[i + 2]! * inv));
          previewImg.data[i + 3] = 255;
        }
        sampleCtx.putImageData(previewImg, 0, 0);
        onPreview(sampleCanvas.toDataURL("image/png"), s, totalSamples);
      }

      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    if (signal?.aborted) return null;

    const outImg = sampleCtx.createImageData(width, height);
    const inv = 1 / totalSamples;
    for (let i = 0; i < accum.length; i += 4) {
      outImg.data[i] = Math.min(255, Math.round(accum[i]! * inv));
      outImg.data[i + 1] = Math.min(255, Math.round(accum[i + 1]! * inv));
      outImg.data[i + 2] = Math.min(255, Math.round(accum[i + 2]! * inv));
      outImg.data[i + 3] = 255;
    }
    compositeStudioSsaoBuffer(outImg.data, width, height, aoBuffer, aoW, aoH, aoStrength);
    sampleCtx.putImageData(outImg, 0, 0);

    if (metadataStamp) {
      const padX = Math.round(width * 0.016);
      const padY = Math.round(height * 0.018);
      const fontSize = Math.max(13, Math.round(height * 0.015));
      sampleCtx.font = `600 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
      const fullStamp = `${metadataStamp} · Path-Trace Accumulation (${totalSamples}× GI${aoBuffer ? "+SSAO" : ""})`;
      const textW = sampleCtx.measureText(fullStamp).width;
      const boxW = Math.min(width - padX * 2, textW + 24);
      const boxH = fontSize + 14;
      const bx = width - boxW - padX;
      const by = height - boxH - padY;
      sampleCtx.fillStyle = "rgba(15, 23, 42, 0.78)";
      sampleCtx.fillRect(bx, by, boxW, boxH);
      sampleCtx.fillStyle = "rgba(248, 250, 252, 0.96)";
      sampleCtx.textBaseline = "middle";
      sampleCtx.fillText(fullStamp, bx + 12, by + boxH * 0.5, boxW - 24);
    }

    return {
      dataUrl: sampleCanvas.toDataURL("image/png"),
      width,
      height,
      samples: totalSamples,
      elapsedMs: Math.round(performance.now() - startedAt),
      ssaoApplied: aoBuffer !== null,
      engine: "Path-Trace Accumulation",
      upstreamNotice: PATH_TRACE_UPSTREAM_NOTICE,
      giSamples: totalSamples,
    };
  } finally {
    scene.remove(giBounceLight, giBounceLight.target);
    giBounceLight.dispose();
    camera.position.copy(prevCamPos);
    camera.quaternion.copy(prevCamQuat);
    camera.clearViewOffset();
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    if (tiltShift) camera.projectionMatrix.elements[9] = -0.14;
    sun.position.copy(prevSunPos);
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(prevSize.x, prevSize.y, false);
    renderer.render(scene, camera);
  }
}
