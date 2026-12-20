import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../domain.ts";
import { loadFencingJob, saveFencingJob, FENCING_JOB_STORAGE_KEY } from "../persistence.ts";
import { STORAGE_FULL_MESSAGE, architectKey, loadArchitect, saveArchitect } from "../architect/persistence.ts";
import { emptyProject } from "../architect/model.ts";
import { createProjectMaterials, projectMaterialsKey, restoreProjectMaterials, saveProjectMaterials } from "../construction/projectMaterials.ts";
import { createAltitudeTakeoff, persistTakeoff, restoreTakeoff, takeoffKey } from "../construction/altitudeTakeoff.ts";
import { createEmptyInventory } from "../construction/inventory.ts";
import { inventoryStorageKey, loadComponentInventory, saveComponentInventory } from "../construction/inventoryPersistence.ts";
import { emptyPriceBookLibrary, persistPriceBooks, priceBookKey, readPriceBooks } from "../pricing/priceBooks.ts";
import { DEFAULT_PROJECT_WORKSPACE_SETTINGS, projectWorkspaceSettingsDefaults, projectWorkspaceSettingsKey, readProjectWorkspaceSettings, saveProjectWorkspaceSettings } from "../projectWorkspaceSettings.ts";
import { DEFAULT_APPEARANCE, PROJECT_APPEARANCE_SCHEMA, VISUAL_PRESETS, loadAppearance, presetAppearance, projectAppearanceKey, saveAppearance } from "../buildingAppearance.ts";
import { loadFramingDefaults, projectFramingDefaultsStorageKey, researchedFramingDefaults, saveFramingDefaults } from "../framingDefaults.ts";
import { createCandidateFencingRecipeSet } from "../fencingRecipes.ts";
import { fencingRecipeStorageKey, loadFencingRecipeSet, saveFencingRecipeSet } from "../fencingRecipePersistence.ts";
import { readSheetReferences, saveSheetReferences, sheetReferencesKey } from "../architect/sheetReferenceRules.ts";
import { exportLogKey, readExportLog, recordExport } from "../exportLog.ts";
import { createTrial, restoreTrial, saveTrial, trialKey } from "../construction/connectionTrial.ts";
import { persistReferencePriceSheet, readReferencePriceSheet, referencePriceSheetKey } from "../pricing/referencePriceSheet.ts";
import { bomStorageKey, loadBomState, saveBomState } from "../bomPersistence.ts";
import { createBomState, serializeBomState } from "../bomState.ts";
import { beginMigrationAudit, migrationAuditKey } from "./migrationAudit.ts";
import { PROJECT_REGISTRY_KEY, readRegistryStrict, serializeRegistry, emptyRegistry } from "../projectRegistry.ts";
import { isStorageFullFailure, plainStorageMessage, storageFailureReason, storageWriteFailure } from "../../lib/storageFailure.ts";
import { STORAGE_FULL_SENTENCE } from "../../lib/storageErrors.ts";
import { modelViewRecordKey, invalidateModelViews, publishModelView, readStoredModelView, recordModelView, writeStoredModelView } from "../modelViewSnapshot.ts";
import { createModelRevision, modelRevisionArchive, modelRevisionStorageKey, readModelRevisions, writeModelRevisions } from "../modelComparison.ts";
import { createModelIssue, modelIssueArchive, modelIssueStorageKey, readModelIssues, writeModelIssues } from "../modelIssues.ts";
import { createModelPresentation, modelPresentationArchive, modelPresentationStorageKey, readModelPresentation, writeModelPresentation } from "../modelPresentation.ts";
import { createFederationRecord, federationStorageKey, readFederationRecord, writeFederationRecord, type FederationRecordMember } from "../modelFederation.ts";
import { RUN_RECORD_STORAGE_PREFIX, loadProjectRuns, startRun } from "../assistant/mcpRunRecord.ts";

/**
 * Q-12: a standing adversarial suite over every store that holds a person's work. Each store is described once, by an adapter, and
 * the same battery runs against all of them: malformed and hostile stored bytes, a stale writer, a failing write and another
 * project's record. The contract is the same everywhere: loading never throws and never changes what is stored; a blocked store is
 * never overwritten; a stale writer is refused and the newer bytes survive; a failed write leaves the stored bytes as they were.
 * Adding a store means adding an adapter here, and the test fails if a persisted key family exists that no adapter covers.
 */
type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void; dump(): Record<string, string> };
function memoryStorage(initial: Record<string, string> = {}, options: { failWrites?: () => boolean } = {}): Storage {
  const map = new Map(Object.entries(initial));
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => { if (options.failWrites?.()) throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" }); map.set(key, value); },
    removeItem: key => void map.delete(key), dump: () => Object.fromEntries(map) };
}

type Session = { blocked: boolean; raw: string | null };
type Adapter = {
  name: string; key: string;
  /** Serialised valid record for this project, and a different valid record written by "another window". */
  valid(): string; otherWriter(): string; otherProject(): string;
  load(storage: Storage): Session;
  /** Tries to save a valid change through a session. Returns true when the store accepted it. */
  save(storage: Storage, session: Session): boolean;
  /** True: a save over unreadable bytes is refused outright. False: the store allows an explicit recovery overwrite but must copy the old bytes aside first. */
  refusesWhenBlocked: boolean;
  /** False for a store with a single slot that is not keyed by project (the record carries its own identity). */
  perProjectKey?: boolean;
  /** False for a store with no revision or compare-and-write: derived or append-only data that is read fresh on every write. */
  staleApplies?: boolean;
};

const ID = "job-adversarial";
const OTHER = "job-someone-else";
const once = <T,>(make: () => T) => { let value: T | undefined; return () => (value ??= make()); };
const sessionOf = (s: { raw: string | null; blocked: boolean }) => ({ raw: s.raw, blocked: s.blocked });
const reviewView = (projectId: string) => {
  invalidateModelViews(null, null, null);
  return publishModelView({ projectId, documentId: "drawing-a", sourceSha256: "a".repeat(64), sceneId: "model-a", sceneSha256: "c".repeat(64), selection: "wall-a",
    view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" },
    camera: { projection: "perspective", position: [2, 2, 2], target: [0, 0, 0], up: [0, 1, 0], zoom: 1, near: 0.1, far: 100,
      projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } });
};

