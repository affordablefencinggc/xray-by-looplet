import { test } from "node:test";
import assert from "node:assert/strict";
import { executeWorkspaceRestore, type RestoreOperation, type RestorePorts, type RestoreMutation } from "./workspaceRestore.ts";
import { planRestoreMutations, validateRestorePlan } from "./workspaceRestorePlan.ts";
import { createDefaultJob } from "./domain.ts";
import { BACKUP_FORMAT, BACKUP_PREVIOUS_FORMAT, BACKUP_PREVIOUS_V2_FORMAT, emptyBackupRecords, type ProjectBackup } from "./projectBackup.ts";
import { FENCING_JOB_STORAGE_KEY } from "./persistence.ts";
import { emptyRegistry, PROJECT_REGISTRY_KEY, serializeRegistry, shelfKey, summarize } from "./projectRegistry.ts";
import { LEGACY_REFERENCE_PRICE_SHEET_KEY, referencePriceSheetKey } from "./pricing/referencePriceSheet.ts";
import { modelViewRecordKey } from "./modelViewSnapshot.ts";
import { parseStoredModelViewRecord } from "./modelViewSnapshot.ts";
import { createModelIssue, modelIssueArchive, modelIssueStorageKey } from "./modelIssues.ts";
import { createFederationRecord, federationStorageKey } from "./modelFederation.ts";
import { bcfIssueStorageKey, createBcfIssue, saveBcfIssues } from "./architect/bcfExchange.ts";
import { createLot412BenchmarkDraft, siteSurveyStorageKey } from "./architect/siteSurvey.ts";
import { demonstration } from "./architect/model.ts";
import { inspectPlanBytes } from "./documents.ts";
import { encodeBackupBytes } from "./projectBackup.ts";
import { priceBookKey } from "./pricing/priceBooks.ts";
import { sheetLifecycleStorageKey, sheetSourceIdentity } from "./sheetLifecycle.ts";

