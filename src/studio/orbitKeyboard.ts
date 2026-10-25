import * as THREE from "three";

/** What the 3D canvases tell a keyboard user; shown to assistive technology as the canvas description. */
export const ORBIT_KEYBOARD_HINT = "Keyboard: arrow keys pan, Shift and arrow keys orbit, plus and minus zoom, Home or 0 fits the model.";
/** The same keys as one short line, shown over the canvas while it has keyboard focus. */
export const ORBIT_KEY_HINT_LINE = "Arrows pan · Shift + arrows orbit · + and - zoom · Home fits";

/** After Fit, make sure the person can see the result: scroll the canvas into view only if part of it is off screen (no scroll when it is already fully visible). */
export function revealCanvas(canvas: { scrollIntoView: (options?: { block?: "nearest"; inline?: "nearest"; behavior?: "instant" | "auto" }) => void } | null | undefined) {
  canvas?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
}

/** A hint element for a focused canvas: absolutely placed in the canvas's parent, never takes the pointer, hidden until the canvas has focus. */
export function createKeyHint(parent: HTMLElement, bottomPx = 56): { element: HTMLElement; restore: () => void } {
  const previousPosition = parent.style.position;
  if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
  const element = parent.ownerDocument.createElement("div");
  element.dataset.testid = "canvas-key-hint";
  element.setAttribute("aria-hidden", "true");
  element.hidden = true;
  element.textContent = ORBIT_KEY_HINT_LINE;
  element.style.cssText = `position:absolute;left:50%;bottom:${bottomPx}px;transform:translateX(-50%);max-width:92%;padding:3px 10px;border-radius:999px;background:rgba(20,24,28,.86);color:#fff;font:11px/16px ui-monospace,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;z-index:5`;
  parent.appendChild(element);
  return { element, restore: () => { element.remove(); parent.style.position = previousPosition; } };
}

export type OrbitKeyAction = "pan-left" | "pan-right" | "pan-up" | "pan-down" | "orbit-left" | "orbit-right" | "orbit-up" | "orbit-down" | "zoom-in" | "zoom-out" | "fit";
type KeyLike = { key: string; code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean };

/** The action a key press means on a focused 3D canvas, or null when the key is not ours (Tab, Escape, letters used by walk and fly, and every Ctrl, Cmd or Alt chord). */
export function orbitKeyAction(event: KeyLike): OrbitKeyAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const arrows: Record<string, [OrbitKeyAction, OrbitKeyAction]> = {
    ArrowLeft: ["pan-left", "orbit-left"], ArrowRight: ["pan-right", "orbit-right"], ArrowUp: ["pan-up", "orbit-up"], ArrowDown: ["pan-down", "orbit-down"],
  };
  const arrow = arrows[event.code];
  if (arrow) return event.shiftKey ? arrow[1] : arrow[0];
  if (event.key === "+" || event.key === "=" || event.code === "NumpadAdd") return "zoom-in";
  if (event.key === "-" || event.key === "_" || event.code === "NumpadSubtract") return "zoom-out";
  if (event.key === "Home" || event.key === "0" || event.code === "Numpad0") return "fit";
  return null;
}

export const PAN_STEP_PX = 24;
export const ORBIT_STEP_RAD = THREE.MathUtils.degToRad(6);
export const ZOOM_STEP = 1.2;

type Camera = THREE.PerspectiveCamera | THREE.OrthographicCamera;
export type OrbitLike = {
  target: THREE.Vector3;
  update: () => unknown;
  enabled?: boolean;
  enablePan?: boolean;
  enableRotate?: boolean;
  enableZoom?: boolean;
  minDistance?: number;
  maxDistance?: number;
  minZoom?: number;
  maxZoom?: number;
  minPolarAngle?: number;
  maxPolarAngle?: number;
};

/** World units per screen pixel at the orbit target, so a pan step moves the model by the same on-screen distance at any zoom. */
function worldPerPixel(camera: Camera, target: THREE.Vector3, heightPx: number): number {
  const height = Math.max(heightPx, 1);
  if (camera instanceof THREE.OrthographicCamera) return (camera.top - camera.bottom) / camera.zoom / height;
  return (2 * camera.position.distanceTo(target) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / height;
}

export function panCamera(camera: Camera, controls: OrbitLike, dxPx: number, dyPx: number, heightPx: number) {
  const scale = worldPerPixel(camera, controls.target, heightPx);
  camera.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
  const move = right.multiplyScalar(dxPx * scale).add(up.multiplyScalar(dyPx * scale));
  camera.position.add(move);
  controls.target.add(move);
}

export function orbitCamera(camera: Camera, controls: OrbitLike, dTheta: number, dPhi: number) {
  const offset = camera.position.clone().sub(controls.target), spherical = new THREE.Spherical().setFromVector3(offset);
  const eps = 1e-6, min = Math.max(controls.minPolarAngle ?? 0, eps), max = Math.min(controls.maxPolarAngle ?? Math.PI, Math.PI - eps);
  spherical.theta -= dTheta;
  spherical.phi = THREE.MathUtils.clamp(spherical.phi - dPhi, min, max);
  camera.position.copy(controls.target).add(offset.setFromSpherical(spherical));
  camera.lookAt(controls.target);
}

/** factor above 1 moves in. A perspective camera slides along its view line within the orbit limits; an orthographic one changes its zoom. */
export function zoomCamera(camera: Camera, controls: OrbitLike, factor: number) {
  if (camera instanceof THREE.OrthographicCamera) {
    camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, controls.minZoom ?? 0.01, controls.maxZoom ?? 1e6);
    camera.updateProjectionMatrix();
    return;
  }
  const offset = camera.position.clone().sub(controls.target), distance = offset.length();
  if (distance < 1e-9) return;
  const next = THREE.MathUtils.clamp(distance / factor, controls.minDistance ?? 1e-6, controls.maxDistance ?? Infinity);
  camera.position.copy(controls.target).add(offset.multiplyScalar(next / distance));
}

