import { validateProject } from "./architect/model.ts";
import { architectKey } from "./architect/persistence.ts";
import { componentInventorySchema } from "./construction/inventory.ts";
import { inventoryStorageKey } from "./construction/inventoryPersistence.ts";
import { trialKey, trialSchema } from "./construction/connectionTrial.ts";
import { takeoffKey, takeoffSchema } from "./construction/altitudeTakeoff.ts";
import { projectMaterialsSchema } from "./construction/projectMaterials.ts";
import { fencingRecipeStorageKey, loadFencingRecipeSet } from "./fencingRecipePersistence.ts";
import { industryDraftKey, parseIndustryDraftLibrary } from "./industries/draftStorage.ts";
import { parseReferencePriceSheet, referencePriceSheetKey } from "./pricing/referencePriceSheet.ts";
import { PROJECT_FRAMING_DEFAULTS_SCHEMA, projectFramingDefaultsStorageKey } from "./framingDefaults.ts";
import { projectWorkspaceSettingsKey } from "./projectWorkspaceSettings.ts";
import { parseSheetLifecycle, sheetLifecycleStorageKey, sheetSourceIdentity } from "./sheetLifecycle.ts";
import type { FencingJob } from "./domain.ts";

/**
 * B-03: copy a project's module workspaces into its duplicate.
 *
 * Every copied record is a new stored record under the new project identity: the source record is read, its project
 * identity is rewritten, the module's own parser validates the result, and it is written and read back. Nothing is shared,
 * and a record that would overwrite something the new project already has stops the whole copy. If any step fails, every
 * record already written is removed again, so a duplicate never ends up with half of a workspace.
 */
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type JobRef = Pick<FencingJob, "id" | "documents">;
export type MaterialsRecordPort = { read(projectId: string): Promise<string | null>; write(projectId: string, raw: string): Promise<void>; remove(projectId: string): Promise<void> };
export type ModuleCopyOutcome = { id: string; label: string; status: "copied" | "absent" | "not-copied"; detail: string };
export type ModuleCopyResult = { outcomes: ModuleCopyOutcome[]; writtenKeys: string[]; undo: () => Promise<void> };

/** What a duplicate deliberately does not carry, and why. Shown to the person next to what was copied. */
export const MODULES_NOT_COPIED: readonly { label: string; reason: string }[] = [
  { label: "the BOM (material register) state", reason: "It is a calculation bound to the source project's identity and revision, so the copy rebuilds it. Priced lines that cite a BOM commit show as needing review until it is rebuilt." },
  { label: "issued quotes and the last-apply undo record", reason: "They describe the source project and stay with it." },
  { label: "assistant conversations, tasks, files and context notes", reason: "They record actions taken in the source project, so the copy starts with none rather than claim history it does not have." },
  { label: "sheet references, recorded 3D views with their notes, and component location notes", reason: "They are not copied yet: the copy starts without them, and they stay with the source project." },
  { label: "building appearance, the capabilities checklist and screen positions", reason: "They are not copied yet: the copy starts with the defaults." },
  { label: "the upgrade history, export log, scale recovery notes and the design's undo history", reason: "They describe what happened to the source project and stay with it." },
  { label: "saved site models, saved backups and recovery copies", reason: "They are kept with the source project." },
];

/** The sentence the person reads after a copy: what travelled, what could not be read, and what is left behind on purpose. */
export function describeDuplicate(name: string, outcomes: ModuleCopyOutcome[], copiedPriceBooks: boolean): string {
  const items = ["source drawings", "evidence photos", ...(copiedPriceBooks ? ["supplier price books"] : []), ...outcomes.filter(o => o.status === "copied").map(o => o.label.toLowerCase())];
  const skipped = outcomes.filter(o => o.status === "not-copied");
  return `Created ${name} with a new project identity and independent copies of its ${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}.${skipped.length ? ` Not copied: ${skipped.map(o => o.detail).join(" ")}` : ""} Not carried over by design: ${MODULES_NOT_COPIED.map(m => m.label).join("; ")}.`;
}

