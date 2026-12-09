/**
 * Native SketchUp (.skp) binary header, version, and embedded thumbnail inspector.
 * Zero external SDK or Trimble cloud dependency: reads the UTF-16LE "SketchUp Model"
 * binary header, extracts the SketchUp version, computes SHA-256, extracts any embedded
 * PNG/JPEG preview image, and gives honest 30-second export steps to open formats (.dae/.ifc/.obj).
 */

const SKP_UTF16_MAGIC = [
  0xff, 0xfe, 0xff, 0x0e,
  0x53, 0x00, 0x6b, 0x00, 0x65, 0x00, 0x74, 0x00, 0x63, 0x00, 0x68, 0x00, 0x55, 0x00, 0x70, 0x00,
  0x20, 0x00, 0x4d, 0x00, 0x6f, 0x00, 0x64, 0x00, 0x65, 0x00, 0x6c, 0x00,
];
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_IEND = [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
const JPEG_SOI = [0xff, 0xd8, 0xff];
const JPEG_EOI = [0xff, 0xd9];

export interface SkpInspectionResult {
  fileName: string;
  sizeBytes: number;
  sha256: string;
  validSignature: boolean;
  sketchUpVersion: string | null;
  sketchUpYear: string | null;
  previewImageDataUrl: string | null;
  previewMimeType: "image/png" | "image/jpeg" | null;
  geometryNote: string;
  exportGuide: string[];
}

export const SKP_MIGRATION_NOTE =
  "SketchUp .skp uses Trimble's proprietary binary geometry format. In SketchUp, go to File → Export → 3D Model and export COLLADA (.dae), IFC (.ifc), or OBJ (.obj) — then drop that file into X-Ray for full 3D navigation and surface/volume takeoff.";

export function isSketchUpFileName(name: string): boolean {
  return /\.skp$/i.test(name.trim());
}

export function isSketchUpBinary(bytes: Uint8Array): boolean {
  if (bytes.byteLength < SKP_UTF16_MAGIC.length) return false;
  for (let i = 0; i < SKP_UTF16_MAGIC.length; i++) {
    if (bytes[i] !== SKP_UTF16_MAGIC[i]) return false;
  }
  return true;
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

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function decodeUtf16LeWindow(bytes: Uint8Array, start: number, maxBytes: number): string {
  const end = Math.min(bytes.byteLength, start + maxBytes);
  let out = "";
  for (let i = start; i + 1 < end; i += 2) {
    const code = bytes[i]! | (bytes[i + 1]! << 8);
    if (code >= 32 && code < 127) out += String.fromCharCode(code);
    else out += " ";
  }
  return out;
}

function sketchUpYearFromVersion(ver: string): string | null {
  const major = Number(ver.split(".")[0]);
  if (!Number.isFinite(major)) return null;
  if (major >= 13 && major <= 29) return `SketchUp ${2000 + major}`;
  if (major >= 3 && major <= 8) return `SketchUp ${major}`;
  return null;
}

export async function inspectSketchUpFile(bytes: Uint8Array, fileName: string): Promise<SkpInspectionResult> {
  const validSignature = isSketchUpBinary(bytes);
  const sha256 = await sha256Hex(bytes);

  const headerText = decodeUtf16LeWindow(bytes, 0, 512);
  const verMatch = headerText.match(/\{(\d+\.\d+(?:\.\d+)?)\}/);
  const sketchUpVersion = verMatch ? verMatch[1]! : null;
  const sketchUpYear = sketchUpVersion ? sketchUpYearFromVersion(sketchUpVersion) : null;

  let previewImageDataUrl: string | null = null;
  let previewMimeType: "image/png" | "image/jpeg" | null = null;

  const pngStart = findSequence(bytes, PNG_SIG, 32);
  if (pngStart >= 0) {
    const pngEnd = findSequence(bytes, PNG_IEND, pngStart + 8);
    if (pngEnd > pngStart && pngEnd + PNG_IEND.length - pngStart <= 8 * 1024 * 1024) {
      const pngBytes = bytes.subarray(pngStart, pngEnd + PNG_IEND.length);
      previewImageDataUrl = `data:image/png;base64,${bytesToBase64(pngBytes)}`;
      previewMimeType = "image/png";
    }
  }
  if (!previewImageDataUrl) {
    const jpgStart = findSequence(bytes, JPEG_SOI, 32);
    if (jpgStart >= 0) {
      const jpgEnd = findSequence(bytes, JPEG_EOI, jpgStart + 3);
      if (jpgEnd > jpgStart && jpgEnd + 2 - jpgStart <= 8 * 1024 * 1024) {
        const jpgBytes = bytes.subarray(jpgStart, jpgEnd + 2);
        previewImageDataUrl = `data:image/jpeg;base64,${bytesToBase64(jpgBytes)}`;
        previewMimeType = "image/jpeg";
      }
    }
  }

  return {
    fileName,
    sizeBytes: bytes.byteLength,
    sha256,
    validSignature,
    sketchUpVersion,
    sketchUpYear,
    previewImageDataUrl,
    previewMimeType,
    geometryNote: SKP_MIGRATION_NOTE,
    exportGuide: [
      "Open the model in SketchUp (Desktop or Web).",
      "Choose File → Export → 3D Model and select COLLADA (.dae), IFC (.ifc), or Wavefront OBJ (.obj).",
      "Drop the exported .dae, .ifc, or .obj file into X-Ray for instant 3D navigation and surface/volume takeoff.",
    ],
  };
}