/**
 * Make a 3D canvas operable from the keyboard: it takes focus (Tab or a click), and arrow keys pan, Shift and arrows orbit, plus and minus zoom,
 * Home or 0 fits the model. The pointer controls stay as they were. `active` lets a viewer switch the keys off while walk or fly owns the keyboard; the hint is hidden then too, and the returned function's `sync()` re-checks it after a mode change.
 */
export function attachOrbitKeyboard({ canvas, camera, controls, fit, invalidate, onMove, hintBottomPx, active = () => true }: {
  canvas: HTMLCanvasElement;
  camera: () => Camera;
  controls: () => OrbitLike;
  fit: () => void;
  invalidate: () => void;
  /** Called when a key moves the camera (pan, orbit, zoom), not when it fits: a viewer that refits on resize uses it to keep the view the person set. */
  onMove?: () => void;
  /** How far above the bottom edge of the canvas the key hint sits, so it clears whatever the viewer draws along the bottom (default 56). */
  hintBottomPx?: number;
  active?: () => boolean;
}): (() => void) & { sync: () => void } {
  const hadTabIndex = canvas.hasAttribute("tabindex"), previousTabIndex = canvas.getAttribute("tabindex");
  if (!hadTabIndex || canvas.tabIndex < 0) canvas.tabIndex = 0;
  canvas.setAttribute("aria-description", ORBIT_KEYBOARD_HINT);
  canvas.dataset.orbitKeyboard = "on";
  const hint = canvas.parentElement ? createKeyHint(canvas.parentElement, hintBottomPx) : null;
  const showHint = () => { if (hint) hint.element.hidden = !active(); }, hideHint = () => { if (hint) hint.element.hidden = true; };
  canvas.addEventListener("focus", showHint);
  canvas.addEventListener("blur", hideHint);
  if (typeof document !== "undefined" && document.activeElement === canvas) showHint();
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || !active()) return;
    const action = orbitKeyAction(event);
    if (!action) return;
    const c = camera(), o = controls();
    if (o.enabled === false) return;
    const heightPx = canvas.clientHeight;
    if (action.startsWith("pan-")) {
      if (o.enablePan === false) return;
      const dx = action === "pan-left" ? PAN_STEP_PX : action === "pan-right" ? -PAN_STEP_PX : 0, dy = action === "pan-up" ? -PAN_STEP_PX : action === "pan-down" ? PAN_STEP_PX : 0;
      // Pressing an arrow moves the camera that way (Left moves the view left), as the orbit controls do for the same keys.
      panCamera(c, o, -dx, -dy, heightPx);
    } else if (action.startsWith("orbit-")) {
      if (o.enableRotate === false) return;
      orbitCamera(c, o, action === "orbit-left" ? ORBIT_STEP_RAD : action === "orbit-right" ? -ORBIT_STEP_RAD : 0, action === "orbit-up" ? ORBIT_STEP_RAD : action === "orbit-down" ? -ORBIT_STEP_RAD : 0);
    } else if (action === "zoom-in" || action === "zoom-out") {
      if (o.enableZoom === false) return;
      zoomCamera(c, o, action === "zoom-in" ? ZOOM_STEP : 1 / ZOOM_STEP);
    } else fit();
    if (action !== "fit") onMove?.();
    event.preventDefault();
    event.stopPropagation();
    o.update();
    invalidate();
  };
  canvas.addEventListener("keydown", onKeyDown);
  const detach = () => {
    canvas.removeEventListener("keydown", onKeyDown);
    canvas.removeEventListener("focus", showHint);
    canvas.removeEventListener("blur", hideHint);
    hint?.restore();
    delete canvas.dataset.orbitKeyboard;
    canvas.removeAttribute("aria-description");
    if (hadTabIndex && previousTabIndex !== null) canvas.setAttribute("tabindex", previousTabIndex); else canvas.removeAttribute("tabindex");
  };
  return Object.assign(detach, { sync: () => { if (typeof document !== "undefined" && document.activeElement === canvas) showHint(); } });
}
