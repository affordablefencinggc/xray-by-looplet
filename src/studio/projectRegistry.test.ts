import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { createDefaultJob, createRunSpecification, createReviewDecision, parseFencingJob, type DocumentRevision } from "./domain.ts";
import { captureDocumentWorkspace } from "./documentWorkspaces.ts";
import { inspectPlanBytes, persistImportedPlanContent, readVerifiedProjectPlan } from "./documents.ts";
import { createMemoryPhotoStore, type PhotoContentStore, type StoredPhotoContent } from "./evidence.ts";
import type { PlanContentStore, ProjectStoredPlanContent, StoredPlanContent } from "./documentContract.ts";
import { FENCING_JOB_STORAGE_KEY, loadFencingJob, saveFencingJob } from "./persistence.ts";
import { RECOVERY_JOURNAL_STORAGE_KEY } from "./persistence/recoveryJournal.ts";
import {
  ASSISTANT_PROJECT_TABS_KEY,
  MAX_PROJECT_TABS,
  PROJECT_REGISTRY_KEY,
  PROJECT_SHELF_PREFIX,
  applySwitchRemoves,
  applySwitchRollback,
  applySwitchWrites,
  closeTab,
  copyProjectDuplicateAssets,
  emptyRegistry,
  entriesNewestFirst,
  hasShelvedJob,
  nextTabAfterClose,
  normalizeTabs,
  openTab,
  parseRegistry,
  peekShelvedJobText,
  planProjectSwitch,
  planProjectDuplicate,
  readRegistry,
  readTabs,
  removeEntry,
  shelfKey,
  shelveJobText,
  takeShelvedJobText,
  upsertEntry,
  writeRegistry,
  writeTabs,
  type ProjectRegistry,
} from "./projectRegistry.ts";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  keys() {
    return [...this.values.keys()];
  }
}

class MemoryPlanStore implements PlanContentStore {
  private readonly records = new Map<string, ProjectStoredPlanContent>();
  private key(projectId: string, documentId: string) { return JSON.stringify([projectId, documentId]); }
  async get(projectId: string, expected: DocumentRevision) {
    const documentId = expected.id;
    const value = this.records.get(this.key(projectId, documentId));
    return value ? structuredClone(value) : null;
  }
  async getReadOnly(projectId: string, expected: DocumentRevision) {
    const documentId = expected.id;
    const value = this.records.get(this.key(projectId, documentId));
    return value ? structuredClone(value) : null;
  }
  async put(projectId: string, content: StoredPlanContent) {
    const key = this.key(projectId, content.documentId);
    if (this.records.has(key)) throw Error("Plan record already exists.");
    this.records.set(key, { ...structuredClone(content), projectId });
  }
  async putNew(projectId: string, content: StoredPlanContent) {
    const key = this.key(projectId, content.documentId);
    if (this.records.has(key)) throw Error("Plan record already exists.");
    this.records.set(key, { ...structuredClone(content), projectId });
  }
  async remove(projectId: string, documentId: string) { this.records.delete(this.key(projectId, documentId)); }
}

const summary = (id: string, updatedAt: string, name = id, revision = 1) => ({ id, name, updatedAt, revision });
const registryOf = (...entries: ReturnType<typeof summary>[]): ProjectRegistry => ({
  schema: "xray.projects/v1",
  entries,
});

describe("project registry parsing", () => {
  it("returns an empty registry for junk, foreign schemas and non-array entries", () => {
    for (const text of [null, undefined, "", "bad", "[]", "42", "{}", '{"schema":"other","entries":[]}', '{"schema":"xray.projects/v1","entries":"x"}'])
      assert.deepEqual(parseRegistry(text), emptyRegistry(), `text: ${String(text)}`);
  });
  it("keeps valid entries, drops malformed ones and de-duplicates ids (first wins)", () => {
    const text = JSON.stringify({
      schema: "xray.projects/v1",
      entries: [
        summary("job-a", "2026-01-01T00:00:00.000Z", "A", 3),
        { id: "job-b", name: "", updatedAt: "2026-01-01T00:00:00.000Z", revision: 1 },
        { id: "job-c", name: "C", updatedAt: "not a date", revision: 1 },
        { id: "job-d", name: "D", updatedAt: "2026-01-01T00:00:00.000Z", revision: 0 },
        summary("job-a", "2026-02-01T00:00:00.000Z", "A later", 4),
        "junk",
        null,
        { id: "job-e", name: "E", updatedAt: "2026-01-02T00:00:00.000Z", revision: 2, extra: true },
      ],
    });
    assert.deepEqual(parseRegistry(text), registryOf(summary("job-a", "2026-01-01T00:00:00.000Z", "A", 3), summary("job-e", "2026-01-02T00:00:00.000Z", "E", 2)));
  });
  it("round-trips through injected storage and survives a throwing getItem", () => {
    const storage = new MemoryStorage();
    assert.deepEqual(readRegistry(storage), emptyRegistry());
    const registry = registryOf(summary("job-a", "2026-01-01T00:00:00.000Z"));
    const text = writeRegistry(storage, registry);
    assert.equal(storage.getItem(PROJECT_REGISTRY_KEY), text);
    assert.deepEqual(readRegistry(storage), registry);
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem() {}, removeItem() {} };
    assert.deepEqual(readRegistry(broken), emptyRegistry());
  });
});

