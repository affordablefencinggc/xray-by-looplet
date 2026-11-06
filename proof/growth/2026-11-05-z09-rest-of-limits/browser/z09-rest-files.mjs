// Z-09 (2026-11-05): invented files for the limits the earlier Z-09 runs did not reach. Nothing here is a customer file.
//
//   streamed files (never held in memory whole, so a 100 MiB file is written in 1 MiB steps and its SHA-256 is taken as it is written):
//     paddedFile(path, head, total, tail, padByte)  head + padding + tail, EXACTLY `total` bytes
//     dxfFile(path, total)                           a real DXF (a few LINE entities, a 999 comment pad) of EXACTLY `total` bytes
//     svgFile(path, total)                           a real SVG (one rect, an XML comment pad) of EXACTLY `total` bytes
//     pngFile(path, total)                           a real, decodable 1x1 PNG with a private ancillary chunk that makes it EXACTLY `total` bytes
//   small files:
//     pixelPng(w, h)    a real PNG of w x h pixels (1-bit, all black) that deflates to a few KB: many pixels, few bytes
//     smallPng()        a 64x64 PNG; smallSvg(): a valid drawing
//   XLSX (fflate zip, real workbook parts; inline strings; every sheet "Prices" has the header description, unit, rate):
//     workbook({ sheets:[{ name, rows, cols, dimension, cellLength, bareRows }] })
import { createHash } from "node:crypto";
import { closeSync, openSync, writeSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { strToU8, zipSync } from "fflate";

export const MiB = 1024 * 1024;

// ------------------------------------------------------------------------------------------------ streamed files
export function paddedFile(path, head, total, tail = "", padByte = 0x20) {
  const hash = createHash("sha256"), fd = openSync(path, "w");
  const put = (buffer) => { writeSync(fd, buffer); hash.update(buffer); };
  const headBytes = Buffer.from(head, "utf8"), tailBytes = Buffer.from(tail, "utf8");
  let left = total - headBytes.length - tailBytes.length;
  if (left < 0) throw Error("total too small for head and tail");
  put(headBytes);
  const chunk = Buffer.alloc(MiB, padByte);
  while (left > 0) { const n = Math.min(left, chunk.length); put(n === chunk.length ? chunk : chunk.subarray(0, n)); left -= n; }
  put(tailBytes); closeSync(fd);
  return { path, bytes: total, sha256: hash.digest("hex") };
}

/** A DXF: header, four LINE entities forming a 4 m x 3 m rectangle in millimetres, then one 999 comment of padding to the exact length. */
export function dxfFile(path, total) {
  const line = (x1, y1, x2, y2) => `0\nLINE\n8\n0\n10\n${x1}\n20\n${y1}\n30\n0\n11\n${x2}\n21\n${y2}\n31\n0\n`;
  const head = `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${line(0, 0, 4000, 0)}${line(4000, 0, 4000, 3000)}${line(4000, 3000, 0, 3000)}${line(0, 3000, 0, 0)}999\n`;
  const tail = "\n0\nENDSEC\n0\nEOF\n";
  return paddedFile(path, head, total, tail, 0x78);
}

/** An SVG: one rectangle, then an XML comment padded to the exact length. */
export function svgFile(path, total) {
  const head = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect x="10" y="10" width="380" height="280" fill="none" stroke="#173b38"/><!--';
  return paddedFile(path, head, total, "--></svg>", 0x20);
}

// ------------------------------------------------------------------------------------------------ PNG
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buffer) => { let c = 0xffffffff; for (let i = 0; i < buffer.length; i++) c = crcTable[(c ^ buffer[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0); out.write(type, 4, "ascii"); data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
const ihdr = (w, h, depth, colour) => { const b = Buffer.alloc(13); b.writeUInt32BE(w, 0); b.writeUInt32BE(h, 4); b[8] = depth; b[9] = colour; return b; };

/** A real PNG of exactly `total` bytes: a 1x1 pixel plus one private ancillary chunk ("zzZz", ignored by every decoder) of padding. */
export function pngFile(path, total) {
  const idat = deflateSync(Buffer.from([0, 0x2f]));      // one filter byte and one 1-bit pixel
  const parts = [SIGNATURE, chunk("IHDR", ihdr(1, 1, 1, 0)), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))];
  const fixed = parts.reduce((n, p) => n + p.length, 0), pad = total - fixed - 12;
  if (pad < 0) throw Error("total too small for a PNG");
  const padding = chunk("zzZz", Buffer.alloc(pad, 0x41));
  const png = Buffer.concat([parts[0], parts[1], padding, parts[2], parts[3]]);
  if (png.length !== total) throw Error("PNG length " + png.length + " is not " + total);
  const hash = createHash("sha256"), fd = openSync(path, "w");
  for (let at = 0; at < png.length; at += MiB) { const part = png.subarray(at, Math.min(png.length, at + MiB)); writeSync(fd, part); hash.update(part); }
  closeSync(fd);
  return { path, bytes: total, sha256: hash.digest("hex") };
}

/** A real w x h PNG (1-bit grayscale, all black): the raw pixels are about w*h/8 bytes and deflate to a few KB. */
export function pixelPng(w, h) {
  const raw = Buffer.alloc((Math.ceil(w / 8) + 1) * h);
  const png = Buffer.concat([SIGNATURE, chunk("IHDR", ihdr(w, h, 1, 0)), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
  return { bytes: png, rawPixels: w * h, sha256: createHash("sha256").update(png).digest("hex") };
}

/** A 64x64 8-bit grayscale PNG with a gradient: the photo that is already stored before a case begins. */
export function smallPng() {
  const rows = []; for (let y = 0; y < 64; y++) { const row = Buffer.alloc(65); for (let x = 0; x < 64; x++) row[1 + x] = (x * 4 + y * 3) & 255; rows.push(row); }
  const png = Buffer.concat([SIGNATURE, chunk("IHDR", ihdr(64, 64, 8, 0)), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
  return { bytes: png, sha256: createHash("sha256").update(png).digest("hex") };
}

export const smallSvg = (label = "Z09 stored drawing") => `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>${label}</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>`;

// ------------------------------------------------------------------------------------------------ XLSX
const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
/** Excel column letters for a zero-based index: 0 -> A, 25 -> Z, 26 -> AA. */
export function columnName(index) { let n = index + 1, s = ""; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; }
const text = (ref, value) => `<c r="${ref}" t="inlineStr"><is><t>${value}</t></is></c>`;
const number = (ref, value) => `<c r="${ref}"><v>${value}</v></c>`;

/**
 * One worksheet's XML. `rows` counts every row including the header (row 1); `cols` is the number of columns of every row (at least 3: description, unit, rate;
 * further columns are named extra4, extra5 ...). `dimension` is the range written in the sheet's <dimension> element: by default the true range, and a LIE when
 * the case says so. `cellLength` makes the description of row 2 that many characters long. `bareRows` writes one cell per row, A only (a row bomb).
 */
export function sheetXml({ rows, cols = 3, dimension, cellLength = 0, bareRows = false }) {
  const last = `${columnName(Math.max(cols, 1) - 1)}${rows}`;
  const parts = [`${XML}<worksheet xmlns="${NS}"><dimension ref="${dimension ?? (bareRows ? `A1:A${rows}` : `A1:${last}`)}"/><sheetData>`];
  for (let r = 1; r <= rows; r++) {
    if (bareRows) { parts.push(`<row r="${r}">${r === 1 ? text("A1", "description") : number(`A${r}`, 1)}</row>`); continue; }
    const cells = [];
    for (let c = 0; c < cols; c++) {
      const ref = `${columnName(c)}${r}`;
      if (r === 1) cells.push(text(ref, c === 0 ? "description" : c === 1 ? "unit" : c === 2 ? "rate" : `extra${c + 1}`));
      else if (c === 0) cells.push(text(ref, r === 2 && cellLength ? "d".repeat(cellLength) : `Synthetic item ${r}`));
      else if (c === 1) cells.push(text(ref, "ea"));
      else if (c === 2) cells.push(number(ref, (r % 97) + 0.5));
      else cells.push(text(ref, "x"));
    }
    parts.push(`<row r="${r}">${cells.join("")}</row>`);
  }
  parts.push("</sheetData></worksheet>");
  return parts.join("");
}

/** A real .xlsx: every sheet is built by sheetXml. `sheets` is [{ name, ...sheetXml options }]. */
export function workbook({ sheets }) {
  const files = {};
  const overrides = sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("");
  files["[Content_Types].xml"] = strToU8(`${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${overrides}</Types>`);
  files["_rels/.rels"] = strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  files["xl/workbook.xml"] = strToU8(`${XML}<workbook xmlns="${NS}" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  files["xl/_rels/workbook.xml.rels"] = strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`);
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(s)); });
  const bytes = zipSync(files, { level: 6 });
  const expanded = Object.values(files).reduce((n, f) => n + f.length, 0);
  return { bytes, compressed: bytes.length, expanded, sha256: createHash("sha256").update(bytes).digest("hex") };
}
