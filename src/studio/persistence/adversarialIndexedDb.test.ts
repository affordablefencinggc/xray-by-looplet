import test from "node:test";
import assert from "node:assert/strict";
import { createFakeIndexedDb, withFakeIndexedDb, type FakeIndexedDb } from "./indexedDbFake.ts";
import { restoreMaterialDatabase, saveMaterialDatabase, MATERIALS_DB } from "../projectMaterialsPersistence.ts";
import { createProjectMaterials } from "../construction/projectMaterials.ts";
import { createBrowserPlanStore, inspectPlanBytes } from "../documents.ts";
import { PLAN_CONTENT_DB, PLAN_CONTENT_STORE } from "../documentContract.ts";
import { PHOTO_CONTENT_DB, PHOTO_CONTENT_STORE, createBrowserPhotoStore, importPhotoFile, verifyPhotoContent } from "../evidence.ts";
import { SITE_LIBRARY_DB, loadSite, saveSite } from "../siteLibrary.ts";
import { STORAGE_FULL_SENTENCE } from "../../lib/storageErrors.ts";
import { isStorageFullFailure } from "../../lib/storageFailure.ts";
import { createDefaultJob } from "../domain.ts";
import { captureProjectBackup, emptyBackupRecords, type BackupCapturePort } from "../projectBackup.ts";
import { WORK_PACKET_DATABASE, listWorkPackets, readWorkEvents, saveWorkEvent } from "../assistant/workPacketStore.ts";
import { createWorkPacket } from "../assistant/workPacket.ts";
import { BACKUP_DATABASE, listProjectBackups, readProjectBackup, storeProjectBackup, updateBackupSummary } from "../projectBackupStorage.ts";

/**
 * Q-12, the other half of "every store": the stores that keep a person's work in IndexedDB (project materials, the original plan files, site photos,
 * saved sites, backups). The localStorage stores are under adversarialStores.test.ts; this file puts the IndexedDB ones under the same contract through an
 * in-memory IndexedDB (indexedDbFake.ts): loading never throws and never changes what is stored; unreadable or hostile rows are reported, not adopted and
 * not overwritten; a stale writer is refused and the newer bytes survive; a full store leaves what was stored exactly as it was and says so in words.
 */
const ID = "job-adversarial";
const OTHER = "job-someone-else";
const RAW_EXCEPTION = /Failed to execute|setItem|QuotaExceeded|exceeded the quota|quota has been exceeded|transaction was aborted/i;
const assertPlain = (text: string | null | undefined, label: string) => {
  assert.ok(text && text.trim().length > 0, `${label}: a failure has words`);
  assert.ok(!RAW_EXCEPTION.test(text), `${label}: no raw exception text: ${text}`);
  assert.ok(!/:\s*$/.test(text), `${label}: no trailing colon: ${text}`);
};
const sha256 = async (bytes: Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource)), b => b.toString(16).padStart(2, "0")).join("");

/** Values a hostile or damaged database could hold in place of a record: strings (the stores keep JSON text) and non-strings. */
const hostileValues: Array<[string, unknown]> = [
  ["not JSON at all", "this is not json {{{"],
  ["truncated JSON", '{"schema":"xray.project-materials/v1","projectId":"job-adversarial","sources":[{"id":'],
  ["an array instead of an object", "[1,2,3]"],
  ["the literal null", "null"],
  ["a future schema version", JSON.stringify({ schema: "xray.future/v99", projectId: ID, schemaVersion: 99, revision: 1 })],
  ["a prototype-pollution attempt", '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"projectId":"job-adversarial"}'],
  ["wrong field types", JSON.stringify({ schema: 1, projectId: { nested: true }, revision: "one", sources: "none" })],
  ["an empty string", ""],
  ["an 8 MB string", "x".repeat(8 * 1024 * 1024)],
  ["a number", 42],
  ["an object of the wrong shape", { projectId: 7, hostile: true }],
  ["an array object", [1, 2, 3]],
];

