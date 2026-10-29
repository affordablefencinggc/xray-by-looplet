import { z } from "zod";
import { isStorageFullFailure, storeFailureText } from "../lib/storageFailure.ts";
import { bomRecipeSetSchema, type BomRecipeSet } from "./bomContract.ts";
import { verifyRecipeSetDigest } from "./fencingRecipes.ts";
import { reportModuleSaveFailure, reportModuleSaved } from "./persistence/moduleSaveStatus.ts";

export const FENCING_RECIPE_STATE_SCHEMA = "xray.fencing-recipe-state/v1" as const;
const STORAGE_PREFIX = "xray:fencing-recipe-state:v1:";

const recipeStateSchema = z.object({
  schema: z.literal(FENCING_RECIPE_STATE_SCHEMA),
  jobId: z.string().min(1),
  recipeSet: bomRecipeSetSchema,
}).strict();

export interface RecipeStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function fencingRecipeStorageKey(jobId: string): string {
  const value = z.string().min(1).parse(jobId);
  return `${STORAGE_PREFIX}${encodeURIComponent(value)}`;
}

export async function loadFencingRecipeSet(
  jobId: string,
  storageInput?: RecipeStorageLike | null,
): Promise<{ ok: true; recipeSet: BomRecipeSet } | { ok: false; reason: "unavailable" | "not-found" | "invalid" | "job-mismatch" | "digest-mismatch" }> {
  const storage = resolveStorage(storageInput);
  if (!storage) return { ok: false, reason: "unavailable" };
  let raw: string | null;
  try {
    raw = storage.getItem(fencingRecipeStorageKey(jobId));
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (raw === null) return { ok: false, reason: "not-found" };
  let parsed: z.infer<typeof recipeStateSchema>;
  try {
    parsed = recipeStateSchema.parse(JSON.parse(raw));
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (parsed.jobId !== jobId) return { ok: false, reason: "job-mismatch" };
  if (!(await verifyRecipeSetDigest(parsed.recipeSet))) return { ok: false, reason: "digest-mismatch" };
  return { ok: true, recipeSet: parsed.recipeSet };
}

export type RecipeSaveOptions = {
  /**
   * The revision of the stored decisions this window started from (the set it loaded or last saved). When the stored decisions are at a different revision,
   * another window has saved since: the write is refused with reason "stale" and the stored bytes stay as they are (B-12). Omit for a first save.
   */
  baseRevision?: number;
};

export async function saveFencingRecipeSet(
  jobId: string,
  recipeSet: BomRecipeSet,
  storageInput?: RecipeStorageLike | null,
  options: RecipeSaveOptions = {},
): Promise<{ ok: true } | { ok: false; reason: "unavailable" | "invalid" | "digest-mismatch" | "write-failed" | "stale"; full?: boolean }> {
  const result = await writeFencingRecipeSet(jobId, recipeSet, storageInput, options);
  // B-02: the header reads this, so recipes that did not save are never shown as "Saved".
  if (result.ok) reportModuleSaved(jobId, "recipes");
  else reportModuleSaveFailure(jobId, "recipes", storeFailureText("The fencing recipes", result).replace("The fencing recipes was not saved.", "The fencing recipes were not saved."));
  return result;
}
async function writeFencingRecipeSet(
  jobId: string,
  recipeSet: BomRecipeSet,
  storageInput: RecipeStorageLike | null | undefined,
  options: RecipeSaveOptions,
): Promise<{ ok: true } | { ok: false; reason: "unavailable" | "invalid" | "digest-mismatch" | "write-failed" | "stale"; full?: boolean }> {
  const storage = resolveStorage(storageInput);
  if (!storage) return { ok: false, reason: "unavailable" };
  const parsed = bomRecipeSetSchema.safeParse(recipeSet);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  if (!(await verifyRecipeSetDigest(parsed.data))) return { ok: false, reason: "digest-mismatch" };
  const key = fencingRecipeStorageKey(jobId);
  const bytes = JSON.stringify({ schema: FENCING_RECIPE_STATE_SCHEMA, jobId, recipeSet: parsed.data });
  // Bytes that cannot be read as this job's recipe state are copied aside before they are replaced, so nothing unreadable is silently destroyed.
  try {
    const previous = storage.getItem(key);
    if (previous !== null && previous !== bytes) {
      const stored = await loadFencingRecipeSet(jobId, storage);
      if (stored.ok) {
        if (options.baseRevision !== undefined && stored.recipeSet.revision !== options.baseRevision) return { ok: false, reason: "stale" };
      } else storage.setItem(`${key}:recovery:${Date.now()}`, previous);
    }
  } catch (error) {
    return { ok: false, reason: "write-failed", ...(isStorageFullFailure(error) ? { full: true } : {}) };
  }
  try {
    storage.setItem(key, bytes);
    if (storage.getItem(key) !== bytes) return { ok: false, reason: "write-failed" };
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: "write-failed", ...(isStorageFullFailure(error) ? { full: true } : {}) };
  }
}

function resolveStorage(storage: RecipeStorageLike | null | undefined): RecipeStorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
