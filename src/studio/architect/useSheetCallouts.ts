import { useSyncExternalStore } from "react";
import type { ArchitectProject } from "./model";
import { authoredSheets } from "./authoredSheetSet";
import { readSheetReferences, sheetReferencesKey, type SheetReference } from "./sheetReferenceRules";
import { calloutPlacementsKey, placeCallout, readCalloutPlacements, saveCalloutPlacements, type CalloutPlacement } from "./sheetCalloutPlacements";
import { calloutsForSheet, type Callout } from "./sheetCallouts";

const storage = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
const rawOf = (key: string) => { try { return storage()?.getItem(key) ?? null; } catch { return null; } };

/**
 * The saved text of a record in this browser. The reference list is edited by a component that does not announce its saves, so this watches the saved record
 * (every 400 ms, and on a change made in another window) and re-renders only when the text itself changes.
 */
function useSavedRecord(key: string): string | null {
  return useSyncExternalStore(
    (notify) => {
      const timer = setInterval(notify, 400);
      window.addEventListener("storage", notify);
      return () => { clearInterval(timer); window.removeEventListener("storage", notify); };
    },
    () => rawOf(key),
    () => null,
  );
}

export type SheetCalloutData = {
  references: SheetReference[];
  placements: CalloutPlacement[];
  /** Why callouts cannot be used right now (an unreadable saved record), or null. */
  problem: string | null;
};

/** The project's cross-sheet references and where they are placed, kept current while the sheets panel is open. */
export function useSheetCallouts(project: Pick<ArchitectProject, "id">): SheetCalloutData {
  const referencesRaw = useSavedRecord(sheetReferencesKey(project.id)), placementsRaw = useSavedRecord(calloutPlacementsKey(project.id));
  const references = readSheetReferences({ getItem: () => referencesRaw }, project.id), placements = readCalloutPlacements({ getItem: () => placementsRaw }, project.id);
  return {
    references: references.value,
    placements: placements.value,
    problem: references.blocked ? references.error : placements.blocked ? placements.error : null,
  };
}

/** Read both records fresh, at the moment of an export. With an unreadable record nothing is drawn and the problem is returned to be said. */
export function savedCalloutData(projectId: string): SheetCalloutData {
  const s = storage();
  if (!s) return { references: [], placements: [], problem: null };
  const references = readSheetReferences(s, projectId), placements = readCalloutPlacements(s, projectId);
  const problem = references.blocked ? references.error : placements.blocked ? placements.error : null;
  return problem ? { references: [], placements: [], problem } : { references: references.value, placements: placements.value, problem: null };
}

/** The callouts of the active sheet as an export of this project would print them. */
export function activeSheetCallouts(project: ArchitectProject, data: SheetCalloutData): Callout[] {
  return calloutsForSheet(project, authoredSheets(project).activeId, data.references, data.placements);
}

/** Put a reference's callout where the person clicked on the paper, and save it. */
export function placeCalloutOnSheet(projectId: string, referenceId: string, at: { x: number; y: number }, paper: readonly [number, number]): { ok: true } | { ok: false; error: string } {
  const s = storage();
  if (!s) return { ok: false, error: "This browser cannot save callout positions." };
  try {
    const session = readCalloutPlacements(s, projectId);
    if (session.blocked) return { ok: false, error: session.error ?? "Saved callout positions could not be read." };
    const saved = saveCalloutPlacements(s, session, placeCallout(session.value, referenceId, at, paper));
    return saved.error ? { ok: false, error: saved.error } : { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