const rowsOf = (fake: FakeIndexedDb, db: string, store: string) => fake.rows(db, store);
const snapshot = (fake: FakeIndexedDb, db: string, store: string) => JSON.stringify(rowsOf(fake, db, store));
async function ensureDatabase(open: () => Promise<unknown>) { try { await open(); } catch { /* the database exists once the first open ran */ } }

// ---- project materials (the register of materials found on the drawings): one JSON text per project, compare-and-write in a single transaction ----
test("project materials (IndexedDB): hostile stored values are blocked, kept byte for byte, and never overwritten without a recovery copy", async () => {
  for (const [label, value] of hostileValues) {
    await withFakeIndexedDb(async (fake) => {
      await restoreMaterialDatabase(ID);
      fake.put(MATERIALS_DB, "inventories", value, ID);
      const before = snapshot(fake, MATERIALS_DB, "inventories");
      let session!: Awaited<ReturnType<typeof restoreMaterialDatabase>>;
      await assert.doesNotReject(async () => { session = await restoreMaterialDatabase(ID); }, `${label}: loading must not throw`);
      assert.equal(snapshot(fake, MATERIALS_DB, "inventories"), before, `${label}: loading changed the store`);
      assert.equal(session.blocked, true, `${label}: unreadable data must be reported, not treated as empty`);
      assert.equal(({} as Record<string, unknown>).polluted, undefined, `${label}: Object.prototype is not polluted`);
      const refused = await saveMaterialDatabase(session, { ...createProjectMaterials(ID), revision: 5 });
      assert.equal(refused.blocked, true);
      assert.equal(snapshot(fake, MATERIALS_DB, "inventories"), before, `${label}: a blocked store must not be overwritten by a save`);
      // The explicit recovery path replaces the unreadable data only after copying it aside inside the same transaction.
      const recovered = await saveMaterialDatabase(session, { ...createProjectMaterials(ID), revision: 5 }, true);
      assert.equal(recovered.error, null, `${label}: the explicit recovery save is accepted`);
      const copies = rowsOf(fake, MATERIALS_DB, "inventories").filter(r => String(r.key).startsWith(`${ID}:recovery:`));
      assert.equal(copies.length, 1, `${label}: exactly one recovery copy`);
      assert.deepEqual(copies[0].value, value === undefined ? null : value, `${label}: the recovery copy is the unreadable data, byte for byte`);
    });
  }
});

test("project materials (IndexedDB): another project's record is blocked, a stale writer is refused, and a full store changes nothing and says so in words", async () => {
  await withFakeIndexedDb(async (fake) => {
    const other = JSON.stringify(createProjectMaterials(OTHER));
    await restoreMaterialDatabase(ID);
    fake.put(MATERIALS_DB, "inventories", other, ID);
    assert.equal((await restoreMaterialDatabase(ID)).blocked, true, "another project's record under this key is blocked, not adopted");
  });
  await withFakeIndexedDb(async (fake) => {
    const first = await restoreMaterialDatabase(ID);
    const saved = await saveMaterialDatabase(first, { ...createProjectMaterials(ID), revision: 2 });
    assert.equal(saved.error, null);
    // Another window writes a newer record; this window still holds the older session.
    const newer = JSON.stringify({ ...createProjectMaterials(ID), revision: 9 });
    fake.put(MATERIALS_DB, "inventories", newer, ID);
    const stale = await saveMaterialDatabase(saved, { ...createProjectMaterials(ID), revision: 3 });
    assert.match(stale.error ?? "", /changed in another window/);
    assert.equal(rowsOf(fake, MATERIALS_DB, "inventories")[0].value, newer, "the other window's bytes survive");
  });
  await withFakeIndexedDb(async (fake) => {
    const session = await restoreMaterialDatabase(ID);
    const saved = await saveMaterialDatabase(session, { ...createProjectMaterials(ID), revision: 2 });
    const before = snapshot(fake, MATERIALS_DB, "inventories");
    fake.full = true;
    const failed = await saveMaterialDatabase(saved, { ...createProjectMaterials(ID), revision: 3 });
    assert.equal(snapshot(fake, MATERIALS_DB, "inventories"), before, "a failing write leaves the stored bytes as they were");
    assertPlain(failed.error, "project materials, full store");
    assert.ok(failed.error!.includes(STORAGE_FULL_SENTENCE), failed.error!);
    assert.equal(failed.blocked, false, "the person can try again once space is freed");
    fake.full = false;
    assert.equal((await saveMaterialDatabase(failed, { ...createProjectMaterials(ID), revision: 3 })).error, null, "once storage recovers the save works again");
  });
});

