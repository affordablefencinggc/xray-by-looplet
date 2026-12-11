import {
  MAX_PLAN_BATCH_BYTES,
  MAX_PLAN_BATCH_FILES,
  MAX_PLAN_BYTES,
  type DesktopPlanPayload,
  type ImportedPlan,
} from "./documentContract.ts";
import { inspectPlanBytes, isIfcFileName, isRevitFileName, PlanInspectionError, RVT_MIGRATION_NOTE } from "./documents.ts";
import { requestCadView, type CadView } from "./cadView.ts";

const RASTER_IMAGE_EXT_RE = /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i;
function isRasterPlanImageName(name: string): boolean {
  return RASTER_IMAGE_EXT_RE.test(name.trim());
}

export type XRayHost = "tauri" | "web";

export class PlanImportCancelledError extends Error {
  constructor() {
    super("Plan import cancelled.");
    this.name = "PlanImportCancelledError";
  }
}

export type PlanImportBatchIssue = {
  fileName: string;
  message: string;
};

/** Validation errors for a selected batch are reported together before any project mutation. */
export class PlanImportBatchError extends Error {
  readonly issues: readonly PlanImportBatchIssue[];

  constructor(issues: readonly PlanImportBatchIssue[]) {
    super(
      `No plans were imported. ${issues.length} selected ${issues.length === 1 ? "file needs" : "files need"} attention:\n` +
        issues.map(({ fileName, message }) => `• ${fileName}: ${message}`).join("\n"),
    );
    this.name = "PlanImportBatchError";
    this.issues = issues;
  }
}

