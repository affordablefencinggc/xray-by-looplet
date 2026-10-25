/** What the header says about the open project: its name, and whether the work is saved. */

/** The name every new project starts with. It is a placeholder, so the header shows it as a project that has not been named yet, not as a title. */
export const DEFAULT_PROJECT_NAME = "New project";

export function projectNameLabel(name: string): { text: string; untitled: boolean } {
  const trimmed = name.trim();
  return !trimmed || trimmed === DEFAULT_PROJECT_NAME ? { text: "Untitled project", untitled: true } : { text: trimmed, untitled: false };
}

export type SaveState = "saved" | "unsaved" | "error" | "restoring";

/** The save state in words: short for the header, the long form for its hover text and for assistive technology. */
export function saveStateOf({ hydrated, error, savedRevision, revision }: { hydrated: boolean; error: boolean; savedRevision: number | null | undefined; revision: number }): { state: SaveState; label: string; title: string } {
  if (!hydrated) return { state: "restoring", label: "Restoring project...", title: "The saved project is being read from this device." };
  if (error) return { state: "error", label: "Not saved: needs attention", title: "The project could not be saved on this device. Open the Project menu to see why." };
  if (savedRevision === revision) return { state: "saved", label: "Saved on this device", title: "Project record saved on this device. Every change is saved as you make it." };
  return { state: "unsaved", label: "Saving...", title: "Project record save unconfirmed: the latest change has not been confirmed as saved yet." };
}