type Adapter = {
  id: string; label: string;
  key: (projectId: string) => string;
  /** Returns the record text for the new project, throwing when the source record is not a valid record of this project. */
  rewrite: (raw: string, source: JobRef, target: JobRef) => string | Promise<string>;
};
const asObject = (raw: string): Record<string, unknown> => {
  const value: unknown = JSON.parse(raw);
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw Error("not an object");
  return value as Record<string, unknown>;
};
const claim = (value: unknown, expected: string, label: string) => { if (value !== expected) throw Error(`${label} belongs to a different project`); };
const keepIdentity = (field: string, label: string, validate: (rewritten: string, target: JobRef) => void | Promise<void>): Adapter["rewrite"] =>
  async (raw, source, target) => {
    const record = asObject(raw);
    claim(record[field], source.id, label);
    const text = JSON.stringify({ ...record, [field]: target.id });
    await validate(text, target);
    return text;
  };

const ADAPTERS: Adapter[] = [
  { id: "architecture", label: "Architectural design", key: architectKey,
    rewrite: keepIdentity("id", "The design", (text, target) => claim(validateProject(JSON.parse(text)).id, target.id, "The design")) },
  { id: "components", label: "Component inventory", key: inventoryStorageKey,
    rewrite: keepIdentity("projectId", "The component inventory", (text, target) => claim(componentInventorySchema.parse(JSON.parse(text)).projectId, target.id, "The component inventory")) },
  { id: "recipes", label: "Recipes", key: fencingRecipeStorageKey,
    rewrite: keepIdentity("jobId", "The recipes", async (text, target) => {
      const loaded = await loadFencingRecipeSet(target.id, { getItem: () => text, setItem: () => { throw Error("read only"); } });
      if (!loaded.ok) throw Error(`the recipes failed verification (${loaded.reason})`);
    }) },
  { id: "sourceTakeoff", label: "Source takeoff", key: takeoffKey,
    rewrite: keepIdentity("projectId", "The takeoff", (text, target) => claim(takeoffSchema.parse(JSON.parse(text)).projectId, target.id, "The takeoff")) },
  { id: "connectionReview", label: "Connection review", key: trialKey,
    rewrite: keepIdentity("projectId", "The connection review", (text, target) => claim(trialSchema.parse(JSON.parse(text)).projectId, target.id, "The connection review")) },
  { id: "referenceRates", label: "Project reference rates", key: referencePriceSheetKey,
    rewrite: raw => { parseReferencePriceSheet(raw); return raw; } },
  { id: "industryDrafts", label: "Industry drafts", key: industryDraftKey,
    rewrite: (raw, source, target) => {
      const record = asObject(raw);
      claim(record.projectId, source.id, "The drafts");
      // The generation tags the source's open windows; the copy starts its own history.
      const { generation: _generation, ...rest } = record;
      const text = JSON.stringify({ ...rest, projectId: target.id });
      parseIndustryDraftLibrary(text, target.id);
      return text;
    } },
  { id: "framingDefaults", label: "Framing defaults", key: projectFramingDefaultsStorageKey,
    rewrite: keepIdentity("projectId", "The framing defaults", text => {
      const record = asObject(text);
      if (record.schema !== PROJECT_FRAMING_DEFAULTS_SCHEMA || record.values === null || typeof record.values !== "object" || Array.isArray(record.values)) throw Error("the framing defaults are not in the supported format");
    }) },
  { id: "workspaceSettings", label: "Workspace settings", key: projectWorkspaceSettingsKey,
    rewrite: keepIdentity("projectId", "The workspace settings", text => {
      const record = asObject(text);
      if ((record.skin !== "paper" && record.skin !== "navy") || typeof record.snappingEnabled !== "boolean" || typeof record.showSrc !== "boolean" || typeof record.showMan !== "boolean") throw Error("the workspace settings are not in the supported format");
    }) },
];

const message = (error: unknown) => error instanceof Error ? error.message : String(error);

