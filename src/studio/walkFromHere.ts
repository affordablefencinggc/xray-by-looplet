/** A context press belongs to one exact viewer instance. No window events, assistant or saved state. */
export type WalkOffer = () => void;
type Pick = (x: number, y: number) => WalkOffer | null;
const viewers = new WeakMap<HTMLCanvasElement, Pick>();

export function bindWalkViewer(canvas: HTMLCanvasElement, pick: Pick) {
  viewers.set(canvas, pick);
  return () => {
    if (viewers.get(canvas) === pick) viewers.delete(canvas);
  };
}

/** Pick at menu opening, before focus, clamping or a camera change can move the ray. */
export function captureWalkOffer(canvas: HTMLCanvasElement | null, x: number, y: number): WalkOffer | null {
  if (!canvas || !canvas.isConnected || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const pick = viewers.get(canvas);
  const enter = pick?.(x, y);
  if (!enter) return null;
  return () => {
    if (canvas.isConnected && viewers.get(canvas) === pick) enter();
  };
}
