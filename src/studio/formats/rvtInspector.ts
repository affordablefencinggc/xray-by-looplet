/**
 * Native Microsoft OLE2 / CFBF Compound Binary File inspector for Autodesk Revit (.rvt, .rfa, .rte) files.
 * Zero external dependencies — parses FAT, mini-FAT, directory entries, BasicFileInfo (UTF-16LE),
 * TransmissionData XML links, and the embedded RevitPreview4.0 PNG thumbnail straight in browser or Node.
 */

const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_IEND = [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
const END_OF_CHAIN = 0xfffffffe;
const FREE_SECT = 0xffffffff;

export interface RvtStreamSummary {
  name: string;
  sizeBytes: number;
  kind: "stream" | "storage" | "root";
}

export interface RvtInspectionResult {
  fileName: string;
  fileKind: "rvt" | "rfa" | "rte";
  sizeBytes: number;
  sha256: string;
  ole2Version: string;
  revitVersion: string | null;
  revitBuild: string | null;
  worksharing: string | null;
  username: string | null;
  centralModelPath: string | null;
  lastSavedPath: string | null;
  locale: string | null;
  documentGuid: string | null;
  linkedFiles: string[];
  streams: RvtStreamSummary[];
  /** Extracted embedded RevitPreview4.0 PNG data URL if present. */
  previewPngDataUrl: string | null;
  /** Honest disclosure regarding Autodesk's proprietary binary geometry streams. */
  geometryNote: string;
  exportGuide: string[];
}

export function isOle2CompoundFile(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 512) return false;
  return OLE2_MAGIC.every((b, idx) => bytes[idx] === b);
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  }
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function decodeUtf16Le(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i]! | (bytes[i + 1]! << 8);
    if (code === 0) continue;
    out += String.fromCharCode(code);
  }
  return out;
}

