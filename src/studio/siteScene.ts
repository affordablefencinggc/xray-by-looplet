import * as T from "three";
import type { SiteBackdrop, SiteBox } from "./siteBackdropStore.ts";
import { bearingRotation, sitePose } from "./siteMeasurements.ts";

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
    imageKey: Blob | string | null = null;
  let sky: T.Texture | null = null,
    light: T.Texture | null = null;
  let objects: ReturnType<typeof foreground> | null = null,
    lawn: ReturnType<typeof terrain> | null = null;
  const status = renderer.domElement.dataset;
  let cancelLoad: (() => void) | null = null;
  function clearPhoto() {
    cancelLoad?.();
    cancelLoad = null;
    imageKey = null;
    sky?.dispose();
    light?.dispose();
    sky = null;
    light = null;
    lawn?.dispose();
    lawn = null;
  }
  function set(value: SiteBackdrop | null, report: (message: string) => void) {
    const next = value?.enabled ? value : null;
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
    status.siteBoxes = String(next?.boxes.length ?? 0);
    status.siteBearing = String(next?.yaw ?? 0);
    status.siteTilt = String(next?.horizon ?? 0);
    status.siteLight = next?.light ?? "off";
    const key = next?.photo ?? (next?.name === "@garden" ? fieldImage : null);
    if (key !== imageKey) {
      clearPhoto();
      imageKey = key;
      status.sitePhoto = key ? "loading" : "off";
      report("");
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
          report("The 360° image could not be displayed. Choose another panorama.");
          invalidate();
        };
        image.onerror = fail;
        image.onload = () => {
          try {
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
    if (!active || (!objects && !sky)) {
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
      if (sky && light && lawn) {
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
        // Only change translucent window surfaces. Two shells otherwise obscure the skyline.
        for (const m of materials.values()) {
          if (!m.userData.siteGlass || !m.transparent) continue;
          panes.push([m, m.opacity, m.roughness, m.metalness]);
          m.opacity = 0.14;
          m.roughness = 0.08;
          m.metalness = 0.44;
        }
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
