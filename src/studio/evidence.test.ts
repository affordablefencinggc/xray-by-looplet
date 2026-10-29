import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  MAX_PHOTO_BYTES,
  PhotoImportError,
  createBrowserPhotoStore,
  createMemoryPhotoStore,
  importPhotoFile,
  photoContentObjectUrl,
  verifyPhotoContent,
} from "./evidence.ts";
import { photoEvidenceSchema } from "./domain.ts";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_END = [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];

function pngBytes(size = 40): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set(PNG_SIGNATURE, 0);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  bytes.set(PNG_END, size - PNG_END.length);
  return bytes;
}

const jpegBytes = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x00, 0xff, 0xd9]);

function webpBytes(): Uint8Array {
  const bytes = new Uint8Array(20);
  bytes.set(new TextEncoder().encode("RIFF"), 0);
  new DataView(bytes.buffer).setUint32(4, bytes.byteLength - 8, true);
  bytes.set(new TextEncoder().encode("WEBPVP8X"), 8);
  return bytes;
}

function ownedBuffer(bytes: Uint8Array | readonly number[]): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

describe("photo evidence import", () => {
  it("hashes real bytes and produces matching v2 metadata/content", async () => {
    const bytes = pngBytes();
    const file = new File([ownedBuffer(bytes)], "yard.png", { type: "image/png", lastModified: 1 });
    const imported = await importPhotoFile(file, 3, "2026-09-04T01:02:03.000Z", "desktop");
    const expectedHash = createHash("sha256").update(bytes).digest("hex");

    assert.deepEqual(imported.record, {
      id: imported.content.id,
      revision: 1,
      name: "yard.png",
      mimeType: "image/png",
      sizeBytes: bytes.byteLength,
      sha256: expectedHash,
      order: 3,
      addedAt: "2026-09-04T01:02:03.000Z",
      updatedAt: "2026-09-04T01:02:03.000Z",
      capturedAt: null,
      source: "desktop",
      caption: "",
      runIds: [],
      gateIds: [],
    });
    assert.equal(imported.content.sha256, expectedHash);
    assert.equal(imported.content.name, file.name);
    assert.equal(imported.content.mimeType, file.type);
    assert.deepEqual(new Uint8Array(imported.content.bytes), bytes);
  });

  it("generates a unique ID for each import", async () => {
    const first = await importPhotoFile(
      new File([ownedBuffer(jpegBytes())], "one.jpg", { type: "image/jpeg" }),
      0,
    );
    const second = await importPhotoFile(
      new File([ownedBuffer(jpegBytes())], "two.jpg", { type: "image/jpeg" }),
      1,
    );
    assert.notEqual(first.record.id, second.record.id);
    assert.match(first.record.id, /^photo-/);
  });

  it("accepts declared WebP content with a matching RIFF/WEBP signature", async () => {
    const imported = await importPhotoFile(
      new File([ownedBuffer(webpBytes())], "wide-angle.webp", { type: "image/webp" }),
      0,
    );
    assert.equal(imported.record.mimeType, "image/webp");
    assert.equal(imported.content.mimeType, "image/webp");
  });

  it("accepts the exact 25 MiB boundary and rejects one byte beyond it before reading", async () => {
    const boundary = pngBytes(MAX_PHOTO_BYTES);
    const accepted = await importPhotoFile(
      new File([ownedBuffer(boundary)], "boundary.png", { type: "image/png" }),
      0,
    );
    assert.equal(accepted.record.sizeBytes, MAX_PHOTO_BYTES);

    let read = false;
    const oversized = {
      name: "oversized.png",
      type: "image/png",
      size: MAX_PHOTO_BYTES + 1,
      arrayBuffer: async () => {
        read = true;
        return new ArrayBuffer(0);
      },
    } as File;
    await assert.rejects(importPhotoFile(oversized, 1), (error: unknown) => {
      assert.ok(error instanceof PhotoImportError);
      return error.code === "too-large";
    });
    assert.equal(read, false);
  });

  it("fails closed for empty, unsupported, malformed, and type-mismatched files", async () => {
    await assert.rejects(
      importPhotoFile(new File([], "empty.png", { type: "image/png" }), 0),
      (error: unknown) => error instanceof PhotoImportError && error.code === "empty",
    );
    await assert.rejects(
      importPhotoFile(
        new File([ownedBuffer([0x47, 0x49, 0x46])], "image.gif", { type: "image/gif" }),
        0,
      ),
      (error: unknown) => error instanceof PhotoImportError && error.code === "unsupported",
    );
    await assert.rejects(
      importPhotoFile(
        new File([ownedBuffer(PNG_SIGNATURE)], "truncated.png", { type: "image/png" }),
        0,
      ),
      (error: unknown) => error instanceof PhotoImportError && error.code === "malformed",
    );
    await assert.rejects(
      importPhotoFile(
        new File([ownedBuffer(jpegBytes())], "disguised.png", { type: "image/png" }),
        0,
      ),
      (error: unknown) => error instanceof PhotoImportError && error.code === "type-mismatch",
    );
  });

  it("rejects invalid ordering and timestamps", async () => {
    const file = new File([ownedBuffer(pngBytes())], "site.png", { type: "image/png" });
    await assert.rejects(importPhotoFile(file, -1), /order/i);
    await assert.rejects(importPhotoFile(file, 0, "not-a-date"), /time/i);
  });
});

