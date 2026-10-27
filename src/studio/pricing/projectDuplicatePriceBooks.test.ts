import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, priceBookKey, readPriceBooks, type PriceImport } from "./priceBooks.ts";
import { addReviewedConversion } from "./currencyConversion.ts";
import { copyPriceBooksToDuplicate, removeDuplicatedPriceBooks } from "./projectDuplicatePriceBooks.ts";
import { emptyProject, validateProject } from "../architect/model.ts";
import { architectKey } from "../architect/persistence.ts";
import { createEmptyInventory } from "../construction/inventory.ts";
import { inventoryStorageKey } from "../construction/inventoryPersistence.ts";
import { createTrial, trialKey, trialSchema } from "../construction/connectionTrial.ts";
import { createAltitudeTakeoff, takeoffKey, takeoffSchema } from "../construction/altitudeTakeoff.ts";
import { createProjectMaterials, projectMaterialsSchema } from "../construction/projectMaterials.ts";
import { createCandidateFencingRecipeSet } from "../fencingRecipes.ts";
import { loadFencingRecipeSet, saveFencingRecipeSet } from "../fencingRecipePersistence.ts";
import { createBomState } from "../bomState.ts";
import { bomStorageKey } from "../bomPersistence.ts";
import { industryDraftKey, parseIndustryDraftLibrary } from "../industries/draftStorage.ts";
import { referencePriceSheetKey, parseReferencePriceSheet } from "./referencePriceSheet.ts";
import { projectFramingDefaultsStorageKey, PROJECT_FRAMING_DEFAULTS_SCHEMA } from "../framingDefaults.ts";
import { projectWorkspaceSettingsKey } from "../projectWorkspaceSettings.ts";
import { createSheetLifecycle, parseSheetLifecycle, sheetLifecycleStorageKey, sheetSourceIdentity } from "../sheetLifecycle.ts";
import { MODULES_NOT_COPIED, copyModuleRecordsToDuplicate, describeDuplicate, type MaterialsRecordPort } from "../projectDuplicateModules.ts";

