import { isStorageFullFailure, storageWriteFailure } from "../lib/storageFailure.ts";
import type { PhotoEvidence } from "./domain.ts";
import { z } from "zod";

/** Review finding 8: the rule the project's photo record checks capturedAt by (domain.ts isoDateTime). */
const CAPTURE_TIME = z.string().datetime({ offset: true });

export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
export const PHOTO_CONTENT_DB = "xray-photo-content-v2";
export const PHOTO_CONTENT_STORE = "project-photo-content";
export const PHOTO_CONTENT_CLAIM_STORE = "legacy-photo-claims";
export const LEGACY_PHOTO_CONTENT_DB = "xray-photo-content-v1";
export const LEGACY_PHOTO_CONTENT_STORE = "photo-content";

const SUPPORTED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type SupportedPhotoMimeType = (typeof SUPPORTED_MIME_TYPES)[number];

export type PhotoBinaryContent = {
  id: string;
  name: string;
  mimeType: SupportedPhotoMimeType;
  sha256: string;
  bytes: ArrayBuffer;
};

export type StoredPhotoContent = PhotoBinaryContent & { projectId: string };

export type PhotoContentVerification =
  | { status: "ready"; content: PhotoBinaryContent }
  | { status: "missing"; message: string }
  | { status: "corrupt"; message: string };

export interface PhotoContentStore {
  get(projectId: string, id: string, expected?: PhotoEvidence): Promise<StoredPhotoContent | null>;
  /** Explicit project open/duplication path; preflight and inspection must use get(). */
  getOrMigrateLegacy?(projectId: string, id: string, expected: PhotoEvidence): Promise<StoredPhotoContent | null>;
  put(projectId: string, content: PhotoBinaryContent | StoredPhotoContent): Promise<void>;
  /** Add only when the key is absent; conflicts are rejected for ownership-safe cleanup. */
  putNew?(projectId: string, content: PhotoBinaryContent | StoredPhotoContent): Promise<void>;
  delete(projectId: string, id: string): Promise<void>;
  list(projectId: string): Promise<StoredPhotoContent[]>;
}

export class PhotoImportError extends Error {
  readonly code:
    "empty" | "too-large" | "unsupported" | "type-mismatch" | "malformed" | "unavailable";

  constructor(code: PhotoImportError["code"], message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "PhotoImportError";
    this.code = code;
  }
}

let fallbackId = 0;

/**
 * The capture time a JPEG carries in its EXIF block: DateTimeOriginal with OffsetTimeOriginal, as an ISO time with that offset.
 * Returns null when either is missing, malformed or impossible: a time without its zone is never guessed. Reads only the bytes
 * given; nothing is fetched and the photo itself is never changed.
 */
export function readJpegCaptureTime(bytes: Uint8Array): string | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    if (marker === 0xd9 || marker === 0xda) return null;
    const length = (bytes[at + 2] << 8) | bytes[at + 3];
    if (length < 2 || at + 2 + length > bytes.length) return null;
    const start = at + 4;
    if (marker === 0xe1 && length >= 8 && String.fromCharCode(...bytes.subarray(start, start + 6)) === "Exif\0\0") {
      return captureTimeFromTiff(bytes.subarray(start + 6, at + 2 + length));
    }
    at += 2 + length;
  }
  return null;
}

