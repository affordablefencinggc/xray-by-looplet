import { useSyncExternalStore } from "react";
import type { ArchitectProject } from "./model";
import { authoredSheets } from "./authoredSheetSet";
import { paperSize } from "./sheets";
import { readSheetReferences, sheetReferencesKey, type SheetReference } from "./sheetReferenceRules";
import { calloutsForSheet, type Callout } from "./sheetCallouts";
import type { CalloutPlacement } from "./sheetCalloutPlacements";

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

type PlacedProject = Pick<ArchitectProject, "id" | "calloutPlacements">;
export type SheetCalloutData = {
  references: SheetReference[];
  placements: CalloutPlacement[];
  /** Why callouts cannot be used right now (an unreadable saved reference record), or null. */
  problem: string | null;
};

/** The project's cross-sheet references (a saved record, kept current while the sheets panel is open) and where the design places them (in the design itself). */
export function useSheetCallouts(project: PlacedProject): SheetCalloutData {
  const raw = useSavedRecord(sheetReferencesKey(project.id));
  const references = readSheetReferences({ getItem: () => raw }, project.id);
  return { references: references.value, placements: project.calloutPlacements ?? [], problem: references.blocked ? references.error : null };
}

/** Read the references fresh, at the moment of an export; the places come from the design being exported. With an unreadable reference record nothing is drawn and the problem is returned to be said. */
export function savedCalloutData(project: PlacedProject): SheetCalloutData {
  const s = storage();
  if (!s) return { references: [], placements: [], problem: null };
  const references = readSheetReferences(s, project.id);
  return references.blocked
    ? { references: [], placements: [], problem: references.error }
    : { references: references.value, placements: project.calloutPlacements ?? [], problem: null };
}

/** The callouts of the active sheet as an export of this project would print them, on the active sheet's own paper. */
export function activeSheetCallouts(project: ArchitectProject, data: SheetCalloutData): Callout[] {
  return calloutsForSheet(project, authoredSheets(project).activeId, data.references, data.placements, undefined, paperSize(project));
}