describe("project registry entries", () => {
  it("upserts in place, appends new ids, and returns the same object when nothing changes", () => {
    const a = summary("job-a", "2026-01-01T00:00:00.000Z", "A");
    const b = summary("job-b", "2026-03-01T00:00:00.000Z", "B");
    let registry = upsertEntry(upsertEntry(emptyRegistry(), a), b);
    assert.deepEqual(registry.entries.map((e) => e.id), ["job-a", "job-b"]);
    assert.equal(upsertEntry(registry, a), registry, "unchanged upsert is referentially stable");
    registry = upsertEntry(registry, { ...a, name: "A renamed", revision: 2, updatedAt: "2026-04-01T00:00:00.000Z" });
    assert.deepEqual(registry.entries.map((e) => [e.id, e.name, e.revision]), [["job-a", "A renamed", 2], ["job-b", "B", 1]]);
    assert.throws(() => upsertEntry(registry, { id: "", name: "x", revision: 1, updatedAt: "2026-04-01T00:00:00.000Z" }), /incomplete/);
  });
  it("orders newest first with deterministic tie-breaks and removes by id", () => {
    const registry = registryOf(
      summary("job-old", "2026-01-01T00:00:00.000Z", "Old"),
      summary("job-tie-b", "2026-02-01T00:00:00.000Z", "Tie"),
      summary("job-new", "2026-03-01T00:00:00.000Z", "New"),
      summary("job-tie-a", "2026-02-01T00:00:00.000Z", "Tie"),
    );
    assert.deepEqual(entriesNewestFirst(registry).map((e) => e.id), ["job-new", "job-tie-a", "job-tie-b", "job-old"]);
    assert.deepEqual(registry.entries.map((e) => e.id), ["job-old", "job-tie-b", "job-new", "job-tie-a"], "sorting never mutates the registry");
    assert.equal(removeEntry(registry, "job-missing"), registry);
    assert.deepEqual(removeEntry(registry, "job-new").entries.map((e) => e.id), ["job-old", "job-tie-b", "job-tie-a"]);
  });
});

describe("project shelf", () => {
  it("parks exact bytes under the prefixed key and hands them back once", () => {
    const storage = new MemoryStorage();
    const raw = JSON.stringify(createDefaultJob());
    assert.equal(hasShelvedJob(storage, "job-a"), false);
    shelveJobText(storage, "job-a", raw);
    assert.equal(shelfKey("job-a"), `${PROJECT_SHELF_PREFIX}job-a`);
    assert.equal(storage.getItem(`${PROJECT_SHELF_PREFIX}job-a`), raw);
    assert.equal(hasShelvedJob(storage, "job-a"), true);
    assert.equal(peekShelvedJobText(storage, "job-a"), raw, "peek is non-destructive");
    assert.equal(hasShelvedJob(storage, "job-a"), true);
    assert.equal(takeShelvedJobText(storage, "job-a"), raw);
    assert.equal(hasShelvedJob(storage, "job-a"), false);
    assert.equal(takeShelvedJobText(storage, "job-a"), null);
    assert.throws(() => shelveJobText(storage, "job-a", ""), /empty/);
    assert.throws(() => shelfKey(""), /project id/);
  });
});