function captureTimeFromTiff(tiff: Uint8Array): string | null {
  if (tiff.length < 8) return null;
  const little = tiff[0] === 0x49 && tiff[1] === 0x49;
  if (!little && !(tiff[0] === 0x4d && tiff[1] === 0x4d)) return null;
  const u16 = (offset: number) => offset + 2 > tiff.length ? null : little ? tiff[offset] | (tiff[offset + 1] << 8) : (tiff[offset] << 8) | tiff[offset + 1];
  const u32 = (offset: number) => offset + 4 > tiff.length ? null : (little
    ? (tiff[offset] | (tiff[offset + 1] << 8) | (tiff[offset + 2] << 16)) + tiff[offset + 3] * 0x1000000
    : tiff[offset] * 0x1000000 + ((tiff[offset + 1] << 16) | (tiff[offset + 2] << 8) | tiff[offset + 3]));
  if (u16(2) !== 42) return null;
  const entries = (ifd: number) => {
    const count = u16(ifd);
    if (count === null || ifd + 2 + count * 12 > tiff.length) return null;
    return Array.from({ length: count }, (_, index) => ifd + 2 + index * 12);
  };
  const ascii = (entry: number) => {
    const type = u16(entry + 2), count = u32(entry + 4);
    if (type !== 2 || count === null || count < 1 || count > 64) return null;
    const from = count <= 4 ? entry + 8 : u32(entry + 8);
    if (from === null || from + count > tiff.length) return null;
    const text = String.fromCharCode(...tiff.subarray(from, from + count));
    return text.replace(/\0+$/, "");
  };
  const ifd0 = u32(4);
  const top = ifd0 === null ? null : entries(ifd0);
  const pointer = top?.find((entry) => u16(entry) === 0x8769);
  const exifIfd = pointer === undefined ? null : u32(pointer + 8);
  const exif = exifIfd === null ? null : entries(exifIfd);
  if (!exif) return null;
  const original = exif.find((entry) => u16(entry) === 0x9003);
  const offsetTag = exif.find((entry) => u16(entry) === 0x9011);
  if (original === undefined || offsetTag === undefined) return null;
  const when = ascii(original), zone = ascii(offsetTag);
  const parts = when?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  // Review finding 8: an offset no clock uses (+24:00, +10:60) is malformed, so the time is unknown and the photo still imports.
  // Real offsets run from -12:00 to +14:00. Review finding 13: the whole offset is bounded, not the hour and the minutes apart,
  // so +14:30 and -12:30 are malformed while +05:45 and +12:45 are kept.
  const offset = zone?.match(/^([+-])(\d{2}):(\d{2})$/);
  const offsetMinutes = offset ? Number(offset[2]) * 60 + Number(offset[3]) : Number.NaN;
  if (!parts || !offset || Number(offset[3]) > 59 || !(offsetMinutes <= (offset[1] === "+" ? 14 * 60 : 12 * 60))) return null;
  const iso = `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:${parts[6]}${zone}`;
  // Reject an impossible calendar date or time (2026-02-30, 25:00) rather than letting the clock roll it over.
  const check = new Date(`${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:${parts[6]}Z`);
  if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 19) !== `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:${parts[6]}`) return null;
  return iso;
}