export async function copyModuleRecordsToDuplicate(storage: StorageLike, source: JobRef, target: JobRef, materials: MaterialsRecordPort | null): Promise<ModuleCopyResult> {
  if (!target.id || target.id === source.id) throw Error("A duplicate needs a fresh project identity for its module workspaces.");
  const outcomes: ModuleCopyOutcome[] = [], writtenKeys: string[] = [];
  let materialsWritten = false;
  const undo = async () => {
    for (const key of writtenKeys.splice(0)) { try { storage.removeItem(key); } catch { /* best effort: the key may already be gone */ } }
    if (materialsWritten && materials) { materialsWritten = false; await materials.remove(target.id).catch(() => undefined); }
  };
  const writeNew = (key: string, text: string, label: string) => {
    if (storage.getItem(key) !== null) throw Error(`The new project already has ${label.toLowerCase()}; refusing to overwrite it.`);
    storage.setItem(key, text);
    writtenKeys.push(key);
    if (storage.getItem(key) !== text) throw Error(`The duplicate's ${label.toLowerCase()} were not confirmed saved.`);
  };
  const skip = (adapter: { id: string; label: string }, error: unknown) =>
    outcomes.push({ id: adapter.id, label: adapter.label, status: "not-copied", detail: `${adapter.label} could not be read as this project's record (${message(error)}), so it was not copied. It stays with the original project.` });
  try {
    for (const adapter of ADAPTERS) {
      const raw = storage.getItem(adapter.key(source.id));
      if (raw === null) { outcomes.push({ id: adapter.id, label: adapter.label, status: "absent", detail: "The source project has none." }); continue; }
      let text: string;
      try { text = await adapter.rewrite(raw, source, target); } catch (error) { skip(adapter, error); continue; }
      writeNew(adapter.key(target.id), text, adapter.label);
      outcomes.push({ id: adapter.id, label: adapter.label, status: "copied", detail: "Copied under the new project identity." });
    }
    // Sheet organisation is stored per source drawing, under a key that includes the project identity.
    const sheetLabel = "Sheet organisation";
    let sheetCopied = 0, sheetProblem: unknown = null;
    for (const document of source.documents) {
      const from = sheetSourceIdentity(source.id, document), to = sheetSourceIdentity(target.id, document);
      if (!from || !to) continue;
      const raw = storage.getItem(sheetLifecycleStorageKey(from));
      if (raw === null) continue;
      let text: string;
      try {
        text = JSON.stringify({ ...parseSheetLifecycle(raw, from), identity: to });
        parseSheetLifecycle(text, to);
      } catch (error) { sheetProblem = error; continue; }
      writeNew(sheetLifecycleStorageKey(to), text, sheetLabel);
      sheetCopied += 1;
    }
    outcomes.push(sheetProblem
      ? { id: "sheetMetadata", label: sheetLabel, status: "not-copied", detail: `Sheet organisation for some drawings could not be read (${message(sheetProblem)}), so it was not copied. It stays with the original project.` }
      : sheetCopied
        ? { id: "sheetMetadata", label: sheetLabel, status: "copied", detail: `Sheet names, order and archive state copied for ${sheetCopied} drawing${sheetCopied === 1 ? "" : "s"}.` }
        : { id: "sheetMetadata", label: sheetLabel, status: "absent", detail: "The source project has none." });
    if (materials) {
      const raw = await materials.read(source.id);
      if (raw === null) outcomes.push({ id: "materials", label: "Project materials", status: "absent", detail: "The source project has none." });
      else {
        let text: string | null = null;
        try {
          const record = asObject(raw);
          claim(record.projectId, source.id, "The materials");
          text = JSON.stringify({ ...record, projectId: target.id });
          claim(projectMaterialsSchema.parse(JSON.parse(text)).projectId, target.id, "The materials");
        } catch (error) { skip({ id: "materials", label: "Project materials" }, error); }
        if (text !== null) {
          if (await materials.read(target.id) !== null) throw Error("The new project already has project materials; refusing to overwrite them.");
          materialsWritten = true;
          await materials.write(target.id, text);
          if (await materials.read(target.id) !== text) throw Error("The duplicate's project materials were not confirmed saved.");
          outcomes.push({ id: "materials", label: "Project materials", status: "copied", detail: "Copied under the new project identity." });
        }
      }
    } else outcomes.push({ id: "materials", label: "Project materials", status: "absent", detail: "The source project has none." });
  } catch (error) {
    await undo();
    throw error;
  }
  return { outcomes, writtenKeys, undo };
}