// ---- the original plan files: one row per project and document, add-only, hash-checked ----
async function planFixture(name = "Plan.svg", body = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 0"/></svg>') {
  const inspected = await inspectPlanBytes({ name, bytes: new TextEncoder().encode(body), source: "web" });
  const b = inspected.binary;
  return { revision: inspected.revision, content: { documentId: b.documentId, name: b.name, kind: b.kind, mimeType: b.mimeType, sizeBytes: b.sizeBytes, sha256: b.sha256, bytes: new Uint8Array(b.bytes).buffer as ArrayBuffer } };
}

test("plan files (IndexedDB): damaged or foreign rows read as missing, never throw, never change the store; a different file under a used id is refused", async () => {
  const plan = await planFixture();
  // The plan store keeps rows under a compound key taken from the row itself, so a damaged row is always an object that names its project and document.
  const key = { projectId: ID, documentId: plan.content.documentId };
  const rows: Array<[string, Record<string, unknown>]> = [
    ["only its key fields", { ...key }],
    ["bytes that are not an ArrayBuffer", { ...plan.content, projectId: ID, bytes: "text" }],
    ["a size that disagrees with the bytes", { ...plan.content, projectId: ID, sizeBytes: plan.content.sizeBytes + 5 }],
    ["a malformed hash", { ...plan.content, projectId: ID, sha256: "NOT-A-HASH" }],
    ["a prototype-pollution attempt", { ...key, __proto__: { polluted: "yes" }, constructor: { prototype: { polluted: "yes" } } }],
    ["wrong field types", { ...key, name: 5, kind: {}, sizeBytes: "big", sha256: [], bytes: 7 }],
  ];
  for (const [label, row] of rows) {
    await withFakeIndexedDb(async (fake) => {
      const store = createBrowserPlanStore();
      await store.put(ID, plan.content);                      // creates the database with a good row
      fake.put(PLAN_CONTENT_DB, PLAN_CONTENT_STORE, row);
      const before = snapshot(fake, PLAN_CONTENT_DB, PLAN_CONTENT_STORE);
      let got: unknown = "unset";
      await assert.doesNotReject(async () => { got = await createBrowserPlanStore().get(ID, plan.revision); }, `${label}: reading must not throw`);
      assert.equal(got, null, `${label}: a damaged row is reported as missing, not adopted`);
      assert.equal(snapshot(fake, PLAN_CONTENT_DB, PLAN_CONTENT_STORE), before, `${label}: reading changed the store`);
    });
  }
  await withFakeIndexedDb(async (fake) => {
    const store = createBrowserPlanStore();
    await store.put(ID, plan.content);
    const before = snapshot(fake, PLAN_CONTENT_DB, PLAN_CONTENT_STORE);
    const other = await planFixture("Plan.svg", '<svg xmlns="http://www.w3.org/2000/svg"><circle r="9"/></svg>');
    await assert.rejects(store.put(ID, { ...other.content, documentId: plan.content.documentId }), /different plan source|do not match|already uses/i);
    assert.equal(snapshot(fake, PLAN_CONTENT_DB, PLAN_CONTENT_STORE), before, "the saved original survives a conflicting save byte for byte");
    assert.deepEqual((await store.get(ID, plan.revision))?.sha256, plan.content.sha256);
  });
});