export async function importPhotoFile(
  file: File,
  order: number,
  now = new Date().toISOString(),
  source: "web" | "desktop" = "web",
): Promise<{ record: PhotoEvidence; content: PhotoBinaryContent }> {
  if (
    !file ||
    typeof file.name !== "string" ||
    typeof file.type !== "string" ||
    typeof file.arrayBuffer !== "function"
  ) {
    throw new PhotoImportError(
      "malformed",
      "The selected photo did not provide readable file data.",
    );
  }
  if (!file.name.trim() || file.name.length > 300) {
    throw new PhotoImportError(
      "unsupported",
      "Choose a photo with a filename between 1 and 300 characters.",
    );
  }
  if (!Number.isSafeInteger(order) || order < 0) {
    throw new PhotoImportError("malformed", "Photo order must be a non-negative integer.");
  }
  if (source !== "web" && source !== "desktop") {
    throw new PhotoImportError("unsupported", "Photo source must be web or desktop.");
  }
  if (file.size === 0) {
    throw new PhotoImportError("empty", `${file.name} is empty.`);
  }
  if (file.size > MAX_PHOTO_BYTES) {
    throw new PhotoImportError("too-large", `${file.name} exceeds the 25 MiB photo limit.`);
  }
  if (!isSupportedMimeType(file.type)) {
    throw new PhotoImportError("unsupported", `${file.name} must be a JPEG, PNG, or WebP image.`);
  }

  let rawBytes: ArrayBuffer;
  try {
    rawBytes = await file.arrayBuffer();
  } catch (error) {
    throw new PhotoImportError("malformed", `Could not read ${file.name}.`, { cause: error });
  }
  if (!(rawBytes instanceof ArrayBuffer) || rawBytes.byteLength !== file.size) {
    throw new PhotoImportError("malformed", `${file.name} returned incomplete binary content.`);
  }
  const bytes = new Uint8Array(rawBytes);
  const detectedMimeType = detectPhotoMimeType(bytes);
  if (!detectedMimeType) {
    throw new PhotoImportError(
      "malformed",
      `${file.name} does not contain a valid JPEG, PNG, or WebP signature.`,
    );
  }
  if (detectedMimeType !== file.type) {
    throw new PhotoImportError(
      "type-mismatch",
      `${file.name} declares ${file.type} but contains ${detectedMimeType} data.`,
    );
  }

  const importedAt = normaliseTimestamp(now);
  const sha256 = await sha256Hex(bytes);
  const id = createPhotoId();
  const record: PhotoEvidence = {
    id,
    revision: 1,
    name: file.name,
    mimeType: file.type,
    sizeBytes: rawBytes.byteLength,
    sha256,
    order,
    addedAt: importedAt,
    updatedAt: importedAt,
    // The time the camera recorded with its own offset, when the photo carries one; otherwise unknown.
    // The same rule the project's photo record is checked by, so a capture time can never make a valid photo be refused.
    capturedAt: (() => { const read = detectedMimeType === "image/jpeg" ? readJpegCaptureTime(bytes) : null; return read !== null && CAPTURE_TIME.safeParse(read).success ? read : null; })(),
    source,
    caption: "",
    runIds: [],
    gateIds: [],
  };
  const content: PhotoBinaryContent = {
    id,
    name: file.name,
    mimeType: detectedMimeType,
    sha256,
    bytes: rawBytes.slice(0),
  };
  return { record, content };
}

export function createMemoryPhotoStore(): PhotoContentStore {
  const contents = new Map<string, StoredPhotoContent>();
  return {
    async get(projectId, id) {
      assertProjectId(projectId);
      const content = contents.get(photoStorageKey(projectId, id));
      return content ? cloneContent(content) : null;
    },
    async getOrMigrateLegacy(projectId, id, expected) {
      assertProjectId(projectId);
      const content = contents.get(photoStorageKey(projectId, id));
      return content ? cloneContent(content) : null;
    },
    async put(projectId, content) {
      const owned = ownedPhotoContent(projectId, content);
      contents.set(photoStorageKey(projectId, owned.id), owned);
    },
    async putNew(projectId, content) {
      const owned = ownedPhotoContent(projectId, content);
      const key = photoStorageKey(projectId, owned.id);
      if (contents.has(key)) throw new Error("Photo content id already exists in this project.");
      contents.set(key, owned);
    },
    async delete(projectId, id) {
      assertProjectId(projectId);
      contents.delete(photoStorageKey(projectId, id));
    },
    async list(projectId) {
      assertProjectId(projectId);
      return [...contents.values()].filter(content => content.projectId === projectId).map(cloneContent);
    },
  };
}