describe("photo content stores", () => {
  it("rehashes retrieved bytes instead of trusting stored hash metadata", async () => {
    const imported = await importPhotoFile(
      new File([ownedBuffer(pngBytes())], "verified.png", { type: "image/png" }),
      0,
    );
    assert.equal((await verifyPhotoContent(imported.content, imported.record)).status, "ready");
    const corrupted = { ...imported.content, bytes: imported.content.bytes.slice(0) };
    new Uint8Array(corrupted.bytes)[20] ^= 0xff;
    const result = await verifyPhotoContent(corrupted, imported.record);
    assert.equal(result.status, "corrupt");
    assert.match(result.message, /SHA-256/i);
    assert.equal((await verifyPhotoContent(null, imported.record)).status, "missing");
  });
  it("scopes memory CRUD and listing to the owning project", async () => {
    const imported = await importPhotoFile(
      new File([ownedBuffer(pngBytes())], "stored.png", { type: "image/png" }),
      0,
    );
    const store = createMemoryPhotoStore();
    const projectId = "photo-store-project";
    await store.put(projectId, imported.content);

    new Uint8Array(imported.content.bytes)[20] = 0xff;
    const stored = await store.get(projectId, imported.content.id);
    assert.ok(stored);
    assert.equal(stored.projectId, projectId);
    assert.notEqual(new Uint8Array(stored.bytes)[20], 0xff);
    assert.equal((await store.list(projectId)).length, 1);
    assert.equal((await store.get("another-project", imported.content.id)), null);
    assert.deepEqual(await store.list("another-project"), []);

    await store.delete("another-project", imported.content.id);
    assert.ok(await store.get(projectId, imported.content.id), "deleting through another project cannot delete the owner’s photo");
    await store.delete(projectId, imported.content.id);
    assert.equal(await store.get(projectId, imported.content.id), null);
    assert.deepEqual(await store.list(projectId), []);
  });

  it("keeps colliding photo IDs isolated and rejects content tagged for another project", async () => {
    const bytesA = pngBytes(), bytesB = pngBytes(); bytesA[20] = 11; bytesB[20] = 22;
    const [a, b, unique] = await Promise.all([
      importPhotoFile(new File([ownedBuffer(bytesA)], "a.png", { type: "image/png" }), 0),
      importPhotoFile(new File([ownedBuffer(bytesB)], "b.png", { type: "image/png" }), 0),
      importPhotoFile(new File([ownedBuffer(pngBytes())], "only-a.png", { type: "image/png" }), 1),
    ]);
    const store = createMemoryPhotoStore(), photoId = "photo-collides-across-projects";
    await store.put("project-a", { ...a.content, id: photoId });
    await store.put("project-a", unique.content);
    await store.put("project-b", { ...b.content, id: photoId });

    const aRead = await store.get("project-a", photoId), bRead = await store.get("project-b", photoId);
    assert.ok(aRead && bRead);
    assert.equal(aRead.projectId, "project-a"); assert.equal(bRead.projectId, "project-b");
    assert.equal(new Uint8Array(aRead.bytes)[20], 11); assert.equal(new Uint8Array(bRead.bytes)[20], 22);
    assert.equal(await store.get("project-b", unique.record.id), null, "a project cannot read a sibling-only photo ID");
    assert.equal((await store.list("project-a")).length, 2);
    assert.equal((await store.list("project-b")).length, 1);
    await assert.rejects(store.put("project-b", { ...aRead, id: "foreign-owner-content" }), /different project/i);

    await store.delete("project-b", photoId);
    assert.equal(await store.get("project-b", photoId), null);
    assert.equal(new Uint8Array((await store.get("project-a", photoId))!.bytes)[20], 11,
      "deleting a colliding ID in project B leaves project A’s distinct bytes intact");
  });

  it("fails clearly when browser IndexedDB is unavailable", async () => {
    if (globalThis.indexedDB) return;
    await assert.rejects(createBrowserPhotoStore().list("photo-store-project"), (error: unknown) => {
      assert.ok(error instanceof PhotoImportError);
      return error.code === "unavailable" && /unavailable/i.test(error.message);
    });
  });

  it("creates a revocable object URL for verified content", async () => {
    if (typeof URL.createObjectURL !== "function") return;
    const { content } = await importPhotoFile(
      new File([ownedBuffer(pngBytes())], "preview.png", { type: "image/png" }),
      0,
    );
    const url = photoContentObjectUrl(content);
    assert.match(url, /^blob:/);
    URL.revokeObjectURL(url);
  });
});