test("plan files (IndexedDB): a full store saves nothing, leaves what is stored, is atomic for a batch, and says so in words", async () => {
  await withFakeIndexedDb(async (fake) => {
    const store = createBrowserPlanStore();
    const one = await planFixture("One.svg", '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L1 0"/></svg>');
    const two = await planFixture("Two.svg", '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L2 0"/></svg>');
    const three = await planFixture("Three.svg", '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L3 0"/></svg>');
    await store.put(ID, one.content);
    const before = snapshot(fake, PLAN_CONTENT_DB, PLAN_CONTENT_STORE);
    fake.full = true;
    const failure = await store.put(ID, two.content).then(() => null, (error: Error) => error);
    assert.ok(failure, "the save is refused");
    assertPlain(failure!.message, "plan file, full store");
    assert.ok(failure!.message.includes(STORAGE_FULL_SENTENCE), failure!.message);
    const batch = await store.putMany!(ID, [two.content, three.content]).then(() => null, (error: Error) => error);
    assert.ok(batch, "the batch is refused");
    assertPlain(batch!.message, "plan batch, full store");
    assert.equal(snapshot(fake, PLAN_CONTENT_DB, PLAN_CONTENT_STORE), before, "no half-stored drawing: the store is exactly as it was");
    fake.full = false;
    await store.put(ID, two.content);
    assert.equal(rowsOf(fake, PLAN_CONTENT_DB, PLAN_CONTENT_STORE).length, 2, "once storage recovers the same drawing saves");
  });
});

// ---- site photos (evidence) ----
const jpeg = () => new File([new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 255, 217])], "Site.jpg", { type: "image/jpeg" });
test("site photos (IndexedDB): damaged rows are refused without throwing or changing the store, and a full store saves nothing and says so in words", async () => {
  const photo = await importPhotoFile(jpeg(), 0);
  const key = { projectId: ID, id: photo.content.id };
  const rows: Array<[string, Record<string, unknown>]> = [
    ["only its key fields", { ...key }],
    ["bytes that are not an ArrayBuffer", { ...photo.content, projectId: ID, bytes: "text" }],
    ["a mime type that is not an image", { ...photo.content, projectId: ID, mimeType: "text/html" }],
    ["a prototype-pollution attempt", { ...key, __proto__: { polluted: "yes" }, constructor: { prototype: { polluted: "yes" } } }],
  ];
  for (const [label, row] of rows) {
    await withFakeIndexedDb(async (fake) => {
      const store = createBrowserPhotoStore();
      await store.put(ID, photo.content);
      fake.put(PHOTO_CONTENT_DB, PHOTO_CONTENT_STORE, row);
      const before = snapshot(fake, PHOTO_CONTENT_DB, PHOTO_CONTENT_STORE);
      const verdict = await createBrowserPhotoStore().get(ID, photo.content.id).then(v => (v === null ? "missing" : "adopted"), () => "refused");
      assert.notEqual(verdict, "adopted", `${label}: a damaged photo row is never adopted`);
      assert.equal(({} as Record<string, unknown>).polluted, undefined, `${label}: Object.prototype is not polluted`);
      assert.equal(snapshot(fake, PHOTO_CONTENT_DB, PHOTO_CONTENT_STORE), before, `${label}: reading changed the store`);
    });
  }
  // The store hands back what it holds and the hash is checked against the project record when the photo is used: damaged bytes are refused at the read or reported corrupt there, never used.
  for (const [label, damaged] of [["bytes that are not an image", new Uint8Array([1, 2, 3, 4]).buffer], ["a hash that does not match the bytes", photo.content.bytes]] as const) {
    await withFakeIndexedDb(async (fake) => {
      const store = createBrowserPhotoStore();
      await store.put(ID, photo.content);
      fake.put(PHOTO_CONTENT_DB, PHOTO_CONTENT_STORE, { ...photo.content, projectId: ID, bytes: damaged, sha256: label.startsWith("a hash") ? "0".repeat(64) : photo.content.sha256 });
      const before = snapshot(fake, PHOTO_CONTENT_DB, PHOTO_CONTENT_STORE);
      const held = await store.get(ID, photo.content.id).then(v => v, () => "refused" as const);
      if (held !== "refused") assert.equal((await verifyPhotoContent(held, photo.record)).status, "corrupt", `${label}: reported corrupt, not used`);
      assert.equal(snapshot(fake, PHOTO_CONTENT_DB, PHOTO_CONTENT_STORE), before, `${label}: the check changed nothing`);
    });
  }
  await withFakeIndexedDb(async (fake) => {
    const store = createBrowserPhotoStore();
    await store.put(ID, photo.content);
    const before = snapshot(fake, PHOTO_CONTENT_DB, PHOTO_CONTENT_STORE);
    const second = await importPhotoFile(new File([new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 2, 0, 2, 0, 0, 255, 217])], "Second.jpg", { type: "image/jpeg" }), 1);
    fake.full = true;
    const failure = await store.put(ID, second.content).then(() => null, (error: Error) => error);
    assert.ok(failure, "the save is refused");
    assertPlain(failure!.message, "photo, full store");
    assert.ok(failure!.message.includes(STORAGE_FULL_SENTENCE), failure!.message);
    assert.equal(snapshot(fake, PHOTO_CONTENT_DB, PHOTO_CONTENT_STORE), before, "the stored photos are exactly as they were");
    fake.full = false;
    await store.put(ID, second.content);
    assert.equal((await store.list(ID)).length, 2, "once storage recovers the same photo saves");
  });
});