export function createBrowserPhotoStore(): PhotoContentStore {
  let database: Promise<IDBDatabase> | null = null;
  let legacyDatabase: Promise<IDBDatabase> | null = null;

  const open = () => {
    if (!globalThis.indexedDB) {
      return Promise.reject(
        new PhotoImportError(
          "unavailable",
          "Photo storage is unavailable in this browser. Keep the source images and try a supported browser.",
        ),
      );
    }
    if (database) return database;
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = globalThis.indexedDB.open(PHOTO_CONTENT_DB, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(PHOTO_CONTENT_STORE)) {
          const store = request.result.createObjectStore(PHOTO_CONTENT_STORE, { keyPath: ["projectId", "id"] });
          store.createIndex("projectId", "projectId");
        }
        if (!request.result.objectStoreNames.contains(PHOTO_CONTENT_CLAIM_STORE)) {
          request.result.createObjectStore(PHOTO_CONTENT_CLAIM_STORE, { keyPath: "id" });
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
      request.onerror = () =>
        reject(
          new Error(
            `Could not open photo storage: ${request.error?.message ?? "unknown IndexedDB error"}`,
          ),
        );
      request.onblocked = () =>
        reject(
          new Error("Photo storage upgrade is blocked. Close other X-Ray tabs and try again."),
        );
    }).catch((error) => {
      database = null;
      throw error;
    });
    return database;
  };

  const openLegacy = () => {
    if (!globalThis.indexedDB) return Promise.reject(new PhotoImportError("unavailable", "Photo storage is unavailable in this browser."));
    if (legacyDatabase) return legacyDatabase;
    legacyDatabase = new Promise<IDBDatabase>((resolve, reject) => {
      const request = globalThis.indexedDB.open(LEGACY_PHOTO_CONTENT_DB, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(LEGACY_PHOTO_CONTENT_STORE))
          request.result.createObjectStore(LEGACY_PHOTO_CONTENT_STORE, { keyPath: "id" });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); legacyDatabase = null; };
        resolve(db);
      };
      request.onerror = () => reject(request.error ?? Error("Legacy photo storage could not be opened."));
      request.onblocked = () => reject(Error("Legacy photo storage is blocked by another app window."));
    }).catch(error => { legacyDatabase = null; throw error; });
    return legacyDatabase;
  };

  const readLegacy = async (id: string): Promise<PhotoBinaryContent | null> => {
    const db = await openLegacy();
    if (!db.objectStoreNames.contains(LEGACY_PHOTO_CONTENT_STORE)) return null;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(LEGACY_PHOTO_CONTENT_STORE, "readonly");
      const request = transaction.objectStore(LEGACY_PHOTO_CONTENT_STORE).get(id);
      request.onsuccess = () => {
        if (request.result === undefined) { resolve(null); return; }
        try {
          const value = request.result as Partial<PhotoBinaryContent>;
          if ("projectId" in value) { resolve(null); return; }
          assertPhotoBinaryContent(value);
          resolve(cloneBinaryContent(value as PhotoBinaryContent));
        } catch { resolve(null); }
      };
      request.onerror = () => reject(request.error ?? Error("Legacy photo content could not be read."));
      transaction.onabort = () => reject(transaction.error ?? Error("Legacy photo content read was aborted."));
    });
  };

  const deleteLegacy = async (id: string) => {
    const db = await openLegacy();
    if (!db.objectStoreNames.contains(LEGACY_PHOTO_CONTENT_STORE)) return;
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(LEGACY_PHOTO_CONTENT_STORE, "readwrite");
      transaction.objectStore(LEGACY_PHOTO_CONTENT_STORE).delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? Error("Legacy photo content could not be removed after migration."));
      transaction.onabort = () => reject(transaction.error ?? Error("Legacy photo cleanup was aborted."));
    });
  };

  const transact = async <T>(
    mode: IDBTransactionMode,
    operation: string,
    issue: (store: IDBObjectStore, setResult: (value: T) => void) => void,
  ): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      let result: T;
      let failed = false;
      const transaction = db.transaction(PHOTO_CONTENT_STORE, mode);
      const fail = () => {
        if (failed) return;
        failed = true;
        reject(
          isStorageFullFailure(transaction.error)
            ? new Error(storageWriteFailure("The photo", transaction.error))
            : new Error(`Could not ${operation} photo content: ${transaction.error?.message?.trim() || "the browser storage transaction failed"}`),
        );
      };
      transaction.onabort = fail;
      transaction.onerror = fail;
      transaction.oncomplete = () => {
        if (!failed) resolve(result);
      };
      try {
        issue(transaction.objectStore(PHOTO_CONTENT_STORE), (value) => {
          result = value;
        });
      } catch (error) {
        failed = true;
        transaction.abort();
        reject(
          new Error(
            `Could not ${operation} photo content: ${error instanceof Error ? error.message : String(error)}`,
          ),
        );
      }
    });
  };

  const migrateLegacy = async (projectId: string, content: PhotoBinaryContent): Promise<StoredPhotoContent | null> => {
    const db = await open();
    const owned = ownedPhotoContent(projectId, content);
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([PHOTO_CONTENT_STORE, PHOTO_CONTENT_CLAIM_STORE], "readwrite");
      const photos = transaction.objectStore(PHOTO_CONTENT_STORE);
      const claims = transaction.objectStore(PHOTO_CONTENT_CLAIM_STORE);
      let result: StoredPhotoContent | null = null;
      let failure: Error | null = null;
      const abort = (error: Error) => { failure = error; transaction.abort(); };
      const existing = photos.get([projectId, owned.id]);
      existing.onsuccess = () => {
        if (existing.result !== undefined) {
          try {
            assertStoredPhotoContent(projectId, existing.result);
            result = cloneContent(existing.result);
          } catch { abort(Error("Saved photo has an invalid project owner.")); }
          return;
        }
        const claim = claims.get(owned.id);
        claim.onsuccess = () => {
          if (claim.result !== undefined) return; // A previous claim, including a deletion tombstone, owns this old ID.
          claims.add({ id: owned.id, projectId, sha256: owned.sha256 });
          photos.add(owned);
          result = cloneContent(owned);
        };
        claim.onerror = () => abort(claim.error ?? Error("Legacy photo ownership could not be checked."));
      };
      existing.onerror = () => abort(existing.error ?? Error("Project photo storage could not be checked."));
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(failure ?? transaction.error ?? Error("Legacy photo migration was aborted."));
      transaction.onerror = () => {};
    });
  };

  const getStoredForProject = async (projectId: string, id: string): Promise<StoredPhotoContent | null> => {
    assertProjectId(projectId);
    return transact<StoredPhotoContent | null>("readonly", "read", (store, setResult) => {
      const request = store.get([projectId, id]);
      request.onsuccess = () => {
        if (request.result === undefined) {
          setResult(null);
          return;
        }
        try {
          assertStoredPhotoContent(projectId, request.result);
          setResult(cloneContent(request.result));
        } catch {
          request.transaction?.abort();
        }
      };
    });
  };

  return {
    async get(projectId, id) {
      // This strict read never scans localStorage or accesses the legacy global database.
      return getStoredForProject(projectId, id);
    },
    async getOrMigrateLegacy(projectId, id, expected) {
      const stored = await getStoredForProject(projectId, id);
      if (stored || expected.id !== id || expected.sha256 === null) return stored;
      // Old global rows have no owner. They are copied into a project namespace only if
      // exactly one valid saved project references this ID with matching canonical metadata.
      if (!legacyPhotoHasUniqueOwner(projectId, expected)) return null;
      const legacy = await readLegacy(id);
      if (!legacy) return null;
      const verification = await verifyPhotoContent(legacy, expected);
      if (verification.status !== "ready") return null;
      const migrated = await migrateLegacy(projectId, verification.content);
      if (!migrated) return null;
      try { await deleteLegacy(id); } catch { /* The ownership claim keeps any leftover legacy row inaccessible to other projects. */ }
      return migrated;
    },
    async put(projectId, content) {
      const owned = ownedPhotoContent(projectId, content);
      await transact<void>("readwrite", "save", (store, setResult) => {
        store.put(owned);
        setResult(undefined);
      });
    },
    async putNew(projectId, content) {
      const owned = ownedPhotoContent(projectId, content);
      await transact<void>("readwrite", "save new", (store, setResult) => {
        store.add(owned);
        setResult(undefined);
      });
    },
    async delete(projectId, id) {
      assertProjectId(projectId);
      await transact<void>("readwrite", "delete", (store, setResult) => {
        store.delete([projectId, id]);
        setResult(undefined);
      });
    },
    async list(projectId) {
      assertProjectId(projectId);
      return transact<StoredPhotoContent[]>("readonly", "list", (store, setResult) => {
        const request = store.index("projectId").getAll(projectId);
        request.onsuccess = () => {
          const values = request.result;
          try {
            values.forEach(value => assertStoredPhotoContent(projectId, value));
            setResult(values.map(cloneContent));
          } catch {
            request.transaction?.abort();
          }
        };
      });
    },
  };
}