const adapters: Adapter[] = [
  (() => {
    const make = (id: string, name: string) => JSON.stringify({ ...emptyProject(id), name });
    let held: ReturnType<typeof loadArchitect>;
    return { name: "architect design", key: architectKey(ID), valid: once(() => make(ID, "Authored")), otherWriter: once(() => make(ID, "Another window")), otherProject: once(() => make(OTHER, "Other")),
      load: storage => { held = loadArchitect(ID, storage); return sessionOf(held); },
      save: (storage, _s) => { const before = storage.getItem(architectKey(ID)); const next = saveArchitect(held, { ...held.value, name: "Changed by this window" }, storage); return !next.blocked && next.error === null && storage.getItem(architectKey(ID)) !== before; },
      refusesWhenBlocked: true } satisfies Adapter;
  })(),
  (() => {
    const make = (id: string, revision = 1) => JSON.stringify({ ...createProjectMaterials(id), revision });
    let held: ReturnType<typeof restoreProjectMaterials>;
    return { name: "project materials", key: projectMaterialsKey(ID), valid: () => make(ID), otherWriter: () => make(ID, 7), otherProject: () => make(OTHER),
      load: storage => { held = restoreProjectMaterials(storage, ID); return sessionOf(held); },
      save: (storage, _s) => { const before = storage.getItem(projectMaterialsKey(ID)); const next = saveProjectMaterials(storage, held, { ...held.value, revision: held.value.revision + 1 }); return !next.blocked && next.error === null && storage.getItem(projectMaterialsKey(ID)) !== before; },
      refusesWhenBlocked: true } satisfies Adapter;
  })(),
  (() => {
    const make = (id: string, revision = 1) => JSON.stringify({ ...createAltitudeTakeoff(id), revision });
    let held: ReturnType<typeof restoreTakeoff>;
    return { name: "source takeoff", key: takeoffKey(ID), valid: () => make(ID), otherWriter: () => make(ID, 9), otherProject: () => make(OTHER),
      load: storage => { held = restoreTakeoff(storage, ID); return sessionOf(held); },
      save: (storage, _s) => { const before = storage.getItem(takeoffKey(ID)); const next = persistTakeoff(storage, held, { ...held.value, revision: held.value.revision + 1 }); return !next.blocked && next.error === null && storage.getItem(takeoffKey(ID)) !== before; },
      refusesWhenBlocked: true } satisfies Adapter;
  })(),
  (() => {
    const make = (id: string, revision = 0) => JSON.stringify({ ...emptyPriceBookLibrary(id), revision });
    let held: ReturnType<typeof readPriceBooks>;
    return { name: "price books", key: priceBookKey(ID), valid: () => make(ID), otherWriter: () => make(ID, 5), otherProject: () => make(OTHER),
      load: storage => { held = readPriceBooks(storage, ID); return sessionOf(held); },
      save: (storage, _s) => { const before = storage.getItem(priceBookKey(ID)); try { persistPriceBooks(storage, held, { ...held.value, revision: held.value.revision + 1 }); } catch { return false; } return storage.getItem(priceBookKey(ID)) !== before; },
      refusesWhenBlocked: true } satisfies Adapter;
  })(),
  (() => {
    const make = (id: string, revision = 1) => JSON.stringify({ ...createEmptyInventory(id), revision });
    let loadedOk = false;
    return { name: "component inventory", key: inventoryStorageKey(ID), valid: () => make(ID), otherWriter: () => make(ID, 4), otherProject: () => make(OTHER),
      load: storage => { const r = loadComponentInventory(ID, storage); loadedOk = r.ok; return { blocked: !r.ok && r.reason !== "not-found", raw: storage.getItem(inventoryStorageKey(ID)) }; },
      save: (storage, _s) => { const before = storage.getItem(inventoryStorageKey(ID)); const inv = createEmptyInventory(ID); const r = saveComponentInventory(ID, { ...inv, revision: inv.revision + 1 }, storage); void loadedOk; return r.ok && storage.getItem(inventoryStorageKey(ID)) !== before; },
      refusesWhenBlocked: false } satisfies Adapter;
  })(),
  (() => {
    const job = (id: string, name: string) => { const j = createDefaultJob("2026-10-22T00:00:00.000Z"); return JSON.stringify({ ...j, id, name }); };
    let held: ReturnType<typeof loadFencingJob>;
    return { name: "project record", key: FENCING_JOB_STORAGE_KEY, valid: () => job(ID, "Authored"), otherWriter: () => job(ID, "Another window"), otherProject: () => job(OTHER, "Other"),
      load: storage => { held = loadFencingJob(storage); return { blocked: held.job === null && held.error !== null, raw: held.raw }; },
      save: (storage, _s) => { if (!held.job) return false; const r = saveFencingJob({ ...held.job, name: "Changed by this window" }, storage, { expectedRaw: held.raw }); return r.ok; },
      // saveFencingJob has no session: the application stops saving when the load reported an error, so the store itself only
      // refuses stale writers (expectedRaw). The "blocked" rows below are therefore asserted at the load, not the save.
      refusesWhenBlocked: false, perProjectKey: false } satisfies Adapter;
  })(),
  (() => {
    const make = (currency: "AUD" | "NZD") => JSON.stringify({ currency, rows: [] });
    let held: ReturnType<typeof readReferencePriceSheet>;
    return { name: "reference price sheet", key: referencePriceSheetKey(ID), valid: () => make("AUD"), otherWriter: () => make("NZD"), otherProject: () => make("AUD"),
      load: storage => { held = readReferencePriceSheet(storage, ID); return { blocked: held.blocked, raw: held.raw }; },
      save: (storage, _s) => { const key = referencePriceSheetKey(ID), before = storage.getItem(key); try { persistReferencePriceSheet(storage, held, { ...held.value, currency: held.value.currency === "USD" ? "GBP" : "USD" }); } catch { return false; } return storage.getItem(key) !== before; },
      refusesWhenBlocked: true, perProjectKey: false } satisfies Adapter;
  })(),
  (() => {
    const edit = (id: string, note: string, revision: number) => { const t = createTrial(id); return JSON.stringify({ ...t, reviews: t.reviews.map((r, i) => (i === 0 ? { ...r, note, revision } : r)) }); };
    let held: ReturnType<typeof restoreTrial>;
    return { name: "connection trial", key: trialKey(ID), valid: () => JSON.stringify(createTrial(ID)), otherWriter: () => edit(ID, "changed in another window", 2), otherProject: () => JSON.stringify(createTrial(OTHER)),
      load: storage => { held = restoreTrial(storage, ID); return { blocked: held.blocked, raw: held.raw }; },
      save: (storage, _s) => { const key = trialKey(ID), before = storage.getItem(key); const value = JSON.parse(edit(ID, "changed by this window", 2)); const next = saveTrial(storage, held, value); return !next.blocked && next.error === null && storage.getItem(key) !== before; },
      refusesWhenBlocked: true } satisfies Adapter;
  })(),
  (() => {
    return { name: "bill of materials state", key: bomStorageKey(ID), valid: () => serializeBomState(createBomState(ID)), otherWriter: () => serializeBomState({ ...createBomState(ID), stateRevision: 3 }), otherProject: () => serializeBomState(createBomState(OTHER)),
      load: storage => { const r = loadBomState(ID, storage); return { blocked: !r.ok && r.reason !== "not-found", raw: storage.getItem(bomStorageKey(ID)) }; },
      save: (storage, _s) => { const key = bomStorageKey(ID), before = storage.getItem(key); const r = saveBomState({ ...createBomState(ID), stateRevision: 1 }, storage); return r.ok && storage.getItem(key) !== before; },
      refusesWhenBlocked: false } satisfies Adapter;
  })(),
  (() => {
    const input = (projectId: string, tag: string) => ({ projectId, legacyKey: "xray:fencing-job:v1", legacyRaw: "legacy-" + tag, fromVersion: 1, toVersion: 2, serialized: "result-" + tag, resultRevision: 1, now: "2026-10-22T00:00:00.000Z", makeId: () => "audit-" + tag });
    const produce = (projectId: string, tag: string) => { const m = memoryStorage(); beginMigrationAudit(m, input(projectId, tag)); return m.getItem(migrationAuditKey(projectId)) as string; };
    const readable = (raw: string | null) => { if (raw === null) return true; try { beginMigrationAudit(memoryStorage({ [migrationAuditKey(ID)]: raw }), input(ID, "probe")); return true; } catch { return false; } };
    return { name: "migration audit", key: migrationAuditKey(ID), valid: () => produce(ID, "a"), otherWriter: () => produce(ID, "b"), otherProject: () => produce(OTHER, "c").replace(new RegExp(encodeURIComponent(OTHER), "g"), OTHER),
      load: storage => { const raw = storage.getItem(migrationAuditKey(ID)); return { blocked: !readable(raw), raw }; },
      save: (storage, _s) => { const key = migrationAuditKey(ID), before = storage.getItem(key); try { beginMigrationAudit(storage, input(ID, "next")); } catch { return false; } return storage.getItem(key) !== before; },
      refusesWhenBlocked: true, staleApplies: false } satisfies Adapter;
  })(),
  (() => {
    const ref = (label: string) => ({ id: "r-" + label, label, fromSheetId: "a", toSheetId: "b", toIssueId: null, createdAt: "2026-10-24T00:00:00.000Z" });
    const doc = (projectId: string, label: string) => JSON.stringify({ projectId, references: [ref(label)] });
    let held: ReturnType<typeof readSheetReferences>;
    return { name: "sheet references", key: sheetReferencesKey(ID), valid: () => doc(ID, "one"), otherWriter: () => doc(ID, "two"), otherProject: () => doc(OTHER, "one"),
      load: storage => { held = readSheetReferences(storage, ID); return { blocked: held.blocked, raw: held.raw }; },
      save: (storage, _s) => { const key = sheetReferencesKey(ID), before = storage.getItem(key); const next = saveSheetReferences(storage, held, [...held.value, ref("added")]); return !next.blocked && next.error === null && storage.getItem(key) !== before; },
      refusesWhenBlocked: true } satisfies Adapter;
  })(),
  (() => {
    const sceneId = "model-a";
    const revision = (projectId: string, label: string) => createModelRevision({
      identity: { projectId, documentId: "drawing-a", sourceSha256: "a".repeat(64), sceneId, sceneSha256: "c".repeat(64) },
      label, objects: [{ id: "wall-a", label: "Wall A" }],
    }, { id: `revision-${label}`, now: "2026-10-28T00:00:00.000Z" });
    const archive = (projectId: string, label: string) => modelRevisionArchive(projectId, sceneId, [revision(projectId, label)]);
    const key = modelRevisionStorageKey(ID, sceneId);
    return { name: "model revision history", key, valid: () => archive(ID, "Baseline"), otherWriter: () => archive(ID, "Updated"), otherProject: () => archive(OTHER, "Foreign"),
      load: storage => { const raw = storage.getItem(key); try { readModelRevisions(storage, ID, sceneId); return { blocked: false, raw }; } catch { return { blocked: true, raw }; } },
      save: (storage, _session) => { const before = storage.getItem(key); return writeModelRevisions(storage, ID, sceneId, [revision(ID, "Saved"), revision(ID, "Saved second")]) && storage.getItem(key) !== before; },
      refusesWhenBlocked: true, staleApplies: false } satisfies Adapter;
  })(),
  (() => {
    const issue = (projectId: string, title: string) => createModelIssue({ projectId, title, author: "Review name", references: ["wall-a"], modelView: reviewView(projectId) },
      { id: `issue-${title}`, now: "2026-10-28T00:00:00.000Z" });
    const archive = (projectId: string, title: string) => modelIssueArchive(projectId, [issue(projectId, title)]);
    const key = modelIssueStorageKey(ID);
    return { name: "model issues", key, valid: once(() => archive(ID, "North wall")), otherWriter: once(() => archive(ID, "Roof edge")), otherProject: once(() => archive(OTHER, "Foreign issue")),
      load: storage => { const raw = storage.getItem(key); try { readModelIssues(storage, ID); return { blocked: false, raw }; } catch { return { blocked: true, raw }; } },
      save: (storage, _session) => { const before = storage.getItem(key); return writeModelIssues(storage, ID, [issue(ID, "Updated issue")]) && storage.getItem(key) !== before; },
      refusesWhenBlocked: true, staleApplies: false } satisfies Adapter;
  })(),
  (() => {
    const identity = (projectId: string) => ({ projectId, documentId: "drawing-a", sourceSha256: "a".repeat(64), sceneId: "model-a", sceneSha256: "c".repeat(64) });
    const presentation = (projectId: string, id: string) => createModelPresentation(identity(projectId), reviewView(projectId), { id: `presentation-${id}`, now: "2026-10-28T00:00:00.000Z" });
    const key = modelPresentationStorageKey(identity(ID));
    const archive = (projectId: string, id: string) => modelPresentationArchive(presentation(projectId, id));
    return { name: "model presentation", key, valid: once(() => archive(ID, "one")), otherWriter: once(() => archive(ID, "two")), otherProject: once(() => archive(OTHER, "foreign")),
      load: storage => { const raw = storage.getItem(key); try { const record = readModelPresentation(storage, identity(ID)); return { blocked: raw !== null && record === null, raw }; } catch { return { blocked: true, raw }; } },
      save: (storage, _session) => { const before = storage.getItem(key); return writeModelPresentation(storage, presentation(ID, "updated")) && storage.getItem(key) !== before; },
      refusesWhenBlocked: true, staleApplies: false } satisfies Adapter;
  })(),
  // R-12: a saved model alignment (both models' identities, versions, disciplines, origins and rotations) is kept per project.
  (() => {
    const member = (modelId: string, sceneSha256: string): FederationRecordMember => ({ modelId, title: modelId, sourceSha256: "a".repeat(64), sceneSha256,
      version: "rev-A", discipline: "Architecture", units: "m", origin: [0, 0, 0], rotationDeg: [0, 90, 0] });
    const record = (projectId: string, scene: string) => createFederationRecord(projectId, [member("designed", scene.repeat(64)), member("caroline", "2".repeat(64))], "2026-10-29T00:00:00.000Z");
    const key = federationStorageKey(ID);
    return { name: "model federation alignment", key, valid: once(() => JSON.stringify(record(ID, "1"))), otherWriter: once(() => JSON.stringify(record(ID, "3"))), otherProject: once(() => JSON.stringify(record(OTHER, "1"))),
      load: storage => { const raw = storage.getItem(key); try { readFederationRecord(storage, ID); return { blocked: false, raw }; } catch { return { blocked: true, raw }; } },
      save: (storage, _session) => { const before = storage.getItem(key); return writeFederationRecord(storage, record(ID, "4")) && storage.getItem(key) !== before; },
      refusesWhenBlocked: true, staleApplies: false } satisfies Adapter;
  })(),
];

