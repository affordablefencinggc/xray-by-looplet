import type * as THREE from "three";

export const GLASS_STYLES = [
  {
    id: "coastal-smoked",
    label: "Coastal Smoked Low-E",
    shortLabel: "Smoked Low-E",
    summary: "Deep charcoal solar-control glazing with coastal sky reflections",
    color: "#141e27",
    roughness: 0.03,
    metalness: 0.14,
    ior: 1.54,
    reflectivity: 0.98,
    clearcoat: 1.0,
    clearcoatRoughness: 0.018,
    envMapIntensity: 2.85,
    opacity: 0.72,
    sheenMode: "day" as const,
    sheenOpacity: 0.44,
    emissiveHex: "#0b1117",
    emissiveIntensity: 0.05,
  },
  {
    id: "crystal-low-iron",
    label: "Crystal Clear Low-Iron",
    shortLabel: "Crystal Clear",
    summary: "Ultra-clear Starphire architectural glazing with open interior view",
    color: "#c8dce2",
    roughness: 0.02,
    metalness: 0.04,
    ior: 1.52,
    reflectivity: 0.94,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    envMapIntensity: 2.35,
    opacity: 0.34,
    sheenMode: "day" as const,
    sheenOpacity: 0.36,
    emissiveHex: "#1c242b",
    emissiveIntensity: 0.04,
  },
  {
    id: "sky-mirror",
    label: "Sky-Mirror Commercial",
    shortLabel: "Sky Mirror",
    summary: "High-reflectance solar blue-silver curtain-wall glazing",
    color: "#1a3345",
    roughness: 0.022,
    metalness: 0.48,
    ior: 1.62,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.012,
    envMapIntensity: 3.45,
    opacity: 0.84,
    sheenMode: "mirror" as const,
    sheenOpacity: 0.66,
    emissiveHex: "#152a38",
    emissiveIntensity: 0.08,
  },
  {
    id: "warm-bronze",
    label: "Warm Bronze Coastal",
    shortLabel: "Warm Bronze",
    summary: "Warm resort-style bronze tinted glazing for timber & render facades",
    color: "#2d2218",
    roughness: 0.028,
    metalness: 0.16,
    ior: 1.53,
    reflectivity: 0.96,
    clearcoat: 1.0,
    clearcoatRoughness: 0.018,
    envMapIntensity: 2.65,
    opacity: 0.68,
    sheenMode: "warm" as const,
    sheenOpacity: 0.40,
    emissiveHex: "#201710",
    emissiveIntensity: 0.05,
  },
  {
    id: "twilight-glow",
    label: "Twilight Hero Glow",
    shortLabel: "Twilight Glow",
    summary: "Dusk sky sheen outside paired with warm 2700K architectural interior glow",
    color: "#14202e",
    roughness: 0.024,
    metalness: 0.08,
    ior: 1.52,
    reflectivity: 0.96,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    envMapIntensity: 2.2,
    opacity: 0.46,
    sheenMode: "dusk" as const,
    sheenOpacity: 0.34,
    emissiveHex: "#ffbe73",
    emissiveIntensity: 0.52,
  },
] as const;

export type GlassStyleId = (typeof GLASS_STYLES)[number]["id"];
export type GlassStyleSpec = (typeof GLASS_STYLES)[number];
export const DEFAULT_GLASS_STYLE: GlassStyleId = "coastal-smoked";

export const FRAME_FINISHES = [
  { id: "monument-black", label: "Monument Black", color: "#1f2429", roughness: 0.44, metalness: 0.58 },
  { id: "brushed-bronze", label: "Brushed Bronze", color: "#6c5d4e", roughness: 0.34, metalness: 0.76 },
  { id: "gunmetal", label: "Dark Gunmetal", color: "#2b323a", roughness: 0.34, metalness: 0.72 },
  { id: "spotted-gum", label: "Spotted-Gum Timber", color: "#8c5f39", roughness: 0.58, metalness: 0.06 },
  { id: "surfmist-white", label: "Surfmist White", color: "#e5e3dc", roughness: 0.42, metalness: 0.22 },
] as const;

export type FrameFinishId = (typeof FRAME_FINISHES)[number]["id"];
export type FrameFinishSpec = (typeof FRAME_FINISHES)[number];
export const DEFAULT_FRAME_FINISH: FrameFinishId = "monument-black";

