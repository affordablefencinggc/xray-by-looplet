import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  MAX_PLAN_BYTES,
  MAX_PLAN_BATCH_FILES,
  MAX_PLAN_PAGES,
  PLAN_CONTENT_DB,
  PLAN_CONTENT_DB_VERSION,
  PLAN_CONTENT_LEGACY_STORE,
  PLAN_CONTENT_STORE,
  type ProjectStoredPlanContent,
  type StoredPlanContent,
} from "./documentContract.ts";
import type { DocumentRevision } from "./domain.ts";
import { useStudio } from "./store.ts";
import { sourceDrawingRevisionStatus } from "./sourceDrawingRevisionStatus.ts";
import {
  createBrowserPlanStore,
  inspectPlanBytes,
  persistImportedPlanContent,
  persistImportedPlanContents,
  PlanInspectionError,
  readVerifiedProjectPlan,
  validateImportedPlan,
} from "./documents.ts";

const encoder = new TextEncoder();
const at = "2026-09-04T00:00:00.000Z";
const testProjectId = "documents-test-project";

function bytes(value: string) {
  return encoder.encode(value);
}

function minimalPdf(pageCount = 2) {
  const pages = Array.from({ length: pageCount }, (_, index) => {
    const id = index + 3;
    return `${id} 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj`;
  });
  const kids = pages.map((_, index) => `${index + 3} 0 R`).join(" ");
  return bytes([
    "%PDF-1.4",
    "1 0 obj",
    "<< /Type /Catalog /Pages 2 0 R >>",
    "endobj",
    "2 0 obj",
    `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`,
    "endobj",
    ...pages,
    "trailer",
    "<< /Root 1 0 R >>",
    "%%EOF",
  ].join("\n"));
}

type FakePlanIndexedDb = {
  factory: IDBFactory;
  seedLegacy: (record: StoredPlanContent) => void;
  legacyRecord: (documentId: string) => StoredPlanContent | null;
  scopedRecord: (projectId: string, documentId: string) => ProjectStoredPlanContent | null;
  scopedRecordCount: () => number;
  openedVersions: number[];
};

function fakePlanIndexedDb(): FakePlanIndexedDb {
  const stores = new Map<string, Map<string, StoredPlanContent>>([
    [PLAN_CONTENT_LEGACY_STORE, new Map()],
  ]);
  const keyPaths = new Map<string, string | string[]>([[PLAN_CONTENT_LEGACY_STORE, "documentId"]]);
  const openedVersions: number[] = [];
  const projectKey = (projectId: string, documentId: string) => JSON.stringify([projectId, documentId]);
  const keyFor = (keyPath: string | string[], value: Record<string, unknown>) =>
    typeof keyPath === "string"
      ? String(value[keyPath])
      : JSON.stringify(keyPath.map((field) => value[field]));
  const database = {
    objectStoreNames: { contains: (name: string) => stores.has(name) },
    createObjectStore(name: string, options: { keyPath: string | string[] }) {
      assert.equal(name, PLAN_CONTENT_STORE, "the v2 upgrade adds only the project-scoped store");
      assert.deepEqual(options.keyPath, ["projectId", "documentId"]);
      assert.equal(stores.has(PLAN_CONTENT_LEGACY_STORE), true, "the v1 documents store must remain intact");
      const records = new Map<string, StoredPlanContent>();
      stores.set(name, records);
      keyPaths.set(name, options.keyPath);
      return {};
    },
    close() {},
    transaction(names: string | string[], mode: IDBTransactionMode) {
      const selectedStores = new Set(Array.isArray(names) ? names : [names]);
      for (const name of selectedStores) assert.equal(stores.has(name), true, `store ${name} exists`);
      const writable = mode === "readwrite";
      const workingStores = new Map<string, Map<string, StoredPlanContent>>();
      for (const name of selectedStores) {
        const original = stores.get(name)!;
        workingStores.set(name, writable ? new Map(original) : original);
      }
      let pending = 0;
      let settled = false;
      let aborted = false;
      const transaction: Record<string, unknown> = {
        error: null,
        oncomplete: null,
        onabort: null,
        onerror: null,
        abort() {
          if (settled || aborted) return;
          aborted = true;
          queueMicrotask(() => (transaction.onabort as (() => void) | null)?.());
        },
      };
      const finish = () => queueMicrotask(() => {
        if (settled || aborted || pending !== 0) return;
        settled = true;
        if (writable) {
          for (const [name, records] of workingStores) stores.set(name, records);
        }
        (transaction.oncomplete as (() => void) | null)?.();
      });
      const request = <T,>(operation: () => T) => {
        pending++;
        const result: Record<string, unknown> = { result: undefined, error: null, transaction, onsuccess: null, onerror: null };
        queueMicrotask(() => {
          if (aborted) { pending--; return; }
          try {
            result.result = operation();
            (result.onsuccess as (() => void) | null)?.();
          } catch (error) {
            result.error = error;
            transaction.error = error;
            (result.onerror as (() => void) | null)?.();
            (transaction.onerror as (() => void) | null)?.();
            (transaction.abort as () => void)();
          } finally {
            pending--;
            if (pending === 0) finish();
          }
        });
        return result;
      };
      transaction.objectStore = (storeName: string) => {
        assert.equal(selectedStores.has(storeName), true, `store ${storeName} is in this transaction`);
        const records = workingStores.get(storeName)!;
        const keyPath = keyPaths.get(storeName)!;
        return {
          get: (key: IDBValidKey) => request(() => {
            const lookup = Array.isArray(key) ? JSON.stringify(key) : String(key);
            const row = records.get(lookup);
            return row === undefined ? undefined : structuredClone(row);
          }),
          add: (row: StoredPlanContent & { projectId?: string }) => request(() => {
            const key = keyFor(keyPath, row as unknown as Record<string, unknown>);
            if (records.has(key)) throw new Error("ConstraintError");
            records.set(key, structuredClone(row));
          }),
          put: (row: StoredPlanContent & { projectId?: string }) => request(() => {
            const key = keyFor(keyPath, row as unknown as Record<string, unknown>);
            records.set(key, structuredClone(row));
          }),
          delete: (key: IDBValidKey) => request(() => {
            records.delete(Array.isArray(key) ? JSON.stringify(key) : String(key));
          }),
        };
      };
      return transaction as unknown as IDBTransaction;
    },
  };
  const factory = {
    open(name: string, version: number) {
      assert.equal(name, PLAN_CONTENT_DB);
      assert.equal(version, PLAN_CONTENT_DB_VERSION, "project-scoped storage upgrades the existing v1 database");
      openedVersions.push(version);
      const request: Record<string, unknown> = { result: null, error: null, onsuccess: null, onupgradeneeded: null, onerror: null, onblocked: null, oldVersion: 1 };
      queueMicrotask(() => {
        request.result = database;
        (request.onupgradeneeded as (() => void) | null)?.();
        (request.onsuccess as (() => void) | null)?.();
      });
      return request as unknown as IDBOpenDBRequest;
    },
  };
  return {
    factory: factory as unknown as IDBFactory,
    seedLegacy(record) { stores.get(PLAN_CONTENT_LEGACY_STORE)!.set(record.documentId, structuredClone(record)); },
    legacyRecord(documentId) {
      const value = stores.get(PLAN_CONTENT_LEGACY_STORE)!.get(documentId);
      return value === undefined ? null : structuredClone(value);
    },
    scopedRecord(projectId, documentId) {
      const value = stores.get(PLAN_CONTENT_STORE)?.get(projectKey(projectId, documentId));
      return value === undefined ? null : structuredClone(value) as ProjectStoredPlanContent;
    },
    scopedRecordCount: () => stores.get(PLAN_CONTENT_STORE)?.size ?? 0,
    openedVersions,
  };
}