// ---- saved sites (3D site files) ----
test("saved sites (IndexedDB): a full store saves nothing and says so in words; damaged rows are refused with a reason and nothing changes", async () => {
  const glb = (pad = 0) => { const json = JSON.stringify({ scene: 0, scenes: [{ extras: { loopletSite: { schema: "looplet.site/v1", address: "1 Synthetic Street", center: [153, -27], coordinateSystem: { unit: "metre", verticalScale: 1 }, terrain: { source: { label: "Synthetic" } } } } }], pad: "x".repeat(pad) });
    const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4, " ")); const out = new ArrayBuffer(20 + text.length); const v = new DataView(out); v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, out.byteLength, true); v.setUint32(12, text.length, true); v.setUint32(16, 0x4e4f534a, true); new Uint8Array(out, 20).set(text); return out; };
  await withFakeIndexedDb(async (fake) => {
    const first = await saveSite(ID, { bytes: glb(), name: "First" }).then(r => r, (e: Error) => e);
    if (first instanceof Error) { assert.fail("the synthetic site file must be accepted by the real inspector: " + first.message); }
    const before = JSON.stringify([rowsOf(fake, SITE_LIBRARY_DB, "summaries"), rowsOf(fake, SITE_LIBRARY_DB, "files")]);
    fake.full = true;
    const failure = await saveSite(ID, { bytes: glb(5), name: "Second" }).then(() => null, (e: Error) => e);
    assert.ok(failure, "the save is refused");
    assertPlain(failure!.message, "site, full store");
    assert.ok(failure!.message.includes(STORAGE_FULL_SENTENCE), failure!.message);
    assert.equal(JSON.stringify([rowsOf(fake, SITE_LIBRARY_DB, "summaries"), rowsOf(fake, SITE_LIBRARY_DB, "files")]), before, "the stored sites are exactly as they were");
    fake.full = false;
    await saveSite(ID, { bytes: glb(5), name: "Second" });
    assert.equal(rowsOf(fake, SITE_LIBRARY_DB, "summaries").length, 2);
    // A damaged summary is reported with a reason and left in place.
    const summaries = rowsOf(fake, SITE_LIBRARY_DB, "summaries");
    fake.put(SITE_LIBRARY_DB, "summaries", { ...(summaries[0].value as object), sha256: "bad" });
    const damaged = JSON.stringify(rowsOf(fake, SITE_LIBRARY_DB, "summaries"));
    await assert.rejects(loadSite(ID, (summaries[0].value as { id: string }).id), /invalid|belongs to another project|incomplete|integrity/i);
    assert.equal(JSON.stringify(rowsOf(fake, SITE_LIBRARY_DB, "summaries")), damaged, "loading changed the store");
  });
});

