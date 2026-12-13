import * as T from "three";

export const locations = {
  Studio: [7.7, 6.72, -0.64, -0.07],
  Desks: [2.23, 3.94, 1.61, -0.094],
  Meeting: [8.61, 4.94, 0.41, -0.165],
  Lounge: [7.34, 6.66, 1.65, -0.205],
};
export type Location = keyof typeof locations;

/** Hinged glass door set inside the meeting-room partition opening (x = 8.21, z = 4.198..5.243). */
export const OFFICE_DOOR = {
  hingeX: 8.21,
  hingeZ: 4.198,
  width: 1.045,
  height: 2.37,
  centerX: 8.21,
  centerZ: 4.72,
  openAngle: Math.PI * 0.51, // ~91.8° inward into the meeting room (+X), clear of table and chairs
  promptRadius: 2.6,
  toggleRadius: 4.0,
} as const;

export type WalkHudState = {
  doorOpen: boolean;
  nearDoor: boolean;
  pointerLocked: boolean;
};

// Solid furniture and partition footprints (metres, inflated by ~0.24 m player radius).
// Allows free-roam movement across all open aisles and all around the meeting room table,
// while preventing walking through walls, desks, sofa, table, riser, or the closed glass door.
const SOLID_BOXES: readonly [number, number, number, number][] = [
  [0.14, 1.3, 1.02, 6.98], // West credenza & joinery
  [1.72, 6.32, 0.68, 3.45], // North workstation bank + chairs
  [1.72, 6.32, 4.5, 7.3], // South workstation bank + chairs
  [7.97, 8.45, 0.42, 4.22], // Meeting-room fixed glass partition (north of door)
  [7.97, 8.45, 5.24, 5.42], // Meeting-room door south jamb
  [8.17, 11.58, 0.42, 1.25], // Meeting-room media wall & credenza
  [8.88, 10.8, 1.98, 4.72], // Boardroom table & chairs
  [8.0, 10.5, 5.48, 6.55], // Lounge sofa
];

const SOLID_CIRCLES: readonly [number, number, number][] = [
  [3.2, 3.0, 0.36], // Service riser shaft
  [9.576, 7.027, 0.56], // Lounge coffee table
  [10.736, 7.141, 0.54], // Lounge swivel armchair
  [8.498, 7.245, 0.4], // Moss ottoman
  [0.86, 0.89, 0.35], // Corner plants
  [0.89, 7.21, 0.35],
  [11.22, 1.03, 0.35],
  [7.32, 7.28, 0.35],
  [7.56, 0.85, 0.35],
  [10.97, 6.033, 0.35],
];

/** Whether a floorplan point (x, z in metres) is clear to stand on. */
export function isOfficeWalkable(
  x: number,
  z: number,
  empty: boolean,
  doorOpen: boolean,
): boolean {
  if (x < 0.42 || x > 11.58 || z < 0.42 || z > 7.58) return false;
  if (Math.hypot(x - 3.2, z - 3.0) < 0.36) return false;
  if (empty) return true;
  if (!doorOpen && x > 7.97 && x < 8.45 && z > 4.22 && z < 5.24) return false;
  for (const [x0, x1, z0, z1] of SOLID_BOXES) {
    if (x > x0 && x < x1 && z > z0 && z < z1) return false;
  }
  for (const [cx, cz, r] of SOLID_CIRCLES) {
    if (Math.hypot(x - cx, z - cz) < r) return false;
  }
  return true;
}

export function isNearOfficeDoor(
  x: number,
  z: number,
  radius: number = OFFICE_DOOR.promptRadius,
): boolean {
  return Math.hypot(x - OFFICE_DOOR.centerX, z - OFFICE_DOOR.centerZ) <= radius;
}