describe("project switch planner", () => {
  const openJob = () => createDefaultJob("2026-05-01T00:00:00.000Z");

  it("switches to a shelved project: shelves the open bytes, indexes both, frees the target shelf", () => {
    const current = openJob();
    const target = { ...createDefaultJob("2026-04-01T00:00:00.000Z"), name: "Rear fence" };
    const currentRaw = JSON.stringify(current);
    const shelved = JSON.stringify(target);
    const plan = planProjectSwitch({ currentJob: current, currentRaw, targetId: target.id, registry: emptyRegistry(), shelvedTargetText: shelved, createJobText: () => { throw new Error("must not create"); } });
    assert.equal(plan.kind, "switch");
    assert.equal(plan.targetId, target.id);
    assert.equal(plan.nextMainText, shelved);
    assert.deepEqual(plan.writes[0], { key: shelfKey(current.id), value: currentRaw });
    assert.equal(plan.writes[1].key, PROJECT_REGISTRY_KEY);
    assert.deepEqual(parseRegistry(plan.writes[1].value), plan.registry);
    assert.deepEqual(plan.removes, [shelfKey(target.id)]);
    assert.deepEqual(entriesNewestFirst(plan.registry).map((e) => [e.id, e.name]), [[current.id, "New project"], [target.id, "Rear fence"]]);
    assert.deepEqual(plan.rollback, { writes: [{ key: PROJECT_REGISTRY_KEY, value: JSON.stringify(emptyRegistry()) }], removes: [shelfKey(current.id)] });
  });

  it("creates a new project: no shelf to free, fresh id indexed alongside the shelved current one", () => {
    const current = openJob();
    const fresh = createDefaultJob("2026-06-01T00:00:00.000Z");
    let created = 0;
    const plan = planProjectSwitch({ currentJob: current, currentRaw: JSON.stringify(current), targetId: null, registry: emptyRegistry(), shelvedTargetText: null, createJobText: () => { created += 1; return JSON.stringify(fresh); } });
    assert.equal(created, 1);
    assert.equal(plan.kind, "new");
    assert.equal(plan.targetId, fresh.id);
    assert.equal(plan.nextMainText, JSON.stringify(fresh));
    assert.deepEqual(plan.removes, []);
    assert.deepEqual(plan.registry.entries.map((e) => e.id), [current.id, fresh.id]);
  });

  it("refuses to switch to itself, to an unknown target, or with mismatched or missing bytes", () => {
    const current = openJob();
    const currentRaw = JSON.stringify(current);
    const base = { currentJob: current, currentRaw, registry: emptyRegistry(), createJobText: () => JSON.stringify(createDefaultJob()) };
    assert.throws(() => planProjectSwitch({ ...base, targetId: current.id, shelvedTargetText: currentRaw }), /already open/);
    assert.throws(() => planProjectSwitch({ ...base, targetId: "job-ghost", shelvedTargetText: null }), /no shelved record/);
    assert.throws(() => planProjectSwitch({ ...base, targetId: "job-ghost", shelvedTargetText: JSON.stringify(createDefaultJob()) }), /belongs to project/);
    assert.throws(() => planProjectSwitch({ ...base, targetId: "job-ghost", shelvedTargetText: "{broken" }), /not valid JSON/);
    assert.throws(() => planProjectSwitch({ ...base, currentRaw: "", targetId: null, shelvedTargetText: null }), /Save it first/);
    assert.throws(() => planProjectSwitch({ ...base, currentRaw: JSON.stringify(createDefaultJob()), targetId: null, shelvedTargetText: null }), /not the open project/);
    assert.throws(() => planProjectSwitch({ ...base, targetId: null, shelvedTargetText: null, createJobText: () => currentRaw }), /fresh id/);
    const listed = createDefaultJob();
    assert.throws(() => planProjectSwitch({ ...base, registry: upsertEntry(emptyRegistry(), listed), targetId: null, shelvedTargetText: null, createJobText: () => JSON.stringify(listed) }), /already listed/);
  });

  it("applies against the real compare-and-swap main key and restores byte-identical projects on the way back", () => {
    const storage = new MemoryStorage();
    const first = { ...createDefaultJob("2026-05-01T00:00:00.000Z"), name: "Front fence" };
    const saved = saveFencingJob(first, storage);
    assert.equal(saved.ok, true);
    const firstRaw = saved.raw!;

    // Open a brand-new project.
    const toNew = planProjectSwitch({ currentJob: first, currentRaw: firstRaw, targetId: null, registry: readRegistry(storage), shelvedTargetText: null, createJobText: () => JSON.stringify(createDefaultJob("2026-06-01T00:00:00.000Z")) });
    applySwitchWrites(storage, toNew);
    const newSave = saveFencingJob(parseFencingJob(JSON.parse(toNew.nextMainText)), storage, { expectedRaw: firstRaw });
    assert.equal(newSave.ok, true);
    applySwitchRemoves(storage, toNew);
    assert.equal(storage.getItem(shelfKey(first.id)), firstRaw, "the open project is parked byte-for-byte");
    assert.equal(loadFencingJob(storage).job?.id, toNew.targetId);
    assert.deepEqual(readRegistry(storage).entries.map((e) => e.id), [first.id, toNew.targetId]);

    // Switch back to the first project.
    const secondRaw = newSave.raw!;
    const back = planProjectSwitch({ currentJob: loadFencingJob(storage).job!, currentRaw: secondRaw, targetId: first.id, registry: readRegistry(storage), shelvedTargetText: peekShelvedJobText(storage, first.id), createJobText: () => { throw new Error("unused"); } });
    applySwitchWrites(storage, back);
    const backSave = saveFencingJob(parseFencingJob(JSON.parse(back.nextMainText)), storage, { expectedRaw: secondRaw });
    assert.equal(backSave.ok, true);
    applySwitchRemoves(storage, back);
    assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), firstRaw, "the first project comes back byte-identical");
    assert.equal(hasShelvedJob(storage, first.id), false);
    assert.equal(storage.getItem(shelfKey(toNew.targetId)), secondRaw);
    assert.deepEqual(storage.keys().sort(), [FENCING_JOB_STORAGE_KEY, PROJECT_REGISTRY_KEY, RECOVERY_JOURNAL_STORAGE_KEY, shelfKey(toNew.targetId)].sort());
    assert.equal(JSON.parse(storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY)!).projectId, first.id, "the committed journal follows the project saved last");
  });

  it("leaves the main key alone when the compare-and-swap is stale and the rollback undoes its writes", () => {
    const storage = new MemoryStorage();
    const first = createDefaultJob("2026-05-01T00:00:00.000Z");
    const firstRaw = saveFencingJob(first, storage).raw!;
    const plan = planProjectSwitch({ currentJob: first, currentRaw: firstRaw, targetId: null, registry: readRegistry(storage), shelvedTargetText: null, createJobText: () => JSON.stringify(createDefaultJob()) });
    applySwitchWrites(storage, plan);
    // Another window saved a newer revision in between.
    const foreign = saveFencingJob({ ...first, revision: 2, name: "Edited elsewhere" }, storage).raw!;
    const attempt = saveFencingJob(parseFencingJob(JSON.parse(plan.nextMainText)), storage, { expectedRaw: firstRaw });
    assert.equal(attempt.stale, true);
    assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), foreign);
    applySwitchRollback(storage, plan);
    assert.equal(hasShelvedJob(storage, first.id), false);
    assert.deepEqual(readRegistry(storage), emptyRegistry());
  });
});

