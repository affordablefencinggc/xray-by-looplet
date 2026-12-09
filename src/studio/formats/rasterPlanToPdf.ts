import { PDFDocument } from "pdf-lib";

const RASTER_EXT_RE = /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i;

export function isRasterPlanImageName(name: string): boolean {
  return RASTER_EXT_RE.test(name.trim());
}

function isPngBytes(b: Uint8Array): boolean {
  return b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
}

function isJpegBytes(b: Uint8Array): boolean {
  return b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

async function rasterBytesToPngViaCanvas(bytes: Uint8Array, mimeType: string): Promise<Uint8Array> {
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") {
    throw new Error("Only PNG and JPEG plan images can be converted outside a browser canvas.");
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType || "image/png" });
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context is unavailable for image conversion.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((out) => (out ? resolve(out) : reject(new Error("Could not encode PNG."))), "image/png"),
    );
    return new Uint8Array(await pngBlob.arrayBuffer());
  } finally {
    bitmap.close();
  }
}

/**
 * Wraps a raster drawing scan (PNG, JPEG, WebP, BMP, GIF) losslessly into a calibrated 1-page PDF
 * so it integrates seamlessly with Drawings, Calibration, Takeoff, Tracing, and Architect Underlay.
 */
export async function convertRasterPlanImageToPdf(
  fileName: string,
  bytes: Uint8Array,
  mimeType = "",
): Promise<{ pdfName: string; pdfBytes: Uint8Array; pixelWidth: number; pixelHeight: number }> {
  const doc = await PDFDocument.create();
  let embedded;
  if (isPngBytes(bytes)) {
    embedded = await doc.embedPng(bytes);
  } else if (isJpegBytes(bytes)) {
    embedded = await doc.embedJpg(bytes);
  } else {
    const pngBytes = await rasterBytesToPngViaCanvas(bytes, mimeType);
    embedded = await doc.embedPng(pngBytes);
  }

  const pixelWidth = embedded.width;
  const pixelHeight = embedded.height;
  // Map pixels at 150 DPI into PDF points (72 pt/in), clamped to reasonable architectural sheet bounds
  const scalePt = 72 / 150;
  const pageWidth = Math.max(200, Math.min(4000, pixelWidth * scalePt));
  const pageHeight = Math.max(200, Math.min(4000, pixelHeight * scalePt));

  const page = doc.addPage([pageWidth, pageHeight]);
  page.drawImage(embedded, {
    x: 0,
    y: 0,
    width: pageWidth,
    height: pageHeight,
  });

  const pdfBytes = await doc.save();
  const baseName = fileName.replace(/\.[^.]+$/, "");
  return {
    pdfName: `${baseName}.pdf`,
    pdfBytes: new Uint8Array(pdfBytes),
    pixelWidth,
    pixelHeight,
  };
}