// ---- saved project backups: a catalogue of summaries and a package per summary ----
async function backupFixture(name = "Tender issue A") {
  const job = createDefaultJob();
  const port: BackupCapturePort = { records: async () => emptyBackupRecords(), currentJob: () => job, plan: async () => null, photo: async () => null };
  return captureProjectBackup(job, name, port);
}
test("project backups (IndexedDB): damaged catalogue rows and packages are refused with a reason, a stale rename is refused, and nothing is changed or lost", async () => {
  await withFakeIndexedDb(async (fake) => {
    const summary = await storeProjectBackup(await backupFixture());
    const good = snapshot(fake, BACKUP_DATABASE, "summaries") + snapshot(fake, BACKUP_DATABASE, "packages");
    assert.equal((await listProjectBackups()).length, 1);
    assert.equal((await readProjectBackup(summary.id)).summary.id, summary.id);
    // A damaged catalogue entry is reported and everything stays in place.
    for (const [label, bad] of [["a string", "junk"], ["an empty object with a key", { id: summary.id }], ["wrong field types", { ...summary, sizeBytes: "big", revision: {} }], ["a prototype-pollution attempt", { id: summary.id, __proto__: { polluted: "yes" } }]] as const) {
      fake.put(BACKUP_DATABASE, "summaries", typeof bad === "string" ? { id: summary.id, junk: bad } : bad);
      const before = snapshot(fake, BACKUP_DATABASE, "summaries") + snapshot(fake, BACKUP_DATABASE, "packages");
      await assert.rejects(listProjectBackups(), /unreadable entry|preserved/i, label);
      await assert.rejects(readProjectBackup(summary.id), /invalid|preserved/i, label);
      assert.equal(snapshot(fake, BACKUP_DATABASE, "summaries") + snapshot(fake, BACKUP_DATABASE, "packages"), before, `${label}: reading changed the store`);
      assert.equal(({} as Record<string, unknown>).polluted, undefined);
    }
    // Restore the catalogue entry, damage the package instead.
    fake.put(BACKUP_DATABASE, "summaries", summary);
    for (const [label, bytes] of [["text that is not a backup", "{not json"], ["a number", 42], ["a package whose bytes do not match the recorded hash", (await readProjectBackup(summary.id)).serialized + " "]] as const) {
      fake.put(BACKUP_DATABASE, "packages", bytes, summary.id);
      const before = snapshot(fake, BACKUP_DATABASE, "packages");
      await assert.rejects(readProjectBackup(summary.id), () => true, label);
      assert.equal(snapshot(fake, BACKUP_DATABASE, "packages"), before, `${label}: reading changed the store`);
    }
    assert.notEqual(good, "");
  });
  await withFakeIndexedDb(async (fake) => {
    const summary = await storeProjectBackup(await backupFixture());
    // Another window renames it first; this window still holds the old summary.
    const renamed = await updateBackupSummary(summary, { name: "Renamed in the other window" });
    const before = snapshot(fake, BACKUP_DATABASE, "summaries");
    await assert.rejects(updateBackupSummary(summary, { name: "Stale rename" }), /changed in another window/);
    assert.equal(snapshot(fake, BACKUP_DATABASE, "summaries"), before, "the newer name survives byte for byte");
    assert.equal(renamed.revision, summary.revision + 1);
  });
});

// KNOWN GAP, reported to the chief: projectBackupStorage.ts and ProjectBackups.tsx are claimed by another chat (codex-b, recorded-view backups) so this change could not edit them.
// A full browser aborts the backup transaction with a quota error whose message is EMPTY, and ProjectBackups.tsx shows only error.message, so the person sees NOTHING
// (measured in the browser: the Save project backup click gives no message at all). The store itself is safe: the earlier backups are untouched and the next try works.
// When the screen is fixed (show storageWriteFailure("The backup", error)), set this to false and the plain-words check below takes over.
const BACKUP_FULL_STORE_MESSAGE_IS_BLANK = true;
test("project backups (IndexedDB): a full store saves nothing and leaves every earlier backup byte for byte; the failure is a recognisable full-store error", async () => {
  await withFakeIndexedDb(async (fake) => {
    const first = await storeProjectBackup(await backupFixture("First"));
    const before = snapshot(fake, BACKUP_DATABASE, "summaries") + snapshot(fake, BACKUP_DATABASE, "packages");
    fake.full = true;
    const failure = await storeProjectBackup(await backupFixture("Second")).then(() => null, (error: Error) => error);
    assert.ok(failure, "the save is refused");
    assert.equal(isStorageFullFailure(failure), true, "the error is recognisably a full browser");
    if (BACKUP_FULL_STORE_MESSAGE_IS_BLANK) assert.equal(failure!.message, "", "known gap: the message is blank until the backup screen translates it");
    else assertPlain(failure!.message, "backup, full store");
    assert.equal(snapshot(fake, BACKUP_DATABASE, "summaries") + snapshot(fake, BACKUP_DATABASE, "packages"), before, "earlier backups are exactly as they were");
    fake.full = false;
    await storeProjectBackup(await backupFixture("Second"));
    assert.equal((await listProjectBackups()).length, 2, "once storage recovers the same backup saves, next to the first");
    assert.equal((await readProjectBackup(first.id)).summary.name, "First");
  });
});