/** Creates a preview URL. The caller must revoke it with URL.revokeObjectURL. */
export function photoContentObjectUrl(content: PhotoBinaryContent): string {
  assertPhotoBinaryContent(content);
  if (typeof URL.createObjectURL !== "function") {
    throw new PhotoImportError("unavailable", "Photo previews are unavailable in this browser.");
  }
  return URL.createObjectURL(new Blob([content.bytes.slice(0)], { type: content.mimeType }));
}

/** Verifies stored bytes against canonical durable metadata before they become usable. */
export async function verifyPhotoContent(
  content: PhotoBinaryContent | null,
  metadata: Pick<PhotoEvidence, "id" | "name" | "mimeType" | "sizeBytes" | "sha256">,
): Promise<PhotoContentVerification> {
  if (!content) {
    return {
      status: "missing",
      message: `${metadata.name} metadata exists, but its saved original is missing.`,
    };
  }
  try {
    assertPhotoBinaryContent(content);
  } catch {
    return { status: "corrupt", message: `${metadata.name} has an invalid saved content record.` };
  }
  if (metadata.sha256 === null) {
    return { status: "corrupt", message: `${metadata.name} has no canonical SHA-256 metadata.` };
  }
  if (
    content.id !== metadata.id ||
    content.name !== metadata.name ||
    content.mimeType !== metadata.mimeType ||
    content.bytes.byteLength !== metadata.sizeBytes
  ) {
    return {
      status: "corrupt",
      message: `${metadata.name} saved original does not match its canonical metadata.`,
    };
  }
  const actualSha256 = await sha256Hex(new Uint8Array(content.bytes));
  if (actualSha256 !== metadata.sha256 || actualSha256 !== content.sha256) {
    return { status: "corrupt", message: `${metadata.name} failed SHA-256 verification.` };
  }
  return { status: "ready", content: cloneBinaryContent(content) };
}

