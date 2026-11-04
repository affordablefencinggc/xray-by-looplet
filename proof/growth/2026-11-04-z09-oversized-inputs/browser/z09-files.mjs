// Z-09 (2026-11-04): invented files for the XLSX, design-backup and assistant-attachment size limits. Nothing here is a customer file.
//
// XLSX files are real workbooks (one worksheet "Prices", three rows) plus one padding part, so a build WITHOUT the limit under test would accept them
// and show the worksheet picker; the limit is the only thing that stops them.
//   - bombWorkbook(expandedBytes):  honest ZIP directory. The padding part is spaces, so the file is a few KB compressed and expandedBytes expanded.
//   - lyingBomb(expandedBytes):     the same, but the ZIP directory (central directory) claims the padding part is 1000 bytes. Only the bytes actually
//                                   streamed out of the inflater can catch it.
//   - sizedWorkbook(totalBytes):    incompressible padding, exactly totalBytes long (an end-of-archive comment makes up the last few KB).
//   - paddedBackup(json, bytes):    a valid design backup followed by spaces (JSON allows trailing white space) to an exact byte count.
import { randomBytes } from "node:crypto";
import { strToU8, zipSync } from "fflate";

export const MiB = 1024 * 1024;
const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PAD = "docProps/z09-padding.bin";
const cell = (ref, text) => `<c r="${ref}" t="inlineStr"><is><t>${text}</t></is></c>`;
const num = (ref, value) => `<c r="${ref}"><v>${value}</v></c>`;
function baseParts() {
  return {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="bin" ContentType="application/octet-stream"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}" xmlns:r="${R}"><sheets><sheet name="Prices" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}"><sheetData><row r="1">${cell("A1", "description")}${cell("B1", "unit")}${cell("C1", "rate")}</row><row r="2">${cell("A2", "Synthetic post 100x100")}${cell("B2", "ea")}${num("C2", "12.5")}</row><row r="3">${cell("A3", "Synthetic rail 90x45")}${cell("B3", "m")}${num("C3", "4.2")}</row></sheetData></worksheet>`),
  };
}
const partsBytes = (parts) => Object.values(parts).reduce((n, p) => n + p.length, 0);

/** Valid workbook whose parts add up to exactly `expandedBytes` once expanded; the padding is spaces (deflates to almost nothing). */
export function bombWorkbook(expandedBytes) {
  const parts = baseParts(), pad = expandedBytes - partsBytes(parts);
  if (pad < 0) throw Error("expandedBytes too small");
  const zip = zipSync({ ...parts, [PAD]: [new Uint8Array(pad).fill(0x20), { level: 6 }] });
  return { bytes: zip, compressed: zip.length, expanded: expandedBytes };
}

/** The same workbook, but the central directory declares the padding part as `claimed` bytes (the local header and the real data are untouched). */
export function lyingBomb(expandedBytes, claimed = 1000) {
  const { bytes } = bombWorkbook(expandedBytes), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= 0; i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  let at = view.getUint32(end + 16, true), patched = 0;
  for (let i = 0, count = view.getUint16(end + 10, true); i < count; i++) {
    const nameLength = view.getUint16(at + 28, true), extraLength = view.getUint16(at + 30, true), commentLength = view.getUint16(at + 32, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (name === PAD) { view.setUint32(at + 24, claimed, true); patched++; }
    at += 46 + nameLength + extraLength + commentLength;
  }
  if (patched !== 1) throw Error("padding entry not found in the central directory");
  return { bytes, compressed: bytes.length, expanded: expandedBytes, claimed };
}

/** Valid workbook with incompressible padding and EXACTLY `total` bytes. */
export function sizedWorkbook(total) {
  const parts = baseParts(), entropy = randomBytes(total);
  const build = (padLength) => zipSync({ ...parts, [PAD]: [entropy.subarray(0, padLength), { level: 1 }] });
  let padLength = total - 40000, zip = build(padLength);
  padLength += total - 30000 - zip.length; zip = build(padLength);
  const comment = total - zip.length;
  if (comment < 0 || comment > 65535) throw Error("could not reach the exact size with an archive comment: " + comment);
  const out = new Uint8Array(total); out.set(zip);
  new DataView(out.buffer).setUint16(zip.length - 2, comment, true); // end-of-central-directory comment length (the comment bytes are zeros)
  return { bytes: out, compressed: out.length, expanded: partsBytes(parts) + padLength };
}

/** A valid design backup followed by spaces to exactly `total` bytes. */
export function paddedBackup(jsonText, total) {
  const head = Buffer.from(jsonText, "utf8");
  if (head.length > total) throw Error("backup text longer than the target size");
  const out = Buffer.alloc(total, 0x20); head.copy(out);
  return out;
}