// ---- the assistant's governed work journal: packets and a hash-chained event log, written together or not at all ----
const snapshotOf = (projectId: string) => ({ projectId, projectName: "Synthetic project", projectRevision: 1, designRevision: null, site: null, activeDocumentId: null, page: 1, activePlanProjectId: null, activePlanSha256: null,
  documentReadiness: "unverified" as const, activeSourceIdentityReady: false, sources: [], recoveryBlocked: false });
test("assistant work journal (IndexedDB): damaged packets are refused without changing the store, a stale writer is refused, and a full store writes neither packet nor event", async () => {
  await withFakeIndexedDb(async (fake) => {
    const packet = createWorkPacket("Check the boundary", snapshotOf(ID));
    const first = await saveWorkEvent(packet, "started", { note: "one" });
    assert.equal((await listWorkPackets(ID)).length, 1);
    const good = snapshot(fake, WORK_PACKET_DATABASE, "packets") + snapshot(fake, WORK_PACKET_DATABASE, "events");
    // Another window advances the same packet; this window still holds the old one and must be refused with the newer rows intact.
    const second = await saveWorkEvent(first, "progress", { note: "two" });
    const afterSecond = snapshot(fake, WORK_PACKET_DATABASE, "packets") + snapshot(fake, WORK_PACKET_DATABASE, "events");
    await assert.rejects(saveWorkEvent(first, "stale", { note: "stale" }), /changed in another action\/window/);
    assert.equal(snapshot(fake, WORK_PACKET_DATABASE, "packets") + snapshot(fake, WORK_PACKET_DATABASE, "events"), afterSecond, "the newer rows survive byte for byte");
    assert.equal((await readWorkEvents(packet.id)).length, 2);
    // A full store writes neither the packet nor the event.
    fake.full = true;
    await assert.rejects(saveWorkEvent(second, "full", { note: "three" }));
    assert.equal(snapshot(fake, WORK_PACKET_DATABASE, "packets") + snapshot(fake, WORK_PACKET_DATABASE, "events"), afterSecond, "packet and event are both unchanged");
    fake.full = false;
    // A damaged packet row is refused with a reason (never adopted) and the store is left alone.
    fake.put(WORK_PACKET_DATABASE, "packets", { id: packet.id, projectId: ID, junk: true });
    const damaged = snapshot(fake, WORK_PACKET_DATABASE, "packets");
    await assert.rejects(listWorkPackets(ID));
    await assert.rejects(saveWorkEvent(second, "damaged", {}));
    assert.equal(snapshot(fake, WORK_PACKET_DATABASE, "packets"), damaged, "reading and a refused save changed nothing");
    assert.notEqual(good, "");
  });
});

