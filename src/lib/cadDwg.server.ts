import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const MAX_CAD_BYTES = 12_000_000;
const DWG_SIGNATURES = ["AC1014", "AC1015", "AC1018", "AC1021", "AC1024", "AC1027", "AC1032"] as const;
const UNSUPPORTED_DXF_ENTITIES = [
  "3DSOLID",
  "BODY",
  "REGION",
  "PROXY_ENTITY",
  "ACAD_PROXY_ENTITY",
  "OLE2FRAME",
  "XLINE",
  "RAY",
  "MESH",
  "SURFACE",
  "WIPEOUT",
  "IMAGE",
  "UNDERLAY",
] as const;

export interface CadDwgStatus {
  available: boolean;
  platform: string;
  translator: string;
  executablePath: string | null;
  reason: string | null;
}

export interface CadDwgConversionResult {
  ok: true;
  format: "dwg" | "dxf";
  bytesBase64: string;
  byteLength: number;
  dwgSignature: string | null;
  entityCount: number;
  units: number;
  warnings: string[];
  unsupportedObjects: Array<{ type: string; count: number; disclosure: string }>;
  translator: string;
}

export class CadDwgError extends Error {
  readonly status: number;
  readonly code: string;
  readonly warnings: string[];
  constructor(status: number, code: string, message: string, warnings: string[] = []) {
    super(message);
    this.name = "CadDwgError";
    this.status = status;
    this.code = code;
    this.warnings = warnings;
  }
}

export function resolveXRayCadExecutable(repoRoot = REPO_ROOT, platform: string = process.platform): CadDwgStatus {
  if (platform !== "win32") {
    return {
      available: false,
      platform,
      translator: "ACadSharp 3.7.1",
      executablePath: null,
      reason: "Native DWG conversion is available on Windows hosts only.",
    };
  }
  // Search both repoRoot and process.cwd() (walking up from bundled .vercel/output/_ssr paths) so built servers always locate XRayCad.exe (#185).
  const searchRoots = new Set<string>();
  for (const seed of [repoRoot, process.cwd()]) {
    if (!seed) continue;
    let cur = path.resolve(seed);
    for (let depth = 0; depth < 7; depth++) {
      searchRoots.add(cur);
      const parent = path.dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }
  }
  for (const root of searchRoots) {
    const candidate = path.join(root, "engine", "cad", "bin", "XRayCad.exe");
    if (existsSync(candidate)) {
      return {
        available: true,
        platform,
        translator: "ACadSharp 3.7.1",
        executablePath: candidate,
        reason: null,
      };
    }
  }
  return {
    available: false,
    platform,
    translator: "ACadSharp 3.7.1",
    executablePath: null,
    reason: "Native DWG translation is not available on this host. Export your drawing as DXF or PDF to import directly.",
  };
}

