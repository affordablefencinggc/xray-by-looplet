/** What the header says about the open project: its name, and whether the work is saved. */

/** The name every new project starts with. It is a placeholder, so the header shows it as a project that has not been named yet, not as a title. */
export const DEFAULT_PROJECT_NAME = "New project";

export function projectNameLabel(name: string): { text: string; untitled: boolean } {
  const trimmed = name.trim();
  return !trimmed || trimmed === DEFAULT_PROJECT_NAME ? { text: "Untitled project", untitled: true } : { text: trimmed, untitled: false };
}

/** Canonical display name shared across workspace header, proof manifest, and Live Assistant. */
export function displayProjectName(name: string | null | undefined): string {
  return projectNameLabel(name ?? "").text;
}

export type SaveState = "saved" | "unsaved" | "error" | "restoring";

/** A module record that did not save, in words. `plural` is set for a name such as "the fencing recipes", so the sentence agrees with it. */
export type ModuleFailureWords = { label: string; message: string; plural?: boolean };

/** "The project record is saved, but the design was not: ..." / "... but the fencing recipes were not: ...". */
export function moduleFailureSentence(failure: ModuleFailureWords): string {
  return `The project record is saved, but ${failure.label} ${failure.plural ? "were" : "was"} not: ${failure.message}`;
}

/**
 * The save state in words: short for the header, the long form for its hover text and for assistive technology.
 * B-02: `moduleFailures` are the open project's module records (the design, the bill of materials, the fencing recipes) whose last write
 * did not land. While any is listed the header never says "Saved": it says "Not saved" and names the one, or says how many when there are
 * more ("Not saved: 2 parts need attention", the header's wording, saveChip.ts); every name and sentence stays in the hover text.
 */
export function saveStateOf({ hydrated, error, savedRevision, revision, moduleFailures = [] }: { hydrated: boolean; error: boolean; savedRevision: number | null | undefined; revision: number; moduleFailures?: ReadonlyArray<ModuleFailureWords> }): { state: SaveState; label: string; title: string } {
  if (!hydrated) return { state: "restoring", label: "Restoring project...", title: "The saved project is being read from this device." };
  if (error) return { state: "error", label: "Not saved: needs attention", title: "The project could not be saved on this device. Open the Project menu to see why." };
  if (moduleFailures.length) {
    const label = moduleFailures.length > 1 ? `Not saved: ${moduleFailures.length} parts need attention` : `Not saved: needs attention (${moduleFailures[0].label})`;
    return { state: "error", label, title: moduleFailures.map(moduleFailureSentence).join(" ") };
  }
  if (savedRevision === revision) return { state: "saved", label: "Saved on this device", title: "Project record saved on this device. Every change is saved as you make it." };
  return { state: "unsaved", label: "Saving...", title: "Project record save unconfirmed: the latest change has not been confirmed as saved yet." };
}
