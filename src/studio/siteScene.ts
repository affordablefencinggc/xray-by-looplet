import * as T from "three";
import type { SiteBackdrop, SiteBox } from "./siteBackdropStore.ts";
import { bearingRotation, sitePose } from "./siteMeasurements.ts";
import { partitionSiteNeighbours, tileSpanMetres, type MapSiteConfig } from "./siteMapContext.ts";

export const fieldImage = new URL("./siteGarden.jpg", import.meta.url).href;
export type SiteBounds = { x: number; y: number; width: number; depth: number; grade: number };
type Props = {
  scene: T.Scene;
  renderer: T.WebGLRenderer;
  ground: T.Mesh;
  sun: T.DirectionalLight;
  hemi: T.HemisphereLight;
  materials: Map<string, T.MeshStandardMaterial>;
  bounds: () => SiteBounds;
  invalidate: () => void;
};

const finishes = {
  post: 0x735341,
  rail: 0x947058,
  panel: 0xb18b6a,
  paving: 0xbfb9aa,
  wall: 0xd3c8b8,
  cap: 0x495760,
};
function foreground(boxes: SiteBox[]) {
  const shape = new T.BoxGeometry();
  const material = new T.MeshStandardMaterial({ roughness: 0.77 });
  const mesh = new T.InstancedMesh(shape, material, boxes.length);
  mesh.name = "Measured context · visual only";
  const pose = new T.Object3D();
  boxes.forEach((box, i) => {
    const { position, scale, yaw } = sitePose(box);
    pose.position.set(...position);
    pose.scale.set(...scale);
    pose.rotation.set(0, yaw, 0);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(
      i,
      new T.Color(finishes[box.kind]).multiplyScalar(0.96 + (0.08 * ((i * 19) % 37)) / 36),
    );
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.raycast = () => {};
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      shape.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}

// Fade the model's immediate grade into the photographed ground. This surface never
// enters the design group, picking, collision, schedule, takeoff or model bounds.
function terrain() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!;
  const g = c.createRadialGradient(256, 256, 70, 256, 256, 254);
  g.addColorStop(0, "#939576");
  g.addColorStop(0.44, "#969a7bfa");
  g.addColorStop(1, "#949a7800");
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 1,
    depthWrite: false,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), material);
  mesh.name = "Site grade · display only";
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.renderOrder = -2;
  mesh.raycast = () => {};
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      material.dispose();
      mesh.geometry.dispose();
      map.dispose();
    },
  };
}