// F-07: the capture time a JPEG carries (EXIF DateTimeOriginal with OffsetTimeOriginal) is kept at import; nothing is guessed.
function exifJpeg(options: { dateTime?: string; offset?: string; bigEndian?: boolean }): Uint8Array {
  const le = !options.bigEndian;
  const tags: Array<[number, string]> = [];
  if (options.dateTime !== undefined) tags.push([0x9003, `${options.dateTime}\0`]);
  if (options.offset !== undefined) tags.push([0x9011, `${options.offset}\0`]);
  const exifIfdOffset = 8 + 2 + 12 + 4;
  let dataOffset = exifIfdOffset + 2 + 12 * tags.length + 4;
  const tiff: number[] = [];
  const u16 = (value: number) => (le ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff]);
  const u32 = (value: number) => (le ? [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, value >>> 24] : [value >>> 24, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]);
  tiff.push(...(le ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  tiff.push(...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(exifIfdOffset), ...u32(0));
  tiff.push(...u16(tags.length));
  const data: number[] = [];
  for (const [tag, text] of tags) {
    const bytes = [...text].map((char) => char.charCodeAt(0));
    tiff.push(...u16(tag), ...u16(2), ...u32(bytes.length), ...u32(dataOffset + data.length));
    data.push(...bytes);
  }
  tiff.push(...u32(0), ...data);
  const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  const length = payload.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, length >> 8, length & 0xff, ...payload, 0xff, 0xd9]);
}
const importJpeg = (bytes: Uint8Array) => importPhotoFile(new File([ownedBuffer(bytes)], "site.jpg", { type: "image/jpeg" }), 0, "2026-10-29T00:00:00.000Z");