function normaliseTimestamp(now: string): string {
  const timestamp = new Date(now);
  if (!Number.isFinite(timestamp.getTime())) {
    throw new PhotoImportError("malformed", "Photo import time is invalid.");
  }
  return timestamp.toISOString();
}

function createPhotoId(): string {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return `photo-${globalThis.crypto.randomUUID()}`;
  }
  fallbackId += 1;
  return `photo-${Date.now().toString(36)}-${fallbackId.toString(36)}`;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new PhotoImportError(
      "unavailable",
      "SHA-256 verification is unavailable in this browser.",
    );
  }
  const digestInput = new Uint8Array(bytes.byteLength);
  digestInput.set(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", digestInput.buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function isSupportedMimeType(value: string): value is SupportedPhotoMimeType {
  return (SUPPORTED_MIME_TYPES as readonly string[]).includes(value);
}

function detectPhotoMimeType(bytes: Uint8Array): SupportedPhotoMimeType | null {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    bytes.at(-2) === 0xff &&
    bytes.at(-1) === 0xd9
  ) {
    return "image/jpeg";
  }

  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const pngEnd = [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
  if (
    bytes.length >= 32 &&
    pngSignature.every((byte, index) => bytes[index] === byte) &&
    bytes[12] === 0x49 &&
    bytes[13] === 0x48 &&
    bytes[14] === 0x44 &&
    bytes[15] === 0x52 &&
    pngEnd.every((byte, index) => bytes[bytes.length - pngEnd.length + index] === byte)
  ) {
    return "image/png";
  }

  if (
    bytes.length >= 16 &&
    asciiAt(bytes, 0, "RIFF") &&
    asciiAt(bytes, 8, "WEBP") &&
    ["VP8 ", "VP8L", "VP8X"].some((chunk) => asciiAt(bytes, 12, chunk)) &&
    readUint32Le(bytes, 4) === bytes.length - 8
  ) {
    return "image/webp";
  }
  return null;
}

