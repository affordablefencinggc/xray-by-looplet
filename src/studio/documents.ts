import { isStorageFullFailure, storageWriteFailure } from "../lib/storageFailure.ts";
import {
  MAX_PLAN_BYTES,
  MAX_PLAN_BATCH_BYTES,
  MAX_PLAN_BATCH_FILES,
  MAX_PLAN_PAGES,
  PLAN_CONTENT_DB,
  PLAN_CONTENT_DB_VERSION,
  PLAN_CONTENT_LEGACY_STORE,
  PLAN_CONTENT_STORE,
  type ImportedPlan,
  type PlanContentStore,
  type ProjectStoredPlanContent,
  type StoredPlanContent,
  type SupportedPlanKind,
} from "./documentContract.ts";
import { documentRevisionSchema, type DocumentRevision } from "./domain.ts";

const MIME_BY_KIND: Record<SupportedPlanKind, string> = {
  pdf: "application/pdf",
  dxf: "application/dxf",
  svg: "image/svg+xml",
  dwg: "application/acad",
};
const DWG_SIGNATURES = ["AC1014", "AC1015", "AC1018", "AC1021", "AC1024", "AC1027", "AC1032"];

export const RVT_MIGRATION_NOTE =
  "Revit .rvt is a closed proprietary format. In Revit, export as open IFC4 (.ifc) (File → Export → IFC), DXF/DWG, or vector PDF, then drop that file here to import your full model into X-Ray.";

export function isRevitFileName(name: string): boolean {
  return /\.rvt$/i.test(name.trim());
}

export function isIfcFileName(name: string): boolean {
  return /\.ifc$/i.test(name.trim());
}

let fallbackId = 0;

export class PlanInspectionError extends Error {
  readonly code:
    | "empty"
    | "too-large"
    | "unsupported"
    | "type-mismatch"
    | "malformed"
    | "unavailable";

  constructor(
    code:
      | "empty"
      | "too-large"
      | "unsupported"
      | "type-mismatch"
      | "malformed"
      | "unavailable",
    message: string,
  ) {
    super(message);
    this.name = "PlanInspectionError";
    this.code = code;
  }
}

/** Verify the revision and binary metadata agree before writing source bytes to shared origin storage. */
export function isPlanMimeType(kind: unknown, mimeType: unknown): kind is SupportedPlanKind {
  return (
    (kind === "pdf" || kind === "dxf" || kind === "svg" || kind === "dwg") &&
    mimeType === MIME_BY_KIND[kind]
  );
}

/** Validate the complete revision and return a synchronous snapshot of mutable import data. */
export async function validateImportedPlan(imported: ImportedPlan): Promise<ImportedPlan> {
  const revisionResult = documentRevisionSchema.safeParse(imported?.revision);
  const sourceBinary = imported?.binary;
  if (!revisionResult.success || !sourceBinary || !(sourceBinary.bytes instanceof Uint8Array)) {
    throw new Error("The imported plan metadata is invalid. The source was not saved.");
  }
  const revision = revisionResult.data;
  const binary = {
    documentId: sourceBinary.documentId,
    name: sourceBinary.name,
    kind: sourceBinary.kind,
    mimeType: sourceBinary.mimeType,
    sizeBytes: sourceBinary.sizeBytes,
    sha256: sourceBinary.sha256,
    // Copy before the first await so callers cannot mutate the bytes while WebCrypto hashes them.
    bytes: new Uint8Array(sourceBinary.bytes),
  };
  const expectedMimeType = MIME_BY_KIND[binary.kind];
  if (
    !expectedMimeType ||
    typeof binary.documentId !== "string" ||
    binary.documentId.length === 0 ||
    typeof binary.name !== "string" ||
    binary.name.length === 0 ||
    binary.name.length > 300 ||
    binary.name.trim() !== binary.name ||
    revision.id !== binary.documentId ||
    revision.name !== binary.name ||
    revision.kind !== binary.kind ||
    revision.sha256 !== binary.sha256 ||
    binary.mimeType !== expectedMimeType ||
    !Number.isSafeInteger(binary.sizeBytes) ||
    binary.sizeBytes <= 0 ||
    binary.sizeBytes > MAX_PLAN_BYTES ||
    typeof revision.pageCount !== "number" ||
    !Number.isSafeInteger(revision.pageCount) ||
    revision.pageCount < 1 ||
    binary.bytes.byteLength !== binary.sizeBytes
  ) {
    throw new Error("The imported plan metadata does not match its source. The source was not saved.");
  }
  if (revision.source === "sample" || (revision.cadView !== undefined && revision.kind !== "dxf")) {
    throw new Error("The imported plan revision is not a supported source. The source was not saved.");
  }
  if (revision.sha256 === null || revision.pageCount === null) {
    throw new Error("The imported plan revision is missing its source hash or page count. The source was not saved.");
  }
  if (revision.pageCount > MAX_PLAN_PAGES) {
    throw new Error(`The imported plan exceeds the ${MAX_PLAN_PAGES}-page storage limit. The source was not saved.`);
  }
  if (kindFromName(binary.name) !== binary.kind || detectKind(binary.bytes) !== binary.kind) {
    throw new Error("The imported plan name or bytes do not match the declared file format. The source was not saved.");
  }
  const actualPageCount = binary.kind === "pdf" ? await countPdfPages(binary.bytes) : 1;
  if (revision.pageCount !== actualPageCount) {
    throw new Error("The imported plan page count does not match its source. The source was not saved.");
  }
  if (await hashBytes(binary.bytes) !== binary.sha256) {
    throw new Error("The imported plan bytes do not match their SHA-256 identity. The source was not saved.");
  }
  return {
    revision,
    binary,
    takeoff: imported.takeoff ?? null,
    note: imported.note,
  };
}