describe("F-07 photo capture time", () => {
  it("keeps the EXIF capture time with its own offset, in either byte order", async () => {
    assert.equal((await importJpeg(exifJpeg({ dateTime: "2026:10:20 09:30:15", offset: "+10:00" }))).record.capturedAt, "2026-10-20T09:30:15+10:00");
    assert.equal((await importJpeg(exifJpeg({ dateTime: "2026:10:19 18:05:00", offset: "-05:00", bigEndian: true }))).record.capturedAt, "2026-10-19T18:05:00-05:00");
  });

  it("leaves the capture time unknown when the camera recorded no offset, rather than guessing a zone", async () => {
    assert.equal((await importJpeg(exifJpeg({ dateTime: "2026:10:20 09:30:15" }))).record.capturedAt, null);
  });

  it("leaves it unknown for an impossible date, a truncated block or no EXIF, and still imports the photo", async () => {
    assert.equal((await importJpeg(exifJpeg({ dateTime: "2026:02:30 09:30:15", offset: "+10:00" }))).record.capturedAt, null);
    assert.equal((await importJpeg(exifJpeg({ dateTime: "garbage", offset: "+10:00" }))).record.capturedAt, null);
    const truncated = exifJpeg({ dateTime: "2026:10:20 09:30:15", offset: "+10:00" }).slice(0, 30);
    const closed = new Uint8Array([...truncated, 0xff, 0xd9]);
    const imported = await importJpeg(closed);
    assert.equal(imported.record.capturedAt, null);
    assert.equal(imported.record.mimeType, "image/jpeg");
    assert.equal((await importJpeg(jpegBytes())).record.capturedAt, null);
  });

  // Review finding 8 (2026-10-29): an offset no clock uses (+24:00) is malformed. It leaves the capture time unknown, and the photo's
  // record stays one the project accepts, so the import is not rolled back.
  it("review finding 8: a malformed offset such as +24:00 leaves the capture time unknown and the photo still imports", async () => {
    const imported = await importJpeg(exifJpeg({ dateTime: "2026:10:20 09:30:15", offset: "+24:00" }));
    assert.equal(imported.record.capturedAt, null);
    assert.equal(photoEvidenceSchema.safeParse(imported.record).success, true, "the photo record is accepted");
    for (const offset of ["+10:60", "+15:00", "-13:00", "+99:99"]) assert.equal((await importJpeg(exifJpeg({ dateTime: "2026:10:20 09:30:15", offset }))).record.capturedAt, null, offset);
    for (const offset of ["+14:00", "-12:00", "+05:45", "+00:00"]) assert.equal((await importJpeg(exifJpeg({ dateTime: "2026:10:20 09:30:15", offset }))).record.capturedAt, `2026-10-20T09:30:15${offset}`, offset);
  });

  // Review finding 13 (2026-10-29): the hour and the minutes were bounded separately, so +14:30 and -12:30 passed. The whole offset
  // is bounded: it lies from -12:00 to +14:00, and offsets with minutes that clocks do use inside that range are kept.
  it("review finding 13: an offset beyond -12:00 to +14:00 as a whole, such as +14:30 or -12:30, leaves the capture time unknown", async () => {
    for (const offset of ["+14:30", "-12:30", "+14:01", "-12:01", "+14:59"]) {
      const imported = await importJpeg(exifJpeg({ dateTime: "2026:10:20 09:30:15", offset }));
      assert.equal(imported.record.capturedAt, null, offset);
      assert.equal(photoEvidenceSchema.safeParse(imported.record).success, true, `${offset}: the photo record is accepted`);
    }
    for (const offset of ["+05:45", "+12:45", "+13:45", "-09:30", "+09:30", "-03:30"]) {
      assert.equal((await importJpeg(exifJpeg({ dateTime: "2026:10:20 09:30:15", offset }))).record.capturedAt, `2026-10-20T09:30:15${offset}`, offset);
    }
  });
});
