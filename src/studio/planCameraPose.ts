// The Plan camera of the source-model viewer (Visualise > 3D viewer: the plan trace, the generated wall framing, the source-linked components).
//
// three's OrbitControls takes its orbit axis from camera.up when it is CONSTRUCTED. The viewer constructs it while camera.up is +Y, so +Y has to stay the camera's up in every view:
// a Plan camera that turned up to (0, 0, -1) swung about world Y while lookAt rolled the picture about the new up, and the model lay on its side or stood on its head depending on
// which side of the building the camera had been swung to. The plan camera therefore keeps up = +Y and sits a hair (1 percent of the extent) south of straight above the model:
// the picture still reads north-up and the horizon stays level at every spin.
export type CameraPose = { position: readonly [number, number, number]; up: readonly [number, number, number] };
export type RecordedCamera = { position: readonly number[]; target: readonly number[]; up: readonly number[] };

/** How high above the model the plan camera sits, in model extents, and how far south of the pole (in model extents). */
export const PLAN_HEIGHT = 2.8;
export const PLAN_POLE_OFFSET = 0.01;

export function planCameraPose(center: { x: number; y: number; z: number }, extent: number): CameraPose {
  return { position: [center.x, center.y + extent * PLAN_HEIGHT, center.z + extent * PLAN_POLE_OFFSET], up: [0, 1, 0] };
}

const LEVEL_TOLERANCE = 1e-6;

/**
 * The camera to put back for a recorded view. A Plan view recorded before this change carries up = (0, 0, -1), which brings the rolled picture back whenever the viewer's
 * controls (built with +Y up) are turned. Such a view is restored with up = +Y, at the position it was recorded; if it looked straight down (or up) it is moved south of the pole by the
 * plan camera's own proportion, so the picture still reads north-up. A view whose up already is +Y is returned exactly as recorded.
 */
export function levelRecordedCamera(camera: RecordedCamera): { position: readonly number[]; up: readonly number[] } {
  const [ux, uy, uz] = camera.up;
  if (Math.abs(ux!) < LEVEL_TOLERANCE && Math.abs(uy! - 1) < LEVEL_TOLERANCE && Math.abs(uz!) < LEVEL_TOLERANCE) return { position: camera.position, up: camera.up };
  const [px, py, pz] = camera.position, [tx, ty, tz] = camera.target;
  const distance = Math.hypot(px! - tx!, py! - ty!, pz! - tz!);
  const alongGround = Math.hypot(px! - tx!, pz! - tz!);
  const position = alongGround < distance * 1e-4 ? [px!, py!, pz! + distance * (PLAN_POLE_OFFSET / PLAN_HEIGHT)] : camera.position;
  return { position, up: [0, 1, 0] };
}
