import { industryDraftKey, parseIndustryDraftLibrary } from "./industries/draftStorage.ts";
import { fencingJobSchema, type FencingJob } from "./domain.ts";
import { FENCING_JOB_STORAGE_KEY } from "./persistence.ts";
import { architectKey } from "./architect/persistence.ts";
import { bomStorageKey } from "./bomPersistence.ts";
import { inventoryStorageKey } from "./construction/inventoryPersistence.ts";
import { fencingRecipeStorageKey } from "./fencingRecipePersistence.ts";
import { takeoffKey } from "./construction/altitudeTakeoff.ts";
import { trialKey } from "./construction/connectionTrial.ts";
import { priceBookKey } from "./pricing/priceBooks.ts";
import { referencePriceSheetKey } from "./pricing/referencePriceSheet.ts";
import { sheetLifecycleStorageKey, sheetSourceIdentity, validateJobSheetMetadata } from "./sheetLifecycle.ts";
import { PROJECT_REGISTRY_KEY, readRegistryStrict, serializeRegistry, shelfKey, upsertEntry } from "./projectRegistry.ts";
import { backedUpModelViewRecords, isRestorableBackupFormat, type ProjectBackup } from "./projectBackup.ts";
import { modelViewRecordKey } from "./modelViewSnapshot.ts";
import { modelIssueStorageKey, validateBackedUpModelIssues } from "./modelIssues.ts";
import { federationStorageKey, validateBackedUpFederation } from "./modelFederation.ts";
import { validateBackedUpPresentScenes } from "./presentMode.ts";
import { validateBackedUpCollaborationPins } from "./collaborationPins.ts";
import { bcfIssueStorageKey, validateBackedUpBcfIssues } from "./architect/bcfExchange.ts";
import { siteSurveyStorageKey, validateBackedUpSiteSurvey } from "./architect/siteSurvey.ts";
import { validateBackedUpProjectMemory } from "./assistant/contextLogStore.ts";
import { scopeChecklistStorageKey, validateBackedUpScopeChecklist } from "./scopeChecklist.ts";
import type { RestoreMutation, RestoreOperation } from "./workspaceRestore.ts";

type RestoreRead = (storage: RestoreMutation["storage"], key: string) => Promise<string | null>;

export async function planRestoreMutations(backup: ProjectBackup, includeRates: boolean,
  read: RestoreRead, draftGeneration: string = crypto.randomUUID()): Promise<RestoreMutation[]> {
  return deriveRestoreMutations(backup, includeRates, read, draftGeneration, "prepare");
}