/*
 * The fake starts with a v1 `documents` store and models the v2 migration by
 * preserving it while adding a compound-key `projectDocuments` store.
 */
async function withFakePlanIndexedDb<T>(run: (fake: FakePlanIndexedDb) => Promise<T>): Promise<T> {
  const fake = fakePlanIndexedDb();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: fake.factory });
  try {
    return await run(fake);
  } finally {
    if (previous) Object.defineProperty(globalThis, "indexedDB", previous);
    else Reflect.deleteProperty(globalThis, "indexedDB");
  }
}

async function withFakeLocalStorage<T>(
  entries: Record<string, string>,
  run: () => Promise<T>,
): Promise<T> {
  const values = new Map(Object.entries(entries));
  const storage = {
    get length() { return values.size; },
    key(index: number) { return [...values.keys()][index] ?? null; },
    getItem(key: string) { return values.get(key) ?? null; },
    setItem(key: string, value: string) { values.set(key, value); },
    removeItem(key: string) { values.delete(key); },
  } as Storage;
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  try {
    return await run();
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
}

async function withPausedDigest<T>(
  callToPause: number,
  run: (pause: { entered: Promise<void>; release: () => void }) => Promise<T>,
): Promise<T> {
  const originalCrypto = globalThis.crypto;
  const cryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  const originalDigest = originalCrypto.subtle.digest.bind(originalCrypto.subtle);
  let digestCount = 0;
  let markPaused!: () => void;
  let releaseDigest!: () => void;
  const entered = new Promise<void>((resolve) => { markPaused = resolve; });
  const gate = new Promise<void>((resolve) => { releaseDigest = resolve; });
  const cryptoWithPausedDigest = {
    subtle: {
      digest: async (algorithm: AlgorithmIdentifier, data: BufferSource) => {
        digestCount += 1;
        if (digestCount === callToPause) {
          markPaused();
          await gate;
        }
        return originalDigest(algorithm, data);
      },
    },
  } as unknown as Crypto;
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: cryptoWithPausedDigest });
  try {
    return await run({ entered, release: () => releaseDigest() });
  } finally {
    releaseDigest();
    if (cryptoDescriptor) Object.defineProperty(globalThis, "crypto", cryptoDescriptor);
    else Reflect.deleteProperty(globalThis, "crypto");
  }
}

function planContent(documentId: string, name: string, value: string): StoredPlanContent {
  const source = bytes(value);
  const data = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength) as ArrayBuffer;
  return {
    documentId,
    name,
    kind: "svg",
    mimeType: "image/svg+xml",
    sizeBytes: data.byteLength,
    sha256: createHash("sha256").update(source).digest("hex"),
    bytes: data,
  };
}

function planRevision(content: StoredPlanContent, overrides: Partial<DocumentRevision> = {}): DocumentRevision {
  return {
    id: content.documentId,
    name: content.name,
    kind: content.kind,
    importedAt: at,
    pageCount: 1,
    sha256: content.sha256,
    source: "web",
    ...overrides,
  };
}

function storedProject(projectId: string, revision: DocumentRevision): string {
  return JSON.stringify({ id: projectId, documents: [revision] });
}

