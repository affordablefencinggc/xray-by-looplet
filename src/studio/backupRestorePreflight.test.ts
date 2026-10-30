import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "./domain.ts";
import { inspectPlanBytes } from "./documents.ts";
import { importPhotoFile } from "./evidence.ts";
import { FENCING_JOB_STORAGE_KEY } from "./persistence.ts";
import { architectKey } from "./architect/persistence.ts";
import { demonstration } from "./architect/model.ts";
import { createSheetLifecycle, sheetLifecycleStorageKey, sheetSourceIdentity } from "./sheetLifecycle.ts";
import { emptyPriceBookLibrary, priceBookKey } from "./pricing/priceBooks.ts";
import { LEGACY_REFERENCE_PRICE_SHEET_KEY, referencePriceSheetKey } from "./pricing/referencePriceSheet.ts";
import { BACKUP_FORMAT, BACKUP_PREVIOUS_V2_FORMAT, backupDigest, encodeBackupBytes, emptyBackupRecords, type ProjectBackup } from "./projectBackup.ts";
import { assessBackupRestore, type BackupRestoreReadPorts } from "./backupRestorePreflight.ts";
import { modelViewRecordKey } from "./modelViewSnapshot.ts";
import { createFederationRecord, federationStorageKey } from "./modelFederation.ts";

