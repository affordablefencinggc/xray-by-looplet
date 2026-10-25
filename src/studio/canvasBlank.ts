/** What an image export says instead of saving a picture of nothing. */
export const BLANK_VIEW_MESSAGE = "The 3D view is blank, so there is nothing to save: the camera is inside the model or looking away from it. Press Fit and try again.";

/**
 * True when the picture has no structure: pixels are RGBA bytes, `width` pixels per row. A model, a ground line or an outline puts sharp steps of colour between
 * neighbouring pixels; a camera inside a wall or facing the sky shows one flat colour or a smooth lighting gradient and no step at all. The picture counts as blank
 * when fewer than 0.2 percent of its pixels differ from their right or lower neighbour by more than a step.
 */
export function isFeatureless(rgba: ArrayLike<number>, width: number, edgeShare = 0.002, step = 24): boolean {
  const pixels = Math.floor(rgba.length / 4);
  if (pixels === 0 || width < 1) return true;
  const height = Math.floor(pixels / width);
  let edges = 0;
  const diff = (a: number, b: number) => Math.abs(rgba[a]! - rgba[b]!) + Math.abs(rgba[a + 1]! - rgba[b + 1]!) + Math.abs(rgba[a + 2]! - rgba[b + 2]!);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if ((x + 1 < width && diff(at, at + 4) > step) || (y + 1 < height && diff(at, at + width * 4) > step)) edges++;
    }
  }
  return edges / (width * height) < edgeShare;
}

/** Whether a WebGL canvas (read right after it was drawn) shows no structure. A canvas that cannot be read is not called blank. */
export function canvasIsBlank(canvas: HTMLCanvasElement): boolean {
  if (!canvas.width || !canvas.height) return true;
  const width = Math.min(canvas.width, 240), height = Math.max(1, Math.round((canvas.height * width) / canvas.width));
  const probe = canvas.ownerDocument.createElement("canvas");
  probe.width = width; probe.height = height;
  const context = probe.getContext("2d", { willReadFrequently: true });
  if (!context) return false;
  try {
    context.drawImage(canvas, 0, 0, width, height);
    return isFeatureless(context.getImageData(0, 0, width, height).data, width);
  } catch { return false; }
}