describe("project duplication of a project that has been worked on", () => {
  // Found by the B-03 browser journey: Duplicate failed for any project whose revision history had events (that is, any project
  // with real edits), because the copy restarts at revision 1 but kept events numbered up to the source's revision.
  const NOW = "2026-10-27T00:00:00.000Z";
  const worked = () => {
    const job = createDefaultJob(NOW);
    job.id = "job-worked-source"; job.name = "Worked project"; job.revision = 4;
    job.revisionHistory = [1, 2, 3].map(sequence => ({ id: `event-${sequence}`, sequence, occurredAt: NOW, entityType: "job" as const, entityId: job.id, action: "update" as const, summary: `Edit ${sequence}` }));
    return job;
  };
  it("copies a project with revision history: the copy starts its own history at revision 1 and records where it came from", () => {
    const source = parseFencingJob(worked()), before = JSON.stringify(source);
    const duplicate = planProjectDuplicate(source, { id: "job-worked-copy", name: "Worked copy", createdAt: NOW, createPhotoId: () => "photo-x" }, emptyRegistry());
    assert.equal(duplicate.job.revision, 1);
    assert.equal(duplicate.job.revisionHistory.length, 1);
    const [event] = duplicate.job.revisionHistory;
    assert.deepEqual({ sequence: event.sequence, entityType: event.entityType, entityId: event.entityId, action: event.action }, { sequence: 1, entityType: "job", entityId: "job-worked-copy", action: "create" });
    assert.match(event.summary, /Duplicated from "Worked project" at revision 4/);
    assert.notEqual(event.id, "event-1", "the copy does not reuse the source's event ids");
    assert.equal(JSON.stringify(source), before, "the source is untouched");
    assert.equal(parseFencingJob(duplicate.job).id, "job-worked-copy", "the copy is a valid project record");
  });
  it("copies a project whose kept document workspaces carry revision events: the copy restarts every history, not only the top one", () => {
    // Found by the B-03 isolation journey (wk-b02, 2026-11-06): rename the project, then open a drawing. The sample document's work is kept as a workspace snapshot that holds the
    // revision events so far, and a copy (revision 1) failed validation on them: "Revision events require unique IDs and sequences no newer than the job revision."
    const base = parseFencingJob(worked());
    const kept = captureDocumentWorkspace(base, 0);
    const second: DocumentRevision = { id: "doc-second", name: "second.pdf", kind: "pdf", importedAt: NOW, pageCount: 1, sha256: "b".repeat(64), source: "web" };
    const source = parseFencingJob({ ...kept, documents: [...kept.documents, second], activeDocumentId: second.id, revisionHistory: [] });
    const keptEvents = Object.values(source.documentWorkspaces ?? {}).map(workspace => workspace.revisionHistory.length);
    assert.deepEqual(keptEvents, [3], "the source keeps three events inside the sample document's workspace");
    const before = JSON.stringify(source);
    const duplicate = planProjectDuplicate(source, { id: "job-workspace-copy", name: "Workspace copy", createdAt: NOW, createPhotoId: () => "photo-z" }, emptyRegistry());
    assert.equal(duplicate.job.revision, 1);
    assert.deepEqual(Object.values(duplicate.job.documentWorkspaces ?? {}).map(workspace => workspace.revisionHistory), [[]], "no workspace keeps events numbered up to the source's revision");
    assert.equal(duplicate.job.revisionHistory.length, 1, "the top-level history is the copy's own: where it came from");
    assert.equal(JSON.stringify(source), before, "the source is untouched");
    assert.equal(parseFencingJob(duplicate.job).id, "job-workspace-copy", "the copy is a valid project record");
  });
  it("the same for a second and a third document: every kept workspace restarts, the active document's own history is the copy's", () => {
    const doc = (id: string, sha: string): DocumentRevision => ({ id, name: `${id}.pdf`, kind: "pdf", importedAt: NOW, pageCount: 1, sha256: sha.repeat(64), source: "web" });
    const second = doc("doc-second", "b"), third = doc("doc-third", "c");
    const event = (sequence: number) => ({ id: `event-${sequence}`, sequence, occurredAt: NOW, entityType: "job" as const, entityId: "job-worked-source", action: "update" as const, summary: `Edit ${sequence}` });
    const first = captureDocumentWorkspace(parseFencingJob(worked()), 0);
    const onSecond = parseFencingJob({ ...first, documents: [...first.documents, second], activeDocumentId: second.id, revisionHistory: [event(4)] });
    const kept = captureDocumentWorkspace(onSecond, 0);
    const source = parseFencingJob({ ...kept, documents: [...kept.documents, third], activeDocumentId: third.id, revisionHistory: [] });
    assert.deepEqual(Object.values(source.documentWorkspaces ?? {}).map(workspace => workspace.revisionHistory.length).sort(), [1, 3], "two kept workspaces carry 3 and 1 events");
    const duplicate = planProjectDuplicate(source, { id: "job-three-copy", name: "Three copy", createdAt: NOW, createPhotoId: () => "photo-three" }, emptyRegistry());
    assert.equal(Object.keys(duplicate.job.documentWorkspaces ?? {}).length, 2);
    assert.deepEqual(Object.values(duplicate.job.documentWorkspaces ?? {}).map(workspace => workspace.revisionHistory), [[], []]);
    assert.equal(duplicate.job.revisionHistory.length, 1);
    assert.equal(duplicate.job.revisionHistory[0].action, "create");
    assert.equal(parseFencingJob(duplicate.job).documents.length, 3);
  });
  it("the only check of the copy against its revision is the revision history (the class this fix covers)", () => {
    // refineFencingJob compares exactly one thing with job.revision: the events (src/studio/domain.ts, "Revision events require unique IDs and sequences no newer than the job revision").
    // A source at a high revision whose events sit in both the top-level history and a kept workspace is the whole class.
    const base = parseFencingJob({ ...worked(), revision: 40, revisionHistory: [38, 39, 40].map(sequence => ({ id: `event-${sequence}`, sequence, occurredAt: NOW, entityType: "job" as const, entityId: "job-worked-source", action: "update" as const, summary: `Edit ${sequence}` })) });
    const kept = captureDocumentWorkspace(base, 0);
    const second: DocumentRevision = { id: "doc-second", name: "second.pdf", kind: "pdf", importedAt: NOW, pageCount: 1, sha256: "d".repeat(64), source: "web" };
    const source = parseFencingJob({ ...kept, documents: [...kept.documents, second], activeDocumentId: second.id });
    const duplicate = planProjectDuplicate(source, { id: "job-high-copy", name: "High copy", createdAt: NOW, createPhotoId: () => "photo-high" }, emptyRegistry());
    assert.equal(duplicate.job.revision, 1);
    assert.equal(parseFencingJob(duplicate.job).revision, 1);
  });
  it("a project with no history still copies, and its copy also records where it came from", () => {
    const source = parseFencingJob({ ...createDefaultJob(NOW), id: "job-plain-source", name: "Plain" });
    const duplicate = planProjectDuplicate(source, { id: "job-plain-copy", name: "Plain copy", createdAt: NOW, createPhotoId: () => "photo-y" }, emptyRegistry());
    assert.equal(duplicate.job.revisionHistory.length, 1);
    assert.match(duplicate.job.revisionHistory[0].summary, /Duplicated from "Plain" at revision 1/);
  });
});