function harness() {
  const mutations: RestoreMutation[] = [
    { storage: "local", key: "module", label: "Design", before: "old", after: "new" },
    { storage: "materials", key: "materials", label: "Materials", before: null, after: "new materials" },
    { storage: "local", key: "removed", label: "Removed module", before: "old module", after: null },
    { storage: "local", key: "active", label: "Active project", before: "old job", after: "new job" },
  ];
  const values = new Map(mutations.map(v => [v.key, v.before]));
  let saved: RestoreOperation = { schema: "xray.restore/v1", id: crypto.randomUUID(), revision: 1, createdAt: new Date().toISOString(),
    phase: "requested", backup: "verified package", expectedFingerprint: "a".repeat(64), restoreReferenceRates: false, progress: 0, message: "" };
  const phases: string[] = [], writes: string[] = [];
  const ports: RestorePorts = {
    prepare: async () => ({ mutations, recoveryBackupId: crypto.randomUUID(), targetId: "target", targetName: "Target" }),
    read: async v => values.get(v.key) ?? null,
    compareWrite: async (v, expected, next) => { assert.equal(values.get(v.key) ?? null, expected); values.set(v.key, next); writes.push(v.key); },
    ensureAssets: async () => { phases.push("assets"); }, verifyAssets: async () => { phases.push("verify assets"); },
    journal: async (next, expected) => { assert.equal(saved.revision, expected); saved = structuredClone(next); phases.push(next.phase); },
  };
  return { mutations, values, ports, phases, writes, saved: () => structuredClone(saved), setSaved: (v: RestoreOperation) => { saved = structuredClone(v); } };
}
test("durable restore orders recovery plan, originals, module writes, active project and commit", async () => {
  const h = harness(), result = await executeWorkspaceRestore(h.saved(), h.ports);
  assert.equal(result.phase, "verified"); assert.deepEqual(h.writes, h.mutations.map(v => v.key));
  assert.deepEqual(h.phases.slice(0, 3), ["prepared", "assets", "writing"]);
  assert.deepEqual(h.phases.slice(-3), ["verify assets", "committed", "verified"]);
  for (const item of h.mutations) assert.equal(h.values.get(item.key), item.after);
});
for (let failAt = 0; failAt < 4; failAt++) test(`write failure ${failAt + 1} rolls back exact before-images including absent records`, async () => {
  const h = harness(), write = h.ports.compareWrite; let calls = 0;
  h.ports.compareWrite = async (...args) => { if (calls++ === failAt) throw Error("Injected write failure"); await write(...args); };
  const result = await executeWorkspaceRestore(h.saved(), h.ports);
  assert.equal(result.phase, "rolled-back");
  for (const item of h.mutations) assert.equal(h.values.get(item.key), item.before);
});
for (const phase of ["prepared", "writing", "recovery-required"] as const) test(`${phase} startup rolls back even when saved progress missed a write`, async () => {
  const h = harness(), initial = { ...h.saved(), phase, plan: await h.ports.prepare(h.saved()), progress: 0 };
  h.setSaved(initial); for (const item of h.mutations.slice(0, 3)) h.values.set(item.key, item.after);
  assert.equal((await executeWorkspaceRestore(initial, h.ports)).phase, "rolled-back");
  for (const item of h.mutations) assert.equal(h.values.get(item.key), item.before);
});
test("recovery refuses unexpected third-party bytes and remains blocked", async () => {
  const h = harness(), initial = { ...h.saved(), phase: "writing" as const, plan: await h.ports.prepare(h.saved()) };
  h.setSaved(initial); h.values.set("module", "third party edit");
  assert.equal((await executeWorkspaceRestore(initial, h.ports)).phase, "recovery-required");
  assert.equal(h.values.get("module"), "third party edit"); assert.deepEqual(h.writes, []);
});
test("preparation and first journal failures do not write active records", async () => {
  for (const part of ["prepare", "journal"] as const) {
    const h = harness(); h.ports[part] = async () => { throw Error("Storage unavailable"); };
    await assert.rejects(executeWorkspaceRestore(h.saved(), h.ports), /Storage unavailable/); assert.deepEqual(h.writes, []);
  }
});
test("committed restart verifies without replaying or rolling back module writes", async () => {
  const h = harness(), result = await executeWorkspaceRestore(h.saved(), h.ports);
  const committed = { ...result, phase: "committed" as const }; h.setSaved(committed); h.writes.length = 0;
  assert.equal((await executeWorkspaceRestore(committed, h.ports)).phase, "verified"); assert.deepEqual(h.writes, []);
  h.values.set("module", "third party edit");
  await assert.rejects(executeWorkspaceRestore(h.saved(), h.ports), /no longer matches/);
  assert.equal(h.values.get("module"), "third party edit");
});
test("lost final acknowledgement leaves a durable commit that startup can verify", async () => {
  const h = harness(), journal = h.ports.journal;
  h.ports.journal = async (next, expected) => { if (next.phase === "verified") throw Error("Lost acknowledgement"); await journal(next, expected); };
  await assert.rejects(executeWorkspaceRestore(h.saved(), h.ports), /Lost acknowledgement/);
  assert.equal(h.saved().phase, "committed"); h.ports.journal = journal;
  assert.equal((await executeWorkspaceRestore(h.saved(), h.ports)).phase, "verified");
});
test("original-file failure restores previous records and never deletes originals", async () => {
  const h = harness(); h.ports.ensureAssets = async () => { throw Error("Conflicting original"); };
  assert.equal((await executeWorkspaceRestore(h.saved(), h.ports)).phase, "rolled-back"); assert.deepEqual(h.writes, []);
});
for (const phase of ["writing", "committed"] as const) test(`lost acknowledgement after durable ${phase} is recovered from saved phase`, async () => {
  const h = harness(), journal = h.ports.journal;
  h.ports.journal = async (next, expected) => {
    await journal(next, expected); if (next.phase === phase) throw Error("Connection lost after commit");
  };
  await assert.rejects(executeWorkspaceRestore(h.saved(), h.ports), /acknowledgement failed/);
  assert.equal(h.saved().phase, phase); h.ports.journal = journal;
  assert.equal((await executeWorkspaceRestore(h.saved(), h.ports)).phase, phase === "committed" ? "verified" : "rolled-back");
});
test("a backup cannot replace a binned project until it has been restored from the recycle bin", async () => {
  const current = createDefaultJob(), target = { ...createDefaultJob(), id: crypto.randomUUID() };
  const backup: ProjectBackup = { format: BACKUP_FORMAT, createdAt: new Date().toISOString(), name: "Snapshot", job: target, records: emptyBackupRecords(), assets: [] };
  const registry = { ...emptyRegistry(), entries: [summarize(current), summarize(target)] };
  const binned = serializeRegistry({ ...registry, entries: [summarize(current), { ...summarize(target), deletedAt: target.updatedAt }] });
  const live = serializeRegistry(registry);
  const read = async (_storage: string, key: string) => key === FENCING_JOB_STORAGE_KEY ? JSON.stringify(current)
    : key === PROJECT_REGISTRY_KEY ? binned : key === shelfKey(target.id) ? JSON.stringify(target) : null;
  await assert.rejects(planRestoreMutations(backup, false, read), /restore .* from the recycle bin/i);

  // The same checked registry snapshot must be used for the write precondition, even if the library changes again.
  let checked = false;
  const mutations = await planRestoreMutations(backup, false, async (storage, key) => {
    if (key === PROJECT_REGISTRY_KEY && !checked) { checked = true; return live; }
    return read(storage, key);
  });
  assert.equal(mutations.find(item => item.key === PROJECT_REGISTRY_KEY)!.before, live);
});
test("a restore interrupted before the recycle bin guard can still validate its rollback journal", async () => {
  const current = createDefaultJob(), target = { ...createDefaultJob(), id: crypto.randomUUID() };
  const backup: ProjectBackup = { format: BACKUP_FORMAT, createdAt: new Date().toISOString(), name: "Snapshot", job: target, records: emptyBackupRecords(), assets: [] };
  const mutations = await planRestoreMutations(backup, false, async (_storage, key) => key === FENCING_JOB_STORAGE_KEY
    ? JSON.stringify(current) : key === shelfKey(target.id) ? JSON.stringify(target) : null);
  const library = mutations.find(item => item.key === PROJECT_REGISTRY_KEY)!;
  const binned = { ...summarize(target), deletedAt: target.updatedAt };
  library.before = serializeRegistry({ ...emptyRegistry(), entries: [summarize(current), binned] });
  library.after = serializeRegistry({ ...emptyRegistry(), entries: [summarize(current), { ...binned, archived: false }] });
  const operation: RestoreOperation = { ...harness().saved(), phase: "writing",
    plan: { mutations, recoveryBackupId: crypto.randomUUID(), targetId: target.id, targetName: target.name } };
  await validateRestorePlan(operation, backup);
  library.after = null;
  await assert.rejects(validateRestorePlan(operation, backup), /allowed storage/);
});
test("planner shelves the previous project, restores absent records and validates its address allowlist", async () => {
  const current = createDefaultJob(), target = { ...createDefaultJob(), id: crypto.randomUUID(), name: "Restored project" };
  const backup: ProjectBackup = { format: BACKUP_FORMAT, createdAt: new Date().toISOString(), name: "Snapshot", job: target, records: emptyBackupRecords(), assets: [] };
  const read = async (_storage: string, key: string) => key === FENCING_JOB_STORAGE_KEY ? JSON.stringify(current) : null;
  const mutations = await planRestoreMutations(backup, false, read);
  assert.equal(mutations.at(-1)!.key, FENCING_JOB_STORAGE_KEY);
  assert.equal(mutations.find(v => v.key === shelfKey(current.id))!.after, JSON.stringify(current));
  assert.ok(!mutations.some(v => v.key === LEGACY_REFERENCE_PRICE_SHEET_KEY));
  const withRates = await planRestoreMutations(backup, true, read);
  assert.ok(withRates.some(v => v.key === referencePriceSheetKey(target.id)));
  assert.ok(!withRates.some(v => v.key === LEGACY_REFERENCE_PRICE_SHEET_KEY));
  const h = harness(), operation: RestoreOperation = { ...h.saved(), phase: "prepared", plan: { mutations, recoveryBackupId: crypto.randomUUID(), targetId: target.id, targetName: target.name } };
  await validateRestorePlan(operation, backup);
  operation.plan!.mutations.push({ storage: "local", key: "credentials", label: "Injected", before: null, after: "bad" });
  await assert.rejects(validateRestorePlan(operation, backup), /allowed storage/);
});

