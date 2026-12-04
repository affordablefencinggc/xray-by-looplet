// Independent PNG reader and writer for the R-14 export proof. It shares no code with the app or with the browser's image decoder:
// the signature, every chunk CRC, the IHDR, the zlib stream and the five scanline filters are read here with node:zlib only.
// readPng(bytes) returns { width, height, bitDepth, colorType, interlace, chunks, rgba } or throws with the reason the file is not a valid PNG.
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { createHash } from "node:crypto";

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function readPng(input) {
  const bytes = Buffer.from(input);
  if (bytes.length < 8 + 25 || !bytes.subarray(0, 8).equals(SIGNATURE)) throw Error("not a PNG: the 8 byte signature is wrong");
  const chunks = [];
  let offset = 8, header = null, ended = false;
  const idat = [];
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) throw Error("truncated chunk header at byte " + offset);
    const length = bytes.readUInt32BE(offset), type = bytes.toString("latin1", offset + 4, offset + 8);
    if (offset + 12 + length > bytes.length) throw Error("chunk " + type + " runs past the end of the file");
    const data = bytes.subarray(offset + 8, offset + 8 + length), stored = bytes.readUInt32BE(offset + 8 + length);
    const actual = crc32(bytes.subarray(offset + 4, offset + 8 + length)) >>> 0;
    if (stored !== actual) throw Error("bad CRC in chunk " + type + " at byte " + offset);
    chunks.push({ type, length });
    if (type === "IHDR") header = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), bitDepth: data[8], colorType: data[9], interlace: data[12] };
    if (type === "IDAT") idat.push(data);
    offset += 12 + length;
    if (type === "IEND") { ended = true; break; }
  }
  if (!header) throw Error("no IHDR");
  if (!ended) throw Error("no IEND");
  if (offset !== bytes.length) throw Error((bytes.length - offset) + " bytes after IEND");
  if (header.interlace !== 0) throw Error("interlaced PNG not supported by this reader");
  if (header.bitDepth !== 8 || ![2, 6].includes(header.colorType)) throw Error("this reader handles 8 bit RGB and RGBA only (got depth " + header.bitDepth + " colour type " + header.colorType + ")");
  const channels = header.colorType === 6 ? 4 : 3, stride = header.width * channels;
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.length !== (stride + 1) * header.height) throw Error("pixel data is " + raw.length + " bytes, expected " + (stride + 1) * header.height);
  const out = Buffer.alloc(stride * header.height), bpp = channels;
  for (let y = 0; y < header.height; y++) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[row + x - bpp] : 0, b = y > 0 ? out[row - stride + x] : 0, c = x >= bpp && y > 0 ? out[row - stride + x - bpp] : 0;
      let add = 0;
      if (filter === 0) add = 0; else if (filter === 1) add = a; else if (filter === 2) add = b; else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      else throw Error("unknown scanline filter " + filter + " on row " + y);
      out[row + x] = (line[x] + add) & 255;
    }
  }
  const rgba = Buffer.alloc(header.width * header.height * 4);
  for (let i = 0, p = 0; i < header.width * header.height; i++) {
    rgba[p++] = out[i * channels]; rgba[p++] = out[i * channels + 1]; rgba[p++] = out[i * channels + 2]; rgba[p++] = channels === 4 ? out[i * channels + 3] : 255;
  }
  return { ...header, chunks, rgba };
}

/** What a legible export looks like in pixels: the box around everything unlike the background (the four corners of `rows`), counted over rows [0, rows). */
export function pixelSummary(png, { rows = png.height, tolerance = 120 } = {}) {
  const { width: w, rgba: d } = png, px = (i, j) => { const k = (j * w + i) * 4; return [d[k], d[k + 1], d[k + 2]]; };
  const corners = [px(2, 2), px(w - 3, 2), px(2, rows - 3), px(w - 3, rows - 3)], bg = [0, 1, 2].map((ch) => Math.round(corners.reduce((a, p) => a + p[ch], 0) / 4));
  let x0 = w, y0 = rows, x1 = -1, y1 = -1, count = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4, diff = Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]);
    if (diff > tolerance) { count++; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  }
  return { bg, count, fraction: count / (w * rows), box: count ? { x0, y0, x1, y1, bw: x1 - x0 + 1, bh: y1 - y0 + 1 } : null };
}

/** Pixels in rows [from, height) that differ from that band's own background (its top-left colour) by more than the tolerance: text pixels of a footer. */
export function bandInk(png, from, { tolerance = 120 } = {}) {
  const { width: w, height: h, rgba: d } = png, k0 = ((from + 3) * w + 2) * 4, bg = [d[k0], d[k0 + 1], d[k0 + 2]];
  let ink = 0;
  for (let j = from; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; if (Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]) > tolerance) ink++; }
  return { bg, ink, rows: h - from };
}

const chunk = (type, data) => {
  const out = Buffer.alloc(data.length + 12), body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body) >>> 0, 8 + data.length);
  return out;
};
/** A valid 8 bit RGB PNG (filter 0 per row) from a function (x, y) => [r, g, b]. */
export function encodePng(width, height, pixel) {
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const [r, g, b] = pixel(x, y), k = y * (width * 3 + 1) + 1 + x * 3; raw[k] = r; raw[k + 1] = g; raw[k + 2] = b; }
  return Buffer.concat([SIGNATURE, chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 1 })), chunk("IEND", Buffer.alloc(0))]);
}
