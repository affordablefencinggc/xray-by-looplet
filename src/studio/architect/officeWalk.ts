import * as T from "three";

export const locations = {
  Studio: [7.7, 6.72, -0.64, -0.07],
  Desks: [2.23, 3.94, 1.61, -0.094],
  Meeting: [8.61, 4.94, 0.41, -0.165],
  Lounge: [7.34, 6.66, 1.65, -0.205],
};
export type Location = keyof typeof locations;

// Walkable centre lines with a margin inside the illustrative fit-out. No path or
// clearance is transferred back into the coordination study.
function walkable(x: number, z: number, empty: boolean) {
  if (x < 0.46 || x > 11.54 || z < 0.48 || z > 7.52 || Math.hypot(x - 3.2, z - 3) < 0.36)
    return false;
  if (empty) return true;
  return (
    (x > 6.44 && x < 7.94 && z > 1.35 && z < 6.91) ||
    (x > 1.34 && x < 7.94 && z > 3.85 && z < 4.14) ||
    (x > 1.35 && x < 1.64 && z > 1.06 && z < 6.91) ||
    (x > 7.7 && x < 9.23 && z > 4.4 && z < 5.04)
  );
}

export function eyeCamera(host: HTMLElement, schedule: () => void) {
  const camera = new T.PerspectiveCamera(61, 1, 0.025, 48);
  let x = 0,
    z = 0,
    yaw = 0,
    pitch = 0,
    active = false,
    empty = false;
  let dragging: PointerEvent | undefined;
  const go = (where: Location) => {
    [x, z, yaw, pitch] = locations[where];
    schedule();
  };
  [x, z, yaw, pitch] = locations.Studio;
  const down = (event: PointerEvent) => {
    if (!active || !event.isPrimary || event.button !== 0) return;
    dragging = event;
    host.setPointerCapture(event.pointerId);
    host.focus({ preventScroll: true });
  };
  const limit = (angle: number) => T.MathUtils.clamp(angle, -1.25, 1.3);
  const move = (event: PointerEvent) => {
    if (!active || dragging?.pointerId !== event.pointerId) return;
    const speed = 2.15 / Math.max(330, host.clientWidth);
    yaw -= (event.clientX - dragging.clientX) * speed;
    pitch = limit(pitch + (event.clientY - dragging.clientY) * speed);
    dragging = event;
    schedule();
  };
  const up = () => {
    dragging = undefined;
  };
  function step(forward: number, right = 0) {
    // Resolve small substeps independently so the viewer can slide along an aisle edge.
    const dx = (Math.sin(yaw) * forward + Math.cos(yaw) * right) / 8;
    const dz = (-Math.cos(yaw) * forward + Math.sin(yaw) * right) / 8;
    for (let i = 0; i < 8; i++) {
      if (walkable(x + dx, z, empty)) x += dx;
      if (walkable(x, z + dz, empty)) z += dz;
    }
    schedule();
  }
  const wheel = (e: WheelEvent) => {
    if (!active || e.ctrlKey) return;
    e.preventDefault();
    step(T.MathUtils.clamp(-e.deltaY * 0.0025, -0.48, 0.48));
  };
  const key = (e: KeyboardEvent) => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey) return;
    switch (e.key.toLowerCase()) {
      case "arrowleft":
        yaw -= 0.12;
        break;
      case "arrowright":
        yaw += 0.12;
        break;
      case "arrowup":
        pitch = limit(pitch + 0.1);
        break;
      case "arrowdown":
        pitch = limit(pitch - 0.1);
        break;
      case "w":
        step(0.17);
        break;
      case "s":
        step(-0.17);
        break;
      case "a":
        step(0, -0.17);
        break;
      case "d":
        step(0, 0.17);
        break;
      case "home":
        go("Studio");
        break;
      default:
        return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    schedule();
  };
  host.addEventListener("pointerdown", down);
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerup", up);
  host.addEventListener("pointercancel", up);
  host.addEventListener("wheel", wheel, { passive: false });
  host.addEventListener("keydown", key, true);
  return {
    go,
    enable(inside: boolean, bare: boolean) {
      if (!inside) up();
      if (!bare && !walkable(x, z, false)) go("Studio");
      if (inside && !active) host.focus({ preventScroll: true });
      active = inside;
      empty = bare;
    },
    pose(w: number, h: number, base: number) {
      camera.aspect = w / h;
      camera.fov = T.MathUtils.clamp(89 / camera.aspect, 35, 87);
      camera.position.set(x, base + 1.58, z);
      camera.rotation.set(pitch, -yaw, 0, "YXZ");
      camera.updateProjectionMatrix();
      return camera;
    },
    dispose() {
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      host.removeEventListener("wheel", wheel);
      host.removeEventListener("keydown", key, true);
    },
  };
}

// Close the two cut faces and the soffit only for the eye camera. Slats, light tracks,
// reveal profiles and window frames use a single draw call per finish.
export function enclosure(glass: T.Material) {
  const group = new T.Group();
  const pieces: [string, number, number, number, number, number, number][] = [];
  const strips: typeof pieces = [];
  const dark = "#242e36";
  for (const side of [true, false]) {
    const length = side ? 8 : 12;
    const facade = new T.Mesh(new T.PlaneGeometry(length, 3.3), glass);
    if (side) facade.rotation.y = Math.PI / 2;
    facade.position.set(side ? 11.93 : 6, 1.55, side ? 4 : 7.93);
    group.add(facade);
    for (let i = 0; i <= length; i++)
      pieces.push([
        dark,
        side ? 11.92 : i,
        1.6,
        side ? i : 7.92,
        side ? 0.15 : 0.058,
        3.25,
        side ? 0.058 : 0.15,
      ]);
    for (const y of [0.07, 2.72, 3.16])
      pieces.push([
        dark,
        side ? 11.91 : 6,
        y,
        side ? 4 : 7.91,
        side ? 0.17 : length,
        0.085,
        side ? length : 0.17,
      ]);
  }
  pieces.push([dark, 6, 3.3, 4, 12, 0.16, 8], ["#a6afb5", 11.76, 1.65, 7.76, 0.32, 3.3, 0.32]);
  for (let j = 0; j < 100; j++) {
    const x = 0.06 + j * 0.12;
    pieces.push([j % 3 === 1 ? "#ab8158" : "#896442", x, 3.174, 4, 0.083, 0.09, 8]);
  }
  for (const x of [1.38, 4.4, 7.58, 10.2]) {
    pieces.push([dark, x, 3.106, 4, 0.118, 0.072, 7.86]);
    for (const z of [1.32, 4, 6.68]) strips.push(["#fff0ca", x, 3.066, z, 0.05, 0.015, 1.77]);
  }
  const box = new T.BoxGeometry();
  for (const batch of [pieces, strips]) {
    const mesh = new T.InstancedMesh(
      box,
      batch === pieces ? new T.MeshPhongMaterial({ shininess: 7 }) : new T.MeshBasicMaterial(),
      batch.length,
    );
    batch.forEach(([color, x, y, z, w, h, d], i) => {
      mesh.setMatrixAt(i, new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
      mesh.setColorAt(i, new T.Color(color));
    });
    group.add(mesh);
  }
  return group;
}