const hostile: Array<[string, string]> = [
  ["not JSON at all", "this is not json {{{"],
  ["truncated JSON", '{"schema":"xray.architect/v1","id":"job-adversarial","walls":[{"id":'],
  ["an array instead of an object", "[1,2,3]"],
  ["the literal null", "null"],
  ["a future schema version", JSON.stringify({ schema: "xray.future/v99", id: ID, schemaVersion: 99, revision: 1 })],
  ["a prototype-pollution attempt", '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"id":"job-adversarial"}'],
  ["wrong field types", JSON.stringify({ schema: 1, id: { nested: true }, revision: "one", walls: "none" })],
  ["an empty string", ""],
  ["an 8 MB string", "x".repeat(8 * 1024 * 1024)],
];

for (const adapter of adapters) {
  test(`${adapter.name}: an empty store loads as empty, and a valid record round-trips`, () => {
    const empty = memoryStorage();
    assert.equal(adapter.load(empty).raw, null);
    assert.deepEqual(empty.dump(), {}, "loading an empty store writes nothing");
    const storage = memoryStorage({ [adapter.key]: adapter.valid() });
    const session = adapter.load(storage);
    assert.equal(session.blocked, false);
    assert.equal(session.raw, adapter.valid());
  });

  test(`${adapter.name}: hostile stored bytes never throw, never change the store, and are never overwritten`, () => {
    for (const [label, bytes] of hostile) {
      const storage = memoryStorage({ [adapter.key]: bytes });
      const before = storage.dump();
      let session!: Session;
      assert.doesNotThrow(() => { session = adapter.load(storage); }, `${label}: loading must not throw`);
      assert.deepEqual(storage.dump(), before, `${label}: loading changed the store`);
      assert.equal(session.blocked, true, `${label}: unreadable bytes must be reported, not treated as empty`);
      assert.equal(session.raw, bytes, `${label}: the original bytes are kept in the session`);
      assert.equal(({} as Record<string, unknown>).polluted, undefined, `${label}: Object.prototype is not polluted`);
      adapter.save(storage, session);
      if (adapter.refusesWhenBlocked) assert.deepEqual(storage.dump(), before, `${label}: a blocked store must not be overwritten by a save`);
      else if (storage.getItem(adapter.key) !== bytes)
        assert.ok(Object.entries(storage.dump()).some(([k, v]) => k.startsWith(adapter.key + ":recovery:") && v === bytes), `${label}: unreadable bytes were replaced without a copy being kept`);
    }
  });

  // The project record is a single slot that is not keyed by project, so this case does not apply to it.
  if (adapter.perProjectKey !== false) test(`${adapter.name}: another project's record under this key is blocked, not adopted`, () => {
    const storage = memoryStorage({ [adapter.key]: adapter.otherProject() });
    const before = storage.dump();
    const session = adapter.load(storage);
    assert.equal(session.blocked, true);
    assert.deepEqual(storage.dump(), before);
  });

  // An append-only store (the migration audit) has no revision to compare and reads fresh on every write. (The bill of materials state used to be listed here as "derived";
// a measured stale window overwrote a newer state, so it now refuses a save from an older revision like the rest.)
  if (adapter.staleApplies !== false) test(`${adapter.name}: a stale writer is refused and the newer bytes survive`, () => {
    const storage = memoryStorage({ [adapter.key]: adapter.valid() });
    const session = adapter.load(storage);
    storage.setItem(adapter.key, adapter.otherWriter());
    const newer = storage.dump();
    assert.equal(adapter.save(storage, session), false, "the stale save must be refused");
    assert.deepEqual(storage.dump(), newer, "the other window's bytes are untouched");
  });

  test(`${adapter.name}: a failing write (quota) leaves the stored bytes as they were`, () => {
    let failing = false;
    const storage = memoryStorage({ [adapter.key]: adapter.valid() }, { failWrites: () => failing });
    const session = adapter.load(storage);
    const before = storage.dump();
    failing = true;
    assert.doesNotThrow(() => adapter.save(storage, session));
    assert.deepEqual(storage.dump(), before);
    failing = false;
    assert.equal(adapter.save(storage, adapter.load(storage)), true, "once storage recovers the save works again");
  });
}