// ---- the census: a new IndexedDB database cannot be added without being covered or classified ----
test("every IndexedDB database in the source is under this suite or classified with its reason: a new one fails this test until it is covered", async () => {
  const { existsSync, readFileSync, readdirSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const root = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const walk = (dir: string, out: string[] = []) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path, out); else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(path); } return out; };
  const sources = walk(root);
  const found = new Map<string, string[]>();
  for (const path of sources) for (const m of readFileSync(path, "utf8").matchAll(/["'`](xray-[a-z0-9-]+-v\d+)["'`]/g)) found.set(m[1], [...(found.get(m[1]) ?? []), path.slice(root.length)]);
  // Under this file's battery (hostile rows, stale writer, full store).
  const covered = new Set([MATERIALS_DB, PLAN_CONTENT_DB, PHOTO_CONTENT_DB, SITE_LIBRARY_DB, BACKUP_DATABASE, WORK_PACKET_DATABASE]);
  // Not covered here, each with the reason and a test file that must exist.
  const classified: Record<string, { reason: string; test?: string }> = {
    "xray-site-backdrops-v1": { reason: "device-local panorama and measured objects with project ownership, integrity, failed-write and deletion tests", test: "studio/siteBackdropStore.test.ts" },
    "xray-photo-content-v1": { reason: "the old global photo database is only READ, to copy a photo into the project database when exactly one saved project owns it, and then the row is deleted; it is never written", test: "studio/evidenceStore.test.ts" },
    "xray-workspace-restore-v1": { reason: "the restore journal: a restore is planned, applied and verified or rolled back from it, with its own integrity hash", test: "studio/workspaceRestore.test.ts" },
    "xray-assistant-files-v1": { reason: "files the person attached to an assistant conversation", test: "studio/assistant/attachmentFiles.test.ts" },
    "xray-chat-history-v1": { reason: "assistant conversation archives, compared by revision", test: "studio/assistant/chatHistory.test.ts" },
    "xray-assistant-context-v1": { reason: "the assistant's context log", test: "studio/assistant/contextLogStore.test.ts" },
    "xray-snapshots-v1": { reason: "project-scoped 2D/3D viewport PNG snapshots stored for the Snapshots folder (snapshotStore.ts)", test: "studio/takeoffSanityAndIfcAudit.test.ts" },
    "xray-account-quote-library-v1": { reason: "account-level offline quote templates, custom formula assemblies, and shared price books validated with strict Zod schemas on read/write (quoteTemplates.ts)", test: "studio/pricing/quoteTemplates.test.ts" },
    "xray-present-scenes-v1": { reason: "project-scoped Present Mode saved camera scenes validated with strict Zod schemas and non-destructive hostile-byte handling (presentMode.ts)", test: "studio/presentMode.test.ts" },
    "xray-collaboration-pins-v1": { reason: "project-scoped 2D/3D approval tags and threaded staff/client review comments validated with strict Zod schemas and hostile-byte protection (collaborationPins.ts)", test: "studio/collaborationPins.test.ts" },
    "xray-workspace-modules-v1": { reason: "IDB-backed cache for priceBooks and exportLog with readback verification, >150 KB / inactive-project offloading, and non-destructive corrupt-byte preservation (moduleIdbCache.ts)", test: "studio/architect/architectIdb.test.ts" },
    "xray-fencing-candidates-v1": { reason: "not a database: the identifier of the candidate fencing recipe set (fencingRecipes.ts)" },
    "xray-construction-runtime-v1": { reason: "an isolated construction runtime that nothing in the application imports (asserted below); it never reads or writes the project's own stores" },
  };
  // The honest gap: data stores with no standing battery yet. Each leaves this list by getting an adapter above.
  const notYetCovered = new Set<string>(["xray-ncc-library-v1"]);
  for (const listed of [...notYetCovered, ...Object.keys(classified), ...covered]) assert.ok(found.has(listed), `${listed} is listed here but no longer exists in the source: remove it from the list`);
  for (const [name, { test }] of Object.entries(classified)) if (test) assert.ok(existsSync(join(root, test)), `${name}: its covering test ${test} must exist`);
  const uncovered = [...found.keys()].filter(name => !covered.has(name) && !(name in classified) && !notYetCovered.has(name));
  assert.deepEqual(uncovered, [], "an IndexedDB database has no adversarial adapter and is not classified: " + uncovered.join(", "));
  // The classification of the construction runtime is only true while nothing outside it imports it.
  const importers = sources.filter(path => !path.includes(join("construction", "runtime")) && /construction\/runtime/.test(readFileSync(path, "utf8")));
  assert.deepEqual(importers.map(path => path.slice(root.length)), [], "xray-construction-runtime-v1 is classified as not wired into the app; it is now imported, so give it an adapter");
});

void createFakeIndexedDb; void ensureDatabase; void sha256;