function findSequence(haystack: Uint8Array, needle: readonly number[], from = 0): number {
  outer: for (let i = from; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function extractEmbeddedPng(bytes: Uint8Array): Uint8Array | null {
  const start = findSequence(bytes, PNG_SIG, 0);
  if (start < 0) return null;
  const endMarker = findSequence(bytes, PNG_IEND, start + 8);
  if (endMarker < 0) return null;
  const end = endMarker + PNG_IEND.length;
  if (end - start > 16 * 1024 * 1024) return null;
  return bytes.subarray(start, end);
}

function readOle2Streams(bytes: Uint8Array): {
  ole2Version: string;
  entries: Array<{ name: string; kind: "stream" | "storage" | "root"; size: number; data: Uint8Array | null }>;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minor = view.getUint16(24, true);
  const major = view.getUint16(26, true);
  const sectorShift = view.getUint16(30, true);
  const miniSectorShift = view.getUint16(32, true);
  const sectorSize = 1 << sectorShift; // 512 (v3) or 4096 (v4)
  const miniSectorSize = 1 << miniSectorShift; // 64
  const firstDirSector = view.getUint32(48, true);
  const miniStreamCutoff = view.getUint32(56, true);
  const firstMiniFatSector = view.getUint32(60, true);
  const numMiniFatSectors = view.getUint32(64, true);
  const firstDifatSector = view.getUint32(68, true);
  const numDifatSectors = view.getUint32(72, true);

  const sectorOffset = (secId: number) => (secId + 1) * sectorSize;
  const readSector = (secId: number): Uint8Array => {
    const off = sectorOffset(secId);
    if (off < 0 || off >= bytes.byteLength) return new Uint8Array(0);
    return bytes.subarray(off, Math.min(off + sectorSize, bytes.byteLength));
  };

  // Build DIFAT list of FAT sector indices
  const fatSectors: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = view.getUint32(76 + i * 4, true);
    if (s !== FREE_SECT && s < 0xfffffffc) fatSectors.push(s);
  }
  let difatSec = firstDifatSector;
  let difatGuard = Math.min(numDifatSectors, 1024);
  while (difatSec !== END_OF_CHAIN && difatSec !== FREE_SECT && difatGuard-- > 0) {
    const sec = readSector(difatSec);
    if (sec.length < sectorSize) break;
    const sv = new DataView(sec.buffer, sec.byteOffset, sec.byteLength);
    const perSec = sectorSize / 4 - 1;
    for (let i = 0; i < perSec; i++) {
      const s = sv.getUint32(i * 4, true);
      if (s !== FREE_SECT && s < 0xfffffffc) fatSectors.push(s);
    }
    difatSec = sv.getUint32(perSec * 4, true);
  }

  // Build FAT table
  const fat: number[] = [];
  for (const fs of fatSectors) {
    const sec = readSector(fs);
    const sv = new DataView(sec.buffer, sec.byteOffset, sec.byteLength);
    for (let i = 0; i + 4 <= sec.byteLength; i += 4) {
      fat.push(sv.getUint32(i, true));
    }
  }

  const readChain = (startSec: number, maxBytes: number): Uint8Array => {
    const chunks: Uint8Array[] = [];
    let total = 0;
    let cur = startSec;
    const seen = new Set<number>();
    while (cur !== END_OF_CHAIN && cur !== FREE_SECT && cur < fat.length && !seen.has(cur) && total < maxBytes) {
      seen.add(cur);
      const chunk = readSector(cur);
      if (!chunk.length) break;
      chunks.push(chunk);
      total += chunk.length;
      cur = fat[cur] ?? END_OF_CHAIN;
    }
    const out = new Uint8Array(Math.min(total, maxBytes));
    let pos = 0;
    for (const c of chunks) {
      const take = Math.min(c.length, out.length - pos);
      out.set(c.subarray(0, take), pos);
      pos += take;
      if (pos >= out.length) break;
    }
    return out;
  };

  // Directory entries (128 bytes each)
  const dirBytes = readChain(firstDirSector, 4 * 1024 * 1024);
  const dirView = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
  const rawDirs: Array<{ name: string; objType: number; startSec: number; size: number }> = [];
  for (let off = 0; off + 128 <= dirBytes.byteLength; off += 128) {
    const nameLen = dirView.getUint16(off + 64, true);
    const objType = dirView.getUint8(off + 66);
    if (objType === 0 || nameLen < 2 || nameLen > 64) continue;
    const name = decodeUtf16Le(dirBytes.subarray(off, off + nameLen - 2));
    const startSec = dirView.getUint32(off + 116, true);
    const sizeLo = dirView.getUint32(off + 120, true);
    const sizeHi = major >= 4 ? dirView.getUint32(off + 124, true) : 0;
    const size = sizeHi * 0x100000000 + sizeLo;
    rawDirs.push({ name, objType, startSec, size });
  }

  // Mini-stream + mini-FAT for small streams (< 4096 bytes)
  const root = rawDirs.find((d) => d.objType === 5);
  const miniStream = root && root.size > 0 ? readChain(root.startSec, Math.min(root.size, 8 * 1024 * 1024)) : new Uint8Array(0);
  const miniFat: number[] = [];
  if (firstMiniFatSector !== END_OF_CHAIN && firstMiniFatSector !== FREE_SECT && numMiniFatSectors > 0) {
    const mfBytes = readChain(firstMiniFatSector, Math.min(numMiniFatSectors * sectorSize, 1024 * 1024));
    const mfv = new DataView(mfBytes.buffer, mfBytes.byteOffset, mfBytes.byteLength);
    for (let i = 0; i + 4 <= mfBytes.byteLength; i += 4) miniFat.push(mfv.getUint32(i, true));
  }

  const readMiniChain = (startSec: number, maxBytes: number): Uint8Array => {
    const out = new Uint8Array(maxBytes);
    let pos = 0;
    let cur = startSec;
    const seen = new Set<number>();
    while (cur !== END_OF_CHAIN && cur !== FREE_SECT && cur < miniFat.length && !seen.has(cur) && pos < maxBytes) {
      seen.add(cur);
      const off = cur * miniSectorSize;
      if (off >= miniStream.length) break;
      const take = Math.min(miniSectorSize, miniStream.length - off, maxBytes - pos);
      out.set(miniStream.subarray(off, off + take), pos);
      pos += take;
      cur = miniFat[cur] ?? END_OF_CHAIN;
    }
    return out.subarray(0, pos);
  };

  const TARGET_STREAMS = new Set(["basicfileinfo", "revitpreview4.0", "transmissiondata", "projectinformation"]);
  const entries = rawDirs.map((d) => {
    const kind: "stream" | "storage" | "root" = d.objType === 5 ? "root" : d.objType === 1 ? "storage" : "stream";
    let data: Uint8Array | null = null;
    if (kind === "stream" && d.size > 0 && d.size <= 16 * 1024 * 1024 && TARGET_STREAMS.has(d.name.toLowerCase())) {
      data = d.size < miniStreamCutoff ? readMiniChain(d.startSec, d.size) : readChain(d.startSec, d.size);
    }
    return { name: d.name, kind, size: d.size, data };
  });

  return { ole2Version: `${major}.${minor} (${sectorSize}B sectors)`, entries };
}

function parseBasicFileInfoText(raw: Uint8Array): Record<string, string> {
  // BasicFileInfo is typically UTF-16LE with a short binary prefix before "Worksharing:" or "Format:"
  const utf16 = decodeUtf16Le(raw);
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(raw);
  const source = utf16.includes("Format:") || utf16.includes("Build:") || utf16.includes("Worksharing:") ? utf16 : utf8;
  const out: Record<string, string> = {};
  for (const line of source.split(/\r?\n/)) {
    const clean = line.replace(/[\x00-\x1f]/g, "").trim();
    const colon = clean.indexOf(":");
    if (colon <= 0 || colon > 45) continue;
    const key = clean.slice(0, colon).trim().toLowerCase();
    const val = clean.slice(colon + 1).trim();
    if (key && val) out[key] = val;
  }
  return out;
}

function parseTransmissionLinks(raw: Uint8Array): string[] {
  const utf16 = decodeUtf16Le(raw);
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(raw);
  const text = utf16.includes("ExternalFileReference") ? utf16 : utf8;
  const links: string[] = [];
  const matches = text.matchAll(/<LastKnownPath>([^<]+)<\/LastKnownPath>|<Path>([^<]+)<\/Path>/gi);
  for (const m of matches) {
    const val = (m[1] || m[2] || "").trim();
    if (val && !links.includes(val)) links.push(val);
  }
  return links;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function inspectRevitFile(bytes: Uint8Array, fileName: string): Promise<RvtInspectionResult> {
  if (!isOle2CompoundFile(bytes)) {
    throw new Error(`${fileName} does not have a valid Autodesk Revit OLE2 compound file header.`);
  }

  const ext = fileName.toLowerCase().endsWith(".rfa")
    ? "rfa"
    : fileName.toLowerCase().endsWith(".rte")
      ? "rte"
      : "rvt";

  const sha256 = await sha256Hex(bytes);
  const { ole2Version, entries } = readOle2Streams(bytes);

  const basicStream = entries.find((e) => e.name.toLowerCase() === "basicfileinfo")?.data ?? null;
  const previewStream = entries.find((e) => e.name.toLowerCase() === "revitpreview4.0")?.data ?? null;
  const transStream = entries.find((e) => e.name.toLowerCase() === "transmissiondata")?.data ?? null;

  const info = basicStream ? parseBasicFileInfoText(basicStream) : {};
  const linkedFiles = transStream ? parseTransmissionLinks(transStream) : [];

  const pngBytes = previewStream ? extractEmbeddedPng(previewStream) : extractEmbeddedPng(bytes.subarray(0, Math.min(bytes.length, 4 * 1024 * 1024)));
  const previewPngDataUrl = pngBytes ? `data:image/png;base64,${bytesToBase64(pngBytes)}` : null;

  const formatVal = info["format"] ?? info["revit format"] ?? null;
  const buildVal = info["revit build"] ?? info["build"] ?? null;

  return {
    fileName,
    fileKind: ext,
    sizeBytes: bytes.byteLength,
    sha256,
    ole2Version,
    revitVersion: formatVal ? (formatVal.startsWith("Autodesk") ? formatVal : `Autodesk Revit ${formatVal}`) : buildVal,
    revitBuild: buildVal,
    worksharing: info["worksharing"] ?? null,
    username: info["username"] ?? null,
    centralModelPath: info["central model path"] ?? null,
    lastSavedPath: info["last save path"] ?? null,
    locale: info["locale when saved"] ?? null,
    documentGuid: info["unique document guid"] ?? null,
    linkedFiles,
    streams: entries.map((e) => ({ name: e.name, sizeBytes: e.size, kind: e.kind })),
    previewPngDataUrl,
    geometryNote:
      "Autodesk .rvt files store parametric 3D solids inside proprietary closed binary streams (ElemTable/Partitions). X-Ray inspects the OLE2 container, Revit version, linked files, and embedded 3D preview directly in-browser. For full interactive 3D geometry and automated takeoffs, configure Autodesk Platform Services (APS_CLIENT_ID / APS_CLIENT_SECRET) on the server OR export an open .ifc / .fbx / .dwg file from Revit (10 seconds).",
    exportGuide: [
      "Best for full BIM + Takeoff + Architect CAD: In Revit, click File → Export → IFC (.ifc) — X-Ray reads IFC2x3 and IFC4 natively into 3D, storeys, and schedules.",
      "Best for 3D visual mesh: In Revit, click File → Export → FBX (.fbx) or export .glb / .obj — opens immediately in X-Ray 3D Viewer.",
      "Best for 2D drafting & plans: In Revit, click File → Export → CAD Formats → DWG (.dwg) or Print → PDF (.pdf) — X-Ray converts DWG natively via local ACadSharp.",
    ],
  };
}