export function detectUnsupportedDxfObjects(dxfText: string): Array<{ type: string; count: number; disclosure: string }> {
  const counts = new Map<string, number>();
  const lines = dxfText.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (lines[i].trim() === "0") {
      const entity = lines[i + 1].trim().toUpperCase();
      if ((UNSUPPORTED_DXF_ENTITIES as readonly string[]).includes(entity)) {
        counts.set(entity, (counts.get(entity) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()].map(([type, count]) => ({
    type,
    count,
    disclosure: `${count} unsupported ${type} object(s) disclosed and omitted from planar architectural geometry.`,
  }));
}

export function validateCadDwgBytes(action: "to-dwg" | "to-dxf", bytes: Buffer): { dwgSignature: string | null } {
  if (bytes.length < 6 || bytes.length > MAX_CAD_BYTES) {
    throw new CadDwgError(400, "invalid_size", "CAD file is empty, incomplete, or exceeds the 12 MB limit.");
  }
  if (action === "to-dxf") {
    const header = bytes.subarray(0, 6).toString("ascii");
    if (!(DWG_SIGNATURES as readonly string[]).includes(header)) {
      throw new CadDwgError(
        400,
        "unsupported_signature",
        `DWG import supports AutoCAD R14 through 2018 (${DWG_SIGNATURES.join(", ")}). Received unsupported signature '${header}'.`,
      );
    }
    return { dwgSignature: header };
  }
  const asUtf8 = bytes.toString("utf8");
  if (!asUtf8.includes("SECTION")) {
    throw new CadDwgError(400, "invalid_dxf", "DWG export requires an ASCII DXF drawing containing SECTION blocks.");
  }
  return { dwgSignature: null };
}

export async function runNativeDwgConversion(input: {
  action: "to-dwg" | "to-dxf";
  bytesBase64: string;
  repoRoot?: string;
  platform?: string;
  timeoutMs?: number;
}): Promise<CadDwgConversionResult> {
  const status = resolveXRayCadExecutable(input.repoRoot, input.platform);
  if (!status.available || !status.executablePath) {
    throw new CadDwgError(503, "dwg_unavailable", status.reason ?? "Native Windows DWG translator unavailable.");
  }
  if (input.action !== "to-dwg" && input.action !== "to-dxf") {
    throw new CadDwgError(400, "invalid_action", "Choose DWG import (to-dxf) or export (to-dwg).");
  }
  const bytes = Buffer.from(String(input.bytesBase64 ?? ""), "base64");
  const { dwgSignature: inputSig } = validateCadDwgBytes(input.action, bytes);
  const inputUnsupported = input.action === "to-dwg" ? detectUnsupportedDxfObjects(bytes.toString("utf8")) : [];

  const timeoutMs = input.timeoutMs ?? 20_000;
  const rawOutput = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(status.executablePath!, [input.action], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const outChunks: Buffer[] = [];
    const errChunks: Buffer[] = [];
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        reject(new CadDwgError(504, "dwg_timeout", "Local DWG translator timed out."));
      }
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => outChunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => errChunks.push(chunk));
    child.on("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new CadDwgError(503, "dwg_spawn_failed", `Failed to start XRayCad.exe: ${err.message}`));
      }
    });
    child.on("close", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({
          code,
          stdout: Buffer.concat(outChunks).toString("utf8").trim(),
          stderr: Buffer.concat(errChunks).toString("utf8").trim(),
        });
      }
    });
    child.stdin.write(bytes);
    child.stdin.end();
  });

  let parsed: {
    ok?: boolean;
    format?: "dwg" | "dxf";
    bytesBase64?: string;
    entityCount?: number;
    units?: number;
    warnings?: string[];
    translator?: string;
    error?: string;
  };
  try {
    parsed = JSON.parse(rawOutput.stdout);
  } catch {
    throw new CadDwgError(502, "dwg_invalid_output", rawOutput.stderr || "XRayCad.exe returned unreadable output.");
  }

  if (!parsed.ok || !parsed.bytesBase64) {
    throw new CadDwgError(422, "dwg_conversion_failed", parsed.error ?? "CAD conversion failed.", parsed.warnings ?? []);
  }

  const outBytes = Buffer.from(parsed.bytesBase64, "base64");
  const outSig = parsed.format === "dwg" ? outBytes.subarray(0, 6).toString("ascii") : inputSig;
  const outUnsupported =
    parsed.format === "dxf" ? detectUnsupportedDxfObjects(outBytes.toString("utf8")) : inputUnsupported;

  const warnings = [...(parsed.warnings ?? [])];
  for (const item of outUnsupported) {
    if (!warnings.includes(item.disclosure)) warnings.push(item.disclosure);
  }

  return {
    ok: true,
    format: parsed.format ?? (input.action === "to-dwg" ? "dwg" : "dxf"),
    bytesBase64: parsed.bytesBase64,
    byteLength: outBytes.length,
    dwgSignature: outSig,
    entityCount: parsed.entityCount ?? 0,
    units: parsed.units ?? 4,
    warnings,
    unsupportedObjects: outUnsupported,
    translator: parsed.translator ?? "ACadSharp 3.7.1",
  };
}