/** Synthetic B-03 fixture: invented rates and ids, no customer data. */
let counter = 500;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const source = { fileName: "rates.csv", sha256: "c".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const revisionOne: PriceImport = { metadata: { supplier: "QA synthetic supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic B-03 fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate: 10 }] };

function sourceStorage() {
  let lib = appendPriceBookRevision(emptyPriceBookLibrary("job-source"), revisionOne, "Shared rates", null, makeId, "2026-10-22T00:00:00.000Z");
  lib = addPricedLine(lib, lib.books[0].id, 1, 2, "4", makeId, "2026-10-22T00:00:00.000Z");
  lib = addReviewedConversion({ ...lib }, { from: "USD", to: "AUD", rate: "1.5", toDecimals: 2, source: "Synthetic sheet", effectiveDate: "2026-10-22", reviewedBy: "QA" }, makeId, "2026-10-22T00:00:00.000Z");
  const store = new Map<string, string>([[priceBookKey("job-source"), JSON.stringify(lib)]]);
  return { store, storage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }, lib };
}

test("the duplicate gets its own library under the new project id with the same rates and priced lines", () => {
  const { storage, store, lib } = sourceStorage();
  const result = copyPriceBooksToDuplicate(storage, "job-source", "job-copy");
  assert.equal(result.copied, true);
  const copy = readPriceBooks(storage, "job-copy");
  assert.equal(copy.blocked, false);
  assert.equal(copy.value.jobId, "job-copy");
  assert.deepEqual(copy.value.books, lib.books);
  assert.deepEqual(copy.value.worksheet, lib.worksheet);
  assert.equal(copy.value.conversions?.length, 1);
  assert.equal(store.get(priceBookKey("job-source")), JSON.stringify(lib), "the source record is byte-identical");
});

test("the copy shares no mutable records with the source", () => {
  const { storage } = sourceStorage();
  copyPriceBooksToDuplicate(storage, "job-source", "job-copy");
  const copy = readPriceBooks(storage, "job-copy").value;
  const next = addPricedLine(copy, copy.books[0].id, 1, 2, "9", makeId, "2026-10-23T00:00:00.000Z");
  storage.setItem(priceBookKey("job-copy"), JSON.stringify(next));
  assert.equal(readPriceBooks(storage, "job-source").value.worksheet.length, 1);
  assert.equal(readPriceBooks(storage, "job-copy").value.worksheet.length, 2);
});

test("issued quotes and the undo record stay with the source project", () => {
  const { storage, store, lib } = sourceStorage();
  const withExtras = { ...lib, lastApply: { bookId: lib.books[0].id, appliedRevision: 1, appliedAt: "2026-10-22T00:00:00.000Z", lines: [{ lineId: lib.worksheet[0].id, previousRevision: 1, previousSourceLine: 2, appliedSourceLine: 2 }] } };
  store.set(priceBookKey("job-source"), JSON.stringify(withExtras));
  copyPriceBooksToDuplicate(storage, "job-source", "job-copy");
  const copy = readPriceBooks(storage, "job-copy").value;
  assert.equal(copy.lastApply, undefined);
  assert.equal(copy.issuedQuotes, undefined);
});

test("no source library means nothing is written; an existing target is never overwritten", () => {
  const empty = new Map<string, string>();
  const storage = { getItem: (k: string) => empty.get(k) ?? null, setItem: (k: string, v: string) => void empty.set(k, v), removeItem: (k: string) => void empty.delete(k) };
  assert.deepEqual(copyPriceBooksToDuplicate(storage, "job-source", "job-copy"), { copied: false });
  assert.equal(empty.size, 0);
  const { storage: s2, store } = sourceStorage();
  store.set(priceBookKey("job-copy"), "existing");
  assert.throws(() => copyPriceBooksToDuplicate(s2, "job-source", "job-copy"), /already has price books/i);
  assert.equal(store.get(priceBookKey("job-copy")), "existing");
});

test("an unreadable source library blocks the copy and leaves everything unchanged", () => {
  const { storage, store } = sourceStorage();
  store.set(priceBookKey("job-source"), "{not json");
  assert.throws(() => copyPriceBooksToDuplicate(storage, "job-source", "job-copy"), Error);
  assert.equal(store.has(priceBookKey("job-copy")), false);
  assert.equal(store.get(priceBookKey("job-source")), "{not json");
});

test("cleanup removes only the duplicate's library", () => {
  const { storage, store } = sourceStorage();
  copyPriceBooksToDuplicate(storage, "job-source", "job-copy");
  removeDuplicatedPriceBooks(storage, "job-copy");
  assert.equal(store.has(priceBookKey("job-copy")), false);
  assert.equal(store.has(priceBookKey("job-source")), true);
  assert.equal(parsePriceBookLibrary(store.get(priceBookKey("job-source"))!, "job-source").books.length, 1);
});

test("the target must differ from the source", () => {
  const { storage } = sourceStorage();
  assert.throws(() => copyPriceBooksToDuplicate(storage, "job-source", "job-source"), /fresh project/i);
});

// ---- B-03: the module workspaces travel with the duplicate (moved with the price book duplicate tests).
{
/** Synthetic B-03 fixtures: invented projects built with each module's own factory. No customer data. */
const T = "2026-10-27T00:00:00.000Z", SRC = "job-source-1", DST = "job-copy-2";
const doc = { id: "doc-a", name: "plan.svg", kind: "svg" as const, importedAt: T, pageCount: 2, sha256: "a".repeat(64), source: "web" as const };
const sourceJob = { id: SRC, documents: [doc] }, targetJob = { id: DST, documents: [doc] };

function memory(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  return { store, getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
}
async function seeded() {
  const s = memory();
  const design = emptyProject(SRC);
  s.store.set(architectKey(SRC), JSON.stringify({ ...design, name: "Garden room design", address: "1 Test Street" }));
  s.store.set(inventoryStorageKey(SRC), JSON.stringify(createEmptyInventory(SRC)));
  s.store.set(takeoffKey(SRC), JSON.stringify(createAltitudeTakeoff(SRC)));
  s.store.set(trialKey(SRC), JSON.stringify(createTrial(SRC)));
  s.store.set(referencePriceSheetKey(SRC), JSON.stringify({ currency: "AUD", rows: [{ id: "r1", description: "Post 100x100", unit: "ea", rate: "12.50" }] }));
  s.store.set(industryDraftKey(SRC), JSON.stringify({ format: "xray.industry-drafts/1", projectId: SRC, revision: 3, generation: "3f1e4b0a-6e0c-4a52-9b4e-0c5a0a7d6f11", drafts: { roofing: { revision: 2, form: { pitch: "22" } } } }));
  s.store.set(projectFramingDefaultsStorageKey(SRC), JSON.stringify({ schema: PROJECT_FRAMING_DEFAULTS_SCHEMA, projectId: SRC, values: { wallHeightM: 2.7 } }));
  s.store.set(projectWorkspaceSettingsKey(SRC), JSON.stringify({ projectId: SRC, skin: "navy", snappingEnabled: false, showSrc: true, showMan: false }));
  const lifecycle = { ...createSheetLifecycle(sheetSourceIdentity(SRC, doc)!), revision: 4, pages: [{ pageIndex: 0, name: "Site plan", archived: false }, { pageIndex: 1, name: "Floor plan", archived: true }] };
  s.store.set(sheetLifecycleStorageKey(lifecycle.identity), JSON.stringify(lifecycle));
  assert.equal((await saveFencingRecipeSet(SRC, await createCandidateFencingRecipeSet(), s)).ok, true);
  s.store.set(bomStorageKey(SRC), JSON.stringify(createBomState(SRC)));
  s.store.set(priceBookKey(SRC), "price books are copied by their own function");
  return s;
}
function materialsPort(initial: Record<string, string> = {}) {
  const rows = new Map(Object.entries(initial)), log: string[] = [];
  const port: MaterialsRecordPort = { read: async id => rows.get(id) ?? null, write: async (id, raw) => { log.push("write:" + id); rows.set(id, raw); }, remove: async id => { log.push("remove:" + id); rows.delete(id); } };
  return { rows, log, port };
}

test("each module's record is copied under the new project identity, validated by that module, with nothing of the source left inside", async () => {
  const s = await seeded(), before = new Map(s.store);
  const mats = materialsPort({ [SRC]: JSON.stringify({ ...createProjectMaterials(SRC) }) });
  const result = await copyModuleRecordsToDuplicate(s, sourceJob, targetJob, mats.port);
  const copied = (id: string) => result.outcomes.find(o => o.id === id)!;
  for (const id of ["architecture", "components", "recipes", "sourceTakeoff", "connectionReview", "referenceRates", "industryDrafts", "framingDefaults", "workspaceSettings", "sheetMetadata", "materials"])
    assert.equal(copied(id).status, "copied", id + ": " + copied(id).detail);
  assert.equal(validateProject(JSON.parse(s.store.get(architectKey(DST))!)).id, DST);
  assert.equal(JSON.parse(s.store.get(architectKey(DST))!).name, "Garden room design", "the content travels, only the identity changes");
  assert.equal(takeoffSchema.parse(JSON.parse(s.store.get(takeoffKey(DST))!)).projectId, DST);
  assert.equal(trialSchema.parse(JSON.parse(s.store.get(trialKey(DST))!)).projectId, DST);
  assert.equal((await loadFencingRecipeSet(DST, s)).ok, true);
  assert.deepEqual(parseReferencePriceSheet(s.store.get(referencePriceSheetKey(DST))!).rows.map(r => r.rate), ["12.50"]);
  assert.equal(parseIndustryDraftLibrary(s.store.get(industryDraftKey(DST))!, DST).drafts.roofing?.form.pitch, "22");
  assert.equal(projectMaterialsSchema.parse(JSON.parse(mats.rows.get(DST)!)).projectId, DST);
  assert.deepEqual(JSON.parse(s.store.get(projectWorkspaceSettingsKey(DST))!), { projectId: DST, skin: "navy", snappingEnabled: false, showSrc: true, showMan: false });
  const sheetKey = sheetLifecycleStorageKey(sheetSourceIdentity(DST, doc)!);
  const sheets = parseSheetLifecycle(s.store.get(sheetKey)!, sheetSourceIdentity(DST, doc)!);
  assert.deepEqual(sheets.pages.map(p => [p.name, p.archived]), [["Site plan", false], ["Floor plan", true]]);
  assert.equal(sheets.revision, 4);
  for (const key of result.writtenKeys) assert.equal(s.store.get(key)!.includes(SRC), false, `${key} still mentions the source project`);
  for (const [key, value] of before) assert.equal(s.store.get(key), value, `the source record ${key} is untouched`);
});

test("derived and source-bound records are left behind on purpose and said so: the BOM, issued quotes and conversations", async () => {
  const s = await seeded();
  const result = await copyModuleRecordsToDuplicate(s, sourceJob, targetJob, null);
  assert.equal(s.store.has(bomStorageKey(DST)), false, "the BOM state is bound to the source project's revision and is rebuilt in the copy");
  assert.equal(s.store.has(priceBookKey(DST)), false, "price books keep their own copy function");
  assert.ok(MODULES_NOT_COPIED.some(m => /BOM/.test(m.label) && /rebuild/i.test(m.reason)));
  assert.ok(MODULES_NOT_COPIED.some(m => /conversation/i.test(m.label) && /source project/i.test(m.reason)));
  assert.ok(MODULES_NOT_COPIED.some(m => /issued quote/i.test(m.label)));
  assert.equal(result.outcomes.find(o => o.id === "materials")!.status, "absent", "no materials port, no materials record to copy");
});

test("a record the source does not have is reported absent and nothing is written for it", async () => {
  const s = memory({ [architectKey(SRC)]: JSON.stringify(emptyProject(SRC)) });
  const result = await copyModuleRecordsToDuplicate(s, sourceJob, targetJob, null);
  assert.equal(result.outcomes.find(o => o.id === "architecture")!.status, "copied");
  for (const o of result.outcomes.filter(o => o.id !== "architecture")) assert.equal(o.status, "absent", o.id);
  assert.deepEqual(result.writtenKeys, [architectKey(DST)]);
});

test("an unreadable source record is not copied and not changed; the other records still copy, and the notice names it", async () => {
  const s = await seeded();
  s.store.set(takeoffKey(SRC), "{broken");
  const result = await copyModuleRecordsToDuplicate(s, sourceJob, targetJob, null);
  const bad = result.outcomes.find(o => o.id === "sourceTakeoff")!;
  assert.equal(bad.status, "not-copied");
  assert.match(bad.detail, /could not be read/i);
  assert.match(bad.detail, /stays with the original/i);
  assert.equal(s.store.get(takeoffKey(SRC)), "{broken");
  assert.equal(s.store.has(takeoffKey(DST)), false);
  assert.equal(result.outcomes.find(o => o.id === "architecture")!.status, "copied");
});

test("a record that claims to belong to a different project is never copied", async () => {
  const s = await seeded();
  s.store.set(trialKey(SRC), JSON.stringify(createTrial("job-someone-else")));
  const result = await copyModuleRecordsToDuplicate(s, sourceJob, targetJob, null);
  assert.equal(result.outcomes.find(o => o.id === "connectionReview")!.status, "not-copied");
  assert.equal(s.store.has(trialKey(DST)), false);
});

test("it refuses to overwrite a record the new project already has, and removes anything it wrote first", async () => {
  const s = await seeded();
  s.store.set(referencePriceSheetKey(DST), JSON.stringify({ currency: "AUD", rows: [] }));
  const mats = materialsPort({ [SRC]: JSON.stringify(createProjectMaterials(SRC)) });
  await assert.rejects(copyModuleRecordsToDuplicate(s, sourceJob, targetJob, mats.port), /already has/i);
  assert.equal(s.store.has(architectKey(DST)), false, "the copy was undone");
  assert.equal(s.store.get(referencePriceSheetKey(DST)), JSON.stringify({ currency: "AUD", rows: [] }), "the existing record is untouched");
  assert.equal(mats.rows.has(DST), false);
});

test("a failed write part way undoes every record already written, in storage and in the materials database", async () => {
  const s = await seeded();
  const mats = materialsPort({ [SRC]: JSON.stringify(createProjectMaterials(SRC)) });
  let writes = 0;
  const failing = { ...s, getItem: s.getItem, removeItem: s.removeItem, setItem: (k: string, v: string) => { if (k.includes(DST)) { writes += 1; if (writes === 4) throw new DOMException("quota", "QuotaExceededError"); } s.setItem(k, v); } };
  await assert.rejects(copyModuleRecordsToDuplicate(failing, sourceJob, targetJob, mats.port), /quota/i);
  assert.deepEqual([...s.store.keys()].filter(k => k.includes(DST)), [], "nothing of the new project is left behind");
  assert.equal(mats.rows.has(DST), false);
});

test("undo removes exactly what the copy wrote, and the materials copy goes through the port", async () => {
  const s = await seeded();
  const mats = materialsPort({ [SRC]: JSON.stringify(createProjectMaterials(SRC)) });
  const result = await copyModuleRecordsToDuplicate(s, sourceJob, targetJob, mats.port);
  assert.ok(result.writtenKeys.length >= 9);
  assert.deepEqual(mats.log, ["write:" + DST]);
  await result.undo();
  assert.deepEqual([...s.store.keys()].filter(k => k.includes(DST)), []);
  assert.deepEqual(mats.log, ["write:" + DST, "remove:" + DST]);
  assert.ok(s.store.has(architectKey(SRC)));
});

test("the copy and the source are independent: editing one leaves the other's bytes alone", async () => {
  const s = await seeded();
  await copyModuleRecordsToDuplicate(s, sourceJob, targetJob, null);
  const sourceBefore = s.store.get(architectKey(SRC))!;
  s.setItem(architectKey(DST), JSON.stringify({ ...JSON.parse(s.store.get(architectKey(DST))!), name: "Changed in the copy" }));
  assert.equal(s.store.get(architectKey(SRC)), sourceBefore);
  assert.equal(JSON.parse(s.store.get(architectKey(DST))!).name, "Changed in the copy");
});

test("the sentence for the person names what was copied, what could not be, and what is left behind on purpose", async () => {
  const s = await seeded();
  s.store.set(takeoffKey(SRC), "{broken");
  const result = await copyModuleRecordsToDuplicate(s, sourceJob, targetJob, null);
  const text = describeDuplicate("Garden copy", result.outcomes, true);
  assert.match(text, /^Created Garden copy with a new project identity/);
  assert.match(text, /independent copies of its source drawings, evidence photos, supplier price books, architectural design, .* and sheet organisation\./);
  assert.match(text, /Not copied: Source takeoff could not be read/);
  assert.match(text, /Not carried over by design: the BOM \(material register\) state; issued quotes/);
  assert.doesNotMatch(describeDuplicate("Plain copy", [], false), /Not copied:/);
});

test("a duplicate onto its own identity is refused", async () => {
  const s = await seeded();
  await assert.rejects(copyModuleRecordsToDuplicate(s, sourceJob, sourceJob, null), /fresh project identity/i);
});
}