export const PRIVACY_SCREENS = [
  { id: "none", label: "No privacy screen", color: "#202428", roughness: 0.5, metalness: 0.5 },
  { id: "vertical-black-battens", label: "Vertical black battens", color: "#202428", roughness: 0.46, metalness: 0.56 },
  { id: "vertical-timber-battens", label: "Vertical timber battens", color: "#8a6342", roughness: 0.62, metalness: 0.04 },
] as const;

export type PrivacyScreenId = (typeof PRIVACY_SCREENS)[number]["id"];

export function isGlassStyleId(value: unknown): value is GlassStyleId {
  return typeof value === "string" && GLASS_STYLES.some((g) => g.id === value);
}

export function isFrameFinishId(value: unknown): value is FrameFinishId {
  return typeof value === "string" && FRAME_FINISHES.some((f) => f.id === value);
}

export function isPrivacyScreenId(value: unknown): value is PrivacyScreenId {
  return typeof value === "string" && PRIVACY_SCREENS.some((s) => s.id === value);
}

export function getGlassStyle(id?: string | null): GlassStyleSpec {
  return GLASS_STYLES.find((g) => g.id === id) ?? GLASS_STYLES[0];
}

export function getFrameFinish(id?: string | null): FrameFinishSpec {
  return FRAME_FINISHES.find((f) => f.id === id) ?? FRAME_FINISHES[0];
}

export function glassMaterialKeyForStyle(style?: GlassStyleId | null): string {
  return style ? `glass-${style}` : "glass";
}

export function frameMaterialKeyForFinish(finish?: FrameFinishId | null): string {
  return finish ? `frame-${finish}` : "frame";
}

export function glassStyleFromMaterialKey(materialKey: string): GlassStyleId | null {
  if (!materialKey.startsWith("glass-")) return null;
  const candidate = materialKey.slice("glass-".length);
  return isGlassStyleId(candidate) ? candidate : null;
}

export function frameFinishFromMaterialKey(materialKey: string): FrameFinishId | null {
  if (!materialKey.startsWith("frame-")) return null;
  const candidate = materialKey.slice("frame-".length);
  return isFrameFinishId(candidate) ? candidate : null;
}

type SheenMode = "day" | "mirror" | "warm" | "dusk";

const sheenTextureCache = new Map<SheenMode, THREE.CanvasTexture>();

/**
 * Generates a subtle diagonal Fresnel coastal-sky & cirrus reflection map for
 * architectural glass panes. Pure procedural canvas — zero external URLs or CDN.
 */
