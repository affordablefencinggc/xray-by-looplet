import type * as THREE from "three";

export const GLASS_STYLES = [
  {
    id: "coastal-smoked",
    label: "Coastal Smoked Low-E",
    shortLabel: "Smoked Low-E",
    summary: "Deep charcoal solar-control glazing with coastal sky reflections",
    color: "#090f15",
    roughness: 0.012,
    metalness: 0.2,
    ior: 1.54,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.006,
    envMapIntensity: 4.1,
    opacity: 0.74,
    sheenMode: "day" as const,
    sheenOpacity: 0.48,
    emissiveHex: "#080d12",
    emissiveIntensity: 0.03,
  },
  {
    id: "crystal-low-iron",
    label: "Crystal Clear Low-Iron",
    shortLabel: "Crystal Clear",
    summary: "Ultra-clear Starphire architectural glazing with open interior view",
    color: "#222c34",
    roughness: 0.014,
    metalness: 0.06,
    ior: 1.52,
    reflectivity: 0.96,
    clearcoat: 1.0,
    clearcoatRoughness: 0.008,
    envMapIntensity: 3.1,
    opacity: 0.34,
    sheenMode: "day" as const,
    sheenOpacity: 0.36,
    emissiveHex: "#141a20",
    emissiveIntensity: 0.03,
  },
  {
    id: "sky-mirror",
    label: "Sky-Mirror Commercial",
    shortLabel: "Sky Mirror",
    summary: "High-reflectance solar blue-silver curtain-wall glazing",
    color: "#162634",
    roughness: 0.014,
    metalness: 0.54,
    ior: 1.62,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.008,
    envMapIntensity: 4.1,
    opacity: 0.84,
    sheenMode: "mirror" as const,
    sheenOpacity: 0.66,
    emissiveHex: "#101e2a",
    emissiveIntensity: 0.06,
  },
  {
    id: "warm-bronze",
    label: "Warm Bronze Coastal",
    shortLabel: "Warm Bronze",
    summary: "Warm resort-style bronze tinted glazing for timber & render facades",
    color: "#231a12",
    roughness: 0.018,
    metalness: 0.18,
    ior: 1.53,
    reflectivity: 0.98,
    clearcoat: 1.0,
    clearcoatRoughness: 0.01,
    envMapIntensity: 3.25,
    opacity: 0.66,
    sheenMode: "warm" as const,
    sheenOpacity: 0.40,
    emissiveHex: "#18110c",
    emissiveIntensity: 0.04,
  },
  {
    id: "twilight-glow",
    label: "Twilight Hero Glow",
    shortLabel: "Twilight Glow",
    summary: "Dusk sky sheen outside paired with warm 2700K architectural interior glow",
    color: "#131c28",
    roughness: 0.016,
    metalness: 0.08,
    ior: 1.52,
    reflectivity: 0.98,
    clearcoat: 1.0,
    clearcoatRoughness: 0.009,
    envMapIntensity: 2.5,
    opacity: 0.54,
    sheenMode: "dusk" as const,
    sheenOpacity: 0.34,
    emissiveHex: "#ffbe73",
    emissiveIntensity: 0.58,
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

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (mode === "dusk") {
    grad.addColorStop(0.0, "#101a2a");
    grad.addColorStop(0.35, "#192638");
    grad.addColorStop(0.68, "#262b34");
    grad.addColorStop(1.0, "#181d26");
  } else if (mode === "mirror") {
    grad.addColorStop(0.0, "#7eaed9");
    grad.addColorStop(0.28, "#b7d7f4");
    grad.addColorStop(0.50, "#4c6a82");
    grad.addColorStop(0.76, "#2c3d49");
    grad.addColorStop(1.0, "#1d2830");
  } else if (mode === "warm") {
    grad.addColorStop(0.0, "#241e19");
    grad.addColorStop(0.35, "#42372c");
    grad.addColorStop(0.62, "#2f2720");
    grad.addColorStop(1.0, "#1a1510");
  } else {
    // Deep realistic architectural room cavity with subtle upper soffit shadow & faint warm timber/plaster interior parallax
    grad.addColorStop(0.0, "#0a1016");
    grad.addColorStop(0.22, "#15212b");
    grad.addColorStop(0.52, "#1d2d37");
    grad.addColorStop(0.78, "#142028");
    grad.addColorStop(1.0, "#0b1117");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural interior depth cues (recessed sheer drapery verticals, ceiling soffit shadow, warm room glow)
  if (mode === "dusk") {
    const glow = ctx.createRadialGradient(256, 260, 16, 256, 260, 220);
    glow.addColorStop(0, "rgba(255, 212, 146, 0.44)");
    glow.addColorStop(0.45, "rgba(255, 182, 108, 0.20)");
    glow.addColorStop(1, "rgba(255, 180, 100, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 512, 512);
    // Warm architectural pendant lamp silhouette inside upper room
    ctx.fillStyle = "rgba(255, 240, 206, 0.65)";
    ctx.beginPath();
    ctx.ellipse(256, 178, 34, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Deep architectural window-head soffit shadow
    const headShadow = ctx.createLinearGradient(0, 0, 0, 140);
    headShadow.addColorStop(0, "rgba(4, 7, 10, 0.72)");
    headShadow.addColorStop(1, "rgba(4, 7, 10, 0)");
    ctx.fillStyle = headShadow;
    ctx.fillRect(0, 0, 512, 140);

    // Subtle interior sheer linen vertical pleats & faint warm room floor bounce (zero cartoon opacity)
    for (let x = 24; x < 512; x += 48) {
      const pleat = ctx.createLinearGradient(x, 0, x + 28, 0);
      pleat.addColorStop(0, "rgba(225, 218, 205, 0)");
      pleat.addColorStop(0.5, mode === "warm" ? "rgba(210, 186, 152, 0.08)" : "rgba(195, 208, 216, 0.06)");
      pleat.addColorStop(1, "rgba(225, 218, 205, 0)");
      ctx.fillStyle = pleat;
      ctx.fillRect(x, 90, 28, 422);
    }

    // Exterior coastal eucalyptus treetop silhouettes reflected across lower-mid pane
    ctx.fillStyle = mode === "mirror" ? "rgba(38, 62, 46, 0.28)" : "rgba(28, 46, 32, 0.22)";
    for (let i = 0; i < 9; i++) {
      const rx = 25 + i * 62;
      const ry = 350 + ((i * 37) % 55);
      ctx.beginPath();
      ctx.ellipse(rx, ry, 46, 34 + (i % 3) * 12, -0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp oblique coastal-sky & wispy cirrus Fresnel specular ribbons
  ctx.save();
  ctx.rotate(-0.36);
  for (let i = 0; i < 4; i++) {
    const y = 72 + i * 124;
    const band = ctx.createLinearGradient(0, y - 34, 0, y + 34);
    const peak = mode === "mirror" ? 0.38 : mode === "dusk" ? 0.12 : 0.22;
    band.addColorStop(0, "rgba(255,255,255,0)");
    band.addColorStop(0.45, `rgba(214,235,255,${peak})`);
    band.addColorStop(0.55, `rgba(242,249,255,${peak * 0.85})`);
    band.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = band;
    ctx.fillRect(-160, y - 34, 860, 68);
  }
  ctx.restore();

  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(0.42, 0.42);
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
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, "#1a5cb3");
  grad.addColorStop(0.24, "#4b90dc");
  grad.addColorStop(0.45, "#bdddf8");
  grad.addColorStop(0.50, "#f7fbff");
  grad.addColorStop(0.54, "#859770");
  grad.addColorStop(0.70, "#5e7050");
  grad.addColorStop(1.0, "#3a4236");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle continuous misty coastal horizon ridge (zero blocky arches)
  ctx.fillStyle = "rgba(92, 114, 96, 0.38)";
  ctx.beginPath();
  ctx.moveTo(0, 266);
  for (let tx = 0; tx <= 1024; tx += 8) {
    const a = (tx / 1024) * Math.PI * 2;
    const h = 4 + Math.sin(a * 4) * 2.5 + Math.cos(a * 9 + 1) * 1.5;
    ctx.lineTo(tx, 260 - h);
  }
  ctx.lineTo(1024, 266);
  ctx.closePath();
  ctx.fill();

  const clouds: Array<[number, number, number, number, number]> = [
    [160, 108, 190, 28, 0.54],
    [430, 86, 220, 36, 0.58],
    [710, 128, 240, 34, 0.60],
    [910, 102, 185, 30, 0.52],
    [300, 186, 250, 26, 0.56],
    [650, 196, 270, 28, 0.62],
    [80, 175, 175, 22, 0.48],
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

  // Bright coastal sun specular disk in sky for sharp clearcoat glints on glazing & frames
  const sunGlow = ctx.createRadialGradient(280, 130, 4, 280, 130, 110);
  sunGlow.addColorStop(0, "rgba(255, 252, 238, 0.96)");
  sunGlow.addColorStop(0.18, "rgba(255, 246, 220, 0.48)");
  sunGlow.addColorStop(1, "rgba(255, 246, 220, 0)");
  ctx.fillStyle = sunGlow;
  ctx.fillRect(150, 10, 260, 240);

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
  material.opacity = options.duskOverride ? Math.max(0.36, Math.min(0.52, spec.opacity * 0.72)) : spec.opacity;
  material.transparent = true;
  material.depthWrite = false;
  material.envMapIntensity = spec.envMapIntensity;
  if (options.duskOverride && styleId !== "twilight-glow") {
    // Keep dusk glass dark & semi-transparent so the real 2700K interior room lights glow naturally through the glass
    material.emissive.set("#d99a52");
    material.emissiveIntensity = 0.14;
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