/** Validate before writing, with a hook for the workbench's stale-selection guard. */
export async function persistImportedPlanContent(
  imported: ImportedPlan,
  projectId: string,
  store: PlanContentStore,
  beforeWrite?: (validated: ImportedPlan) => void,
): Promise<ImportedPlan> {
  if (!isValidProjectId(projectId)) throw new Error("Could not save plan content: the project identity is invalid.");
  const validated = await validateImportedPlan(imported);
  const { binary } = validated;
  const source = binary.bytes;
  const bytes = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength) as ArrayBuffer;
  await store.put(projectId, {
    documentId: binary.documentId,
    name: binary.name,
    kind: binary.kind,
    mimeType: binary.mimeType,
    sizeBytes: binary.sizeBytes,
    sha256: binary.sha256,
    bytes,
  }, () => beforeWrite?.(validated));
  return validated;
}

/** Validate every source first, then persist all source bytes in one project-scoped transaction. */
export async function persistImportedPlanContents(
  importedPlans: readonly ImportedPlan[],
  projectId: string,
  store: PlanContentStore,
  beforeWrite?: () => void,
): Promise<ImportedPlan[]> {
  if (!isValidProjectId(projectId)) throw new Error("Could not save plan batch: the project identity is invalid.");
  if (importedPlans.length === 0) throw new Error("Choose at least one drawing to import.");
  if (importedPlans.length > MAX_PLAN_BATCH_FILES) {
    throw new Error(`Choose no more than ${MAX_PLAN_BATCH_FILES} drawings in one import.`);
  }
  if (!store.putMany) throw new Error("Atomic drawing batch storage is unavailable. No drawings were saved.");

  const ids = new Set<string>();
  for (const imported of importedPlans) {
    if (ids.has(imported.revision.id)) {
      throw new Error("The selected batch contains the same source more than once. No drawings were saved.");
    }
    ids.add(imported.revision.id);
  }

  const validated: ImportedPlan[] = [];
  let totalBytes = 0;
  for (const imported of importedPlans) {
    const plan = await validateImportedPlan(imported);
    totalBytes += plan.binary.sizeBytes;
    if (totalBytes > MAX_PLAN_BATCH_BYTES) {
      throw new Error(`The selected drawings exceed the ${Math.round(MAX_PLAN_BATCH_BYTES / (1024 * 1024))} MB batch limit. No drawings were saved.`);
    }
    validated.push(plan);
  }

  const contents: StoredPlanContent[] = validated.map(({ binary }) => ({
    documentId: binary.documentId,
    name: binary.name,
    kind: binary.kind,
    mimeType: binary.mimeType,
    sizeBytes: binary.sizeBytes,
    sha256: binary.sha256,
    bytes: binary.bytes.buffer.slice(
      binary.bytes.byteOffset,
      binary.bytes.byteOffset + binary.bytes.byteLength,
    ) as ArrayBuffer,
  }));
  await store.putMany(projectId, contents, beforeWrite);
  return validated;
}