test("the project library registry refuses to rewrite an unreadable library and keeps its bytes", () => {
  for (const [label, bytes] of hostile.filter(([, b]) => b.length < 100000)) {
    const storage = memoryStorage({ [PROJECT_REGISTRY_KEY]: bytes });
    const before = storage.dump();
    assert.throws(() => readRegistryStrict(storage), /unreadable|preserved/i, label);
    assert.deepEqual(storage.dump(), before, label);
  }
  const good = memoryStorage({ [PROJECT_REGISTRY_KEY]: serializeRegistry(emptyRegistry()) });
  assert.doesNotThrow(() => readRegistryStrict(good));
});

test("every persisted data store has an adversarial adapter: a new key family fails this test until it is covered", async () => {
  const { readFileSync, readdirSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const root = new URL("../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const sources: string[] = [];
  const walk = (dir: string) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) sources.push(path); } };
  walk(root);
  const families = new Set<string>();
  for (const path of sources) for (const m of readFileSync(path, "utf8").matchAll(/["'`](xray:[a-z0-9-]+)/g)) families.add(m[1]);
  const covered = new Set(["xray:architect", "xray:project-materials", "xray:source-takeoff", "xray:price-books", "xray:component-inventory", "xray:fencing-job", "xray:projects",
    "xray:scale-recovery", "xray:project-shelf", "xray:reference-price-sheet", "xray:connection-trial", "xray:bom-state", "xray:migration-audit", "xray:project-workspace-settings", "xray:model-view-record", "xray:building-appearance", "xray:framing-defaults", "xray:fencing-recipe-state", "xray:export-log", "xray:sheet-references",
    "xray:model-revisions", "xray:model-issues", "xray:model-presentation", "xray:model-federation", "xray:support-tickets", "xray:mcp-runs"]);
  // Layout, preference, event and marker keys: losing or corrupting one costs a panel position, not work.
  const notDataStores = new Set([
    "xray:rail-layout", "xray:expand-top-row", "xray:open-project-menu", "xray:last-pane", "xray:design-mode", "xray:open-worksheet", "xray:industry-worksheet", "xray:next-steps-hidden", "xray:unit-system", "xray:unit-system-changed", "xray:monkey-tab", "xray:monkey", "xray:visual-settings-width", "xray:editing-workspace", "xray:draftsman-dock", "xray:assistant-rail",
    "xray:assistant-rail-toggle", "xray:assistant-panel", "xray:assistant-project-tabs", "xray:top-row", "xray:plan-model-split", "xray:assistant-tab-ui", "xray:assistant-project-ui",
    "xray:assistant-execution-budget", "xray:assistant-diagrams", "xray:assistant-developer-mode", "xray:assistant-cost-rate", "xray:assistant-permissions", "xray:assistant-provider",
    "xray:assistant-context-floor", "xray:workspace-lock", "xray:site-ack", "xray:quote-from", "xray:ncc-reference-library",
    "xray:architect-controller-ready", "xray:draftsman-controller-ready", "xray:inspect-component", "xray:sheet-lifecycle-changed", "xray:rail-widths-changed",
    "xray:project-library-changed", "xray:price-books-changed", "xray:open-canvas", "xray:close-settings", "xray:qs-highlight-entity", "xray:project-initialization",
    "xray:collab-pins-updated", "xray:collab-pin-jump", "xray:quote-trace-to-3d", "xray:quote-trace-to-estimate", "xray:open-present-mode",
    // A Web Locks name that serialises project switches, not stored data.
    "xray:project-lifecycle", "xray:export-logged", "xray:export-not-logged",
    // Whether the Getting started card was hidden on this browser: losing it costs one click.
    "xray:onboarding-dismissed",
    // How tall the sheet list and the plan are on Sheets & files: a display preference. Hostile bytes give the defaults (sheetsLayout.test.ts).
    "xray:sheets-layout",
    // Display preferences for the resizable 2D/3D Measured Geometry heights + CustomEvent channels for dropping 3D/BIM/GIS files on Drawings.
    "xray:evidence-plan-height", "xray:evidence-model-height", "xray:open-universal-model-file", "xray:open-universal-model-tab",
    // The half-typed line on the Priced worksheet: losing it costs retyping one line. Hostile bytes, a missing store and a full store give an empty form (typedRate.test.ts, "the half-typed line").
    "xray:typed-rate-draft",
    // Q-05: which information-requirement rule set a project is checked against: losing it costs choosing it again. Hostile bytes, a foreign
    // project, an unknown rule set and a store that refuses reads or writes all read as no selection and never throw (informationRequirements.test.ts).
    "xray:information-requirements",
    // In-memory window event only. Both assistant panels refresh the CLI status without storing any account data.
    "xray:chatgpt-connection-changed",
    // Display preference for the live assistant on-screen cursor toggle. Hostile/missing bytes safely default to true (assistantPointer.test.ts).
    "xray:assistant-pointer-visible",
    // M1-M7 DOM CustomEvent names, ephemeral pre-reload chat handoff, and UI preference keys (losing one resets a UI filter or optional field, not saved project work).
    "xray:assistant-chat-pending", "xray:demo-tour-action", "xray:open-takeoff-pack", "xray:open-engineering-3d", "xray:open-source-building",
    "xray:ncc-jurisdiction", "xray:selected-trade", "xray:selected-trade-changed", "xray:play-walkthrough-video", "xray:project-tabs-changed",
    "xray:quote-abn", "xray:quote-licence",
    "xray:arch-canvases-height", "xray:measure-plan-height", "xray:ai-off", "xray:demo-folder-dismissed", "xray:open-architect-workspace", "xray:stale-chunk-reloaded",
    // Round 23 S1 Scope Completeness Checklist job-type/N/A preference (hostile-bytes fail closed in round23ScopeAndTemplates.test.ts) + DOM CustomEvent names.
    "xray:scope-checklist", "xray:scope-checklist-changed", "xray:universal-model-changed",
    // Sprint B #35-#36 DOM CustomEvent names (empty-state hub & CommandPalette view routing).
    "xray:trigger-open-plan", "xray:open-starter-templates", "xray:open-prepared-sample", "xray:open-model-view",
    // Sprint C #20 DOM CustomEvent name dispatched when the Present Mode controller bridge mounts.
    "xray:present-controller-ready",
    // In-memory window CustomEvents and Tauri bridge event channel (never persisted to storage).
    "xray:site-survey-changed", "xray:claude-connection-changed", "xray:bcf-issues-changed", "xray:project-memory-changed",
    "xray:gemini-oauth-connection-changed", "xray:mcp-bridge-call",
    // Local MCP permission preference (grantLevel/planMode/groupLevels); malformed bytes fail closed to safe "read" defaults (mcpGovernance.ts).
    "xray:mcp-governance",
  ]);
  // Data stores NOT yet under this suite: the honest gap. Each leaves this list by getting an adapter.
  // scale-recovery and project-shelf left this list when adversarialScaleShelf.test.ts covered them; the list is empty and a store that cannot yet be covered goes here by name.
  const notYetCovered = new Set<string>();
  for (const listed of notYetCovered) assert.ok(families.has(listed), `${listed} is listed as not yet covered but no longer exists: remove it from the list`);
  const uncovered = [...families].filter(f => !covered.has(f) && !notDataStores.has(f) && !notYetCovered.has(f));
  assert.deepEqual(uncovered, [], "a persisted key family has no adversarial adapter and is not listed as a non-data store: " + uncovered.join(", "));
  assert.equal(notYetCovered.size, 0, "every persisted data store is under an adversarial test");
});

// Preference-class stores: per-project settings that fail closed to their defaults. The contract is lighter than for the stores above, on purpose: an unreadable
// or foreign record is never adopted and never throws, and loading never writes, but it is read as the defaults and a later save replaces it (losing a corrupted
// preference costs a setting, not work). A failed write must leave the stored bytes as they were.
type PrefAdapter = {
  name: string; key: string;
  valid(): string; otherProject(): string;
  /** A JSON-comparable view of what a load returned, and the same view for the defaults. */
  view(storage: Storage): unknown; defaults(): unknown;
  /** Saves a non-default value; may throw or return false when the write fails. */
  save(storage: Storage): void | boolean;
};
const prefAdapters: PrefAdapter[] = [
  (() => {
    const nondefault = { ...DEFAULT_PROJECT_WORKSPACE_SETTINGS, skin: DEFAULT_PROJECT_WORKSPACE_SETTINGS.skin === "navy" ? "paper" : "navy" } as typeof DEFAULT_PROJECT_WORKSPACE_SETTINGS;
    const record = (id: string) => JSON.stringify({ projectId: id, ...nondefault });
    return { name: "project workspace settings", key: projectWorkspaceSettingsKey(ID), valid: () => record(ID), otherProject: () => record(OTHER),
      view: storage => readProjectWorkspaceSettings(ID, storage), defaults: () => projectWorkspaceSettingsDefaults(),
      save: storage => saveProjectWorkspaceSettings(ID, nondefault, storage) } satisfies PrefAdapter;
  })(),
  (() => {
    const appearance = presetAppearance(VISUAL_PRESETS[1].id);
    const record = (id: string) => JSON.stringify({ schema: PROJECT_APPEARANCE_SCHEMA, projectId: id, appearance });
    return { name: "building appearance", key: projectAppearanceKey(ID), valid: () => record(ID), otherProject: () => record(OTHER),
      view: storage => loadAppearance(storage, ID), defaults: () => ({ ...DEFAULT_APPEARANCE }),
      save: storage => saveAppearance(storage, ID, appearance) } satisfies PrefAdapter;
  })(),
  (() => {
    const changed = { ...researchedFramingDefaults(), noggingRowsAuto: false, noggingRows: 3 };
    const produce = (id: string) => { const m = memoryStorage(); saveFramingDefaults(id, changed, m); return m.getItem(projectFramingDefaultsStorageKey(id)) as string; };
    return { name: "framing defaults", key: projectFramingDefaultsStorageKey(ID), valid: () => produce(ID), otherProject: () => produce(OTHER).replace(new RegExp(encodeURIComponent(OTHER), "g"), OTHER),
      view: storage => loadFramingDefaults(ID, storage).values, defaults: () => researchedFramingDefaults(),
      save: storage => saveFramingDefaults(ID, changed, storage) } satisfies PrefAdapter;
  })(),
  // R-08: a recorded 3D view (camera, selected part, note) is kept per project; an unreadable or foreign record reads as "no recorded view".
  (() => {
    const SHA = "a".repeat(64);
    const record = (id: string) => {
      invalidateModelViews(null, null, null);
      publishModelView({ projectId: id, documentId: "plan-a", sourceSha256: SHA, sceneId: "caroline", sceneSha256: "c".repeat(64), selection: "wall-3", view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" },
        camera: { projection: "perspective", position: [10, 20, 30], target: [0, 1, 2], up: [0, 1, 0], zoom: 1, near: 0.05, far: 400, projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } });
      return recordModelView(id, "plan-a", SHA, "Check the corner");
    };
    return { name: "recorded model view", key: modelViewRecordKey(ID, "plan-a", "a".repeat(64)), valid: () => JSON.stringify(record(ID)), otherProject: () => JSON.stringify(record(OTHER)),
      view: storage => readStoredModelView(storage, ID, "plan-a", SHA), defaults: () => null,
      save: storage => writeStoredModelView(storage, record(ID)) } satisfies PrefAdapter;
  })(),
  // Durable MCP run records per project: hostile or foreign records fail closed to an empty run list without throwing.
  (() => {
    const produce = (projectId: string, kind: string) => {
      const m = memoryStorage();
      startRun({ expectedJobId: projectId, kind, title: "Audit run", steps: [{ key: "step-1", title: "Verify model" }] }, m);
      return m.getItem(`${RUN_RECORD_STORAGE_PREFIX}${encodeURIComponent(projectId)}`) as string;
    };
    return {
      name: "mcp durable run records",
      key: `${RUN_RECORD_STORAGE_PREFIX}${encodeURIComponent(ID)}`,
      valid: once(() => produce(ID, "tower-audit")),
      otherProject: once(() => produce(OTHER, "tower-audit")),
      view: storage => loadProjectRuns(ID, storage),
      defaults: () => [],
      save: storage => { startRun({ expectedJobId: ID, kind: "cost-plan", title: "Cost plan run", steps: [{ key: "step-1", title: "Price elements" }] }, storage); },
    } satisfies PrefAdapter;
  })(),
];

for (const adapter of prefAdapters) {
  test(`${adapter.name}: an empty store reads as the defaults without writing, and a saved value reads back`, () => {
    const empty = memoryStorage();
    assert.deepEqual(adapter.view(empty), adapter.defaults());
    assert.deepEqual(empty.dump(), {}, "reading writes nothing");
    const storage = memoryStorage({ [adapter.key]: adapter.valid() });
    assert.notDeepEqual(adapter.view(storage), adapter.defaults(), "a valid saved record is read, not ignored");
    const saved = memoryStorage();
    assert.doesNotThrow(() => adapter.save(saved));
    assert.notDeepEqual(adapter.view(saved), adapter.defaults(), "a value saved through the store reads back");
  });

  test(`${adapter.name}: hostile stored bytes never throw, never change the store, and are read as the defaults`, () => {
    for (const [label, bytes] of hostile) {
      const storage = memoryStorage({ [adapter.key]: bytes });
      const before = storage.dump();
      let view: unknown;
      assert.doesNotThrow(() => { view = adapter.view(storage); }, `${label}: reading must not throw`);
      assert.deepEqual(storage.dump(), before, `${label}: reading changed the store`);
      assert.deepEqual(view, adapter.defaults(), `${label}: unreadable bytes are read as the defaults, not adopted`);
      assert.equal(({} as Record<string, unknown>).polluted, undefined, `${label}: Object.prototype is not polluted`);
    }
  });

  test(`${adapter.name}: another project's record under this key is not adopted`, () => {
    const storage = memoryStorage({ [adapter.key]: adapter.otherProject() });
    const before = storage.dump();
    assert.deepEqual(adapter.view(storage), adapter.defaults());
    assert.deepEqual(storage.dump(), before);
  });

  test(`${adapter.name}: a failing write (quota) leaves the stored bytes as they were`, () => {
    let failing = false;
    const storage = memoryStorage({ [adapter.key]: adapter.valid() }, { failWrites: () => failing });
    const before = storage.dump();
    failing = true;
    try { adapter.save(storage); } catch { /* a thrown refusal is as good as a false one */ }
    assert.deepEqual(storage.dump(), before);
  });
}

// Fencing recipe decisions: derived from the rules and the job, async because each record is digest-checked, so they have their own battery.
test("fencing recipe state: hostile stored bytes are reported, never change the store, and are copied aside before a save replaces them", async () => {
  const recipeSet = await createCandidateFencingRecipeSet();
  const key = fencingRecipeStorageKey(ID);
  const valid = JSON.stringify({ schema: "xray.fencing-recipe-state/v1", jobId: ID, recipeSet });
  const empty = memoryStorage();
  assert.deepEqual(await loadFencingRecipeSet(ID, empty), { ok: false, reason: "not-found" });
  assert.deepEqual(empty.dump(), {}, "loading an empty store writes nothing");
  assert.equal(await saveFencingRecipeSet(ID, recipeSet, memoryStorage({ [key]: valid })).then(r => r.ok), true);
  for (const [label, bytes] of hostile) {
    const storage = memoryStorage({ [key]: bytes });
    const before = storage.dump();
    const loaded = await loadFencingRecipeSet(ID, storage);
    assert.equal(loaded.ok, false, label + ": unreadable bytes are reported, not treated as empty");
    assert.deepEqual(storage.dump(), before, label + ": loading changed the store");
    const saved = await saveFencingRecipeSet(ID, recipeSet, storage);
    assert.equal(saved.ok, true, label + ": a valid save is accepted");
    if (bytes !== "") assert.ok(Object.entries(storage.dump()).some(([k, v]) => k.startsWith(key + ":recovery:") && v === bytes), label + ": the unreadable bytes were replaced without a copy being kept");
  }
  const other = memoryStorage({ [key]: JSON.stringify({ schema: "xray.fencing-recipe-state/v1", jobId: OTHER, recipeSet }) });
  assert.deepEqual(await loadFencingRecipeSet(ID, other), { ok: false, reason: "job-mismatch" }, "another job's record is not adopted");
  let failing = false;
  const quota = memoryStorage({ [key]: valid }, { failWrites: () => failing });
  const stored = quota.dump();
  failing = true;
  assert.deepEqual(await saveFencingRecipeSet(ID, recipeSet, quota), { ok: false, reason: "write-failed", full: true }, "the write is attempted and refused, and the refusal says the browser is full");
  assert.deepEqual(quota.dump(), stored, "a failing write leaves the stored bytes as they were");
});

// Q-07 export log: append-only history of what was exported. A read never throws or writes, a foreign project's log is not shown, unreadable bytes are kept aside
// before a new entry replaces them, and a full store means the export is simply not logged.
test("export log: hostile bytes read as empty without writing, are kept aside before a new entry, another project's log is not shown, and a full store changes nothing", async () => {
  const key = exportLogKey(ID);
  const entry = (projectId: string) => JSON.stringify({ projectId, entries: [{ id: "e", kind: "takeoff-summary-csv", filename: "a.csv", at: "2026-10-24T00:00:00.000Z", basis: "project", revision: 1, sha256: "0".repeat(64), bytes: 1 }] });
  assert.equal(readExportLog(memoryStorage({ [key]: entry(ID) }), ID).length, 1, "a valid log is read");
  assert.deepEqual(readExportLog(memoryStorage({ [key]: entry(OTHER) }), ID), [], "another project's log is not shown");
  for (const [label, bytes] of hostile) {
    const storage = memoryStorage({ [key]: bytes });
    const before = storage.dump();
    assert.doesNotThrow(() => readExportLog(storage, ID), label);
    assert.deepEqual(readExportLog(storage, ID), [], label + ": unreadable bytes read as empty");
    assert.deepEqual(storage.dump(), before, label + ": reading changed the store");
    assert.equal(await recordExport(storage, ID, { kind: "evidence-manifest", filename: "e.json", revision: 1, data: "x" }), true, label);
    if (bytes !== "") assert.ok(Object.entries(storage.dump()).some(([k, v]) => k.startsWith(key + ":recovery:") && v === bytes), label + ": the unreadable bytes were replaced without a copy being kept");
    assert.equal(readExportLog(storage, ID).length, 1, label + ": the new entry is readable");
  }
  let failing = false;
  const quota = memoryStorage({ [key]: entry(ID) }, { failWrites: () => failing });
  const stored = quota.dump();
  failing = true;
  assert.equal(await recordExport(quota, ID, { kind: "evidence-manifest", filename: "e.json", revision: 2, data: "y" }), false, "a full store means the export is not logged, and nothing throws");
  assert.deepEqual(quota.dump(), stored, "the stored log is unchanged");
});

// Z-09: a full browser is reported to the person in plain words, not as the raw exception, and the stored design is untouched.
test("architect design: a write that hits the browser's quota says storage is full and keeps the stored bytes", () => {
  let failing = false;
  const storage = memoryStorage({ [architectKey(ID)]: JSON.stringify({ ...emptyProject(ID), name: "Authored" }) }, { failWrites: () => failing });
  const session = loadArchitect(ID, storage);
  const before = storage.getItem(architectKey(ID));
  failing = true;
  const result = saveArchitect(session, { ...session.value, name: "Authored and then a much longer name that needs more room" }, storage);
  assert.equal(result.error, STORAGE_FULL_MESSAGE);
  assert.ok(!/setItem|quota has been exceeded/i.test(result.error ?? ""), "no raw exception text");
  assert.equal(storage.getItem(architectKey(ID)), before, "the stored design is unchanged");
  assert.equal(result.blocked, false, "the person can try again once space is freed");
});

// Q-12: the bill of materials state copies unreadable bytes aside before replacing them (it used to overwrite them silently).
test("bill of materials state: unreadable stored bytes are copied to a recovery key before a save replaces them", () => {
  const storage = memoryStorage({ [bomStorageKey(ID)]: "{not json: SYNTHETIC-HOSTILE-BOM" });
  const result = saveBomState({ ...createBomState(ID), stateRevision: 1 }, storage);
  assert.equal(result.ok, true);
  const copies = Object.entries(storage.dump()).filter(([k]) => k.startsWith(bomStorageKey(ID) + ":recovery:"));
  assert.equal(copies.length, 1);
  assert.equal(copies[0][1], "{not json: SYNTHETIC-HOSTILE-BOM");
});

// B-13 / Q-12 plain words: a full browser reads the same sentence from every store, never the raw exception (it names the API and the storage key), never an empty
// reason and never a sentence that ends in a bare colon. Chromium's localStorage message and its IndexedDB one (an EMPTY message) are both reproduced here.
const RAW_EXCEPTION = /Failed to execute|setItem|QuotaExceeded|exceeded the quota|quota has been exceeded|transaction was aborted/i;
const chromeLocalQuota = (key: string) => new DOMException("Failed to execute 'setItem' on 'Storage': Setting the value of '" + key + "' exceeded the quota.", "QuotaExceededError");
const chromeIdbQuota = () => new DOMException("", "QuotaExceededError");
const failingStorage = (initial: Record<string, string>, error: (key: string) => Error): Storage => {
  const map = new Map(Object.entries(initial)); let failing = false;
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => { if (failing) throw error(key); map.set(key, value); }, removeItem: key => void map.delete(key),
    dump: () => Object.fromEntries(map), fail: (on: boolean) => { failing = on; } } as Storage & { fail(on: boolean): void };
};
const assertPlain = (text: string | null | undefined, label: string) => {
  assert.ok(text && text.length > 0, label + ": a failure has words");
  assert.ok(!RAW_EXCEPTION.test(text), label + ": no raw exception text: " + text);
  assert.ok(!/:s*$/.test(text), label + ": no trailing colon: " + text);
};

test("storageFailure: a full browser is said in words from either browser message, an empty reason is not a bare colon, and other reasons pass through", () => {
  for (const error of [chromeLocalQuota("xray:thing"), chromeIdbQuota(), Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" })]) {
    assert.equal(isStorageFullFailure(error), true);
    assert.equal(storageFailureReason(error), STORAGE_FULL_SENTENCE);
    const text = storageWriteFailure("The material register", error);
    assert.ok(text.startsWith("The material register was not saved. This browser's storage is full"), text);
    assert.ok(text.endsWith("Your previous saved copy is unchanged."), text);
    assertPlain(text, "wrapped");
  }
  assert.equal(isStorageFullFailure(new Error("Project identity changed.")), false);
  assert.equal(storageFailureReason(new Error("")), "The browser refused the write and did not say why.");
  assert.equal(storageFailureReason(new Error("Project identity changed")), "Project identity changed.");
  assert.equal(storageWriteFailure("Review", new Error("Inventory changed.")), "Review was not saved. Inventory changed. Your previous saved copy is unchanged.");
  assert.equal(plainStorageMessage("Takeoff was not saved: Failed to execute 'setItem' on 'Storage': Setting the value of 'xray:source-takeoff:v1:a:b' exceeded the quota."), STORAGE_FULL_SENTENCE + " Your previous saved copy is unchanged.");
  assert.equal(plainStorageMessage("Could not save drawing batch plan content: "), "Could not save drawing batch plan content.");
  assert.equal(plainStorageMessage(""), "The change was not saved.");
  assert.equal(plainStorageMessage(STORAGE_FULL_SENTENCE), STORAGE_FULL_SENTENCE);
});

test("plain words: the connection trial, sheet references and project materials say storage is full instead of quoting the browser", () => {
  const trial = (() => { const storage = failingStorage({ [trialKey(ID)]: JSON.stringify(createTrial(ID)) }, chromeLocalQuota) as Storage & { fail(on: boolean): void };
    const session = restoreTrial(storage, ID); storage.fail(true); return saveTrial(storage, session, JSON.parse(JSON.stringify({ ...session.value, reviews: session.value.reviews.map((r, i) => (i === 0 ? { ...r, note: "x", revision: 2 } : r)) }))).error; })();
  assertPlain(trial, "connection trial"); assert.ok(trial!.includes(STORAGE_FULL_SENTENCE));
  const refs = (() => { const storage = failingStorage({}, chromeLocalQuota) as Storage & { fail(on: boolean): void };
    const session = readSheetReferences(storage, ID); storage.fail(true);
    return saveSheetReferences(storage, session, [{ id: "r1", label: "x", fromSheetId: "a", toSheetId: "b", toIssueId: null, createdAt: "2026-10-27T00:00:00.000Z" }]).error; })();
  assertPlain(refs, "sheet references"); assert.ok(refs!.includes(STORAGE_FULL_SENTENCE));
  const materials = (() => { const storage = failingStorage({}, chromeLocalQuota) as Storage & { fail(on: boolean): void };
    const session = restoreProjectMaterials(storage, ID); storage.fail(true);
    return saveProjectMaterials(storage, session, { ...session.value, revision: session.value.revision + 1 }).error; })();
  assertPlain(materials, "project materials"); assert.ok(materials!.includes(STORAGE_FULL_SENTENCE));
});

// The IndexedDB stores (project materials, plan files, photos, sites, backups, the assistant work journal) are under the same contract in adversarialIndexedDb.test.ts, which
// also holds the census of IndexedDB databases (Q-12). That file must be listed in scripts/src-test-files.json next to this one.

// B-13: an export whose log entry could not be stored (a full browser) used to be invisible: the file downloaded, nothing was logged, and the export list still said "All current".
// logExport now says so on the window, so the screen that offered the download can tell the person the file came but the list did not take it.
test("export log: a download whose entry could not be stored raises a not-logged event; a stored one raises the logged event", async () => {
  const { logExport, EXPORT_LOGGED_EVENT, EXPORT_NOT_LOGGED_EVENT } = await import("../exportLogBrowser.ts");
  const events: string[] = [];
  const windowBefore = Object.getOwnPropertyDescriptor(globalThis, "window"), storageBefore = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { dispatchEvent: (event: Event) => { events.push(event.type); return true; } } });
  try {
    let failing = true;
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: memoryStorage({}, { failWrites: () => failing }) });
    logExport("takeoff-summary-csv", ID, "a.csv", 1, "first");
    for (let i = 0; i < 50 && events.length === 0; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.deepEqual(events, [EXPORT_NOT_LOGGED_EVENT], "a full browser: the entry was not stored, and the window is told");
    events.length = 0; failing = false;
    logExport("takeoff-summary-csv", ID, "a.csv", 1, "second");
    for (let i = 0; i < 50 && events.length === 0; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.deepEqual(events, [EXPORT_LOGGED_EVENT], "a stored entry: the list refreshes");
  } finally {
    if (windowBefore) Object.defineProperty(globalThis, "window", windowBefore); else Reflect.deleteProperty(globalThis, "window");
    if (storageBefore) Object.defineProperty(globalThis, "localStorage", storageBefore); else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