function spherical(image: HTMLImageElement, width: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(width, image.naturalWidth);
  canvas.height = canvas.width / 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("No canvas");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const texture = new T.CanvasTexture(canvas);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  return texture;
}
function flatPhotoPlate(
  image: HTMLImageElement,
  photoMatch?: SiteBackdrop["photoMatch"],
): T.CanvasTexture {
  const w = Math.min(2048, Math.max(1, image.naturalWidth));
  const h = Math.min(2048, Math.max(1, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("No canvas");
  ctx.drawImage(image, 0, 0, w, h);
  if (photoMatch?.maskOldHouse) {
    const mx = photoMatch.maskX * w;
    const my = photoMatch.maskY * h;
    const mw = photoMatch.maskW * w;
    const mh = photoMatch.maskH * h;
    const fill = photoMatch.maskTone === "turf" ? "#6d8450"
      : photoMatch.maskTone === "foliage" ? "#4e6a45"
        : "#a9cce8";
    ctx.save();
    ctx.shadowColor = fill;
    ctx.shadowBlur = Math.max(18, Math.min(w, h) * 0.035);
    ctx.fillStyle = fill;
    ctx.fillRect(mx, my, mw, mh);
    ctx.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function buildNeighbourMassingGroup(mapSite: MapSiteConfig): { group: T.Group; dispose: () => void } {
  const group = new T.Group();
  group.name = "Site map neighbours · display only";
  const disposables: Array<{ dispose: () => void }> = [];
  if (!mapSite.showNeighbours || !mapSite.neighbours.length) {
    return { group, dispose: () => { group.removeFromParent(); } };
  }
  const { kept } = partitionSiteNeighbours(mapSite);
  const mat = new T.MeshStandardMaterial({
    color: "#ddd8ce",
    roughness: 0.85,
    metalness: 0.04,
    transparent: true,
    opacity: 0.88,
  });
  disposables.push(mat);
  for (const nb of kept) {
    if (nb.points.length < 3) continue;
    const shape = new T.Shape();
    shape.moveTo(nb.points[0]![0], -nb.points[0]![1]);
    for (let i = 1; i < nb.points.length; i++) {
      shape.lineTo(nb.points[i]![0], -nb.points[i]![1]);
    }
    shape.closePath();
    const geom = new T.ExtrudeGeometry(shape, { depth: nb.heightM, bevelEnabled: false });
    geom.rotateX(-Math.PI / 2);
    const mesh = new T.Mesh(geom, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    group.add(mesh);
    disposables.push(geom);
  }
  return {
    group,
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
    },
  };
}

function createShadowCatcher(opacity: number): { mesh: T.Mesh; material: T.ShadowMaterial; dispose: () => void } {
  const geo = new T.PlaneGeometry(1, 1);
  const material = new T.ShadowMaterial({ opacity });
  const mesh = new T.Mesh(geo, material);
  mesh.name = "Photo match shadow catcher · display only";
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  mesh.raycast = () => {};
  return {
    mesh,
    material,
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      material.dispose();
    },
  };
}

const presets = {
  day: { sun: 1, sky: 0.76, reflections: 0.73, colour: 0xfff4de },
  dusk: { sun: 0.44, sky: 0.51, reflections: 0.66, colour: 0xffb577 },
  night: { sun: 0.16, sky: 0.33, reflections: 0.54, colour: 0x9dbdff },
};

// The two viewers have independent geometry, sun controls and saved appearances.
// Apply the photographic presentation only for a render pass and restore them exactly.
export function createSiteScene({
  scene,
  renderer,
  ground,
  sun,
  hemi,
  materials,
  bounds,
  invalidate,
}: Props) {
  let active: SiteBackdrop | null = null,
    imageKey: Blob | string | null = null,
    imageRenderKey = "";
  let sky: T.Texture | null = null,
    light: T.Texture | null = null,
    photoPlate: T.Texture | null = null,
    shadowCatcher: ReturnType<typeof createShadowCatcher> | null = null,
    mapGroundMesh: T.Mesh | null = null,
    mapGroundTex: T.Texture | null = null,
    mapNeighbours: ReturnType<typeof buildNeighbourMassingGroup> | null = null;
  let objects: ReturnType<typeof foreground> | null = null,
    lawn: ReturnType<typeof terrain> | null = null;
  const status = renderer.domElement.dataset;
  let cancelLoad: (() => void) | null = null;
  function clearPhoto() {
    cancelLoad?.();
    cancelLoad = null;
    imageKey = null;
    imageRenderKey = "";
    sky?.dispose();
    light?.dispose();
    photoPlate?.dispose();
    shadowCatcher?.dispose();
    if (mapGroundMesh) {
      mapGroundMesh.removeFromParent();
      mapGroundMesh.geometry.dispose();
      (mapGroundMesh.material as T.Material).dispose();
      mapGroundMesh = null;
    }
    mapGroundTex?.dispose();
    mapGroundTex = null;
    mapNeighbours?.dispose();
    mapNeighbours = null;
    sky = null;
    light = null;
    photoPlate = null;
    shadowCatcher = null;
    lawn?.dispose();
    lawn = null;
  }
  function set(value: SiteBackdrop | null, report: (message: string) => void) {
    const next = value?.enabled ? value : null;
    const nextMode = next?.mode ?? "panorama";
    if (next?.boxes !== active?.boxes) {
      objects?.dispose();
      objects = null;
      if (next?.boxes.length) {
        objects = foreground(next.boxes);
        objects.mesh.visible = false;
        scene.add(objects.mesh);
      }
    }
    active = next;
    status.siteMode = next ? nextMode : "off";
    status.siteBoxes = String(next?.boxes.length ?? 0);
    status.siteBearing = String(next?.yaw ?? 0);
    status.siteTilt = String(next?.horizon ?? 0);
    status.siteLight = next?.light ?? "off";
    const key = next?.photo ?? (nextMode === "panorama" && next?.name === "@garden" ? fieldImage : null);
    const renderKey = `${nextMode}|${JSON.stringify(next?.photoMatch ?? null)}|${JSON.stringify(next?.mapSite ?? null)}`;
    if (key !== imageKey || renderKey !== imageRenderKey) {
      clearPhoto();
      imageKey = key;
      imageRenderKey = renderKey;
      status.sitePhoto = key ? "loading" : "off";
      report("");
      if (nextMode === "address-map" && next?.mapSite) {
        mapNeighbours = buildNeighbourMassingGroup(next.mapSite);
        mapNeighbours.group.visible = false;
        scene.add(mapNeighbours.group);
      }
      if (key) {
        const remote = typeof key === "string";
        const url = remote ? key : URL.createObjectURL(key);
        const image = new Image();
        const finish = () => {
          image.onload = null;
          image.onerror = null;
          if (!remote) URL.revokeObjectURL(url);
          cancelLoad = null;
        };
        cancelLoad = () => {
          finish();
          image.removeAttribute("src");
        };
        const fail = () => {
          clearPhoto();
          status.sitePhoto = "error";
          report(nextMode === "panorama"
            ? "The 360° image could not be displayed. Choose another panorama."
            : "The site image could not be displayed. Choose another photo or reload the address map.");
          invalidate();
        };
        image.onerror = fail;
        image.onload = () => {
          try {
            if (nextMode === "photo-match") {
              photoPlate = flatPhotoPlate(image, next?.photoMatch);
              shadowCatcher = createShadowCatcher(next?.photoMatch?.shadowOpacity ?? 0.42);
              shadowCatcher.mesh.visible = false;
              scene.add(shadowCatcher.mesh);
              status.sitePhoto = "ready";
              finish();
              invalidate();
              return;
            }
            if (nextMode === "address-map") {
              const tex = new T.Texture(image);
              tex.colorSpace = T.SRGBColorSpace;
              tex.anisotropy = 4;
              tex.needsUpdate = true;
              mapGroundTex = tex;
              const geo = new T.PlaneGeometry(1, 1);
              const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.0 });
              const mesh = new T.Mesh(geo, mat);
              mesh.name = "Satellite site ground · display only";
              mesh.rotation.x = -Math.PI / 2;
              mesh.receiveShadow = true;
              mesh.visible = false;
              mesh.raycast = () => {};
              mapGroundMesh = mesh;
              scene.add(mesh);
              status.sitePhoto = "ready";
              finish();
              invalidate();
              return;
            }
            if (image.naturalWidth !== image.naturalHeight * 2) throw Error("Invalid aspect ratio");
            const max = renderer.capabilities.maxTextureSize;
            sky = spherical(image, Math.min(max, 4096));
            light = spherical(image, Math.min(max, 1024));
            lawn = terrain();
            lawn.mesh.visible = false;
            scene.add(lawn.mesh);
            status.sitePhoto = "ready";
            finish();
            invalidate();
          } catch {
            fail();
          }
        };
        image.src = url;
      }
    }
    invalidate();
  }
  function draw(render: () => void) {
    if (!active || (!objects && !sky && !photoPlate && !mapGroundMesh && !mapNeighbours)) {
      render();
      return;
    }
    const b = bounds();
    if (objects) {
      objects.mesh.position.y = b.grade;
      objects.mesh.visible = true;
    }
    const previous = {
      background: scene.background,
      rotation: scene.backgroundRotation.clone(),
      intensity: scene.backgroundIntensity,
      environment: scene.environment,
      envRotation: scene.environmentRotation.clone(),
      envIntensity: scene.environmentIntensity,
      ground: ground.visible,
      grade: ground.position.y,
      sun: sun.intensity,
      sunColor: sun.color.clone(),
      hemi: hemi.intensity,
    };
    const panes: [T.MeshStandardMaterial, number, number, number][] = [];
    ground.position.y = b.grade;
    try {
      const mode = active.mode ?? "panorama";
      if (mode === "photo-match" && photoPlate && shadowCatcher) {
        const preset = presets[active.light];
        scene.background = photoPlate;
        scene.backgroundIntensity = 1;
        sun.color.set(preset.colour);
        sun.intensity *= preset.sun;
        hemi.intensity *= preset.sky;
        ground.visible = false;
        const span = Math.max(b.width, b.depth, 8) * 5;
        shadowCatcher.mesh.scale.set(span, span, 1);
        shadowCatcher.mesh.position.set(b.x, b.grade - 0.002, b.y);
        shadowCatcher.material.opacity = active.photoMatch?.shadowOpacity ?? 0.42;
        shadowCatcher.mesh.visible = true;
      } else if (mode === "address-map" && active.mapSite) {
        const preset = presets[active.light];
        sun.color.set(preset.colour);
        sun.intensity *= preset.sun;
        hemi.intensity *= preset.sky;
        if (mapGroundMesh) {
          const spanM = tileSpanMetres(active.mapSite.lat, active.mapSite.zoom) * 3;
          mapGroundMesh.scale.set(spanM, spanM, 1);
          mapGroundMesh.position.set(b.x, b.grade - 0.015, b.y);
          mapGroundMesh.rotation.set(-Math.PI / 2, 0, T.MathUtils.degToRad(-active.mapSite.rotationDeg));
          mapGroundMesh.visible = true;
          ground.visible = false;
        }
        if (mapNeighbours) {
          mapNeighbours.group.position.set(b.x, b.grade, b.y);
          mapNeighbours.group.rotation.y = T.MathUtils.degToRad(-active.mapSite.rotationDeg);
          mapNeighbours.group.visible = true;
        }
      } else if (sky && light && lawn) {
        const preset = presets[active.light];
        scene.background = sky;
        scene.environment = light;
        scene.backgroundRotation.set(
          0,
          bearingRotation(active.yaw),
          T.MathUtils.degToRad(active.horizon),
          "YXZ",
        );
        scene.environmentRotation.copy(scene.backgroundRotation);
        scene.environmentIntensity = preset.reflections;
        scene.backgroundIntensity = 1;
        sun.color.set(preset.colour);
        sun.intensity *= preset.sun;
        hemi.intensity *= preset.sky;
        ground.visible = false;
        const span = Math.max(b.width, b.depth, 6) * 3.5;
        lawn.mesh.scale.set(span, span, 1);
        lawn.mesh.position.set(b.x, b.grade - 0.002, b.y);
        lawn.mesh.visible = true;
      }
      render();
    } finally {
      for (const [m, opacity, roughness, metalness] of panes) {
        m.opacity = opacity;
        m.roughness = roughness;
        m.metalness = metalness;
      }
      if (objects) objects.mesh.visible = false;
      if (lawn) lawn.mesh.visible = false;
      if (shadowCatcher) shadowCatcher.mesh.visible = false;
      if (mapGroundMesh) mapGroundMesh.visible = false;
      if (mapNeighbours) mapNeighbours.group.visible = false;
      ground.visible = previous.ground;
      ground.position.y = previous.grade;
      hemi.intensity = previous.hemi;
      sun.intensity = previous.sun;
      sun.color.copy(previous.sunColor);
      scene.background = previous.background;
      scene.environment = previous.environment;
      scene.backgroundRotation.copy(previous.rotation);
      scene.environmentRotation.copy(previous.envRotation);
      scene.environmentIntensity = previous.envIntensity;
      scene.backgroundIntensity = previous.intensity;
    }
  }
  return {
    set,
    draw,
    dispose() {
      clearPhoto();
      objects?.dispose();
      objects = null;
      active = null;
    },
  };
}
export type SiteScene = ReturnType<typeof createSiteScene>;