/** Load and hash-check one exact project source without migrating or writing storage. */
export async function readVerifiedProjectPlan(
  projectId: string,
  revision: DocumentRevision,
  store: PlanContentStore = createBrowserPlanStore(),
): Promise<ImportedPlan> {
  if (!isValidProjectId(projectId)) throw new Error("Could not verify plan content: the project identity is invalid.");
  if (!store.getReadOnly) throw new Error("Read-only project plan storage is unavailable in this browser.");
  const content = await store.getReadOnly(projectId, revision);
  if (!content || !isProjectStoredPlanContent(content, projectId) || !matchesRevision(content, revision)) {
    throw new Error("The exact project source bytes are unavailable. Re-import this drawing before comparing revisions.");
  }
  const verified = await validateImportedPlan({
    revision,
    binary: {
      documentId: content.documentId,
      name: content.name,
      kind: content.kind,
      mimeType: content.mimeType,
      sizeBytes: content.sizeBytes,
      sha256: content.sha256,
      bytes: new Uint8Array(content.bytes.slice(0)),
    },
    takeoff: null,
    note: "Verified from the project's exact source record without modifying storage.",
  });
  return verified;
}

export async function inspectPlanBytes(
  input: {
    name: string;
    bytes: Uint8Array;
    source: "web" | "desktop";
    takeoff?: unknown | null;
  },
  now = new Date().toISOString(),
): Promise<ImportedPlan> {
  const name = input.name.trim();
  if (!name || name.length > 300) {
    throw new PlanInspectionError("unsupported", "Choose a plan with a filename between 1 and 300 characters.");
  }
  if (isRevitFileName(name)) {
    throw new PlanInspectionError("unsupported", RVT_MIGRATION_NOTE);
  }
  if (isIfcFileName(name)) {
    throw new PlanInspectionError(
      "unsupported",
      "IFC models are imported directly into the 3D Architectural workspace & Model viewer.",
    );
  }
  if (!(input.bytes instanceof Uint8Array)) {
    throw new PlanInspectionError("malformed", "The selected plan did not provide readable binary bytes.");
  }
  if (input.bytes.byteLength === 0) {
    throw new PlanInspectionError("empty", `${name} is empty.`);
  }
  if (input.bytes.byteLength > MAX_PLAN_BYTES) {
    throw new PlanInspectionError(
      "too-large",
      `${name} is larger than the 500 MB plan limit. Export a smaller or compressed (.ifczip/.zip) file and try again.`,
    );
  }
  if (input.source !== "web" && input.source !== "desktop") {
    throw new PlanInspectionError("unsupported", "The plan source must be web or desktop.");
  }

  const expected = kindFromName(name);
  if (!expected) {
    throw new PlanInspectionError(
      "unsupported",
      `${name} is not supported. Import a PDF, DXF, SVG, or DWG plan.`,
    );
  }

  const detected = detectKind(input.bytes);
  if (detected !== expected) {
    const detail = detected ? `contains ${detected.toUpperCase()} data` : "has unrecognised file contents";
    throw new PlanInspectionError(
      "type-mismatch",
      `${name} has a .${expected} extension but ${detail}. Export it again in the correct format.`,
    );
  }

  let pageCount: number;
  if (expected === "pdf") {
    pageCount = await countPdfPages(input.bytes);
  } else {
    pageCount = 1;
  }

  let importedAt: string;
  try {
    importedAt = new Date(now).toISOString();
  } catch {
    throw new PlanInspectionError("malformed", "The document import time is invalid.");
  }

  const bytes = new Uint8Array(input.bytes);
  const sha256 = await hashBytes(bytes);
  const id = createDocumentId();
  const revision: DocumentRevision = {
    id,
    name,
    kind: expected,
    importedAt,
    pageCount,
    sha256,
    source: input.source,
  };

  return {
    revision,
    binary: {
      documentId: id,
      name,
      kind: expected,
      mimeType: MIME_BY_KIND[expected],
      sizeBytes: bytes.byteLength,
      sha256,
      bytes,
    },
    takeoff: input.takeoff ?? null,
    note: `${expected.toUpperCase()} validated from file contents; ${pageCount} page${pageCount === 1 ? "" : "s"}.`,
  };
}

function kindFromName(name: string): SupportedPlanKind | null {
  const match = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  const extension = match?.[1];
  return extension === "pdf" || extension === "dxf" || extension === "svg" || extension === "dwg" ? extension : null;
}