/** One explicit address list serves preparation and replay validation. No arbitrary storage keys. */
async function deriveRestoreMutations(backup: ProjectBackup, includeRates: boolean, read: RestoreRead,
  draftGeneration: string, mode: "prepare" | "validate"): Promise<RestoreMutation[]> {
  if (!isRestorableBackupFormat(backup.format)) throw Error("This older package can be inspected, but restoration requires a v2 or v3 package.");
  const currentRaw = await read("local", FENCING_JOB_STORAGE_KEY);
  if (!currentRaw) throw Error("Save the current workspace before restoring a backup.");
  const current = fencingJobSchema.parse(JSON.parse(currentRaw)), target = backup.job;
  const registryRaw = await read("local", PROJECT_REGISTRY_KEY);
  let registry = readRegistryStrict({ getItem: () => registryRaw, setItem() {}, removeItem() {} });
  // Replacing a binned shelf can strand compressed records omitted from a backup. Older journals still need rollback.
  if (mode === "prepare" && registry.entries.some(entry => entry.id === target.id && entry.deletedAt))
    throw Error("Restore this project from the recycle bin before restoring its backup.");
  const mutations: RestoreMutation[] = [];
  const add = async (storage: RestoreMutation["storage"], key: string, label: string, after: string | null) => {
    mutations.push({ storage, key, label, before: await read(storage, key), after });
  };
  const modules = [
    [architectKey(target.id), "Architectural design", backup.records.architecture],
    [bomStorageKey(target.id), "BOM", backup.records.bom],
    [inventoryStorageKey(target.id), "Component inventory", backup.records.components],
    [fencingRecipeStorageKey(target.id), "Recipes", backup.records.recipes],
    [takeoffKey(target.id), "Source takeoff", backup.records.sourceTakeoff],
    [trialKey(target.id), "Connection review", backup.records.connectionReview],
  ] as const;
  for (const [key, label, after] of modules) await add("local", key, label, after);
  if (backup.records.priceBooks !== undefined) await add("local", priceBookKey(target.id), "Supplier price books", backup.records.priceBooks);
  if (backup.records.modelViews !== undefined) {
    const views = new Map(backedUpModelViewRecords(backup.records.modelViews, target).map(value => [value.key, value.raw]));
    const documents = new Map<string, FencingJob["documents"][number]>();
    for (const job of current.id === target.id ? [current, target] : [target])
      for (const document of job.documents) if (document.sha256) documents.set(modelViewRecordKey(target.id, document.id, document.sha256), document);
    for (const [key, document] of [...documents].sort(([left], [right]) => left.localeCompare(right)))
      await add("local", key, `Recorded model view: ${document.name}`, views.get(key) ?? null);
  }
  if (backup.records.modelIssues !== undefined) {
    validateBackedUpModelIssues(backup.records.modelIssues, target.id);
    await add("local", modelIssueStorageKey(target.id), "Model review issues", backup.records.modelIssues);
  }
  if (backup.records.modelFederation !== undefined) {
    validateBackedUpFederation(backup.records.modelFederation, target.id);
    await add("local", federationStorageKey(target.id), "Saved model alignment", backup.records.modelFederation);
  }
  if (backup.records.bcfIssues !== undefined) {
    validateBackedUpBcfIssues(backup.records.bcfIssues, target.id);
    await add("local", bcfIssueStorageKey(target.id), "BCF design-review topics", backup.records.bcfIssues);
  }
  if (backup.records.siteSurvey !== undefined) {
    validateBackedUpSiteSurvey(backup.records.siteSurvey, target.id);
    await add("local", siteSurveyStorageKey(target.id), "Site survey & covenant rules", backup.records.siteSurvey);
  }
  if (backup.records.scopeChecklist !== undefined) {
    validateBackedUpScopeChecklist(backup.records.scopeChecklist);
    await add("local", scopeChecklistStorageKey(target.id), "Scope completeness checklist", backup.records.scopeChecklist);
  }
  // An omitted record belongs to an older package: preserve, never infer deletion.
  if (backup.records.industryDrafts !== undefined) {
    const draft = backup.records.industryDrafts === null
      ? { format: "xray.industry-drafts/1", projectId: target.id, revision: 0, drafts: {} }
      : parseIndustryDraftLibrary(backup.records.industryDrafts, target.id);
    // A new generation also tombstones explicit absence so delayed empty-editor saves cannot pass CAS.
    const after = JSON.stringify({ ...draft, generation: draftGeneration });
    parseIndustryDraftLibrary(after, target.id);
    await add("local", industryDraftKey(target.id), "Industry drafts", after);
  }
  await add("materials", target.id, "Project materials", backup.records.materials);
  if (backup.records.presentScenes !== undefined) {
    validateBackedUpPresentScenes(backup.records.presentScenes, target.id);
    await add("presentScenes", target.id, "Present Mode camera scenes", backup.records.presentScenes);
  }
  if (backup.records.collaborationPins !== undefined) {
    validateBackedUpCollaborationPins(backup.records.collaborationPins, target.id);
    await add("collaborationPins", target.id, "2D/3D approval tags", backup.records.collaborationPins);
  }
  if (backup.records.projectMemory !== undefined) {
    validateBackedUpProjectMemory(backup.records.projectMemory, target.id);
    await add("projectMemory", target.id, "Project memory notes", backup.records.projectMemory);
  }
  if (backup.records.sheetMetadata !== undefined) {
    const sheets = new Map(validateJobSheetMetadata(backup.records.sheetMetadata, target).map(v => [sheetLifecycleStorageKey(v.identity), JSON.stringify(v)]));
    const sheetKeys = new Set(sheets.keys());
    for (const owner of current.id === target.id ? [current, target] : [target]) for (const doc of owner.documents) {
      const identity = sheetSourceIdentity(owner.id, doc); if (identity) sheetKeys.add(sheetLifecycleStorageKey(identity));
    }
    for (const key of [...sheetKeys].sort()) await add("local", key, "Sheet organisation", sheets.get(key) ?? null);
  }
  if (includeRates) await add("local", referencePriceSheetKey(target.id), "Project reference rates", backup.records.referenceRates);
  registry = upsertEntry(upsertEntry(registry, current), target);
  registry = { ...registry, entries: registry.entries.map(v => v.id === target.id ? { ...v, archived: false } : v) };
  if (current.id !== target.id) await add("local", shelfKey(current.id), "Previous project shelf", currentRaw);
  await add("local", shelfKey(target.id), "Restored project shelf", null);
  mutations.push({ storage: "local", key: PROJECT_REGISTRY_KEY, label: "Project library", before: registryRaw, after: serializeRegistry(registry) });
  await add("local", FENCING_JOB_STORAGE_KEY, "Active editing project", JSON.stringify(target));
  return mutations;
}

export async function validateRestorePlan(operation: RestoreOperation, backup: ProjectBackup) {
  if (!operation.plan) {
    if (operation.phase !== "requested") throw Error("Recovery journal is missing its write plan.");
    return;
  }
  if (operation.phase === "requested") throw Error("Unprepared request contains a write plan.");
  const before = new Map<string, string | null>();
  for (const item of operation.plan.mutations) {
    const id = `${item.storage}:${item.key}`;
    if (before.has(id)) throw Error("Recovery journal contains duplicate storage addresses.");
    before.set(id, item.before);
  }
  const draftMutation = operation.plan.mutations.find(item => item.storage === "local" && item.key === industryDraftKey(backup.job.id));
  const generation = draftMutation?.after == null ? undefined : parseIndustryDraftLibrary(draftMutation.after, backup.job.id).generation;
  if (backup.records.industryDrafts !== undefined && !generation) throw Error("Recovery journal is missing its industry draft generation.");
  if (generation && draftMutation?.before != null && parseIndustryDraftLibrary(draftMutation.before, backup.job.id).generation === generation)
    throw Error("Recovery journal must replace the industry draft generation.");
  const expected = await deriveRestoreMutations(backup, operation.restoreReferenceRates, async (storage, key) => {
    const id = `${storage}:${key}`;
    if (!before.has(id)) throw Error("Recovery journal is incomplete.");
    return before.get(id)!;
  }, generation ?? crypto.randomUUID(), "validate");
  if (JSON.stringify(expected) !== JSON.stringify(operation.plan.mutations) || operation.plan.targetId !== backup.job.id || operation.plan.targetName !== backup.job.name)
    throw Error("Recovery journal does not match its verified package and allowed storage addresses.");
}
