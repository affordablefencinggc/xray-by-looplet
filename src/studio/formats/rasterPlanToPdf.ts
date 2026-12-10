import { PDFDocument } from "pdf-lib";

const RASTER_EXT_RE = /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i;

export const RASTER_CONVERTED_PDF_MARKER = "xray-raster-converted-image";
const RASTER_MARKER_UTF16_HEX = Array.from(RASTER_CONVERTED_PDF_MARKER)
  .map((ch) => ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"))
  .join("");

export function isRasterPlanImageName(name: string): boolean {
  return RASTER_EXT_RE.test(name.trim());
}

/**
 * #234: Detect whether an active PDF sheet was converted by X-Ray from a raster image (PNG/JPEG/WebP).
 * Raster screenshots have no reliable paper size, so printed scales ("1:100 @ A3") must be blocked
 * and two-point calibration against a known dimension is required instead.
 */
export function isRasterConvertedDocument(
  doc?: { name?: string | null; note?: string | null } | null,
  binary?: { name?: string | null; bytes?: Uint8Array | null } | null,
): boolean {
  if (doc?.note && /converted raster image/i.test(doc.note)) return true;
  if (doc?.name && isRasterPlanImageName(doc.name)) return true;
  if (binary?.name && isRasterPlanImageName(binary.name)) return true;
  const bytes = binary?.bytes;
  if (bytes && bytes.length > 64) {
    // Check both header and trailer where pdf-lib writes Producer / Subject strings (ASCII or UTF-16BE hex).
    const decoder = new TextDecoder("latin1");
    const head = decoder.decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
    const tail = bytes.length > 4096 ? decoder.decode(bytes.subarray(Math.max(0, bytes.length - 8192))) : "";
    const hasMarker = (chunk: string) =>
      chunk.includes(RASTER_CONVERTED_PDF_MARKER) || chunk.toUpperCase().includes(RASTER_MARKER_UTF16_HEX);
    if (hasMarker(head) || hasMarker(tail)) {
      return true;
    }
  }
  return false;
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
  doc.setProducer("X-Ray Raster Image Converter");
  doc.setSubject(RASTER_CONVERTED_PDF_MARKER);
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

  const pdfBytes = await doc.save({ useObjectStreams: false });
  const baseName = fileName.replace(/\.[^.]+$/, "");
  return {
    pdfName: `${baseName}.pdf`,
    pdfBytes: new Uint8Array(pdfBytes),
    pixelWidth,
    pixelHeight,
  };
}