export function getArchitecturalGlassSheenTexture(
  T: typeof THREE,
  mode: SheenMode = "day",
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const cached = sheenTextureCache.get(mode);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  if (mode === "dusk") {
    grad.addColorStop(0.0, "#233654");
    grad.addColorStop(0.32, "#354d70");
    grad.addColorStop(0.54, "#273549");
    grad.addColorStop(0.76, "#4f4a56");
    grad.addColorStop(1.0, "#1d2634");
  } else if (mode === "mirror") {
    grad.addColorStop(0.0, "#a9d2f5");
    grad.addColorStop(0.24, "#679ed1");
    grad.addColorStop(0.46, "#d7ecfc");
    grad.addColorStop(0.68, "#4c7ba3");
    grad.addColorStop(1.0, "#2f4e63");
  } else if (mode === "warm") {
    grad.addColorStop(0.0, "#7a6856");
    grad.addColorStop(0.32, "#54493e");
    grad.addColorStop(0.52, "#8c7a66");
    grad.addColorStop(0.78, "#40352b");
    grad.addColorStop(1.0, "#2c241d");
  } else {
    grad.addColorStop(0.0, "#5c7a94");
    grad.addColorStop(0.28, "#34495c");
    grad.addColorStop(0.48, "#7e9eb8");
    grad.addColorStop(0.68, "#293b4a");
    grad.addColorStop(1.0, "#1d2b36");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle diagonal sky / cloud reflection ribbons breaking across mullions
  ctx.save();
  ctx.rotate(-0.34);
  for (let i = 0; i < 5; i++) {
    const y = 60 + i * 110;
    const band = ctx.createLinearGradient(0, y - 34, 0, y + 34);
    const peak = mode === "mirror" ? 0.34 : mode === "dusk" ? 0.14 : 0.22;
    band.addColorStop(0, "rgba(255,255,255,0)");
    band.addColorStop(0.5, `rgba(242,250,255,${peak})`);
    band.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = band;
    ctx.fillRect(-160, y - 34, 860, 68);
  }
  ctx.restore();

  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(0.28, 0.28);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  sheenTextureCache.set(mode, tex);
  return tex;
}

/**
 * Creates a lightweight, guaranteed zero-NaN coastal sky PMREM environment map
 * so real-time architectural glass reflects sky and clouds even in Design Live 3D
 * and default Rich 3D mode (never relying on Sky.js which can produce NaNs on SwiftShader).
 */
export function createCoastalSkyEnvironment(
  T: typeof THREE,
  renderer: THREE.WebGLRenderer,
): { envMap: THREE.Texture; dispose: () => void } | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#1c5db5");
  grad.addColorStop(0.26, "#4d91dd");
  grad.addColorStop(0.46, "#b8daf7");
  grad.addColorStop(0.51, "#f2f7fc");
  grad.addColorStop(0.55, "#7e9470");
  grad.addColorStop(0.72, "#5b6d50");
  grad.addColorStop(1.0, "#3b4337");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  const clouds: Array<[number, number, number, number, number]> = [
    [90, 58, 95, 16, 0.50],
    [220, 44, 115, 20, 0.56],
    [350, 68, 120, 18, 0.58],
    [455, 52, 95, 16, 0.48],
    [160, 96, 130, 14, 0.55],
    [320, 102, 140, 15, 0.60],
  ];
  for (const [cx, cy, rx, ry, a] of clouds) {
    const cg = ctx.createRadialGradient(cx, cy, ry * 0.1, cx, cy, rx);
    cg.addColorStop(0, `rgba(255,255,255,${a})`);
    cg.addColorStop(0.5, `rgba(255,255,255,${a * 0.45})`);
    cg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const skyTex = new T.CanvasTexture(canvas);
  skyTex.mapping = T.EquirectangularReflectionMapping;
  skyTex.colorSpace = T.SRGBColorSpace;
  skyTex.needsUpdate = true;

  const pmrem = new T.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(skyTex);
  skyTex.dispose();
  pmrem.dispose();

  return {
    envMap: rt.texture,
    dispose: () => rt.dispose(),
  };
}

/**
 * Applies a chosen architectural glass preset to a Three.js physical/standard material.
 */
export function applyArchitecturalGlassStyle(
  T: typeof THREE,
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  styleId: GlassStyleId,
  options: { duskOverride?: boolean } = {},
): void {
  const spec = getGlassStyle(styleId);
  const sheen = getArchitecturalGlassSheenTexture(T, options.duskOverride ? "dusk" : spec.sheenMode);
  material.color.set(spec.color);
  material.map = sheen;
  material.bumpMap = null;
  material.roughness = spec.roughness;
  material.metalness = spec.metalness;
  material.opacity = options.duskOverride ? Math.max(0.46, Math.min(0.68, spec.opacity)) : spec.opacity;
  material.transparent = true;
  material.depthWrite = false;
  material.envMapIntensity = spec.envMapIntensity;
  if (options.duskOverride && styleId !== "twilight-glow") {
    material.emissive.set("#ffcb82");
    material.emissiveIntensity = 0.48;
  } else {
    material.emissive.set(spec.emissiveHex);
    material.emissiveIntensity = spec.emissiveIntensity;
  }
  if ("clearcoat" in material) {
    const phys = material as THREE.MeshPhysicalMaterial;
    phys.ior = spec.ior;
    phys.reflectivity = spec.reflectivity;
    phys.clearcoat = spec.clearcoat;
    phys.clearcoatRoughness = spec.clearcoatRoughness;
  }
  material.needsUpdate = true;
}

/**
 * Applies a chosen architectural window/door frame finish to a Three.js material.
 */
export function applyArchitecturalFrameFinish(
  material: THREE.MeshStandardMaterial,
  finishId: FrameFinishId,
): void {
  const spec = getFrameFinish(finishId);
  material.map = null;
  material.bumpMap = null;
  material.color.set(spec.color);
  material.roughness = spec.roughness;
  material.metalness = spec.metalness;
  material.envMapIntensity = Math.max(0.85, spec.metalness * 1.9);
  material.emissive.set("#000000");
  material.emissiveIntensity = 0;
  material.needsUpdate = true;
}