describe("inspectPlanBytes", () => {
  it("inspects a PDF, hashes the real bytes, and counts page-tree leaves", async () => {
    const source = minimalPdf(2);
    const result = await inspectPlanBytes({ name: "boundary.PDF", bytes: source, source: "web" }, at);

    assert.equal(result.revision.kind, "pdf");
    assert.equal(result.revision.pageCount, 2);
    assert.equal(result.revision.importedAt, at);
    assert.equal(result.binary.mimeType, "application/pdf");
    assert.equal(result.binary.sizeBytes, source.byteLength);
    assert.equal(result.binary.sha256, createHash("sha256").update(source).digest("hex"));
    assert.equal(result.binary.documentId, result.revision.id);
    assert.notEqual(result.binary.bytes, source, "inspection keeps an immutable byte copy");
  });

  it("accepts minimal ASCII DXF and assigns one logical page", async () => {
    const source = bytes("0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n");
    const result = await inspectPlanBytes({ name: "site.dxf", bytes: source, source: "desktop" }, at);

    assert.equal(result.revision.kind, "dxf");
    assert.equal(result.revision.pageCount, 1);
    assert.equal(result.binary.mimeType, "application/dxf");
    assert.equal(result.binary.sha256, createHash("sha256").update(source).digest("hex"));
  });

  it("accepts minimal SVG and preserves a supplied takeoff", async () => {
    const source = bytes('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><line x2="1"/></svg>');
    const takeoff = { quantities: [] };
    const result = await inspectPlanBytes({ name: "site.svg", bytes: source, source: "web", takeoff }, at);

    assert.equal(result.revision.pageCount, 1);
    assert.equal(result.binary.mimeType, "image/svg+xml");
    assert.equal(result.takeoff, takeoff);
  });

  it("gives every import a unique document id", async () => {
    const source = minimalPdf(1);
    const first = await inspectPlanBytes({ name: "one.pdf", bytes: source, source: "web" }, at);
    const second = await inspectPlanBytes({ name: "one.pdf", bytes: source, source: "web" }, at);
    assert.notEqual(first.revision.id, second.revision.id);
  });

  it("rejects empty and unsupported files", async () => {
    await assert.rejects(
      inspectPlanBytes({ name: "empty.pdf", bytes: new Uint8Array(), source: "web" }),
      (error: unknown) => error instanceof PlanInspectionError && error.code === "empty",
    );
    await assert.rejects(
      inspectPlanBytes({ name: "model.ifc", bytes: bytes("ISO-10303-21"), source: "web" }),
      (error: unknown) => error instanceof PlanInspectionError && error.code === "unsupported",
    );
  });

  it("rejects extension/content mismatches and bad magic", async () => {
    await assert.rejects(
      inspectPlanBytes({ name: "renamed.pdf", bytes: bytes("<svg></svg>"), source: "web" }),
      (error: unknown) => error instanceof PlanInspectionError && error.code === "type-mismatch" && /SVG data/.test(error.message),
    );
    await assert.rejects(
      inspectPlanBytes({ name: "garbage.dxf", bytes: bytes("not a drawing"), source: "desktop" }),
      (error: unknown) => error instanceof PlanInspectionError && error.code === "type-mismatch",
    );
  });

  it("rejects bytes beyond the 500 MB boundary before hashing", async () => {
    const oversized = new Uint8Array(MAX_PLAN_BYTES + 1);
    await assert.rejects(
      inspectPlanBytes({ name: "huge.pdf", bytes: oversized, source: "web" }),
      (error: unknown) => error instanceof PlanInspectionError && error.code === "too-large",
    );
  });

  it("fails conservatively when a PDF page tree cannot be counted", async () => {
    const source = bytes("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF");
    await assert.rejects(
      inspectPlanBytes({ name: "uncountable.pdf", bytes: source, source: "web" }),
      (error: unknown) => error instanceof PlanInspectionError && error.code === "malformed" && /page tree/.test(error.message),
    );
  });

  it("rejects a PDF whose declared count contradicts its page tree", async () => {
    const source = new Uint8Array(minimalPdf(2));
    const text = new TextDecoder().decode(source).replace("/Count 2", "/Count 3");
    await assert.rejects(
      inspectPlanBytes({ name: "bad-count.pdf", bytes: bytes(text), source: "web" }),
      (error: unknown) => error instanceof PlanInspectionError && error.code === "malformed" && /does not match/.test(error.message),
    );
  });

  it("counts the repository's compressed and uncompressed PDF fixtures", async () => {
    const fixtures = [
      ["shed-manners-aline.pdf", 5],
      ["residential-ruffles-seeka.pdf", 24],
      ["electrical-schedule.pdf", 1],
    ] as const;
    for (const [name, expectedPages] of fixtures) {
      const path = fileURLToPath(new URL(`../../engine/fixtures/${name}`, import.meta.url));
      const plan = await inspectPlanBytes({ name, bytes: new Uint8Array(await readFile(path)), source: "web" }, at);
      assert.equal(plan.revision.pageCount, expectedPages, name);
      assert.equal(plan.revision.sha256?.length, 64, name);
    }
  });
});