describe("project duplication and source isolation", () => {
  it("duplicates a same-document project under a fresh identity and keeps edits, saved records and source bytes independent", async () => {
    const now = "2026-10-19T00:00:00.000Z";
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><text>synthetic project copy fixture</text></svg>');
    const imported = await inspectPlanBytes({ name: "synthetic-copy-fixture.svg", bytes: svg, source: "web" }, now);
    const png = new Uint8Array(45);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    png[11] = 13; png.set([0x49, 0x48, 0x44, 0x52], 12);
    png.set([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82], png.length - 8);
    const pngHash = createHash("sha256").update(png).digest("hex");
    const sourcePhotoId = "photo-synthetic-source";
    const runId = "run-synthetic-source";
    const photo = {
      id: sourcePhotoId, revision: 1, name: "synthetic-evidence.png", mimeType: "image/png", sizeBytes: png.length,
      sha256: pngHash, order: 0, addedAt: now, updatedAt: now, capturedAt: null, source: "web" as const,
      caption: "Synthetic fixture", runIds: [runId], gateIds: [],
    };
    const sourceJob = createDefaultJob(now);
    sourceJob.id = "job-synthetic-source";
    sourceJob.name = "Synthetic project";
    sourceJob.site.address = "Original site";
    sourceJob.documents.push(imported.revision);
    sourceJob.activeDocumentId = imported.revision.id;
    sourceJob.photos = [photo];
    sourceJob.runs = [{
      id: runId, revision: 1, sourceRef: null, sheet: 0, label: "Synthetic boundary",
      points: [{ x: 0, y: 0 }, { x: 4, y: 0 }], lengthM: 4,
      specification: createRunSpecification(), photoIds: [sourcePhotoId], review: createReviewDecision(),
    }];
    const validatedSource = parseFencingJob(sourceJob);
    const plans = new MemoryPlanStore();
    await persistImportedPlanContent(imported, validatedSource.id, plans);
    const photos: PhotoContentStore = createMemoryPhotoStore();
    const pngBuffer = png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer;
    const sourcePhotoContent: StoredPhotoContent = { projectId: validatedSource.id, id: sourcePhotoId, name: photo.name, mimeType: "image/png", sha256: pngHash, bytes: pngBuffer };
    await photos.put(validatedSource.id, sourcePhotoContent);

    let generatedPhoto = 0;
    const duplicate = planProjectDuplicate(validatedSource, {
      id: "job-synthetic-duplicate", name: "Synthetic project copy", createdAt: now,
      createPhotoId: () => `photo-synthetic-copy-${++generatedPhoto}`,
    }, emptyRegistry());
    assert.notEqual(duplicate.job.id, validatedSource.id);
    assert.equal(duplicate.job.documents.find(item => item.id === imported.revision.id)?.sha256, imported.revision.sha256);
    assert.notEqual(duplicate.job.site, validatedSource.site, "nested mutable site record is independently cloned");
    assert.notEqual(duplicate.job.documents, validatedSource.documents, "document revision list is independently cloned");
    assert.notEqual(duplicate.job.runs[0], validatedSource.runs[0], "measurement record is independently cloned");
    assert.equal(duplicate.job.photos[0].id, duplicate.photoIds.get(sourcePhotoId));
    assert.equal(duplicate.job.runs[0].photoIds[0], duplicate.job.photos[0].id, "photo links follow fresh photo identities");

    duplicate.job.site.address = "Edited in duplicate";
    assert.equal(validatedSource.site.address, "Original site");
    validatedSource.site.address = "Edited in source";
    assert.equal(duplicate.job.site.address, "Edited in duplicate");
    duplicate.job.photos[0].caption = "Duplicate-only caption";
    assert.equal(validatedSource.photos[0].caption, "Synthetic fixture");

    const dispose = await copyProjectDuplicateAssets(validatedSource, duplicate, plans, photos);
    const sourcePlan = await readVerifiedProjectPlan(validatedSource.id, imported.revision, plans);
    const copiedPlan = await readVerifiedProjectPlan(duplicate.job.id, imported.revision, plans);
    assert.equal(sourcePlan.binary.documentId, copiedPlan.binary.documentId, "same drawing identity is scoped by project id");
    assert.equal(sourcePlan.binary.sha256, copiedPlan.binary.sha256);
    assert.notEqual((await plans.getReadOnly!(validatedSource.id, imported.revision))?.projectId,
      (await plans.getReadOnly!(duplicate.job.id, imported.revision))?.projectId);
    assert.deepEqual([...sourcePlan.binary.bytes], [...copiedPlan.binary.bytes], "source bytes are exact and independently stored");
    copiedPlan.binary.bytes[0] = 0;
    assert.equal((await readVerifiedProjectPlan(duplicate.job.id, imported.revision, plans)).binary.bytes[0], svg[0], "a caller cannot mutate stored bytes through a read result");

    const copiedPhoto = duplicate.job.photos[0];
    const copiedPhotoContent = await photos.get(duplicate.job.id, copiedPhoto.id);
    assert.ok(copiedPhotoContent);
    assert.notEqual(copiedPhotoContent.id, sourcePhotoContent.id);
    assert.deepEqual(new Uint8Array(copiedPhotoContent.bytes), png);

    // Exercise the actual active-project CAS persistence and shelf reload path with synthetic records.
    const storage = new MemoryStorage();
    const firstSave = saveFencingJob(validatedSource, storage);
    assert.equal(firstSave.ok, true);
    const toCopy = planProjectSwitch({ currentJob: validatedSource, currentRaw: firstSave.raw!, targetId: null,
      registry: readRegistry(storage), shelvedTargetText: null, createJobText: () => JSON.stringify(duplicate.job) });
    applySwitchWrites(storage, toCopy);
    const copySave = saveFencingJob(parseFencingJob(JSON.parse(toCopy.nextMainText)), storage, { expectedRaw: firstSave.raw! });
    assert.equal(copySave.ok, true);
    applySwitchRemoves(storage, toCopy);
    let reloadedCopy = loadFencingJob(storage).job!;
    assert.equal(reloadedCopy.id, duplicate.job.id);
    assert.equal(reloadedCopy.site.address, "Edited in duplicate");

    const backToSource = planProjectSwitch({ currentJob: reloadedCopy, currentRaw: copySave.raw!, targetId: validatedSource.id,
      registry: readRegistry(storage), shelvedTargetText: peekShelvedJobText(storage, validatedSource.id),
      createJobText: () => { throw Error("unused"); } });
    applySwitchWrites(storage, backToSource);
    const sourceSave = saveFencingJob(parseFencingJob(JSON.parse(backToSource.nextMainText)), storage, { expectedRaw: copySave.raw! });
    assert.equal(sourceSave.ok, true);
    applySwitchRemoves(storage, backToSource);
    const reloadedSource = loadFencingJob(storage).job!;
    assert.equal(reloadedSource.id, validatedSource.id);
    reloadedSource.site.address = "Source changed after copying";
    const editedSourceSave = saveFencingJob(reloadedSource, storage, { expectedRaw: sourceSave.raw! });
    assert.equal(editedSourceSave.ok, true);

    const backToCopy = planProjectSwitch({ currentJob: reloadedSource, currentRaw: editedSourceSave.raw!, targetId: duplicate.job.id,
      registry: readRegistry(storage), shelvedTargetText: peekShelvedJobText(storage, duplicate.job.id),
      createJobText: () => { throw Error("unused"); } });
    applySwitchWrites(storage, backToCopy);
    assert.equal(saveFencingJob(parseFencingJob(JSON.parse(backToCopy.nextMainText)), storage, { expectedRaw: editedSourceSave.raw! }).ok, true);
    applySwitchRemoves(storage, backToCopy);
    reloadedCopy = loadFencingJob(storage).job!;
    assert.equal(reloadedCopy.site.address, "Edited in duplicate", "source edits do not leak into the duplicate after persistence and reload");
    assert.equal(parseFencingJob(JSON.parse(peekShelvedJobText(storage, validatedSource.id)!)).site.address, "Source changed after copying");

    await plans.remove(duplicate.job.id, imported.revision.id);
    assert.equal((await readVerifiedProjectPlan(validatedSource.id, imported.revision, plans)).binary.sha256, imported.revision.sha256,
      "deleting the duplicate's same-id drawing does not delete the source project's drawing");
    await photos.delete(duplicate.job.id, copiedPhoto.id);
    assert.ok(await photos.get(validatedSource.id, sourcePhotoId), "deleting the duplicate evidence does not delete the source evidence");
    await dispose();

    const racingPhotos: PhotoContentStore = {
      get: (projectId, id, expected) => photos.get(projectId, id, expected),
      put: (projectId, content) => photos.put(projectId, content),
      putNew: async (projectId, content) => {
        // Model a competing writer winning the ID after preflight, before this writer's add.
        await photos.put(projectId, content);
        throw Error("simulated concurrent photo id claim");
      },
      delete: (projectId, id) => photos.delete(projectId, id),
      list: projectId => photos.list(projectId),
    };
    await assert.rejects(
      copyProjectDuplicateAssets(validatedSource, duplicate, plans, racingPhotos),
      /simulated concurrent photo id claim/,
    );
    assert.equal(await plans.getReadOnly!(duplicate.job.id, imported.revision), null,
      "a failed copy removes its own previously-added plan bytes");
    assert.ok(await photos.get(duplicate.job.id, copiedPhoto.id),
      "a failed copy does not remove a photo record created by a competing writer");
    await photos.delete(duplicate.job.id, copiedPhoto.id);
  });
});