/** Resolve one horizontal walk displacement with sliding collision along X and Z independently. */
export function resolveWalkStep(
  x: number,
  z: number,
  yaw: number,
  forward: number,
  right: number,
  empty: boolean,
  doorOpen: boolean,
): [number, number] {
  const substeps = 8;
  const dx = (Math.sin(yaw) * forward + Math.cos(yaw) * right) / substeps;
  const dz = (-Math.cos(yaw) * forward + Math.sin(yaw) * right) / substeps;
  let nx = x,
    nz = z;
  for (let i = 0; i < substeps; i++) {
    if (isOfficeWalkable(nx + dx, nz, empty, doorOpen)) nx += dx;
    if (isOfficeWalkable(nx, nz + dz, empty, doorOpen)) nz += dz;
  }
  return [nx, nz];
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

/** Framed glass hinged door mounted at the meeting-room opening. Pivot is at the north hinge jamb. */
export function createMeetingDoor() {
  const pivot = new T.Group();
  pivot.name = "meeting-room-door";
  pivot.position.set(OFFICE_DOOR.hingeX, 0, OFFICE_DOOR.hingeZ);

  const w = OFFICE_DOOR.width;
  const h = OFFICE_DOOR.height;
  const frameMat = new T.MeshPhongMaterial({ color: 0x242c33, shininess: 35, specular: 0x455666 });
  const glassMat = new T.MeshPhongMaterial({
    color: 0x9edbe0,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    shininess: 80,
    specular: 0xd8f0ff,
  });
  const bandMat = new T.MeshPhongMaterial({
    color: 0xa9c0bc,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    shininess: 18,
  });
  const brassMat = new T.MeshPhongMaterial({
    color: 0xe0bb80,
    shininess: 72,
    specular: 0xfff0d0,
  });

  const pane = new T.Mesh(new T.BoxGeometry(0.014, h - 0.06, w - 0.06), glassMat);
  pane.position.set(0, h / 2 + 0.005, w / 2);
  pivot.add(pane);

  // Subtle frosted privacy band matching the adjacent meeting-room glazing panels (y = 1.129).
  const band = new T.Mesh(new T.BoxGeometry(0.018, 0.026, w - 0.064), bandMat);
  band.position.set(0, 1.129, w / 2);
  pivot.add(band);

  // Slim dark-graphite perimeter door stiles & rails.
  const stileGeo = new T.BoxGeometry(0.04, h, 0.036);
  const railGeo = new T.BoxGeometry(0.04, 0.042, w);
  for (const z of [0.018, w - 0.018]) {
    const stile = new T.Mesh(stileGeo, frameMat);
    stile.position.set(0, h / 2 + 0.005, z);
    stile.castShadow = true;
    pivot.add(stile);
  }
  for (const y of [0.026, h - 0.016]) {
    const rail = new T.Mesh(railGeo, frameMat);
    rail.position.set(0, y, w / 2);
    rail.castShadow = true;
    pivot.add(rail);
  }

  // Brushed brass architectural pull handles on both sides of the glass door.
  const barGeo = new T.CylinderGeometry(0.012, 0.012, 0.44, 14);
  const pegGeo = new T.CylinderGeometry(0.008, 0.008, 0.042, 10);
  pegGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    const bar = new T.Mesh(barGeo, brassMat);
    bar.position.set(side * 0.042, 1.06, w - 0.11);
    pivot.add(bar);
    for (const py of [0.9, 1.22]) {
      const peg = new T.Mesh(pegGeo, brassMat);
      peg.position.set(side * 0.021, py, w - 0.11);
      pivot.add(peg);
    }
  }

  return pivot;
}