for (const format of [BACKUP_PREVIOUS_V2_FORMAT, BACKUP_PREVIOUS_FORMAT, BACKUP_FORMAT] as const) test(`planner preserves omitted price books and sheet organisation in ${format}`, async () => {
  const plan = await inspectPlanBytes({ name: "Synthetic sheet.svg", bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 0"/></svg>'), source: "web" });
  const target = { ...createDefaultJob(), documents: [plan.revision], activeDocumentId: plan.revision.id };
  const current = createDefaultJob();
  const backup: ProjectBackup = { format, createdAt: new Date().toISOString(), name: "Old snapshot", job: target, records: emptyBackupRecords(), assets: [] };
  delete backup.records.priceBooks;
  delete backup.records.sheetMetadata;
  if (format === BACKUP_PREVIOUS_V2_FORMAT) { delete backup.records.modelViews; delete backup.records.modelIssues; }
  if (format === BACKUP_PREVIOUS_FORMAT) delete backup.records.modelIssues;
  const priceKey = priceBookKey(target.id);
  const sheetKey = sheetLifecycleStorageKey(sheetSourceIdentity(target.id, plan.revision)!);
  const saved = new Map([[priceKey, "saved price books"], [sheetKey, "saved sheet order and bookmarks"]]);
  const read = async (_storage: string, key: string) => key === FENCING_JOB_STORAGE_KEY ? JSON.stringify(current) : saved.get(key) ?? null;
  const mutations = await planRestoreMutations(backup, false, read);
  assert.equal(mutations.some(item => item.key === priceKey), false, "an omitted price-book record has no address mutation");
  assert.equal(mutations.some(item => item.key === sheetKey), false, "an omitted sheet-metadata record has no address mutation");
});

test("planner restores saved views and removes same-project document views omitted by a complete snapshot", async () => {
  const first = await inspectPlanBytes({ name: "Synthetic A.svg", bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 0"/></svg>'), source: "web" });
  const removed = await inspectPlanBytes({ name: "Synthetic B.svg", bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><circle r="3"/></svg>'), source: "web" });
  const target = { ...createDefaultJob(), documents: [first.revision], activeDocumentId: first.revision.id };
  const current = { ...target, revision: target.revision + 1, documents: [first.revision, removed.revision] };
  const keyA = modelViewRecordKey(target.id, first.revision.id, first.revision.sha256!);
  const keyB = modelViewRecordKey(target.id, removed.revision.id, removed.revision.sha256!);
  const incoming = JSON.stringify({ schema: "xray.model-view/v3", projectId: target.id, documentId: first.revision.id, sourceSha256: first.revision.sha256,
    sceneId: "synthetic-scene", sceneSha256: "c".repeat(64), view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" },
    capturedAt: "2026-10-27T00:00:00.000Z", selection: "wall-a", annotation: "Backup note",
    camera: { projection: "perspective", position: [1, 2, 3], target: [0, 0, 0], up: [0, 1, 0], zoom: 1, near: 0.05, far: 100,
      projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } });
  const backup: ProjectBackup = { format: BACKUP_FORMAT, createdAt: new Date().toISOString(), name: "Snapshot", job: target,
    records: { ...emptyBackupRecords(), modelViews: JSON.stringify([incoming]) },
    assets: [{ id: first.binary.documentId, kind: "plan", name: first.binary.name, mimeType: first.binary.mimeType, sha256: first.binary.sha256,
      bytesBase64: encodeBackupBytes(first.binary.bytes.slice().buffer) }] };
  const currentView = JSON.stringify({ ...JSON.parse(incoming), annotation: "Current note" });
  const removedView = JSON.stringify({ ...JSON.parse(incoming), documentId: removed.revision.id, sourceSha256: removed.revision.sha256, annotation: "Dropped drawing" });
  const before = new Map([[keyA, currentView], [keyB, removedView]]);
  const read = async (_storage: string, key: string) => key === FENCING_JOB_STORAGE_KEY ? JSON.stringify(current) : before.get(key) ?? null;
  const mutations = await planRestoreMutations(backup, false, read);
  assert.equal(mutations.find(item => item.key === keyA)?.before, currentView);
  assert.equal(mutations.find(item => item.key === keyA)?.after, incoming);
  assert.equal(mutations.find(item => item.key === keyB)?.before, removedView);
  assert.equal(mutations.find(item => item.key === keyB)?.after, null);
  const operation: RestoreOperation = { ...harness().saved(), phase: "prepared", backup: JSON.stringify(backup),
    plan: { mutations, recoveryBackupId: crypto.randomUUID(), targetId: target.id, targetName: target.name } };
  await validateRestorePlan(operation, backup);
});

test("planner restores project model issues and preserves them for older packages that omitted the record", async () => {
  const first = await inspectPlanBytes({ name: "Synthetic issues.svg", bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 0"/></svg>'), source: "web" });
  const target = { ...createDefaultJob(), documents: [first.revision], activeDocumentId: first.revision.id };
  const viewRaw = JSON.stringify({ schema: "xray.model-view/v3", projectId: target.id, documentId: first.revision.id, sourceSha256: first.revision.sha256,
    sceneId: "synthetic-scene", sceneSha256: "d".repeat(64), view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" },
    capturedAt: "2026-10-27T00:00:00.000Z", selection: "wall-a", annotation: "Saved issue view",
    camera: { projection: "perspective", position: [1, 2, 3], target: [0, 0, 0], up: [0, 1, 0], zoom: 1, near: 0.05, far: 100,
      projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } });
  const view = parseStoredModelViewRecord(viewRaw, target.id, first.revision.id, first.revision.sha256!)!;
  const issue = createModelIssue({ projectId: target.id, title: "Synthetic wall review", author: "Alex", references: ["wall-a"], modelView: view },
    { id: "issue-restore", now: "2026-10-28T00:00:00.000Z" });
  const backup: ProjectBackup = { format: BACKUP_FORMAT, createdAt: new Date().toISOString(), name: "Issue snapshot", job: target,
    records: { ...emptyBackupRecords(), modelIssues: modelIssueArchive(target.id, [issue]) },
    assets: [{ id: first.binary.documentId, kind: "plan", name: first.binary.name, mimeType: first.binary.mimeType, sha256: first.binary.sha256,
      bytesBase64: encodeBackupBytes(first.binary.bytes.slice().buffer) }] };
  const current = { ...target, revision: target.revision + 1 };
  const key = modelIssueStorageKey(target.id), existing = modelIssueArchive(target.id, []);
  const read = async (_storage: string, address: string) => address === FENCING_JOB_STORAGE_KEY ? JSON.stringify(current) : address === key ? existing : null;
  const mutations = await planRestoreMutations(backup, false, read);
  assert.equal(mutations.find(item => item.key === key)?.before, existing);
  assert.equal(mutations.find(item => item.key === key)?.after, backup.records.modelIssues);
  const operation: RestoreOperation = { ...harness().saved(), phase: "prepared", backup: JSON.stringify(backup),
    plan: { mutations, recoveryBackupId: crypto.randomUUID(), targetId: target.id, targetName: target.name } };
  await validateRestorePlan(operation, backup);

  const old = structuredClone(backup); old.format = BACKUP_PREVIOUS_FORMAT; delete old.records.modelIssues;
  assert.equal((await planRestoreMutations(old, false, read)).some(item => item.key === key), false,
    "a v3 package that predates model issues leaves any current issue data untouched");
});

test("planner restores the saved model alignment, clears it for an explicit none, and preserves it for packages that omitted the record", async () => {
  const target = createDefaultJob(), current = { ...target, revision: target.revision + 1 };
  const record = createFederationRecord(target.id, [
    { modelId: "designed", title: "Design", sourceSha256: "a".repeat(64), sceneSha256: "1".repeat(64), version: "rev A", discipline: "Architecture", units: "m", origin: [0, 0, 0], rotationDeg: [0, 0, 0] },
    { modelId: "caroline", title: "Caroline", sourceSha256: "b".repeat(64), sceneSha256: "2".repeat(64), version: "issue 1", discipline: "Structure", units: "m", origin: [30, 0.5, -8], rotationDeg: [0, 90, 0] }], "2026-10-30T10:00:00.000Z");
  const key = federationStorageKey(target.id), existing = JSON.stringify({ ...record, savedAt: "2026-10-01T00:00:00.000Z" });
  const backup: ProjectBackup = { format: BACKUP_FORMAT, createdAt: new Date().toISOString(), name: "Alignment", job: target, records: { ...emptyBackupRecords(), modelFederation: JSON.stringify(record) }, assets: [] };
  const read = async (_storage: string, address: string) => address === FENCING_JOB_STORAGE_KEY ? JSON.stringify(current) : address === key ? existing : null;
  const mutations = await planRestoreMutations(backup, false, read);
  assert.equal(mutations.find(item => item.key === key)?.before, existing);
  assert.equal(mutations.find(item => item.key === key)?.after, backup.records.modelFederation);
  const operation: RestoreOperation = { ...harness().saved(), phase: "prepared", backup: JSON.stringify(backup),
    plan: { mutations, recoveryBackupId: crypto.randomUUID(), targetId: target.id, targetName: target.name } };
  await validateRestorePlan(operation, backup);
  const none = structuredClone(backup); none.records.modelFederation = null;
  assert.equal((await planRestoreMutations(none, false, read)).find(item => item.key === key)?.after, null, "an explicit none clears the saved alignment");
  const omitted = structuredClone(backup); delete omitted.records.modelFederation;
  assert.equal((await planRestoreMutations(omitted, false, read)).some(item => item.key === key), false, "an omitted record leaves the current alignment untouched");
  const foreign = structuredClone(backup); foreign.records.modelFederation = JSON.stringify({ ...record, projectId: "another-project" });
  await assert.rejects(planRestoreMutations(foreign, false, read), /different project/);
});

test("planner restores BCF design-review topics, clears them for an explicit none, and preserves them for packages that omitted the record", async () => {
  const target = createDefaultJob(), current = { ...target, revision: target.revision + 1 }, store = new Map<string, string>();
  const project = demonstration(target.id), key = bcfIssueStorageKey(target.id);
  const issue = createBcfIssue(project, { guid: "9a21d0bf-80ef-4c56-9c5a-12aebfd2c0b2", viewpointGuid: "43c11d32-76c8-4788-b8e1-1d7f403c20b2",
    title: "Synthetic hold", description: "Synthetic test topic.", topicType: "Issue", topicStatus: "Open", createdAt: "2026-12-16T05:20:00.000Z", createdBy: "X-Ray reviewer", componentRefs: [] });
  saveBcfIssues(target.id, [issue], { getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); } });
  const saved = store.get(key)!;
  const backup: ProjectBackup = { format: BACKUP_FORMAT, createdAt: new Date().toISOString(), name: "BCF", job: target, records: { ...emptyBackupRecords(), bcfIssues: saved }, assets: [] };
  const read = async (_storage: string, address: string) => address === FENCING_JOB_STORAGE_KEY ? JSON.stringify(current) : address === key ? "previous topics" : null;
  const mutations = await planRestoreMutations(backup, false, read);
  assert.equal(mutations.find(item => item.key === key)?.before, "previous topics");
  assert.equal(mutations.find(item => item.key === key)?.after, saved);
  const operation: RestoreOperation = { ...harness().saved(), phase: "prepared", backup: JSON.stringify(backup),
    plan: { mutations, recoveryBackupId: crypto.randomUUID(), targetId: target.id, targetName: target.name } };
  await validateRestorePlan(operation, backup);
  const none = structuredClone(backup); none.records.bcfIssues = null;
  assert.equal((await planRestoreMutations(none, false, read)).find(item => item.key === key)?.after, null, "an explicit none clears the saved topics");
  const omitted = structuredClone(backup); delete omitted.records.bcfIssues;
  assert.equal((await planRestoreMutations(omitted, false, read)).some(item => item.key === key), false, "an omitted record leaves the current topics untouched");
  const foreign = structuredClone(backup); foreign.records.bcfIssues = saved.replace(JSON.stringify(target.id), JSON.stringify("another-project"));
  await assert.rejects(planRestoreMutations(foreign, false, read), /different project/);
});

test("planner restores siteSurvey and projectMemory, clears explicit none, and preserves omitted older packages", async () => {
  const current = createDefaultJob(), target = createDefaultJob();
  const surveyKey = siteSurveyStorageKey(target.id);
  const surveyRaw = JSON.stringify(createLot412BenchmarkDraft(target.id));
  const memoryRaw = JSON.stringify({
    jobId: target.id,
    updatedAt: "2026-12-17T06:00:00.000Z",
    notes: [],
    projectNotes: ["BAL-29 AS 3959", "Class P bored piers"],
  });
  const backup: ProjectBackup = {
    format: BACKUP_FORMAT,
    createdAt: new Date().toISOString(),
    name: "Survey + Memory",
    job: target,
    records: { ...emptyBackupRecords(), siteSurvey: surveyRaw, projectMemory: memoryRaw },
    assets: [],
  };
  const read = async (storage: string, address: string) =>
    storage === "local" && address === FENCING_JOB_STORAGE_KEY
      ? JSON.stringify(current)
      : storage === "local" && address === surveyKey
        ? "previous survey"
        : storage === "projectMemory" && address === target.id
          ? "previous memory"
          : null;
  const mutations = await planRestoreMutations(backup, false, read);
  assert.equal(mutations.find(item => item.storage === "local" && item.key === surveyKey)?.after, surveyRaw);
  assert.equal(mutations.find(item => item.storage === "projectMemory" && item.key === target.id)?.after, memoryRaw);

  const operation: RestoreOperation = {
    ...harness().saved(),
    phase: "prepared",
    backup: JSON.stringify(backup),
    plan: { mutations, recoveryBackupId: crypto.randomUUID(), targetId: target.id, targetName: target.name },
  };
  await validateRestorePlan(operation, backup);

  const none = structuredClone(backup);
  none.records.siteSurvey = null;
  none.records.projectMemory = null;
  const noneMuts = await planRestoreMutations(none, false, read);
  assert.equal(noneMuts.find(item => item.key === surveyKey)?.after, null);
  assert.equal(noneMuts.find(item => item.storage === "projectMemory" && item.key === target.id)?.after, null);

  const omitted = structuredClone(backup);
  delete omitted.records.siteSurvey;
  delete omitted.records.projectMemory;
  const omittedMuts = await planRestoreMutations(omitted, false, read);
  assert.equal(omittedMuts.some(item => item.key === surveyKey), false);
  assert.equal(omittedMuts.some(item => item.storage === "projectMemory"), false);
});

test("workspace restore plans and validates scopeChecklist N/A trade overrides across fresh profiles", async () => {
  const { scopeChecklistStorageKey } = await import("./scopeChecklist.ts");
  const target = createDefaultJob();
  const scopeKey = scopeChecklistStorageKey(target.id);
  const incoming = JSON.stringify({
    jobType: "house",
    overrides: {
      gas: { status: "na", note: "All-electric site", updatedAt: "2026-12-17T00:00:00.000Z" },
      fencing: { status: "na", note: "Existing boundary fence", updatedAt: "2026-12-17T00:00:00.000Z" },
    },
  });
  const backup: ProjectBackup = {
    format: BACKUP_FORMAT,
    createdAt: new Date().toISOString(),
    name: "Scope checklist restore",
    job: target,
    records: { ...emptyBackupRecords(), scopeChecklist: incoming },
    assets: [],
  };
  const read = async (_storage: string, key: string) =>
    key === FENCING_JOB_STORAGE_KEY ? JSON.stringify(target) : null;

  const mutations = await planRestoreMutations(backup, false, read);
  const scopeMut = mutations.find(m => m.key === scopeKey);
  assert.ok(scopeMut, "Expected scopeChecklist restore mutation");
  assert.equal(scopeMut!.before, null);
  assert.equal(scopeMut!.after, incoming);

  const operation: RestoreOperation = {
    ...harness().saved(),
    phase: "prepared",
    backup: JSON.stringify(backup),
    plan: { mutations, recoveryBackupId: crypto.randomUUID(), targetId: target.id, targetName: target.name },
  };
  await validateRestorePlan(operation, backup);

  const omitted = structuredClone(backup);
  delete omitted.records.scopeChecklist;
  const omittedMuts = await planRestoreMutations(omitted, false, read);
  assert.equal(omittedMuts.some(m => m.key === scopeKey), false);
});

test("industry restore distinguishes missing snapshots from explicit absence and exact saved inputs", async () => {
  const job = createDefaultJob(), key = `xray.industry-drafts.v1:${job.id}`;
  const incoming = JSON.stringify({ format: "xray.industry-drafts/1", projectId: job.id, revision: 1, drafts: {} });
  const backup: ProjectBackup = { format: BACKUP_FORMAT, createdAt: new Date().toISOString(), name: "Drafts", job, records: emptyBackupRecords(), assets: [] };
  const read = async (_storage: string, address: string) => address === FENCING_JOB_STORAGE_KEY ? JSON.stringify(job) : address === key ? "previous draft" : null;
  delete backup.records.industryDrafts;
  assert.equal((await planRestoreMutations(backup, false, read)).some(item => item.key === key), false);
  backup.records.industryDrafts = null;
  const absent = (await planRestoreMutations(backup, false, read)).find(item => item.key === key)!;
  assert.equal(absent.before, "previous draft");
  assert.deepEqual(JSON.parse(absent.after!).drafts, {});
  assert.match(JSON.parse(absent.after!).generation, /^[a-f0-9-]{36}$/);
  backup.records.industryDrafts = incoming;
  const restored = JSON.parse((await planRestoreMutations(backup, false, read)).find(item => item.key === key)!.after!);
  assert.deepEqual(restored.drafts, JSON.parse(incoming).drafts);
  assert.notEqual(restored.generation, JSON.parse(absent.after!).generation);
});

test("restore generation invalidates delayed saves and survives journal verification", async () => {
  const { updateIndustryDraft } = await import("./industries/draftStorage.ts");
  const job = createDefaultJob(), key = `xray.industry-drafts.v1:${job.id}`;
  const prior = JSON.stringify(updateIndustryDraft(null, job.id, "hvac", 0, { note: "Before" }, null));
  const backup: ProjectBackup = { format: BACKUP_FORMAT, createdAt: new Date().toISOString(), name: "Draft restore", job,
    records: { ...emptyBackupRecords(), industryDrafts: prior }, assets: [] };
  const read = async (_storage: string, address: string) => address === FENCING_JOB_STORAGE_KEY ? JSON.stringify(job) : address === key ? prior : null;
  const mutations = await planRestoreMutations(backup, false, read);
  const restored = mutations.find(item => item.key === key)!.after!;
  assert.throws(() => updateIndustryDraft(restored, job.id, "hvac", 1, { note: "Delayed" }, null), /restored or replaced/);
  const operation: RestoreOperation = { ...harness().saved(), phase: "prepared", backup: JSON.stringify(backup),
    plan: { mutations, recoveryBackupId: crypto.randomUUID(), targetId: job.id, targetName: job.name } };
  await validateRestorePlan(operation, backup);
  const changed = structuredClone(operation);
  const row = changed.plan!.mutations.find(item => item.key === key)!;
  row.after = prior;
  await assert.rejects(validateRestorePlan(changed, backup), /generation/);
});
