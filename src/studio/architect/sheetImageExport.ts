export const SHEET_IMAGE_DPI = 144;
export const SHEET_IMAGE_MAX_PIXELS = 16_000_000;
const SVG_NS = "http://www.w3.org/2000/svg";
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export type SheetImagePixelSize = {
  width: number;
  height: number;
  /** The actual density after integer rounding or the browser pixel cap. */
  dpi: number;
  capped: boolean;
};

function positiveFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be a positive finite number.`);
}

/** A sheet-sized raster at up to 144 dpi, capped before a large canvas can exhaust browser memory. */
export function sheetImagePixelSize(widthMm: number, heightMm: number): SheetImagePixelSize {
  positiveFinite(widthMm, "Sheet width");
  positiveFinite(heightMm, "Sheet height");
  const pixelsPerMm = SHEET_IMAGE_DPI / 25.4;
  let width = Math.max(1, Math.round(widthMm * pixelsPerMm));
  let height = Math.max(1, Math.round(heightMm * pixelsPerMm));
  const capped = width * height > SHEET_IMAGE_MAX_PIXELS;
  if (capped) {
    const reduction = Math.sqrt(SHEET_IMAGE_MAX_PIXELS / (width * height));
    width = Math.max(1, Math.floor(width * reduction));
    height = Math.max(1, Math.floor(height * reduction));
    while (width * height > SHEET_IMAGE_MAX_PIXELS) {
      if (width / widthMm >= height / heightMm) width -= 1;
      else height -= 1;
    }
  }
  return { width, height, dpi: Math.min(width / widthMm, height / heightMm) * 25.4, capped };
}

function numberText(value: number): string {
  return String(Number(value.toFixed(4)));
}

/** Make an inline sheet SVG self-contained and give it physical or raster output dimensions. */
export function sheetSvgDocument(
  sourceMarkup: string,
  width: number,
  height: number,
  unit: "mm" | "px" = "mm",
): string {
  positiveFinite(width, "Sheet width");
  positiveFinite(height, "Sheet height");
  const match = /<svg\b[^>]*>/i.exec(sourceMarkup);
  if (!match || match.index === undefined) throw new Error("The sheet export needs a root SVG element.");
  const original = match[0];
  const cleaned = original.replace(/\s+(?:xmlns|width|height|font-family)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  const selfClosing = /\/>$/.test(cleaned);
  const opening = cleaned.slice(0, selfClosing ? -2 : -1);
  const dimensions = ` xmlns="${SVG_NS}" width="${numberText(width)}${unit}" height="${numberText(height)}${unit}" font-family="Arial, sans-serif"`;
  const replacement = `${opening}${dimensions}${selfClosing ? "/>" : ">"}`;
  return sourceMarkup.slice(0, match.index) + replacement + sourceMarkup.slice(match.index + original.length);
}

/** Serialize the visible paper, not a page-sized browser screenshot. */
export function serializeSheetSvg(source: SVGSVGElement, widthMm: number, heightMm: number): string {
  return sheetSvgDocument(source.outerHTML, widthMm, heightMm, "mm");
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(data.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i += 1) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  view.setUint32(data.length + 8, crc32(chunk.subarray(4, data.length + 8)), false);
  return chunk;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Add or replace PNG pHYs so a printed sheet's scale matches its millimetre page size. */
export function pngWithPhysicalResolution(png: Uint8Array, dpi: number): Uint8Array {
  positiveFinite(dpi, "PNG resolution");
  if (png.length < 20 || PNG_SIGNATURE.some((byte, index) => png[index] !== byte)) throw new Error("The sheet renderer did not produce a PNG file.");
  const pixelsPerMetre = Math.round(dpi / 0.0254);
  const physical = new Uint8Array(9);
  const density = new DataView(physical.buffer);
  density.setUint32(0, pixelsPerMetre, false);
  density.setUint32(4, pixelsPerMetre, false);
  density.setUint8(8, 1);
  const chunks: Uint8Array[] = [];
  let offset = PNG_SIGNATURE.length;
  let sawHeader = false;
  let sawEnd = false;
  while (offset + 12 <= png.length) {
    const view = new DataView(png.buffer, png.byteOffset + offset, png.length - offset);
    const length = view.getUint32(0, false);
    const end = offset + length + 12;
    if (end > png.length) throw new Error("The sheet PNG contains a truncated chunk.");
    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8));
    if (type !== "pHYs") chunks.push(png.slice(offset, end));
    if (type === "IHDR") {
      if (sawHeader) throw new Error("The sheet PNG contains more than one header.");
      sawHeader = true;
      chunks.push(pngChunk("pHYs", physical));
    }
    offset = end;
    if (type === "IEND") {
      sawEnd = true;
      break;
    }
  }
  if (!sawHeader || !sawEnd || offset !== png.length) throw new Error("The sheet PNG is incomplete.");
  const total = PNG_SIGNATURE.length + chunks.reduce((size, chunk) => size + chunk.length, 0);
  const output = new Uint8Array(total);
  output.set(PNG_SIGNATURE);
  let cursor = PNG_SIGNATURE.length;
  for (const chunk of chunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  return output;
}

/** Rasterize the vector sheet at the capped paper resolution with a real PNG density tag. */
export async function renderSheetPng(sourceMarkup: string, widthMm: number, heightMm: number): Promise<Uint8Array> {
  const size = sheetImagePixelSize(widthMm, heightMm);
  const svg = sheetSvgDocument(sourceMarkup, size.width, size.height, "px");
  const objectUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  const image = new Image();
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  try {
    image.src = objectUrl;
    await image.decode();
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser could not create the sheet image canvas.");
    context.drawImage(image, 0, 0, size.width, size.height);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(result => result ? resolve(result) : reject(new Error("The browser could not encode the sheet as PNG.")), "image/png");
  });
  return pngWithPhysicalResolution(new Uint8Array(await blob.arrayBuffer()), size.dpi);
}
