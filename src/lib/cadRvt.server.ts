import { existsSync } from "node:fs";
import { inspectRevitFile, isOle2CompoundFile, type RvtInspectionResult } from "../studio/formats/rvtInspector.ts";

export interface CadRvtStatus {
  ole2InspectorAvailable: boolean;
  apsConfigured: boolean;
  localRevitAvailable: boolean;
  localRevitPath: string | null;
  reason: string | null;
}

const MAX_RVT_BYTES = 80 * 1024 * 1024;

function findLocalRevitExecutable(): string | null {
  if (process.platform !== "win32") return null;
  const years = ["2026", "2025", "2024", "2023", "2022"];
  for (const year of years) {
    const candidate = `C:\\Program Files\\Autodesk\\Revit ${year}\\Revit.exe`;
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function getCadRvtStatus(_env: Record<string, string | undefined> = process.env): CadRvtStatus {
  const localRevitPath = findLocalRevitExecutable();
  const localRevitAvailable = Boolean(localRevitPath);

  let reason: string | null = null;
  if (!localRevitAvailable) {
    reason =
      "OLE2 Revit metadata inspection (version, central path, links, embedded 3D thumbnail) is active locally with zero external APIs. Revit .rvt is a closed proprietary format. In Revit, export as open IFC4 (.ifc) (File → Export → IFC), DXF/DWG, or vector PDF, then drop that file here to import your full model into X-Ray.";
  }

  return {
    ole2InspectorAvailable: true,
    apsConfigured: false,
    localRevitAvailable,
    localRevitPath,
    reason,
  };
}

export async function inspectCadRvtServer(bytes: Uint8Array, fileName: string): Promise<{
  ok: true;
  inspection: RvtInspectionResult;
  status: CadRvtStatus;
}> {
  if (bytes.byteLength < 512 || bytes.byteLength > MAX_RVT_BYTES) {
    throw new Error("Revit file is empty, truncated, or exceeds the 80 MB inspection limit.");
  }
  if (!isOle2CompoundFile(bytes)) {
    throw new Error("Invalid Revit file signature (expected OLE2 compound binary header D0 CF 11 E0).");
  }
  const inspection = await inspectRevitFile(bytes, fileName);
  return {
    ok: true,
    inspection,
    status: getCadRvtStatus(),
  };
}