describe("plan source identity protection", () => {
  it("verifies exact project bytes through a read-only lookup and never migrates legacy content", async () => {
    await withFakePlanIndexedDb(async (fake) => {
      const store = createBrowserPlanStore();
      const original = planContent("readonly-document", "readonly.svg", '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L20 0"/></svg>');
      const revision = planRevision(original);
      fake.seedLegacy(original);
      assert.equal(await store.getReadOnly!(testProjectId, revision), null);
      assert.equal(fake.scopedRecordCount(), 0, "read-only lookup must not promote an unowned v1 row");
      assert.ok(fake.legacyRecord(original.documentId), "read-only lookup must preserve the legacy row");

      await store.put(testProjectId, original);
      const verified = await readVerifiedProjectPlan(testProjectId, revision, store);
      assert.equal(verified.binary.documentId, original.documentId);
      assert.equal(verified.binary.sha256, original.sha256);
      assert.equal(fake.scopedRecordCount(), 1);
      assert.ok(fake.legacyRecord(original.documentId), "verification must not delete or rewrite the legacy row");
    });
  });

  it("accepts an identical saved source but rejects conflicting content without replacing it", async () => {
    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      const original = planContent("shared-document-id", "plan.svg", "<svg>original</svg>");
      await store.put(testProjectId, original);
      await store.put(testProjectId, structuredClone(original));

      const conflicting = planContent("shared-document-id", "plan.svg", "<svg>different</svg>");
      await assert.rejects(store.put(testProjectId, conflicting), /different plan source.*preserved/);
      const saved = await store.get(testProjectId, planRevision(original));
      assert.equal(saved?.sha256, original.sha256);
      assert.deepEqual([...new Uint8Array(saved!.bytes)], [...new Uint8Array(original.bytes)]);
      assert.equal(saved?.projectId, testProjectId);

      await assert.rejects(store.put(testProjectId, { ...original, name: "renamed.svg" }), /different plan source.*preserved/);
      const stillSaved = await store.get(testProjectId, planRevision(original));
      assert.equal(stillSaved?.name, original.name);
      assert.equal(stillSaved?.sha256, original.sha256);
    });
  });

  it("rejects mismatched revision identity and tampered imported bytes before persistence", async () => {
    const imported = await inspectPlanBytes({
      name: "identity.svg",
      bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'),
      source: "web",
    }, at);
    await validateImportedPlan(imported);
    await assert.rejects(
      validateImportedPlan({ ...imported, revision: { ...imported.revision, id: "different-document-id" } }),
      /metadata does not match/,
    );
    const tamperedBytes = new Uint8Array(imported.binary.bytes);
    tamperedBytes[0] = 0;
    const tampered = { ...imported, binary: { ...imported.binary, bytes: tamperedBytes } };
    await assert.rejects(validateImportedPlan(tampered), /file format|do not match their SHA-256 identity/);
    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      const data = tampered.binary.bytes.buffer.slice(
        tampered.binary.bytes.byteOffset,
        tampered.binary.bytes.byteOffset + tampered.binary.bytes.byteLength,
      ) as ArrayBuffer;
      await assert.rejects(store.put(testProjectId, { ...tampered.binary, bytes: data }), /do not match their SHA-256 identity/);
      assert.equal(await store.get(testProjectId, imported.revision), null);
    });
  });

  it("rejects invalid revision metadata before any plan bytes are written", async () => {
    const imported = await inspectPlanBytes({
      name: "revision.svg",
      bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'),
      source: "web",
    }, at);
    const validCadView = {
      renderer: "cad-view-v1" as const,
      pdfSha256: "a".repeat(64),
      widthPt: 100,
      heightPt: 100,
      ratio: null,
      mmPerPt: null,
      unit: "mm",
      unitBasis: "not recorded",
      unitVerified: false,
    };
    const invalidRevisions: unknown[] = [
      { ...imported.revision, importedAt: "yesterday" },
      { ...imported.revision, source: "other" },
      { ...imported.revision, cadView: { ...validCadView, pdfSha256: "bad" } },
      { ...imported.revision, cadView: validCadView },
      { ...imported.revision, pageCount: null },
      { ...imported.revision, sha256: null },
    ];

    for (const [index, revision] of invalidRevisions.entries()) {
      await withFakePlanIndexedDb(async () => {
        const store = createBrowserPlanStore();
        const rejected = { ...imported, revision: revision as typeof imported.revision };
        await assert.rejects(persistImportedPlanContent(rejected, testProjectId, store), /revision|metadata|source/i, `case ${index}`);
        assert.equal(await store.get(testProjectId, imported.revision), null, `case ${index} wrote no plan bytes`);
      });
    }
  });

  it("accepts an actual PDF at the maximum supported page-count boundary", async () => {
    const imported = await inspectPlanBytes({
      name: "maximum-page-count.pdf",
      bytes: minimalPdf(MAX_PLAN_PAGES),
      source: "web",
    }, at);
    const validated = await validateImportedPlan(imported);

    assert.equal(validated.revision.pageCount, MAX_PLAN_PAGES);
  });

  it("rejects a PDF over the page limit before any plan bytes are written", async () => {
    const imported = await inspectPlanBytes({
      name: "over-limit.pdf",
      bytes: minimalPdf(MAX_PLAN_PAGES + 1),
      source: "web",
    }, at);

    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      await assert.rejects(
        persistImportedPlanContent(imported, testProjectId, store),
        new RegExp(`exceeds the ${MAX_PLAN_PAGES}-page storage limit`),
      );
      assert.equal(await store.get(testProjectId, imported.revision), null);
    });
  });

  it("rejects a PDF revision whose page count differs from its page tree before writing", async () => {
    const imported = await inspectPlanBytes({ name: "two-pages.pdf", bytes: minimalPdf(2), source: "web" }, at);
    const forged = { ...imported, revision: { ...imported.revision, pageCount: 1 } };

    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      await assert.rejects(persistImportedPlanContent(forged, testProjectId, store), /page count does not match its source/);
      assert.equal(await store.get(testProjectId, imported.revision), null);
    });
  });

  it("snapshots revision metadata before asynchronous source verification", async () => {
    const imported = await inspectPlanBytes({
      name: "revision-snapshot.svg",
      bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'),
      source: "web",
    }, at);
    const validation = validateImportedPlan(imported);
    imported.revision.name = "mutated-after-validation.svg";
    const validated = await validation;

    assert.equal(validated.revision.name, "revision-snapshot.svg");
    assert.equal(validated.binary.name, "revision-snapshot.svg");
  });

  it("registers the verified revision snapshot when the caller mutates metadata during import", async () => {
    const previousState = useStudio.getState();
    try {
      await withFakePlanIndexedDb(async () => {
        const imported = await inspectPlanBytes({
          name: "verified-name.svg",
          bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'),
          source: "web",
        }, at);
        await withPausedDigest(1, async ({ entered, release }) => {
          const saving = useStudio.getState().importPlan(imported);
          await entered;
          imported.revision.name = "mutated-name.svg";
          release();
          await saving;
        });

        const registered = useStudio.getState().job.documents.find((document) => document.id === imported.revision.id);
        assert.equal(registered?.name, "verified-name.svg");
        assert.equal(registered?.sha256, imported.binary.sha256);
        assert.equal(useStudio.getState().activePlanBinary?.name, "verified-name.svg");
      });
    } finally {
      useStudio.setState(previousState, true);
    }
  });

  it("preserves valid DXF CAD-view metadata without confusing its generated sheet hash with the source hash", async () => {
    const imported = await inspectPlanBytes({
      name: "site.dxf",
      bytes: bytes("0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n"),
      source: "desktop",
    }, at);
    const cadView = {
      renderer: "cad-view-v1" as const,
      pdfSha256: "b".repeat(64),
      widthPt: 120,
      heightPt: 80,
      ratio: null,
      mmPerPt: null,
      unit: "mm",
      unitBasis: "drawing units",
      unitVerified: true,
    };
    const validated = await validateImportedPlan({
      ...imported,
      revision: { ...imported.revision, cadView },
    });
    assert.equal(validated.revision.cadView?.pdfSha256, cadView.pdfSha256);
    assert.notEqual(validated.revision.cadView?.pdfSha256, validated.revision.sha256);
  });

  it("stores the original byte snapshot if the caller mutates its buffer during asynchronous hashing", async () => {
    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      const content = planContent("snapshot-document-id", "plan.svg", "<svg>original snapshot</svg>");
      const originalBytes = new Uint8Array(content.bytes.slice(0));
      const save = store.put(testProjectId, content);
      new Uint8Array(content.bytes)[0] ^= 0xff;
      await save;

      const stored = await store.get(testProjectId, planRevision(content));
      assert.deepEqual([...new Uint8Array(stored!.bytes)], [...originalBytes]);
      assert.equal(stored?.sha256, createHash("sha256").update(originalBytes).digest("hex"));
    });
  });

  it("rejects a kind and MIME mismatch at the plan-content write boundary", async () => {
    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      const content = planContent("mime-document-id", "plan.svg", "<svg>mime</svg>");
      await assert.rejects(store.put(testProjectId, { ...content, mimeType: "application/pdf" }), /record is invalid/);
      assert.equal(await store.get(testProjectId, planRevision(content)), null);
    });
  });

  it("rejects bytes whose signature disagrees with the declared plan kind before writing", async () => {
    const imported = await inspectPlanBytes({
      name: "source.svg",
      bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'),
      source: "web",
    }, at);
    const forged = {
      ...imported,
      revision: { ...imported.revision, name: "claimed.pdf", kind: "pdf" as const },
      binary: { ...imported.binary, name: "claimed.pdf", kind: "pdf" as const, mimeType: "application/pdf" },
    };

    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      await assert.rejects(persistImportedPlanContent(forged, testProjectId, store), /declared file format/);
      assert.equal(await store.get(testProjectId, imported.revision), null);

      const wrongExtension = {
        ...imported,
        revision: { ...imported.revision, name: "claimed.pdf" },
        binary: { ...imported.binary, name: "claimed.pdf" },
      };
      await assert.rejects(persistImportedPlanContent(wrongExtension, testProjectId, store), /declared file format/);
      assert.equal(await store.get(testProjectId, imported.revision), null);
    });
  });

  it("rejects stale imports after the final content hash and before adding bytes", async () => {
    const previousState = useStudio.getState();
    try {
      await withFakePlanIndexedDb(async () => {
        const imported = await inspectPlanBytes({
          name: "stale-import.svg",
          bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'),
          source: "web",
        }, at);
        const store = createBrowserPlanStore();
        await withPausedDigest(2, async ({ entered, release }) => {
          const saving = useStudio.getState().importPlan(imported);
          await entered;
          useStudio.setState({ job: { ...useStudio.getState().job } });
          release();
          await assert.rejects(saving, /workbench changed while the source was checked/);
          assert.equal(await store.get(testProjectId, imported.revision), null);
        });
      });
    } finally {
      useStudio.setState(previousState, true);
    }
  });
});