describe("assistant project tabs", () => {
  it("reads junk as no tabs and normalizes stored lists", () => {
    const storage = new MemoryStorage();
    assert.deepEqual(readTabs(storage), []);
    for (const text of ["bad", "{}", "42", '["a", 3, null, "", "a", "b"]']) {
      storage.setItem(ASSISTANT_PROJECT_TABS_KEY, text);
      assert.deepEqual(readTabs(storage), text.startsWith("[") ? ["a", "b"] : []);
    }
    assert.deepEqual(writeTabs(storage, ["b", "a", "b"]), ["b", "a"]);
    assert.equal(storage.getItem(ASSISTANT_PROJECT_TABS_KEY), '["b","a"]');
  });
  it("opens without moving existing tabs, closes, and picks the neighbour to focus", () => {
    let tabs = openTab([], "job-a");
    tabs = openTab(tabs, "job-b");
    tabs = openTab(tabs, "job-c");
    assert.deepEqual(tabs, ["job-a", "job-b", "job-c"]);
    assert.equal(openTab(tabs, "job-a"), tabs, "re-opening keeps order and identity");
    assert.equal(normalizeTabs(tabs), tabs);
    assert.deepEqual(closeTab(tabs, "job-b"), ["job-a", "job-c"]);
    assert.equal(closeTab(tabs, "job-zzz"), tabs);
    assert.equal(nextTabAfterClose(tabs, "job-b"), "job-c");
    assert.equal(nextTabAfterClose(tabs, "job-c"), "job-b");
    assert.equal(nextTabAfterClose(["job-a"], "job-a"), null);
    assert.equal(nextTabAfterClose(tabs, "job-zzz"), null);
    assert.throws(() => openTab(tabs, ""), /project id/);
  });
  it(`caps at ${MAX_PROJECT_TABS} tabs by evicting the oldest`, () => {
    let tabs: string[] = [];
    for (let i = 0; i < MAX_PROJECT_TABS; i += 1) tabs = openTab(tabs, `job-${i}`);
    assert.equal(tabs.length, MAX_PROJECT_TABS);
    const overflow = openTab(tabs, "job-extra");
    assert.equal(overflow.length, MAX_PROJECT_TABS);
    assert.equal(overflow[0], "job-1");
    assert.equal(overflow.at(-1), "job-extra");
    assert.equal(normalizeTabs([...tabs, "job-x", "job-y"]).length, MAX_PROJECT_TABS);
  });
});