function asciiAt(bytes: Uint8Array, offset: number, expected: string): boolean {
  return [...expected].every(
    (character, index) => bytes[offset + index] === character.charCodeAt(0),
  );
}

function readUint32Le(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function assertProjectId(projectId: string) {
  if (typeof projectId !== "string" || !projectId.trim() || projectId.length > 200)
    throw new Error("A valid project ID is required for photo storage.");
}

function photoStorageKey(projectId: string, id: string): string {
  if (typeof id !== "string" || !id.trim() || id.length > 300) throw new Error("A valid photo ID is required.");
  return JSON.stringify([projectId, id]);
}

function ownedPhotoContent(projectId: string, content: PhotoBinaryContent | StoredPhotoContent): StoredPhotoContent {
  assertProjectId(projectId);
  if ("projectId" in content && content.projectId !== projectId)
    throw new Error("Photo content belongs to a different project.");
  const owned = { ...content, projectId, bytes: content.bytes.slice(0) };
  assertStoredPhotoContent(projectId, owned);
  return owned;
}

function legacyPhotoHasUniqueOwner(projectId: string, expected: PhotoEvidence): boolean {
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
      const record = job as { id?: unknown; photos?: unknown; documentWorkspaces?: unknown };
      if (typeof record.id !== "string" || !record.id) continue;
      const photos: unknown[] = Array.isArray(record.photos) ? record.photos : [];
      if (record.documentWorkspaces && typeof record.documentWorkspaces === "object") {
        for (const workspace of Object.values(record.documentWorkspaces)) {
          if (workspace && typeof workspace === "object" && Array.isArray((workspace as { photos?: unknown }).photos))
            photos.push(...(workspace as { photos: unknown[] }).photos);
        }
      }
      for (const candidate of photos) {
        if (!candidate || typeof candidate !== "object" || (candidate as { id?: unknown }).id !== expected.id) continue;
        const photo = candidate as Partial<PhotoEvidence>;
        if (photo.name !== expected.name || photo.mimeType !== expected.mimeType || photo.sizeBytes !== expected.sizeBytes ||
          photo.sha256 !== expected.sha256) conflictingMetadata = true;
        else owners.add(record.id);
      }
    }
    return !conflictingMetadata && owners.size === 1 && owners.has(projectId);
  } catch {
    return false;
  }
}

function assertPhotoBinaryContent(value: unknown): asserts value is PhotoBinaryContent {
  if (!value || typeof value !== "object") throw new Error("the photo content record is invalid");
  const content = value as Partial<PhotoBinaryContent>;
  if (
    typeof content.id !== "string" ||
    !content.id ||
    typeof content.name !== "string" ||
    !content.name.trim() ||
    content.name.length > 300 ||
    typeof content.mimeType !== "string" ||
    !isSupportedMimeType(content.mimeType) ||
    typeof content.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(content.sha256) ||
    !(content.bytes instanceof ArrayBuffer) ||
    content.bytes.byteLength === 0 ||
    content.bytes.byteLength > MAX_PHOTO_BYTES ||
    detectPhotoMimeType(new Uint8Array(content.bytes)) !== content.mimeType
  ) {
    throw new Error("the photo content record is invalid");
  }
}

function assertStoredPhotoContent(projectId: string, value: unknown): asserts value is StoredPhotoContent {
  if (!value || typeof value !== "object") throw new Error("the photo content record is invalid");
  const content = value as Partial<StoredPhotoContent>;
  if (content.projectId !== projectId) throw new Error("the photo content record has a different project owner");
  assertPhotoBinaryContent(value);
}

function cloneContent(content: StoredPhotoContent): StoredPhotoContent {
  return { ...content, bytes: content.bytes.slice(0) };
}

function cloneBinaryContent(content: PhotoBinaryContent): PhotoBinaryContent {
  return { id: content.id, name: content.name, mimeType: content.mimeType, sha256: content.sha256, bytes: content.bytes.slice(0) };
}