describe("project-scoped plan content", () => {
  it("links a PDF revision only by explicit current project, drawing, predecessor and hash, preserving both workspaces", async () => {
    const previous = useStudio.getState();
    try {
      await withFakePlanIndexedDb(async fake => {
        useStudio.setState({ persistenceHydrated: true, persistenceRecoveryBlocked: false, projectWriteStale: false });
        const a = await inspectPlanBytes({ name: "S-101-Rev-A.pdf", bytes: minimalPdf(2), source: "web" }, at);
        const b = await inspectPlanBytes({ name: "S-101-Rev-B.pdf", bytes: minimalPdf(1), source: "web" }, at);
        await useStudio.getState().importPlans([a]);
        const { job, importPlans } = useStudio.getState();
        const original = job.sourceDrawingRegister!.drawings.at(-1)!;
        const link = { projectId: job.id, jobRevision: job.revision, drawingId: original.id,
          supersedesDocumentId: a.revision.id, sourceSha256: a.binary.sha256, revisionLabel: "Rev B" };
        await importPlans([b], link);
        const revised = useStudio.getState().job;
        assert.equal(revised.id, previous.job.id);
        assert.equal(revised.sourceDrawingRegister!.drawings.length, job.sourceDrawingRegister!.drawings.length);
        const drawing = revised.sourceDrawingRegister!.drawings.at(-1)!;
        assert.equal(drawing.id, original.id);
        assert.equal(drawing.drawingNumber, "S-101");
        assert.deepEqual(drawing.revisions.map(r => [r.revisionLabel, r.sourceSha256, r.supersedesDocumentId]), [
          ["A", a.binary.sha256, null], ["B", b.binary.sha256, a.revision.id],
        ]);
        assert.equal(sourceDrawingRevisionStatus(drawing, a.revision.id), "superseded");
        assert.equal(sourceDrawingRevisionStatus(drawing, b.revision.id), "current");
        assert.equal(revised.activeDocumentId, b.revision.id);
        assert.equal(revised.documentWorkspaces?.[a.revision.id]?.sourceSha256, a.binary.sha256);
        assert.equal(revised.documentWorkspaces?.[a.revision.id]?.calibrations.length, 2);
        assert.equal(revised.calibrations.length, 1);
        assert.equal(revised.calibrations[0].locked, false);
        assert.equal(fake.scopedRecordCount(), 2);
        const other = await inspectPlanBytes({ name: "S-101-Rev-C.pdf", bytes: minimalPdf(3), source: "web" }, at);
        await importPlans([other]);
        const separate = useStudio.getState().job;
        assert.equal(separate.id, job.id);
        assert.equal(separate.sourceDrawingRegister!.drawings.length, revised.sourceDrawingRegister!.drawings.length + 1);
        assert.equal(separate.sourceDrawingRegister!.drawings.at(-1)!.revisions[0].supersedesDocumentId, null);
      });
    } finally { useStudio.setState(previous, true); }
  });

  it("refuses stale, ambiguous or duplicate PDF revision requests before storing new bytes", async () => {
    const previous = useStudio.getState();
    try {
      await withFakePlanIndexedDb(async fake => {
        useStudio.setState({ persistenceHydrated: true, persistenceRecoveryBlocked: false, projectWriteStale: false });
        const a = await inspectPlanBytes({ name: "S-101-Rev-A.pdf", bytes: minimalPdf(2), source: "web" }, at);
        const b = await inspectPlanBytes({ name: "unrelated.pdf", bytes: minimalPdf(1), source: "web" }, at);
        const copy = await inspectPlanBytes({ name: "copy.pdf", bytes: minimalPdf(2), source: "web" }, at);
        await useStudio.getState().importPlans([a]);
        const { job, importPlans } = useStudio.getState();
        const link = { projectId: job.id, jobRevision: job.revision, drawingId: job.sourceDrawingRegister!.drawings.at(-1)!.id,
          supersedesDocumentId: a.revision.id, sourceSha256: a.binary.sha256, revisionLabel: "B" };
        for (const patch of [{projectId: "other"}, {jobRevision: job.revision - 1}, {sourceSha256: "e".repeat(64)},
          {drawingId: "other"}, {supersedesDocumentId: "other"}, {revisionLabel: "  "}, {revisionLabel: "a"}]) {
          await assert.rejects(importPlans([b], { ...link, ...patch }), /revision|drawing|project/i);
        }
        await assert.rejects(importPlans([copy], link), /already|same/i);
        await assert.rejects(importPlans([b, copy], link), /one PDF/i);
        useStudio.setState({ projectWriteStale: true });
        await assert.rejects(importPlans([b], link), /project/i);
        assert.equal(useStudio.getState().job, job);
        assert.equal(fake.scopedRecordCount(), 1);
      });
    } finally { useStudio.setState(previous, true); }
  });

  it("stores a validated multi-source import batch in one project-scoped write", async () => {
    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      const firstBytes = bytes('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><path d="M0 0"/></svg>');
      const secondBytes = bytes('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><path d="M1 1"/></svg>');
      const first = await inspectPlanBytes({ name: "north.svg", bytes: firstBytes, source: "web" }, at);
      const second = await inspectPlanBytes({ name: "south.svg", bytes: secondBytes, source: "web" }, at);

      const validated = await persistImportedPlanContents([first, second], testProjectId, store);

      assert.deepEqual(validated.map(({ revision }) => revision.id), [first.revision.id, second.revision.id]);
      assert.equal(await store.get(testProjectId, first.revision) !== null, true);
      assert.equal(await store.get(testProjectId, second.revision) !== null, true);
    });
  });

  it("registers all batch documents together and opens the last selected source", async () => {
    const previousState = useStudio.getState();
    try {
      await withFakePlanIndexedDb(async () => {
        const first = await inspectPlanBytes({
          name: "batch-first.svg",
          bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><path d="M0 0"/></svg>'),
          source: "web",
        }, at);
        const second = await inspectPlanBytes({
          name: "batch-second.svg",
          bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><path d="M1 1"/></svg>'),
          source: "web",
        }, at);
        const projectId = useStudio.getState().job.id;

        await useStudio.getState().importPlans([first, second]);

        const state = useStudio.getState();
        assert.equal(state.job.id, projectId);
        assert.equal(state.job.documents.some((document) => document.id === first.revision.id), true);
        assert.equal(state.job.documents.some((document) => document.id === second.revision.id), true);
        assert.equal(state.job.activeDocumentId, second.revision.id);
        assert.equal(state.activePlanBinary?.documentId, second.revision.id);
        assert.equal(state.activePlanProjectId, projectId);
      });
    } finally {
      useStudio.setState(previousState, true);
    }
  });

  it("leaves the whole batch unchanged when a selected ID conflicts", async () => {
    await withFakePlanIndexedDb(async (fake) => {
      const store = createBrowserPlanStore();
      const existing = await inspectPlanBytes({
        name: "existing.svg",
        bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'),
        source: "web",
      }, at);
      await persistImportedPlanContent(existing, testProjectId, store);

      const newPlan = await inspectPlanBytes({
        name: "new.svg",
        bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg"><path d="M2 2"/></svg>'),
        source: "web",
      }, at);
      const differentBytes = bytes('<svg xmlns="http://www.w3.org/2000/svg"><path d="M9 9"/></svg>');
      const conflicting = await inspectPlanBytes({ name: existing.revision.name, bytes: differentBytes, source: "web" }, at);
      const sameIdConflict = {
        ...conflicting,
        revision: { ...conflicting.revision, id: existing.revision.id },
        binary: { ...conflicting.binary, documentId: existing.revision.id },
      };

      await assert.rejects(
        persistImportedPlanContents([newPlan, sameIdConflict], testProjectId, store),
        /different plan source|No drawings were saved/i,
      );
      assert.equal(fake.scopedRecordCount(), 1, "the new first item must not remain after a later item conflicts");
      assert.equal(fake.scopedRecord(testProjectId, newPlan.revision.id), null);
      assert.equal((await store.get(testProjectId, existing.revision))?.sha256, existing.binary.sha256);
    });
  });

  it("rejects duplicate, over-count and stale batches before persisting any source", async () => {
    await withFakePlanIndexedDb(async (fake) => {
      const store = createBrowserPlanStore();
      const imported = await inspectPlanBytes({
        name: "bounded.svg",
        bytes: bytes('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'),
        source: "web",
      }, at);

      await assert.rejects(persistImportedPlanContents([imported, imported], testProjectId, store), /same source more than once/i);
      await assert.rejects(
        persistImportedPlanContents(
          Array.from({ length: MAX_PLAN_BATCH_FILES + 1 }, (_, index) => ({
            ...imported,
            revision: { ...imported.revision, id: `batch-${index}` },
            binary: { ...imported.binary, documentId: `batch-${index}` },
          })),
          testProjectId,
          store,
        ),
        /no more than/i,
      );
      await assert.rejects(
        persistImportedPlanContents([imported], testProjectId, store, () => { throw new Error("stale workbench"); }),
        /stale workbench/,
      );
      assert.equal(fake.scopedRecordCount(), 0);
    });
  });

  it("isolates different bytes that reuse a document ID across projects", async () => {
    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      const projectA = planContent("reused-document-id", "same-name.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>A</text></svg>');
      const projectB = planContent("reused-document-id", "same-name.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>B</text></svg>');

      await store.put("project-a", projectA);
      await store.put("project-b", projectB);

      const savedA = await store.get("project-a", planRevision(projectA));
      const savedB = await store.get("project-b", planRevision(projectB));
      assert.equal(savedA?.sha256, projectA.sha256);
      assert.equal(savedB?.sha256, projectB.sha256);
      assert.equal(savedA?.projectId, "project-a");
      assert.equal(savedB?.projectId, "project-b");
      assert.deepEqual(new Uint8Array(savedA!.bytes), new Uint8Array(projectA.bytes));
      assert.deepEqual(new Uint8Array(savedB!.bytes), new Uint8Array(projectB.bytes));
    });
  });

  it("rejects conflicting content within one project and preserves the first source", async () => {
    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      const original = planContent("same-project-document", "plan.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>first</text></svg>');
      const conflict = planContent("same-project-document", "plan.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>second</text></svg>');

      await store.put("project-one", original);
      await assert.rejects(store.put("project-one", conflict));

      const saved = await store.get("project-one", planRevision(original));
      assert.equal(saved?.sha256, original.sha256);
      assert.equal(saved?.projectId, "project-one");
      assert.deepEqual(new Uint8Array(saved!.bytes), new Uint8Array(original.bytes));
    });
  });

  it("removes one project's document without deleting another project's matching ID", async () => {
    await withFakePlanIndexedDb(async () => {
      const store = createBrowserPlanStore();
      const projectA = planContent("shared-document-id", "a.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>project a</text></svg>');
      const projectB = planContent("shared-document-id", "b.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>project b</text></svg>');
      await store.put("project-a", projectA);
      await store.put("project-b", projectB);

      await store.remove("project-a", projectA.documentId);

      assert.equal(await store.get("project-a", planRevision(projectA)), null);
      const savedB = await store.get("project-b", planRevision(projectB));
      assert.equal(savedB?.sha256, projectB.sha256);
      assert.deepEqual(new Uint8Array(savedB!.bytes), new Uint8Array(projectB.bytes));
    });
  });

  it("promotes an exact legacy record only for its one saved project owner", async () => {
    const legacy = planContent("legacy-document-id", "legacy.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>legacy</text></svg>');
    const expected = planRevision(legacy);
    await withFakeLocalStorage({
      "xray:fencing-job:v2": storedProject("project-from-v1", expected),
    }, async () => {
      await withFakePlanIndexedDb(async (fake) => {
        const store = createBrowserPlanStore();
        fake.seedLegacy(legacy);

        const firstRead = await store.get("project-from-v1", expected);
        const retryRead = await store.get("project-from-v1", expected);

        assert.equal(firstRead?.sha256, legacy.sha256);
        assert.equal(firstRead?.projectId, "project-from-v1");
        assert.deepEqual(new Uint8Array(firstRead!.bytes), new Uint8Array(legacy.bytes));
        assert.equal(retryRead?.sha256, legacy.sha256);
        assert.equal(retryRead?.projectId, "project-from-v1");
        assert.equal(fake.scopedRecordCount(), 1, "repeated reads must not create duplicate scoped copies");
        assert.deepEqual(fake.scopedRecord("project-from-v1", legacy.documentId)?.bytes, legacy.bytes);
        assert.deepEqual(fake.legacyRecord(legacy.documentId)?.bytes, legacy.bytes, "the v1 row remains intact after promotion");
        assert.deepEqual(fake.openedVersions, [2]);
      });
    });
  });

  it("never promotes a legacy source into copied projects that share its document ID and SHA-256", async () => {
    const legacy = planContent("shared-legacy-document", "shared.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>shared</text></svg>');
    const sourceRevision = planRevision(legacy);
    const copiedRevision = { ...sourceRevision };
    await withFakeLocalStorage({
      "xray:fencing-job:v2": storedProject("synthetic-project-b", copiedRevision),
      "xray:project-shelf:v1:synthetic-project-a": storedProject("synthetic-project-a", sourceRevision),
    }, async () => {
      await withFakePlanIndexedDb(async (fake) => {
        const store = createBrowserPlanStore();
        fake.seedLegacy(legacy);

        const result = await store.get("synthetic-project-b", copiedRevision);

        assert.equal(result, null, "a copied project cannot claim an ownerless v1 source row");
        assert.equal(fake.scopedRecordCount(), 0, "no project-scoped copy is written for ambiguous legacy ownership");
        assert.deepEqual(fake.legacyRecord(legacy.documentId)?.bytes, legacy.bytes, "ambiguous v1 bytes remain untouched");
      });
    });
  });

  it("does not promote an ownerless legacy source without an unambiguous saved project owner", async () => {
    const legacy = planContent("unowned-legacy-document", "unowned.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>unowned</text></svg>');
    const expected = planRevision(legacy);
    await withFakeLocalStorage({}, async () => {
      await withFakePlanIndexedDb(async (fake) => {
        const store = createBrowserPlanStore();
        fake.seedLegacy(legacy);

        assert.equal(await store.get("project-without-record", expected), null);
        assert.equal(fake.scopedRecordCount(), 0, "an ownerless v1 row cannot be claimed without saved ownership evidence");
        assert.deepEqual(fake.legacyRecord(legacy.documentId)?.bytes, legacy.bytes, "the v1 row remains available for safe recovery");
      });
    });
  });

  it("does not promote a legacy row when revision hash or metadata disagrees", async () => {
    const mutations: Array<[string, (revision: DocumentRevision) => DocumentRevision]> = [
      ["revision hash", (revision) => ({ ...revision, sha256: "f".repeat(64) })],
      ["revision filename", (revision) => ({ ...revision, name: "different.svg" })],
      ["revision page count", (revision) => ({ ...revision, pageCount: 2 })],
    ];

    for (const [label, mutateRevision] of mutations) {
      const legacy = planContent("legacy-mismatch-id", "legacy.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>legacy</text></svg>');
      const expected = mutateRevision(planRevision(legacy));
      await withFakeLocalStorage({
        "xray:fencing-job:v2": storedProject("project-mismatch", expected),
      }, async () => {
        await withFakePlanIndexedDb(async (fake) => {
          const store = createBrowserPlanStore();
          fake.seedLegacy(legacy);

          const result = await store.get("project-mismatch", expected);

          assert.equal(result, null, `${label} mismatch must not return legacy bytes`);
          assert.equal(fake.scopedRecordCount(), 0, `${label} mismatch must not create a scoped copy`);
          assert.equal(fake.legacyRecord(legacy.documentId)?.sha256, legacy.sha256, `${label} mismatch must retain the legacy row`);
        });
      });
    }
  });

  it("does not promote legacy bytes whose actual digest disagrees with stored metadata", async () => {
    const original = planContent("tampered-legacy-id", "legacy.svg", '<svg xmlns="http://www.w3.org/2000/svg"><text>original</text></svg>');
    const tamperedBytes = bytes('<svg xmlns="http://www.w3.org/2000/svg"><text>tampered</text></svg>');
    assert.equal(tamperedBytes.byteLength, original.sizeBytes, "fixture changes bytes without changing recorded size");
    await withFakeLocalStorage({
      "xray:fencing-job:v2": storedProject("project-tampered", planRevision(original)),
    }, async () => {
      await withFakePlanIndexedDb(async (fake) => {
        const store = createBrowserPlanStore();
        fake.seedLegacy({
          ...original,
          bytes: tamperedBytes.buffer.slice(tamperedBytes.byteOffset, tamperedBytes.byteOffset + tamperedBytes.byteLength) as ArrayBuffer,
        });

        const result = await store.get("project-tampered", planRevision(original));

        assert.equal(result, null);
        assert.equal(fake.scopedRecordCount(), 0);
        assert.equal(fake.legacyRecord(original.documentId)?.sha256, original.sha256, "a failed promotion does not delete or repair the legacy row");
        assert.deepEqual(new Uint8Array(fake.legacyRecord(original.documentId)!.bytes), tamperedBytes);
      });
    });
  });
});
