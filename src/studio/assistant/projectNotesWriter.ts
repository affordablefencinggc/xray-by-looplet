import { MAX_PROJECT_NOTES, sanitiseProjectNotes } from "./contextProfile.ts";

/** One change to a project's memory notes, applied to the notes that the change before it saved. */
export type ProjectNotesChange = (saved: readonly string[]) => string[];

export type ProjectNotesStore<T> = {
  /** The project's memory notes as saved now. */
  read(): Promise<readonly string[] | undefined>;
  /** Save these notes (already cleaned) and return what was saved. */
  write(next: string[]): Promise<T>;
};

/**
 * Project memory notes are saved one change at a time, and each change starts from the notes the change before it saved.
 * Notes added quickly one after another (type, Enter, type, Enter) are therefore all kept: no save starts from older notes
 * and writes over a note that was added a moment earlier. A failed change does not stop the ones queued after it.
 */
export function createProjectNotesWriter<T>(store: ProjectNotesStore<T>) {
  let tail: Promise<unknown> = Promise.resolve();
  return (change: ProjectNotesChange): Promise<T> => {
    const run = tail.then(async () => {
      const saved = sanitiseProjectNotes(await store.read());
      return store.write(sanitiseProjectNotes(change(saved)));
    });
    tail = run.catch(() => undefined);
    return run;
  };
}

/** Add one note at the end, unless the project already holds the most notes it can keep. */
export const appendProjectNote = (note: string): ProjectNotesChange => (saved) => (saved.length >= MAX_PROJECT_NOTES ? [...saved] : [...saved, note]);