function recordedView(projectId: string, documentId: string, sourceSha256: string, annotation: string) {
  return JSON.stringify({ schema: "xray.model-view/v3", projectId, documentId, sourceSha256,
    sceneId: "synthetic-scene", sceneSha256: "c".repeat(64),
    view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" },
    capturedAt: "2026-10-27T00:00:00.000Z", selection: "wall-a", annotation,
    camera: { projection: "perspective", position: [1, 2, 3], target: [0, 0, 0], up: [0, 1, 0], zoom: 1, near: 0.05, far: 100,
      projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
  });
}

async function fixture() {
  const plan = await inspectPlanBytes({ name: "Review.svg", bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 0"/></svg>'), source: "web" });
  const photo = await importPhotoFile(new File([new Uint8Array([255,216,255,224,0,0,255,217])], "Review.jpg", { type: "image/jpeg" }), 0);
  const target = { ...createDefaultJob(), documents: [plan.revision], activeDocumentId: plan.revision.id, photos: [photo.record] };
  const current = createDefaultJob();
  const records = emptyBackupRecords(); records.architecture = JSON.stringify(demonstration(target.id));
  records.priceBooks = JSON.stringify(emptyPriceBookLibrary(target.id));
  records.sheetMetadata = JSON.stringify([createSheetLifecycle(sheetSourceIdentity(target.id, plan.revision)!)]);
  const backup: ProjectBackup = { format: BACKUP_FORMAT, name: "Recovery review", createdAt: new Date().toISOString(), job: target, records,
    assets: [{ id: plan.binary.documentId, kind: "plan", name: plan.binary.name, mimeType: plan.binary.mimeType, sha256: plan.binary.sha256, bytesBase64: encodeBackupBytes(plan.binary.bytes.slice().buffer) },
      { id: photo.content.id, projectId: target.id, kind: "photo", name: photo.content.name, mimeType: photo.content.mimeType, sha256: photo.content.sha256, bytesBase64: encodeBackupBytes(photo.content.bytes) }] };
  const raw = new Map<string, string>([[FENCING_JOB_STORAGE_KEY, JSON.stringify(current)], ["unrelated-secret-key", "must not be read"]]);
  const planKey = (projectId: string, documentId: string) => `${projectId}:${documentId}`;
  const plans = new Map([[planKey(target.id, plan.binary.documentId), { ...plan.binary, projectId: target.id, bytes: plan.binary.bytes.slice().buffer }]]);
  const photoKey = (projectId: string, id: string) => `${projectId}:${id}`;
  const photos = new Map([[photoKey(target.id, photo.content.id), { ...photo.content, projectId: target.id }]]);
  const reads: string[] = [];
  const ports: BackupRestoreReadPorts = { currentJob: () => structuredClone(current), readLocal: key => { reads.push(key); return raw.get(key) ?? null; },
    readMaterials: async () => null, plan: async (projectId, revision) => plans.get(planKey(projectId, revision.id)) ?? null,
    photo: async (projectId, id) => photos.get(photoKey(projectId, id)) ?? null };
  return { backup, current, target, raw, plans, photos, ports, reads, plan, photo, photoKey };
}
describe("read-only backup restore impact", () => {
  it("validates originals, inventories exact addresses and leaves every byte/record untouched", async () => {
    const f = await fixture(), before = JSON.stringify([...f.raw]), planHash = await backupDigest(f.plans.get(`${f.target.id}:${f.plan.revision.id}`)!.bytes);
    const result = await assessBackupRestore(f.backup, f.ports);
    assert.equal(result.canApply, false); assert.equal(result.project.sameProject, false); assert.deepEqual(result.blockingIssues, []);
    assert.equal(result.rows.find(r => r.key === architectKey(f.target.id))?.action, "add");
    assert.equal(result.rows.find(r => r.key === `${f.target.id}:${f.plan.revision.id}`)?.action, "unchanged");
    assert.equal(result.rows.find(r => r.key === FENCING_JOB_STORAGE_KEY)?.action, "replace");
    assert.equal(JSON.stringify([...f.raw]), before); assert.equal(await backupDigest(f.plans.get(`${f.target.id}:${f.plan.revision.id}`)!.bytes), planHash);
    assert(!f.reads.includes("unrelated-secret-key")); assert.match(result.fingerprint, /^[a-f0-9]{64}$/);
  });
  it("blocks cross-project restore review when a current-project recorded view is corrupt", async () => {
    const f = await fixture();
    const current = { ...f.current, documents: [f.plan.revision], activeDocumentId: f.plan.revision.id };
    f.ports.currentJob = () => structuredClone(current);
    f.raw.set(FENCING_JOB_STORAGE_KEY, JSON.stringify(current));
    f.plans.set(`${current.id}:${f.plan.binary.documentId}`, { ...f.plan.binary, projectId: current.id, bytes: f.plan.binary.bytes.slice().buffer });
    const key = modelViewRecordKey(current.id, f.plan.revision.id, f.plan.revision.sha256!);
    f.raw.set(key, JSON.stringify({ schema: "xray.model-view/v3", projectId: current.id, documentId: "wrong-document" }));
    const result = await assessBackupRestore(f.backup, f.ports);
    assert.ok(result.blockingIssues.some(issue => issue.includes("existing recorded view failed source validation")));
    assert.equal(result.rows.find(row => row.key === key)?.scope, "current-project");
    assert.equal(result.rows.find(row => row.key === key)?.action, "conflict");
  });
  it("preserves legacy global bytes and scopes explicitly requested reference rates to the snapshot project", async () => {
    const f = await fixture();
    const legacy = JSON.stringify({ currency: "AUD", rows: [{ id: "legacy", description: "Legacy global", unit: "each", rate: "1" }] });
    const targetRates = JSON.stringify({ currency: "AUD", rows: [{ id: "target", description: "Target rate", unit: "m", rate: "2" }] });
    f.raw.set(LEGACY_REFERENCE_PRICE_SHEET_KEY, legacy);
    f.raw.set(referencePriceSheetKey(f.target.id), JSON.stringify({ currency: "USD", rows: [] }));
    f.raw.set(referencePriceSheetKey(f.current.id), JSON.stringify({ currency: "NZD", rows: [] }));
    f.backup.records.referenceRates = targetRates;
    const keep = await assessBackupRestore(f.backup, f.ports);
    const targetKey = referencePriceSheetKey(f.target.id);
    assert.equal(keep.rows.find(r => r.key === targetKey)?.scope, "target-project");
    assert.equal(keep.rows.find(r => r.key === targetKey)?.action, "preserve");
    const replace = await assessBackupRestore(f.backup, f.ports, { restoreReferenceRates: true });
    assert.equal(replace.rows.find(r => r.key === targetKey)?.action, "replace");
    assert.notEqual(keep.fingerprint, replace.fingerprint);
    assert.equal(f.raw.get(LEGACY_REFERENCE_PRICE_SHEET_KEY), legacy);
    assert.equal(f.reads.includes(LEGACY_REFERENCE_PRICE_SHEET_KEY), false);
    assert.equal(f.reads.includes(referencePriceSheetKey(f.current.id)), false);
  });
  it("shows target collisions and null-record removal without changing unrelated current-project modules", async () => {
    const f = await fixture();
    f.raw.set(architectKey(f.target.id), JSON.stringify({ ...demonstration(f.target.id), name: "Current design" }));
    f.raw.set(architectKey(f.current.id), JSON.stringify(demonstration(f.current.id)));
    f.backup.records.priceBooks = null; f.raw.set(priceBookKey(f.target.id), JSON.stringify(emptyPriceBookLibrary(f.target.id)));
    const result = await assessBackupRestore(f.backup, f.ports);
    assert.equal(result.rows.find(r => r.key === architectKey(f.target.id))?.action, "replace");
    assert.equal(result.rows.find(r => r.key === architectKey(f.current.id))?.action, "preserve");
    assert.equal(result.rows.find(r => r.key === priceBookKey(f.target.id))?.action, "remove");
  });
  it("shows recorded-view replacement and removal at exact project, drawing and source keys", async () => {
    const f = await fixture(), document = f.plan.revision, key = modelViewRecordKey(f.target.id, document.id, document.sha256!);
    const previous = recordedView(f.target.id, document.id, document.sha256!, "Current note");
    const incoming = recordedView(f.target.id, document.id, document.sha256!, "Backup note");
    f.raw.set(key, previous); f.backup.records.modelViews = JSON.stringify([incoming]);
    const replace = await assessBackupRestore(f.backup, f.ports);
    const viewRow = replace.rows.find(row => row.key === key);
    assert.equal(viewRow?.action, "replace"); assert.equal(viewRow?.scope, "target-project");
    assert.match(viewRow?.label ?? "", /recorded model view/i);
    assert.ok(f.reads.includes(key), "the review reads the exact source-bound record key");
    assert.equal(f.raw.get(key), previous, "impact review does not write a record");
    f.backup.records.modelViews = null;
    const remove = await assessBackupRestore(f.backup, f.ports);
    assert.equal(remove.rows.find(row => row.key === key)?.action, "remove");
    assert.equal(f.raw.get(key), previous, "previewing removal leaves the record in place");
  });
  it("treats omitted view lists in v2 packages as unsupported and preserves existing view records", async () => {
    const f = await fixture(), document = f.plan.revision, key = modelViewRecordKey(f.target.id, document.id, document.sha256!);
    const previous = recordedView(f.target.id, document.id, document.sha256!, "Keep this note");
    f.raw.set(key, previous); f.backup.format = BACKUP_PREVIOUS_V2_FORMAT; delete f.backup.records.modelViews; delete f.backup.records.modelIssues; delete f.backup.records.modelFederation;
    const result = await assessBackupRestore(f.backup, f.ports);
    assert.equal(result.rows.find(row => row.key === key)?.action, "unsupported");
    assert.equal(f.raw.get(key), previous);
  });
  it("shows the saved model alignment at its exact project key: replaced, removed, or unsupported for a package that omitted it", async () => {
    const f = await fixture(), key = federationStorageKey(f.target.id);
    const member = (modelId: string, scene: string) => ({ modelId, title: modelId, sourceSha256: "a".repeat(64), sceneSha256: scene.repeat(64), version: "rev A", discipline: "Architecture", units: "m" as const, origin: [0, 0, 0] as [number, number, number], rotationDeg: [0, 0, 0] as [number, number, number] });
    const saved = (at: string) => JSON.stringify(createFederationRecord(f.target.id, [member("designed", "1"), member("caroline", "2")], at));
    f.raw.set(key, saved("2026-10-01T00:00:00.000Z")); f.backup.records.modelFederation = saved("2026-10-30T00:00:00.000Z");
    const replace = await assessBackupRestore(f.backup, f.ports);
    const row = replace.rows.find(item => item.key === key);
    assert.equal(row?.action, "replace"); assert.equal(row?.scope, "target-project"); assert.match(row?.label ?? "", /model alignment/i);
    assert.ok(f.reads.includes(key), "the review reads the exact alignment key");
    f.backup.records.modelFederation = null;
    assert.equal((await assessBackupRestore(f.backup, f.ports)).rows.find(item => item.key === key)?.action, "remove");
    delete f.backup.records.modelFederation;
    const omitted = await assessBackupRestore(f.backup, f.ports);
    assert.equal(omitted.rows.find(item => item.key === key)?.action, "unsupported");
    assert.ok(omitted.warnings.some(w => /did not capture the saved model alignment/.test(w)));
    assert.equal(f.raw.get(key), saved("2026-10-01T00:00:00.000Z"), "the review wrote nothing");
  });
  it("marks legacy omitted sheet/pricing records unsupported instead of assuming deletion", async () => {
    const f = await fixture(); f.backup.format = "xray.workspace-backup/v1";
    delete f.backup.records.sheetMetadata; delete f.backup.records.priceBooks; delete f.backup.records.industryDrafts; delete f.backup.records.modelViews; delete f.backup.records.modelIssues; delete f.backup.records.modelFederation;
    const result = await assessBackupRestore(f.backup, f.ports);
    assert.equal(result.rows.find(r => r.key === priceBookKey(f.target.id))?.action, "unsupported");
    assert.equal(result.rows.find(r => r.key === sheetLifecycleStorageKey(sheetSourceIdentity(f.target.id, f.plan.revision)!))?.action, "unsupported");
    assert(result.warnings.some(w => w.includes("did not capture sheet"))); assert(result.warnings.some(w => w.includes("did not capture supplier")));
  });
  it("rejects corrupt backup originals and modules before reading any destination", async () => {
    const f = await fixture(); f.backup.assets[0].sha256 = "0".repeat(64);
    await assert.rejects(assessBackupRestore(f.backup, f.ports), /verification/); assert.equal(f.reads.length, 0);
    f.backup.assets[0].sha256 = f.plan.binary.sha256; f.backup.records.architecture = "{broken";
    await assert.rejects(assessBackupRestore(f.backup, f.ports)); assert.equal(f.reads.length, 0);
  });
  it("blocks a plan ID reused for different valid bytes, even with a truthful new stored hash", async () => {
    const f = await fixture(), key = `${f.target.id}:${f.plan.revision.id}`, existing = f.plans.get(key)!;
    const bytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>').buffer;
    f.plans.set(key, { ...existing, bytes, sizeBytes: bytes.byteLength, sha256: await backupDigest(bytes) });
    const result = await assessBackupRestore(f.backup, f.ports);
    assert.equal(result.rows.find(r => r.key === key)?.action, "conflict");
    assert(result.blockingIssues.some(e => e.includes("reused identity"))); assert.equal(f.plans.get(key)!.bytes, bytes);
  });
  it("keeps matching document IDs separate across current and target project namespaces", async () => {
    const f = await fixture(), targetContent = f.plans.get(`${f.target.id}:${f.plan.revision.id}`)!;
    const currentBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>').buffer;
    const currentHash = await backupDigest(currentBytes);
    const currentRevision = { ...f.plan.revision, name: "Current copy.svg", sha256: currentHash };
    f.current.documents = [currentRevision]; f.current.activeDocumentId = currentRevision.id;
    f.raw.set(FENCING_JOB_STORAGE_KEY, JSON.stringify(f.current));
    f.plans.set(`${f.current.id}:${currentRevision.id}`, { ...targetContent, projectId: f.current.id,
      name: currentRevision.name, sha256: currentHash, sizeBytes: currentBytes.byteLength, bytes: currentBytes });

    const result = await assessBackupRestore(f.backup, f.ports);
    assert.deepEqual(result.blockingIssues, []);
    assert.equal(result.rows.find(row => row.id === `plan:${f.current.id}:${currentRevision.id}`)?.action, "preserve");
    assert.equal(result.rows.find(row => row.id === `plan:${f.target.id}:${currentRevision.id}`)?.action, "unchanged");
    assert.notEqual(f.plans.get(`${f.current.id}:${currentRevision.id}`)!.sha256,
      f.plans.get(`${f.target.id}:${currentRevision.id}`)!.sha256);
  });
  it("checks photo metadata as well as actual bytes; a claimed hash does not conceal corruption", async () => {
    const f = await fixture(); f.photos.set(f.photoKey(f.target.id, f.photo.content.id), { ...f.photo.content, projectId: f.target.id, name: "Another photo.jpg" });
    const metadata = await assessBackupRestore(f.backup, f.ports);
    assert.equal(metadata.rows.find(r => r.key === `${f.target.id}:${f.photo.content.id}`)?.action, "conflict");
    f.photos.set(f.photoKey(f.target.id, f.photo.content.id), { ...f.photo.content, projectId: f.target.id, bytes: new Uint8Array([0,1,2]).buffer });
    const bytes = await assessBackupRestore(f.backup, f.ports);
    assert.equal(bytes.rows.find(r => r.key === `${f.target.id}:${f.photo.content.id}`)?.action, "conflict");
  });
  it("reports absent destination originals as additions without inserting them", async () => {
    const f = await fixture(); f.plans.clear(); f.photos.clear();
    const result = await assessBackupRestore(f.backup, f.ports);
    assert.equal(result.rows.filter(r => r.id.startsWith("plan:") || r.id.startsWith("photo:")).every(r => r.action === "add"), true);
    assert.equal(f.plans.size, 0); assert.equal(f.photos.size, 0);
  });
  it("blocks missing originals referenced by the current job even when the incoming backup contains them", async () => {
    const f = await fixture(); Object.assign(f.current, f.target);
    f.raw.set(FENCING_JOB_STORAGE_KEY, JSON.stringify(f.current)); f.plans.clear(); f.photos.clear();
    const result = await assessBackupRestore(f.backup, f.ports);
    assert.equal(result.project.sameProject, true);
    assert.equal(result.rows.find(r => r.id === `plan:${f.target.id}:${f.plan.revision.id}`)?.action, "conflict");
    assert.equal(result.rows.find(r => r.id === `photo:${f.target.id}:${f.photo.content.id}`)?.action, "conflict");
    assert.equal(result.blockingIssues.filter(e => e.includes("is missing; a complete before-restore backup")).length, 2);
  });
  it("checks current-job originals in their own namespace separately from the incoming project's originals", async () => {
    const f = await fixture(); f.current.documents = [{ ...f.plan.revision, name: "Current conflicting.svg" }];
    f.current.activeDocumentId = f.plan.revision.id;
    f.current.photos = [{ ...f.photo.record, sizeBytes: f.photo.record.sizeBytes + 1 }];
    f.raw.set(FENCING_JOB_STORAGE_KEY, JSON.stringify(f.current));
    const targetContent = f.plans.get(`${f.target.id}:${f.plan.revision.id}`)!;
    f.plans.set(`${f.current.id}:${f.plan.revision.id}`, { ...targetContent, projectId: f.current.id, name: "Different current source.svg" });
    const currentPhotoBytes = f.photo.content.bytes.slice(0); new Uint8Array(currentPhotoBytes)[4] ^= 1;
    f.photos.set(f.photoKey(f.current.id, f.photo.content.id), { ...f.photo.content, projectId: f.current.id,
      sha256: await backupDigest(currentPhotoBytes), bytes: currentPhotoBytes });
    const result = await assessBackupRestore(f.backup, f.ports);
    assert.equal(result.rows.find(r => r.id === `plan:${f.current.id}:${f.plan.revision.id}`)?.action, "conflict");
    assert.equal(result.rows.find(r => r.id === `plan:${f.target.id}:${f.plan.revision.id}`)?.action, "unchanged");
    assert.equal(result.rows.find(r => r.id === `photo:${f.current.id}:${f.photo.content.id}`)?.action, "conflict");
    assert.equal(result.rows.find(r => r.id === `photo:${f.target.id}:${f.photo.content.id}`)?.action, "unchanged");
    assert.equal(result.blockingIssues.filter(e => e.includes("open project's metadata")).length, 2);
  });
  it("blocks corrupt and wrong-owner destination modules while preserving their exact contents", async () => {
    const f = await fixture(); f.raw.set(architectKey(f.target.id), "{broken");
    f.raw.set(priceBookKey(f.target.id), JSON.stringify(emptyPriceBookLibrary(f.current.id)));
    const before = JSON.stringify([...f.raw]);
    const result = await assessBackupRestore(f.backup, f.ports);
    assert.equal(result.rows.find(r => r.key === architectKey(f.target.id))?.action, "conflict");
    assert.equal(result.rows.find(r => r.key === priceBookKey(f.target.id))?.action, "conflict");
    assert.equal(JSON.stringify([...f.raw]), before);
  });
  it("detects destination changes during asynchronous review", async () => {
    const f = await fixture(); let calls = 0;
    const result = await assessBackupRestore(f.backup, { ...f.ports, readMaterials: async id => id === f.target.id && ++calls > 1 ? '{"changed":true}' : null });
    assert(result.blockingIssues.some(e => e.includes("while this review")));
  });
  it("rejects an earlier fingerprint after a target value changes, and accepts an unchanged repeated review", async () => {
    const f = await fixture(); const first = await assessBackupRestore(f.backup, f.ports);
    const same = await assessBackupRestore(f.backup, f.ports, { expectedFingerprint: first.fingerprint });
    assert.equal(first.fingerprint, same.fingerprint); assert.deepEqual(same.blockingIssues, []);
    f.raw.set(priceBookKey(f.target.id), JSON.stringify({ ...emptyPriceBookLibrary(f.target.id), revision: 1 }));
    const stale = await assessBackupRestore(f.backup, f.ports, { expectedFingerprint: first.fingerprint });
    assert(stale.blockingIssues.some(e => e.includes("earlier review is stale")));
  });
  it("blocks a saved main job newer than the open workspace and storage-read failures", async () => {
    const f = await fixture(); f.raw.set(FENCING_JOB_STORAGE_KEY, JSON.stringify({ ...f.current, revision: f.current.revision + 1 }));
    const mismatch = await assessBackupRestore(f.backup, f.ports);
    assert(mismatch.blockingIssues.some(e => e.includes("differs from the saved")));
    const unreadable = await assessBackupRestore(f.backup, { ...f.ports, readMaterials: async () => { throw Error("database unavailable"); } });
    assert(unreadable.blockingIssues.some(e => e.includes("storage is unreadable")));
  });
});

it("includes industry drafts in impact fingerprints and preserves uncaptured older records", async () => {
  const f = await fixture(), key = `xray.industry-drafts.v1:${f.target.id}`;
  const draft = (revision: number) => JSON.stringify({ format: "xray.industry-drafts/1", projectId: f.target.id, revision,
    drafts: { hvac: { revision, form: { label: "Draft only" } } } });
  f.raw.set(key, draft(1));
  delete f.backup.records.industryDrafts;
  const old = await assessBackupRestore(f.backup, f.ports);
  assert.equal(old.rows.find(row => row.key === key)?.action, "unsupported");
  f.backup.records.industryDrafts = draft(2);
  const reviewed = await assessBackupRestore(f.backup, f.ports);
  assert.equal(reviewed.rows.find(row => row.key === key)?.action, "replace");
  f.raw.set(key, draft(3));
  const stale = await assessBackupRestore(f.backup, f.ports, { expectedFingerprint: reviewed.fingerprint });
  assert.ok(stale.blockingIssues.some(message => message.includes("stale")));
  assert.equal(f.raw.get(key), draft(3));
});

// ---------------------------------------------------------------- B-09, Codex A finding 9: the restore preview's words for absent records
import { readFileSync } from "node:fs";
import { restoreActionWords, restoreImpactGroups, type RestoreImpactGroup } from "./restoreImpactWords.ts";
import { bomStorageKey } from "./bomPersistence.ts";
import { createBomState, serializeBomState } from "./bomState.ts";

describe("B-09 restore preview words (Codex A finding 9)", () => {
  it("an absent record of the open project is said to have nothing saved, not to be kept, while the snapshot's same record is added", async () => {
    // The finding's own input: the open project has no saved design; the snapshot, another project, has one.
    const f = await fixture();
    const result = await assessBackupRestore(f.backup, f.ports);
    const open = result.rows.find(r => r.key === architectKey(f.current.id))!, snapshot = result.rows.find(r => r.key === architectKey(f.target.id))!;
    assert.deepEqual([open.scope, open.action, open.existing], ["current-project", "preserve", false]);
    assert.equal(open.message, "Nothing is saved here, and a restore writes nothing here.");
    assert.equal(restoreActionWords(open), "nothing saved");
    assert.deepEqual([snapshot.scope, snapshot.action, restoreActionWords(snapshot)], ["target-project", "add", "add"]);
    const absentKept = result.rows.filter(r => r.action === "preserve" && !r.existing);
    assert.ok(absentKept.length >= 9, "every module record of the open project is absent in this fixture");
    for (const row of absentKept) {
      assert.doesNotMatch(row.message, /Existing value/, row.label + ": an absent record has no existing value");
      assert.equal(restoreActionWords(row), "nothing saved", row.label);
    }
    // The same for the snapshot's project: nothing saved here and none in the package is not "Saved value matches the package exactly".
    const bomKey = bomStorageKey(f.target.id), neither = result.rows.find(r => r.key === bomKey)!;
    assert.deepEqual([neither.scope, neither.action, neither.existing, neither.incoming], ["target-project", "unchanged", false, false]);
    assert.equal(neither.message, "Nothing is saved here and the package has none; a restore writes nothing here.");
    assert.equal(restoreActionWords(neither), "nothing saved");
    const savedBom = serializeBomState(createBomState(f.target.id));
    f.raw.set(bomKey, savedBom); f.backup.records.bom = savedBom;
    const both = (await assessBackupRestore(f.backup, f.ports)).rows.find(r => r.key === bomKey)!;
    assert.deepEqual([both.action, both.message, restoreActionWords(both)], ["unchanged", "Saved value matches the package exactly.", "unchanged"]);
    f.raw.delete(bomKey); f.backup.records.bom = null;
    // A record that is saved keeps the sentence it had.
    f.raw.set(architectKey(f.current.id), JSON.stringify(demonstration(f.current.id)));
    const saved = (await assessBackupRestore(f.backup, f.ports)).rows.find(r => r.key === architectKey(f.current.id))!;
    assert.deepEqual([saved.action, saved.existing, saved.message, restoreActionWords(saved)], ["preserve", true, "Existing value remains untouched.", "preserve"]);
  });

  it("the preview groups the rows under the project they belong to, so two rows with the same label are told apart", async () => {
    const f = await fixture();
    const result = await assessBackupRestore(f.backup, f.ports);
    const groups = restoreImpactGroups(result);
    // Both fixture projects carry the default name, so the role words are what tell them apart. The name is the one the review's
    // "Current: ... / Snapshot: ..." line shows.
    assert.deepEqual(groups.map(g => [g.scope, g.heading]), [
      ["target-project", "Snapshot project: New project (what this backup restores)"],
      ["current-project", "Open project: New project (open now; it stays in the library)"],
      ["workspace", "This browser's workspace"],
    ]);
    assert.equal(groups.reduce((n, g) => n + g.rows.length, 0), result.rows.length, "every row is shown, once");
    for (const group of groups) assert.ok(group.rows.every(row => row.scope === group.scope), group.heading);
    const designs = groups.map(g => g.rows.filter(row => row.label === "Architectural design").map(row => [row.key, restoreActionWords(row)]));
    assert.deepEqual(designs, [[[architectKey(f.target.id), "add"]], [[architectKey(f.current.id), "nothing saved"]], []]);
  });

  it("a snapshot of the open project itself is one project group, and every project is its own group", () => {
    const row = (id: string, scope: RestoreImpactGroup["scope"]) => ({ id, label: id, storage: "localStorage" as const, key: id, scope, action: "add" as const, existing: false, incoming: true, message: "" });
    const project = { current: { id: "job-a", name: "Garden fence", revision: 4 }, target: { id: "job-a", name: "Garden fence", revision: 3 }, sameProject: true };
    assert.equal(restoreImpactGroups({ project: { ...project, target: { ...project.target, name: "  " } }, rows: [row("t", "target-project")] })[0].heading,
      "This project: Untitled project (open now, and what this backup restores)", "a blank name is said as Untitled project");
    const groups = restoreImpactGroups({ project, rows: [row("w", "workspace"), row("t", "target-project"), row("g", "global")] });
    assert.deepEqual(groups.map(g => [g.heading, g.rows.map(r => r.id)]), [
      ["This project: Garden fence (open now, and what this backup restores)", ["t"]],
      ["This browser's workspace", ["w"]],
      ["Every project on this device", ["g"]],
    ]);
  });

  it("the Backups screen shows each group under its heading and the action in words", () => {
    const screen = readFileSync(new URL("./BackupRestoreReview.tsx", import.meta.url), "utf8");
    assert.match(screen, /restoreImpactGroups\(review\)\.map\(group => <section key=\{group\.scope\} className="restore-impact-group" aria-label=\{group\.heading\}>/);
    assert.match(screen, /<h4>\{group\.heading\}<\/h4>/);
    assert.match(screen, /<span>\{restoreActionWords\(row\)\}<\/span>/);
    assert.doesNotMatch(screen, /<span>\{row\.action\}<\/span>/, "the raw action is not shown");
  });
});