function detectKind(bytes: Uint8Array): SupportedPlanKind | null {
  const signature = decode(bytes.subarray(0, Math.min(bytes.byteLength, 6)));
  if (DWG_SIGNATURES.includes(signature)) return "dwg";
  const head = decode(bytes.subarray(0, Math.min(bytes.byteLength, 4096)));
  if (head.slice(0, 1024).includes("%PDF-")) return "pdf";
  if (head.startsWith("AutoCAD Binary DXF\r\n\u001a\0")) return "dxf";
  if (/(?:^|\r?\n)\s*0\s*\r?\n\s*SECTION(?:\r?\n|$)/i.test(head)) return "dxf";

  const xml = head.replace(/^\uFEFF/, "").trimStart();
  if (/^(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--(?:[\s\S]*?)-->\s*)*<svg\b/i.test(xml)) return "svg";
  return null;
}

async function countPdfPages(bytes: Uint8Array): Promise<number> {
  try {
    return countSimplePdfPages(bytes);
  } catch (simpleError) {
    if (!(simpleError instanceof PlanInspectionError) || !/compressed|unavailable/.test(simpleError.message)) {
      throw simpleError;
    }
    try {
      const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist/legacy/build/pdf.mjs");
      if (typeof window !== "undefined") {
        const { default: workerUrl } = await import("pdfjs-dist/legacy/build/pdf.worker.mjs?url");
        GlobalWorkerOptions.workerSrc = workerUrl;
      }
      const task = getDocument({
        data: Uint8Array.from(bytes),
      });
      const document = await task.promise;
      const count = document.numPages;
      await task.destroy();
      if (!Number.isSafeInteger(count) || count < 1) throw new Error("no pages");
      return count;
    } catch {
      throw simpleError;
    }
  }
}

function countSimplePdfPages(bytes: Uint8Array): number {
  const text = decode(bytes);
  if (!/%%EOF\s*$/.test(text.trimEnd())) {
    throw new PlanInspectionError("malformed", "The PDF has no complete end marker and cannot be counted safely.");
  }

  const objects = new Map<number, string>();
  const objectStart = /(?:^|[\r\n])\s*(\d+)\s+(\d+)\s+obj\b/g;
  for (let match = objectStart.exec(text); match; match = objectStart.exec(text)) {
    const end = text.indexOf("endobj", objectStart.lastIndex);
    if (end < 0) {
      throw new PlanInspectionError("malformed", "The PDF contains an incomplete object and cannot be counted safely.");
    }
    objects.set(Number(match[1]), text.slice(objectStart.lastIndex, end));
    objectStart.lastIndex = end + "endobj".length;
  }

  const catalog = [...objects.values()].find((object) => /\/Type\s*\/Catalog\b/.test(dictionaryPart(object)));
  const rootRef = catalog && dictionaryPart(catalog).match(/\/Pages\s+(\d+)\s+\d+\s+R\b/);
  if (!rootRef) {
    throw new PlanInspectionError(
      "malformed",
      "The PDF page tree is compressed or missing, so its actual page count cannot be verified in the browser.",
    );
  }

  const visiting = new Set<number>();
  const countNode = (id: number): number => {
    if (visiting.has(id)) {
      throw new PlanInspectionError("malformed", "The PDF page tree contains a cycle.");
    }
    const object = objects.get(id);
    if (!object) {
      throw new PlanInspectionError("malformed", "The PDF page tree references an unavailable object.");
    }
    const dictionary = dictionaryPart(object);
    if (/\/Type\s*\/Page\b/.test(dictionary)) return 1;
    if (!/\/Type\s*\/Pages\b/.test(dictionary)) {
      throw new PlanInspectionError("malformed", "The PDF page tree contains an object that is not a page.");
    }
    const kids = dictionary.match(/\/Kids\s*\[([\s\S]*?)\]/)?.[1];
    const refs = kids ? [...kids.matchAll(/(\d+)\s+\d+\s+R\b/g)].map((match) => Number(match[1])) : [];
    if (refs.length === 0) {
      throw new PlanInspectionError("malformed", "The PDF page tree has no countable page children.");
    }
    visiting.add(id);
    const count = refs.reduce((sum, child) => sum + countNode(child), 0);
    visiting.delete(id);
    const declared = dictionary.match(/\/Count\s+(\d+)\b/)?.[1];
    if (declared !== undefined && Number(declared) !== count) {
      throw new PlanInspectionError("malformed", "The PDF declared page count does not match its page tree.");
    }
    return count;
  };

  const count = countNode(Number(rootRef[1]));
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new PlanInspectionError("malformed", "The PDF does not contain a countable page.");
  }
  return count;
}