export function detectHost(hostWindow: unknown = typeof window === "undefined" ? undefined : window): XRayHost {
  if (hostWindow && typeof hostWindow === "object") {
    try {
      const internals = (hostWindow as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
      if (internals && typeof internals === "object" && typeof (internals as { invoke?: unknown }).invoke === "function") return "tauri";
    } catch {
      // A hostile or partially initialised host object is not an active bridge.
    }
  }
  return "web";
}

/**
 * Pick, read and inspect a plan using one contract in every host.
 *
 * Cancellation rejects with `PlanImportCancelledError` so callers can leave
 * their current document untouched without manufacturing an invalid plan.
 */
export async function pickAndImportPlan(): Promise<ImportedPlan> {
  if (detectHost() === "tauri") return importDesktopPlan();
  return importWebPlan();
}

/**
 * Pick and fully inspect every selected source before returning any candidate
 * to the project store. The browser picker preserves file selection order.
 */
export class IfcPlanSelectionError extends PlanInspectionError {
  readonly ifcFiles: readonly File[];
  readonly planFiles: readonly File[];

  constructor(ifcFiles: readonly File[], planFiles: readonly File[]) {
    super(
      "unsupported",
      "IFC models are imported directly into the 3D Architectural workspace & Model viewer via importIfcModelFile.",
    );
    this.name = "IfcPlanSelectionError";
    this.ifcFiles = ifcFiles;
    this.planFiles = planFiles;
  }
}

/** U-08: what the import is doing now, so the screen can say it, and a signal to stop it. */
export type PlanImportProgress = { fileName: string; index: number; count: number; sizeBytes: number; step: "reading" | "preparing" };
export type PlanImportOptions = {
  onProgress?: (progress: PlanImportProgress) => void;
  signal?: AbortSignal;
  onIfcFiles?: (files: readonly File[]) => Promise<void> | void;
};
const stopIfAsked = (signal?: AbortSignal) => { if (signal?.aborted) throw new PlanImportCancelledError(); };

export async function pickAndImportPlans(options: PlanImportOptions = {}): Promise<ImportedPlan[]> {
  if (detectHost() === "tauri") { const plans = await importDesktopPlans(); stopIfAsked(options.signal); return plans; }
  return importPlanFiles(await pickWebPlans(), options);
}

async function importDesktopPlans(): Promise<ImportedPlan[]> {
  const { invoke } = await import("@tauri-apps/api/core");
  return inspectDesktopPlanBatch(await invoke<unknown>("xray_import_plans"));
}

/** Validate and inspect a native multi-file payload without mutating project state. */
export async function inspectDesktopPlanBatch(
  value: unknown,
  cadViewRequest: (bytes: Uint8Array, sha256: string) => Promise<CadView> = requestCadView,
): Promise<ImportedPlan[]> {
  if (value === null) throw new PlanImportCancelledError();
  if (!Array.isArray(value)) {
    throw new PlanInspectionError("malformed", "The desktop host returned an invalid plan batch.");
  }
  if (value.length === 0) throw new PlanImportCancelledError();
  if (value.length > MAX_PLAN_BATCH_FILES) {
    throw new PlanImportBatchError([{
      fileName: "Selected batch",
      message: `Choose no more than ${MAX_PLAN_BATCH_FILES} drawings in one import.`,
    }]);
  }

  const payloads: DesktopPlanPayload[] = [];
  const issues: PlanImportBatchIssue[] = [];
  value.forEach((item, index) => {
    try {
      payloads.push(parseDesktopPayloadMetadata(item));
    } catch (error) {
      issues.push({
        fileName: desktopPayloadName(item, index),
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });
  if (issues.length) throw new PlanImportBatchError(issues);

  const totalBytes = payloads.reduce((sum, payload) => sum + payload.sizeBytes, 0);
  if (!Number.isSafeInteger(totalBytes) || totalBytes > MAX_PLAN_BATCH_BYTES) {
    throw new PlanImportBatchError([{
      fileName: "Selected batch",
      message: `The selected drawings exceed the ${Math.round(MAX_PLAN_BATCH_BYTES / (1024 * 1024))} MB batch limit.`,
    }]);
  }

  // Validate every encoded length before decoding any file, so a malformed
  // later selection cannot leave a partially inspected batch in flight.
  for (const payload of payloads) {
    try {
      validateDesktopPayloadEncoding(payload);
    } catch (error) {
      issues.push({
        fileName: payload.name,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  if (issues.length) throw new PlanImportBatchError(issues);

  const inspected: ImportedPlan[] = [];
  for (const payload of payloads) {
    try {
      inspected.push(await inspectDesktopPayload(payload));
    } catch (error) {
      issues.push({
        fileName: payload.name,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  if (issues.length) throw new PlanImportBatchError(issues);

  const imported: ImportedPlan[] = [];
  for (const plan of inspected) imported.push(await attachCadView(plan, cadViewRequest));
  return imported;
}

async function importDesktopPlan(): Promise<ImportedPlan> {
  const { invoke } = await import("@tauri-apps/api/core");
  const unknownPayload = await invoke<unknown>("xray_import_plan");
  if (unknownPayload === null) throw new PlanImportCancelledError();

  const payload = parseDesktopPayload(unknownPayload);
  return attachCadView(await inspectDesktopPayload(payload));
}

async function inspectDesktopPayload(payload: DesktopPlanPayload): Promise<ImportedPlan> {
  const bytes = decodeDesktopBytes(payload);
  const imported = await inspectPlanBytes({
    name: payload.name,
    bytes,
    source: "desktop",
    takeoff: payload.takeoff,
  });

  if (imported.binary.kind !== payload.kind || imported.binary.mimeType !== payload.mimeType) {
    throw new PlanInspectionError(
      "type-mismatch",
      "The desktop file metadata did not match its inspected plan contents.",
    );
  }
  return attachCadView({
    ...imported,
    note: payload.takeoff
      ? `${imported.note} Local takeoff completed.`
      : `${imported.note} Local takeoff is not available yet.`,
  });
}

async function importWebPlan(): Promise<ImportedPlan> {
  const file = await pickWebPlan();
  return importPlanFile(file);
}

export async function importPlanFile(file: File): Promise<ImportedPlan> {
  return attachCadView(await inspectWebPlanFile(file));
}

/** Inspect a complete selection without writing project records or source bytes. */
export async function importPlanFiles(files: readonly File[], options: PlanImportOptions = {}): Promise<ImportedPlan[]> {
  if (files.length === 0) throw new PlanImportCancelledError();
  stopIfAsked(options.signal);
  if (files.length > MAX_PLAN_BATCH_FILES) {
    throw new PlanImportBatchError([{
      fileName: "Selected batch",
      message: `Choose no more than ${MAX_PLAN_BATCH_FILES} drawings in one import.`,
    }]);
  }
  const selectedBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (!Number.isSafeInteger(selectedBytes) || selectedBytes > MAX_PLAN_BATCH_BYTES) {
    throw new PlanImportBatchError([{
      fileName: "Selected batch",
      message: `The selected drawings exceed the ${Math.round(MAX_PLAN_BATCH_BYTES / (1024 * 1024))} MB batch limit.`,
    }]);
  }

  const { ifcFiles, planFiles } = splitIfcPlanFiles(files);
  if (ifcFiles.length > 0) {
    if (options.onIfcFiles) {
      await options.onIfcFiles(ifcFiles);
      if (planFiles.length === 0) return [];
    } else {
      throw new IfcPlanSelectionError(ifcFiles, planFiles);
    }
  }

  const inspected: ImportedPlan[] = [];
  const issues: PlanImportBatchIssue[] = [];
  // Keep file reading and PDF validation sequential to avoid multiplying the
  // per-file 100 MB allowance into a burst of concurrent reads.
  for (const [index, file] of planFiles.entries()) {
    stopIfAsked(options.signal);
    options.onProgress?.({ fileName: file.name || "Unnamed file", index: index + 1, count: planFiles.length, sizeBytes: file.size, step: "reading" });
    try {
      inspected.push(await inspectWebPlanFile(file));
    } catch (error) {
      issues.push({
        fileName: file.name || "Unnamed file",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  if (issues.length) throw new PlanImportBatchError(issues);

  // CAD sheet rendering is optional enrichment. Do it only after every file
  // has passed inspection, and keep its work ordered with the source selection.
  const imported: ImportedPlan[] = [];
  for (const [index, plan] of inspected.entries()) {
    stopIfAsked(options.signal);
    options.onProgress?.({ fileName: plan.revision.name, index: index + 1, count: inspected.length, sizeBytes: planFiles[index]?.size ?? 0, step: "preparing" });
    imported.push(await attachCadView(plan));
  }
  stopIfAsked(options.signal);
  return imported;
}

export function splitIfcPlanFiles(files: readonly File[]): { ifcFiles: File[]; planFiles: File[] } {
  const ifcFiles: File[] = [];
  const planFiles: File[] = [];
  for (const file of files) {
    if (isIfcFileName(file.name)) ifcFiles.push(file);
    else planFiles.push(file);
  }
  return { ifcFiles, planFiles };
}

/**
 * Direct Drawings-dropzone / file-picker IFC importer: parses IFC2x3/IFC4 into an
 * ArchitectProject, persists it for the active project, and builds a 3D Designed scene
 * so M7 Studio.tsx can mount it immediately without going through 2D sheet storage.
 */
export async function importIfcModelFile(
  file: File,
  projectId: string,
  storage: { getItem(key: string): string | null; setItem(key: string, value: string): void } | null = typeof localStorage === "undefined" ? null : localStorage,
) {
  if (file.size === 0) throw new PlanInspectionError("empty", `${file.name} is empty.`);
  if (file.size > MAX_PLAN_BYTES) {
    throw new PlanInspectionError(
      "too-large",
      `${file.name} is larger than the 500 MB file limit. Compress to .ifczip / .zip or export a smaller model and try again.`,
    );
  }
  const text = await file.text();
  const [{ formatIfcImportSummary, parseIfc, ifcToArchitectProject }, { loadArchitect, saveArchitect }, { loadArchitectSyncPreferred, saveArchitectPrimary }, { buildDesignedScene }, { tagArchitectProjectWithIfcSource, sha256HexFromFile }] =
    await Promise.all([
      import("./formats/ifcImport.ts"),
      import("./architect/persistence.ts"),
      import("./architect/architectIdb.ts"),
      import("./architect/designedScene.ts"),
      import("./formats/ifcMaterialBridge.ts"),
    ]);
  const parsed = parseIfc(text);
  // Retain the Drawings import's file identity so Checks can describe the transferred outlines.
  const archProject = tagArchitectProjectWithIfcSource(ifcToArchitectProject(parsed, projectId), {
    sha256: await sha256HexFromFile(file),
    fileName: file.name,
  });
  if (storage) {
    const isBrowserLocalStorage = typeof window !== "undefined" && storage === window.localStorage;
    if (isBrowserLocalStorage) {
      const { session: saved, durable } = saveArchitectPrimary(loadArchitectSyncPreferred(projectId), archProject, true);
      if (saved.error) throw new Error(saved.error);
      const outcome = await durable;
      if (!outcome.ok && outcome.error) throw new Error(outcome.error);
    } else {
      const saved = saveArchitect(loadArchitect(projectId, storage), archProject, storage, true);
      if (saved.error) throw new Error(saved.error);
    }
  }
  const scene = buildDesignedScene(archProject);
  return {
    project: archProject,
    scene,
    parsed,
    summary: formatIfcImportSummary(parsed, file.name),
  };
}

async function inspectWebPlanFile(file: File): Promise<ImportedPlan> {
  if (isRevitFileName(file.name)) {
    throw new PlanInspectionError("unsupported", RVT_MIGRATION_NOTE);
  }
  if (isIfcFileName(file.name)) {
    throw new IfcPlanSelectionError([file], []);
  }
  if (file.size === 0) throw new PlanInspectionError("empty", `${file.name} is empty.`);
  if (file.size > MAX_PLAN_BYTES) {
    throw new PlanInspectionError(
      "too-large",
      `${file.name} is larger than the 100 MB plan limit. Export a smaller plan set and try again.`,
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isRasterPlanImageName(file.name)) {
    const { convertRasterPlanImageToPdf } = await import("./formats/rasterPlanToPdf.ts");
    const converted = await convertRasterPlanImageToPdf(file.name, bytes, file.type);
    const imported = await inspectPlanBytes({
      name: converted.pdfName,
      bytes: converted.pdfBytes,
      source: "web",
      takeoff: null,
    });
    return {
      ...imported,
      note: `${imported.note} Converted raster image (${converted.pixelWidth}×${converted.pixelHeight} px) to a calibrated 1-page PDF.`,
    };
  }
  return inspectPlanBytes({ name: file.name, bytes, source: "web", takeoff: null });
}

/**
 * For a DXF, ask the local engine to draw it as a vector PDF sheet and record
 * that on the document revision. This is the only place the choice is made, and
 * it is made before any measurement exists, so coordinates stay unambiguous.
 * If the engine is unavailable the drawing imports exactly as before.
 */
export async function attachCadView(
  imported: ImportedPlan,
  request: (bytes: Uint8Array, sha256: string) => Promise<CadView> = requestCadView,
): Promise<ImportedPlan> {
  if (imported.binary.kind !== "dxf") return imported;
  try {
    const view = await request(imported.binary.bytes, imported.binary.sha256);
    const page = view.map.pages[0];
    return {
      ...imported,
      revision: {
        ...imported.revision,
        cadView: {
          renderer: "cad-view-v1",
          pdfSha256: view.pdfSha256,
          widthPt: page.widthPt,
          heightPt: page.heightPt,
          ratio: page.ratio,
          mmPerPt: page.mmPerPt,
          unit: page.unit,
          unitBasis: page.unitBasis.slice(0, 300),
          unitVerified: page.unitVerified,
        },
      },
      note: `${imported.note} Drawn as a CAD sheet${page.ratio ? ` at ${page.ratio}` : ""}.`,
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "The CAD sheet engine is unavailable.";
    return { ...imported, note: `${imported.note} CAD sheet view unavailable: ${reason}` };
  }
}

function pickWebPlan(): Promise<File> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,.pdf,.dxf,.svg,.dwg,.ifc,.rvt,.png,.jpg,.jpeg,.webp,.bmp,.gif,image/svg+xml,image/png,image/jpeg,image/webp,application/acad";
    input.hidden = true;
    document.body.append(input);

    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      if (file) resolve(file);
      else reject(new PlanImportCancelledError());
    };

    input.addEventListener("change", () => finish(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => finish(null), { once: true });
    input.click();
  });
}

export function pickWebPlans(): Promise<File[]> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = "application/pdf,.pdf,.dxf,.svg,.dwg,.ifc,.rvt,.png,.jpg,.jpeg,.webp,.bmp,.gif,image/svg+xml,image/png,image/jpeg,image/webp,application/acad";
    input.hidden = true;
    document.body.append(input);

    let settled = false;
    const finish = (files: File[] | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      if (files?.length) resolve(files);
      else reject(new PlanImportCancelledError());
    };

    input.addEventListener("change", () => finish(Array.from(input.files ?? [])), { once: true });
    input.addEventListener("cancel", () => finish(null), { once: true });
    input.click();
  });
}

function parseDesktopPayload(value: unknown): DesktopPlanPayload {
  const payload = parseDesktopPayloadMetadata(value);
  validateDesktopPayloadEncoding(payload);
  return payload;
}

function parseDesktopPayloadMetadata(value: unknown): DesktopPlanPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new PlanInspectionError("malformed", "The desktop host returned an invalid plan payload.");
  }
  const payload = value as Partial<DesktopPlanPayload>;
  const kindOk = payload.kind === "pdf" || payload.kind === "dxf" || payload.kind === "svg" || payload.kind === "dwg";
  const sizeOk =
    Number.isSafeInteger(payload.sizeBytes) &&
    Number(payload.sizeBytes) > 0 &&
    Number(payload.sizeBytes) <= MAX_PLAN_BYTES;
  if (
    typeof payload.name !== "string" ||
    !kindOk ||
    typeof payload.mimeType !== "string" ||
    !sizeOk ||
    typeof payload.bytesBase64 !== "string" ||
    !("takeoff" in payload)
  ) {
    throw new PlanInspectionError("malformed", "The desktop host returned incomplete plan data.");
  }

  return payload as DesktopPlanPayload;
}

function validateDesktopPayloadEncoding(payload: DesktopPlanPayload): void {
  const expectedEncodedLength = Math.ceil(Number(payload.sizeBytes) / 3) * 4;
  if (payload.bytesBase64.length !== expectedEncodedLength) {
    throw new PlanInspectionError("malformed", "The desktop plan byte count did not match its payload.");
  }
}
function desktopPayloadName(value: unknown, index: number): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const name = (value as { name?: unknown }).name;
    if (typeof name === "string" && name.trim()) return name;
  }
  return `Selected file ${index + 1}`;
}

function decodeDesktopBytes(payload: DesktopPlanPayload): Uint8Array {
  let decoded: string;
  try {
    decoded = globalThis.atob(payload.bytesBase64);
  } catch {
    throw new PlanInspectionError("malformed", "The desktop host returned invalid base64 plan data.");
  }
  if (decoded.length !== payload.sizeBytes) {
    throw new PlanInspectionError("malformed", "The decoded desktop plan size did not match its payload.");
  }
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index += 1) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}