export function eyeCamera(
  host: HTMLElement,
  schedule: () => void,
  onHud?: (hud: WalkHudState) => void,
) {
  const camera = new T.PerspectiveCamera(61, 1, 0.025, 48);
  let x = 0,
    z = 0,
    yaw = 0,
    pitch = 0,
    active = false,
    empty = false,
    doorOpen = false,
    doorAngle = 0,
    pointerLocked = false;
  let dragging: PointerEvent | undefined;
  const held = new Set<string>();
  let motionFrame = 0;
  let lastTs = 0;
  let lastHud = "";

  const emitHud = () => {
    const nearDoor = active && !empty && isNearOfficeDoor(x, z);
    const sig = `${doorOpen}|${nearDoor}|${pointerLocked}`;
    if (sig === lastHud) return;
    lastHud = sig;
    onHud?.({ doorOpen, nearDoor, pointerLocked });
  };

  const limit = (angle: number) => T.MathUtils.clamp(angle, -1.25, 1.3);

  const stopMotion = () => {
    if (motionFrame) {
      cancelAnimationFrame(motionFrame);
      motionFrame = 0;
    }
    lastTs = 0;
  };

  const needsMotion = () => {
    const targetAngle = doorOpen ? OFFICE_DOOR.openAngle : 0;
    const doorMoving = Math.abs(targetAngle - doorAngle) > 0.002;
    return doorMoving || (active && held.size > 0);
  };

  const ensureMotion = () => {
    if (!motionFrame && needsMotion()) {
      lastTs = performance.now();
      motionFrame = requestAnimationFrame(tick);
    }
  };

  const tick = (now: number) => {
    motionFrame = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - (lastTs || now)) / 1000));
    lastTs = now;
    let changed = false;

    if (active && held.size > 0) {
      const sprint = held.has("shift") ? 1.85 : 1.0;
      const moveSpeed = 2.4 * sprint; // metres per second
      const turnSpeed = 1.85; // radians per second
      const fwd = (held.has("w") ? 1 : 0) - (held.has("s") ? 1 : 0);
      const str = (held.has("d") ? 1 : 0) - (held.has("a") ? 1 : 0);
      if (fwd !== 0 || str !== 0) {
        const mag = Math.hypot(fwd, str);
        const [nx, nz] = resolveWalkStep(
          x,
          z,
          yaw,
          (fwd / mag) * moveSpeed * dt,
          (str / mag) * moveSpeed * dt,
          empty,
          doorOpen,
        );
        if (nx !== x || nz !== z) {
          x = nx;
          z = nz;
          changed = true;
        }
      }
      if (held.has("arrowleft")) {
        yaw -= turnSpeed * dt;
        changed = true;
      }
      if (held.has("arrowright")) {
        yaw += turnSpeed * dt;
        changed = true;
      }
      if (held.has("arrowup")) {
        pitch = limit(pitch + 1.35 * dt);
        changed = true;
      }
      if (held.has("arrowdown")) {
        pitch = limit(pitch - 1.35 * dt);
        changed = true;
      }
    }

    const targetAngle = doorOpen ? OFFICE_DOOR.openAngle : 0;
    if (Math.abs(targetAngle - doorAngle) > 0.002) {
      const blend = 1 - Math.exp(-9.5 * dt);
      doorAngle += (targetAngle - doorAngle) * blend;
      if (Math.abs(targetAngle - doorAngle) <= 0.002) doorAngle = targetAngle;
      changed = true;
    }

    if (changed) {
      emitHud();
      schedule();
    }
    if (needsMotion()) {
      motionFrame = requestAnimationFrame(tick);
    } else {
      lastTs = 0;
    }
  };

  const toggleDoor = () => {
    if (empty) return;
    doorOpen = !doorOpen;
    emitHud();
    ensureMotion();
    schedule();
  };

  const go = (where: Location) => {
    [x, z, yaw, pitch] = locations[where];
    emitHud();
    schedule();
  };
  [x, z, yaw, pitch] = locations.Studio;

  const down = (event: PointerEvent) => {
    if (!active || !event.isPrimary || event.button !== 0) return;
    if (document.pointerLockElement === host) return;
    dragging = event;
    host.setPointerCapture(event.pointerId);
    host.focus({ preventScroll: true });
  };
  const move = (event: PointerEvent) => {
    if (!active) return;
    if (document.pointerLockElement === host) {
      yaw += event.movementX * 0.0024;
      pitch = limit(pitch - event.movementY * 0.0022);
      schedule();
      return;
    }
    if (dragging?.pointerId !== event.pointerId) return;
    const speed = 2.15 / Math.max(330, host.clientWidth);
    yaw -= (event.clientX - dragging.clientX) * speed;
    pitch = limit(pitch + (event.clientY - dragging.clientY) * speed);
    dragging = event;
    schedule();
  };
  const up = () => {
    dragging = undefined;
  };

  const wheel = (e: WheelEvent) => {
    if (!active || e.ctrlKey) return;
    e.preventDefault();
    const [nx, nz] = resolveWalkStep(
      x,
      z,
      yaw,
      T.MathUtils.clamp(-e.deltaY * 0.0025, -0.48, 0.48),
      0,
      empty,
      doorOpen,
    );
    x = nx;
    z = nz;
    emitHud();
    schedule();
  };

  const WALK_KEYS = new Set([
    "w",
    "a",
    "s",
    "d",
    "shift",
    "arrowleft",
    "arrowright",
    "arrowup",
    "arrowdown",
  ]);

  // Listen on window while walking so WASD, Shift, and E work the instant "Step inside" is clicked
  // without requiring an extra click to focus the 3D canvas.
  const keyDown = (e: KeyboardEvent) => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey) return;
    if (isEditableTarget(e.target)) return;
    const k = e.key.toLowerCase();
    if (k === "e") {
      if (!e.repeat && !empty && isNearOfficeDoor(x, z, OFFICE_DOOR.toggleRadius)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleDoor();
      }
      return;
    }
    if (k === "home") {
      e.preventDefault();
      e.stopImmediatePropagation();
      go("Studio");
      return;
    }
    if (!WALK_KEYS.has(k)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (k === "shift") {
      held.add("shift");
      return;
    }
    // Immediate micro-step on initial press so even short taps feel crisp, then smooth RAF while held.
    if (!held.has(k)) {
      held.add(k);
      if (k === "w" || k === "s" || k === "a" || k === "d") {
        const [nx, nz] = resolveWalkStep(
          x,
          z,
          yaw,
          k === "w" ? 0.06 : k === "s" ? -0.06 : 0,
          k === "d" ? 0.06 : k === "a" ? -0.06 : 0,
          empty,
          doorOpen,
        );
        x = nx;
        z = nz;
      } else if (k === "arrowleft") yaw -= 0.05;
      else if (k === "arrowright") yaw += 0.05;
      else if (k === "arrowup") pitch = limit(pitch + 0.04);
      else if (k === "arrowdown") pitch = limit(pitch - 0.04);
      emitHud();
      schedule();
    }
    ensureMotion();
  };

  const keyUp = (e: KeyboardEvent) => {
    held.delete(e.key.toLowerCase());
  };

  const clearHeld = () => {
    held.clear();
  };

  const onPointerLockChange = () => {
    pointerLocked = document.pointerLockElement === host;
    emitHud();
  };

  const requestFreeLook = () => {
    if (!active || typeof host.requestPointerLock !== "function") return;
    if (document.pointerLockElement === host) {
      document.exitPointerLock?.();
    } else {
      try {
        host.requestPointerLock();
      } catch {
        // Browsers without pointer lock keep drag-to-look active.
      }
    }
  };

  host.addEventListener("pointerdown", down);
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerup", up);
  host.addEventListener("pointercancel", up);
  host.addEventListener("wheel", wheel, { passive: false });
  window.addEventListener("keydown", keyDown, true);
  window.addEventListener("keyup", keyUp, true);
  window.addEventListener("blur", clearHeld);
  document.addEventListener("pointerlockchange", onPointerLockChange);

  return {
    go,
    toggleDoor,
    requestFreeLook,
    doorAngle: () => doorAngle,
    doorOpen: () => doorOpen,
    enable(inside: boolean, bare: boolean) {
      if (!inside) {
        up();
        held.clear();
        if (document.pointerLockElement === host) document.exitPointerLock?.();
      }
      if (!bare && !isOfficeWalkable(x, z, false, doorOpen)) go("Studio");
      if (inside && !active) host.focus({ preventScroll: true });
      active = inside;
      empty = bare;
      emitHud();
      if (!needsMotion()) stopMotion();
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
      stopMotion();
      held.clear();
      if (document.pointerLockElement === host) document.exitPointerLock?.();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      host.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", keyDown, true);
      window.removeEventListener("keyup", keyUp, true);
      window.removeEventListener("blur", clearHeld);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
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