function dictionaryPart(object: string): string {
  const streamAt = object.search(/(?:^|[\r\n])stream(?:\r?\n|$)/);
  return streamAt < 0 ? object : object.slice(0, streamAt);
}

function decode(bytes: Uint8Array): string {
  return new TextDecoder("latin1").decode(bytes);
}

async function hashBytes(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new PlanInspectionError(
      "unavailable",
      "Secure hashing is unavailable in this browser, so the plan was not imported.",
    );
  }
  const source = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const digest = await globalThis.crypto.subtle.digest("SHA-256", source);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function createDocumentId(): string {
  if (globalThis.crypto && "randomUUID" in globalThis.crypto) {
    return `document-${globalThis.crypto.randomUUID()}`;
  }
  fallbackId += 1;
  return `document-${Date.now().toString(36)}-${fallbackId.toString(36)}`;
}

export function createBrowserPlanStore(): PlanContentStore {
  let database: Promise<IDBDatabase> | null = null;

  const open = () => {
    if (!globalThis.indexedDB) {
      return Promise.reject(new Error("Plan storage is unavailable in this browser. Keep the source file and try a supported browser."));
    }
    if (database) return database;
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = globalThis.indexedDB.open(PLAN_CONTENT_DB, PLAN_CONTENT_DB_VERSION);
      request.onupgradeneeded = () => {
        // Preserve v1's globally keyed originals. New writes use a separate project namespace.
        if (!request.result.objectStoreNames.contains(PLAN_CONTENT_LEGACY_STORE)) {
          request.result.createObjectStore(PLAN_CONTENT_LEGACY_STORE, { keyPath: "documentId" });
        }
        if (!request.result.objectStoreNames.contains(PLAN_CONTENT_STORE)) {
          request.result.createObjectStore(PLAN_CONTENT_STORE, { keyPath: ["projectId", "documentId"] });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          database = null;
        };
        resolve(db);
      };
      request.onerror = () => reject(new Error(`Could not open plan storage: ${request.error?.message ?? "unknown IndexedDB error"}`));
      request.onblocked = () => reject(new Error("Plan storage upgrade is blocked. Close other X-Ray tabs and try again."));
    }).catch((error) => {
      database = null;
      throw error;
    });
    return database;
  };

  const transact = async <T>(
    storeName: string,
    mode: IDBTransactionMode,
    operation: string,
    issue: (store: IDBObjectStore, setResult: (value: T) => void, abort: (error: Error) => void) => void,
  ): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      let result: T;
      let failed = false;
      let abortReason: Error | null = null;
      const transaction = db.transaction(storeName, mode);
      const fail = () => {
        if (failed) return;
        failed = true;
        reject(abortReason ?? (isStorageFullFailure(transaction.error) ? new Error(storageWriteFailure("The drawing", transaction.error)) : new Error(`Could not ${operation} plan content: ${transaction.error?.message?.trim() || "the browser storage transaction failed"}`)));
      };
      transaction.onabort = fail;
      transaction.onerror = fail;
      transaction.oncomplete = () => {
        if (!failed) resolve(result);
      };
      try {
        issue(
          transaction.objectStore(storeName),
          (value) => { result = value; },
          (error) => {
            abortReason = error;
            transaction.abort();
          },
        );
      } catch (error) {
        failed = true;
        transaction.abort();
        reject(new Error(`Could not ${operation} plan content: ${error instanceof Error ? error.message : String(error)}`));
      }
    });
  };

  const putScoped = async (projectId: string, content: StoredPlanContent, beforeWrite?: () => void) => {
    if (!isValidProjectId(projectId)) throw new Error("Could not save plan content: the project identity is invalid.");
    if (!isStoredPlanContent(content)) throw new Error("Could not save plan content: the plan content record is invalid");
    // Snapshot every field and the bytes before hashing. Never persist a later view of caller-owned memory.
    const snapshot: StoredPlanContent = { ...content, bytes: content.bytes.slice(0) };
    if (await hashBytes(new Uint8Array(snapshot.bytes)) !== snapshot.sha256) {
      throw new Error("Could not save plan content: the plan bytes do not match their SHA-256 identity");
    }
    const scopedSnapshot: ProjectStoredPlanContent = { ...snapshot, projectId };
    await transact<void>(PLAN_CONTENT_STORE, "readwrite", "save", (store, setResult, abort) => {
      const key = [projectId, snapshot.documentId];
      const request = store.get(key);
      request.onsuccess = () => {
        try {
          // Check after all asynchronous work, immediately before deciding whether to add bytes.
          beforeWrite?.();
        } catch (error) {
          abort(error instanceof Error ? error : new Error(String(error)));
          return;
        }
        const existing = request.result as ProjectStoredPlanContent | undefined;
        if (existing === undefined) {
          store.add(scopedSnapshot);
          setResult(undefined);
        } else if (sameStoredPlanContent(existing, scopedSnapshot)) {
          setResult(undefined);
        } else {
          abort(new Error("A different plan source already uses this document ID in this project. The saved source was preserved."));
        }
      };
    });
  };

  const putNewScoped = async (projectId: string, content: StoredPlanContent) => {
    if (!isValidProjectId(projectId)) throw new Error("Could not save plan content: the project identity is invalid.");
    if (!isStoredPlanContent(content)) throw new Error("Could not save plan content: the plan content record is invalid");
    const snapshot: StoredPlanContent = { ...content, bytes: content.bytes.slice(0) };
    if (await hashBytes(new Uint8Array(snapshot.bytes)) !== snapshot.sha256) {
      throw new Error("Could not save plan content: the plan bytes do not match their SHA-256 identity");
    }
    const scopedSnapshot: ProjectStoredPlanContent = { ...snapshot, projectId };
    await transact<void>(PLAN_CONTENT_STORE, "readwrite", "save new plan content", (store, setResult) => {
      store.add(scopedSnapshot);
      setResult(undefined);
    });
  };

  const putManyScoped = async (
    projectId: string,
    contents: readonly StoredPlanContent[],
    beforeWrite?: () => void,
  ) => {
    if (!isValidProjectId(projectId)) throw new Error("Could not save plan batch: the project identity is invalid.");
    if (!Array.isArray(contents) || contents.length === 0) throw new Error("Choose at least one drawing to import.");
    if (contents.length > MAX_PLAN_BATCH_FILES) {
      throw new Error(`Choose no more than ${MAX_PLAN_BATCH_FILES} drawings in one import.`);
    }

    const seenDocumentIds = new Set<string>();
    let totalBytes = 0;
    const snapshots: ProjectStoredPlanContent[] = [];
    for (const content of contents) {
      if (!isStoredPlanContent(content)) throw new Error("Could not save plan batch: a drawing record is invalid.");
      if (seenDocumentIds.has(content.documentId)) {
        throw new Error("The selected batch contains the same source more than once. No drawings were saved.");
      }
      seenDocumentIds.add(content.documentId);
      totalBytes += content.sizeBytes;
      if (totalBytes > MAX_PLAN_BATCH_BYTES) {
        throw new Error(`The selected drawings exceed the ${Math.round(MAX_PLAN_BATCH_BYTES / (1024 * 1024))} MB batch limit. No drawings were saved.`);
      }
      const snapshot: StoredPlanContent = { ...content, bytes: content.bytes.slice(0) };
      if (await hashBytes(new Uint8Array(snapshot.bytes)) !== snapshot.sha256) {
        throw new Error(`Could not save ${snapshot.name}: its bytes do not match the source hash. No drawings were saved.`);
      }
      snapshots.push({ ...snapshot, projectId });
    }

    await transact<void>(PLAN_CONTENT_STORE, "readwrite", "save drawing batch", (store, setResult, abort) => {
      const existing = new Map<string, ProjectStoredPlanContent | undefined>();
      let remaining = snapshots.length;
      const checkAndWrite = () => {
        try {
          beforeWrite?.();
        } catch (error) {
          abort(error instanceof Error ? error : new Error(String(error)));
          return;
        }

        const additions: ProjectStoredPlanContent[] = [];
        for (const snapshot of snapshots) {
          const previous = existing.get(snapshot.documentId);
          if (previous === undefined) {
            additions.push(snapshot);
          } else if (!sameStoredPlanContent(previous, snapshot)) {
            abort(new Error("A different plan source already uses a selected document ID in this project. No drawings were saved."));
            return;
          }
        }

        try {
          for (const snapshot of additions) store.add(snapshot);
          setResult(undefined);
        } catch (error) {
          abort(error instanceof Error ? error : new Error(String(error)));
        }
      };

      for (const snapshot of snapshots) {
        const request = store.get([projectId, snapshot.documentId]);
        request.onsuccess = () => {
          existing.set(snapshot.documentId, request.result as ProjectStoredPlanContent | undefined);
          remaining -= 1;
          if (remaining === 0) checkAndWrite();
        };
      }
    });
  };

  return {
    async getReadOnly(projectId, expected) {
      if (!isValidProjectId(projectId)) throw new Error("Could not read plan content: the project identity is invalid.");
      const parsedRevision = documentRevisionSchema.safeParse(expected);
      if (!parsedRevision.success || !isUsablePlanRevision(parsedRevision.data)) return null;
      const revision = parsedRevision.data;
      const scoped = await transact<unknown | undefined>(PLAN_CONTENT_STORE, "readonly", "read", (store, setResult) => {
        const request = store.get([projectId, revision.id]);
        request.onsuccess = () => setResult(request.result);
      });
      if (scoped === undefined || !isProjectStoredPlanContent(scoped, projectId) || !matchesRevision(scoped, revision)) return null;
      return { ...scoped, bytes: scoped.bytes.slice(0) };
    },
    async get(projectId, expected) {
      if (!isValidProjectId(projectId)) throw new Error("Could not read plan content: the project identity is invalid.");
      const parsedRevision = documentRevisionSchema.safeParse(expected);
      if (!parsedRevision.success || !isUsablePlanRevision(parsedRevision.data)) return null;
      const revision = parsedRevision.data;

      const scoped = await transact<unknown | undefined>(PLAN_CONTENT_STORE, "readonly", "read", (store, setResult) => {
        const request = store.get([projectId, revision.id]);
        request.onsuccess = () => setResult(request.result);
      });
      if (scoped !== undefined) {
        if (!isProjectStoredPlanContent(scoped, projectId) || !matchesRevision(scoped, revision)) return null;
        return { ...scoped, bytes: scoped.bytes.slice(0) };
      }

      // v1 rows have no project owner. Promote only when their actual bytes validate
      // against this project's exact document revision; leave the legacy row intact.
      const legacy = await transact<unknown | undefined>(PLAN_CONTENT_LEGACY_STORE, "readonly", "read legacy source", (store, setResult) => {
        const request = store.get(revision.id);
        request.onsuccess = () => setResult(request.result);
      });
      if (!isStoredPlanContent(legacy)) return null;

      // A v1 source row is keyed only by document ID and has no project owner.
      // Exact bytes are necessary but not sufficient: copied projects intentionally
      // retain document IDs and hashes. Promote only when browser project records
      // establish that this exact source belongs to one project, the requester.
      if (!legacyPlanHasUniqueOwner(projectId, revision)) return null;

      let validated: ImportedPlan;
      try {
        validated = await validateImportedPlan({
          revision,
          binary: { ...legacy, bytes: new Uint8Array(legacy.bytes.slice(0)) },
          takeoff: null,
          note: "Promoted a verified legacy plan into this project's storage.",
        });
      } catch {
        return null;
      }
      const bytes = validated.binary.bytes;
      const content: StoredPlanContent = {
        documentId: validated.binary.documentId,
        name: validated.binary.name,
        kind: validated.binary.kind,
        mimeType: validated.binary.mimeType,
        sizeBytes: validated.binary.sizeBytes,
        sha256: validated.binary.sha256,
        bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      };
      // Recheck immediately before the IndexedDB write. A project switch or a
      // newly shelved copy between the read and the write must fail closed.
      if (!legacyPlanHasUniqueOwner(projectId, revision)) return null;
      try {
        await putScoped(projectId, content, () => {
          if (!legacyPlanHasUniqueOwner(projectId, revision)) {
            throw new LegacyPlanOwnershipChangedError();
          }
        });
      } catch (error) {
        if (error instanceof LegacyPlanOwnershipChangedError) return null;
        throw error;
      }
      return { ...content, projectId, bytes: content.bytes.slice(0) };
    },
    put: putScoped,
    putNew: putNewScoped,
    putMany: putManyScoped,
    async remove(projectId, documentId) {
      if (!isValidProjectId(projectId) || typeof documentId !== "string" || !documentId) {
        throw new Error("Could not remove plan content: the project or document identity is invalid.");
      }
      await transact<void>(PLAN_CONTENT_STORE, "readwrite", "remove", (store, setResult) => {
        store.delete([projectId, documentId]);
        setResult(undefined);
      });
    },
  };
}

function sameStoredPlanContent(left: unknown, right: ProjectStoredPlanContent): boolean {
  if (!isProjectStoredPlanContent(left, right.projectId)) return false;
  if (
    left.projectId !== right.projectId ||
    left.documentId !== right.documentId ||
    left.name !== right.name ||
    left.kind !== right.kind ||
    left.mimeType !== right.mimeType ||
    left.sizeBytes !== right.sizeBytes ||
    left.sha256 !== right.sha256
  ) return false;
  const a = new Uint8Array(left.bytes);
  const b = new Uint8Array(right.bytes);
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

function isProjectStoredPlanContent(value: unknown, projectId: string): value is ProjectStoredPlanContent {
  return isStoredPlanContent(value) && (value as ProjectStoredPlanContent).projectId === projectId;
}

function isValidProjectId(projectId: unknown): projectId is string {
  return typeof projectId === "string" && projectId.trim().length > 0 && projectId.length <= 300;
}

function isUsablePlanRevision(revision: DocumentRevision): boolean {
  return (
    revision.source !== "sample" &&
    (revision.kind === "pdf" || revision.kind === "dxf" || revision.kind === "svg" || revision.kind === "dwg") &&
    revision.sha256 !== null &&
    revision.pageCount !== null &&
    revision.pageCount <= MAX_PLAN_PAGES &&
    (revision.cadView === undefined || revision.kind === "dxf")
  );
}

function matchesRevision(content: StoredPlanContent, revision: DocumentRevision): boolean {
  return (
    content.documentId === revision.id &&
    content.name === revision.name &&
    content.kind === revision.kind &&
    content.sha256 === revision.sha256 &&
    isPlanMimeType(content.kind, content.mimeType) &&
    content.bytes.byteLength === content.sizeBytes
  );
}

class LegacyPlanOwnershipChangedError extends Error {
  constructor() {
    super("The saved project ownership changed before this legacy source could be migrated.");
    this.name = "LegacyPlanOwnershipChangedError";
  }
}

/**
 * Legacy plan rows predate project namespaces. They may be promoted only when
 * one saved project references the same canonical document identity. Scanning
 * the active record plus every project shelf deliberately fails closed for
 * copied projects, which retain a source document's ID and SHA-256.
 */
function legacyPlanHasUniqueOwner(projectId: string, expected: DocumentRevision): boolean {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return false;
    const keys = new Set(["xray:fencing-job:v2", "xray:fencing-job:v1"]);
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith("xray:project-shelf:v1:")) keys.add(key);
    }

    const owners = new Set<string>();
    let conflictingMetadata = false;
    for (const key of keys) {
      const raw = storage.getItem(key);
      if (!raw) continue;
      let job: unknown;
      try { job = JSON.parse(raw); } catch { continue; }
      if (!job || typeof job !== "object") continue;
      const record = job as { id?: unknown; documents?: unknown };
      if (!isValidProjectId(record.id) || !Array.isArray(record.documents)) continue;
      for (const candidate of record.documents) {
        if (!candidate || typeof candidate !== "object" || (candidate as { id?: unknown }).id !== expected.id) continue;
        const revision = candidate as Partial<DocumentRevision>;
        if (
          revision.name !== expected.name ||
          revision.kind !== expected.kind ||
          revision.sha256 !== expected.sha256 ||
          revision.pageCount !== expected.pageCount
        ) conflictingMetadata = true;
        else owners.add(record.id);
      }
    }
    return !conflictingMetadata && owners.size === 1 && owners.has(projectId);
  } catch {
    return false;
  }
}

function isStoredPlanContent(value: unknown): value is StoredPlanContent {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<StoredPlanContent>;
  return (
    typeof record.documentId === "string" && record.documentId.length > 0 &&
    typeof record.name === "string" && record.name.length > 0 &&
    isPlanMimeType(record.kind, record.mimeType) &&
    Number.isSafeInteger(record.sizeBytes) && Number(record.sizeBytes) > 0 && Number(record.sizeBytes) <= MAX_PLAN_BYTES &&
    typeof record.sha256 === "string" && /^[a-f0-9]{64}$/.test(record.sha256) &&
    record.bytes instanceof ArrayBuffer && record.bytes.byteLength === record.sizeBytes
  );
}
