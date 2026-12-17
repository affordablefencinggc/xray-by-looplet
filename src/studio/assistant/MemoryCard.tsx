import { useEffect, useMemo, useRef, useState } from "react";
import { BookMarked, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { readContextProfile, writeContextProfile, type ContextProfile as StoredContextProfile } from "./contextLogStore";
import { MAX_PROJECT_NOTES, PROJECT_NOTE_MAX, sanitiseProjectNotes } from "./contextProfile";
import { appendProjectNote, createProjectNotesWriter, type ProjectNotesChange } from "./projectNotesWriter";
import { PROJECT_MEMORY_CHANGED_EVENT } from "./formTools";
import { safeErrorText } from "../../lib/credentialShapes";

export type MemoryCardProps = {
  jobId: string;
  disabled?: boolean;
};

/**
 * Editable per-project memory card ("What X-Ray remembers").
 * Strictly scoped by `jobId` and persisted via `readContextProfile` / `writeContextProfile`.
 */
export function MemoryCard({ jobId, disabled = false }: MemoryCardProps) {
  const [profile, setProfile] = useState<StoredContextProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingText, setEditingText] = useState("");
  const activeJobRef = useRef(jobId);
  activeJobRef.current = jobId;
  const profileRef = useRef<StoredContextProfile | null>(null);
  profileRef.current = profile;
  const pendingSaves = useRef(0);
  // One writer per project: each change is saved after the one before it, starting from what that one saved.
  const writeNotes = useMemo(() => createProjectNotesWriter<StoredContextProfile>({
    read: async () => (await readContextProfile(jobId).catch(() => profileRef.current))?.projectNotes,
    write: async (clean) => {
      const existing = await readContextProfile(jobId).catch(() => profileRef.current);
      return writeContextProfile({
        jobId,
        updatedAt: new Date().toISOString(),
        notes: existing?.notes ?? profileRef.current?.notes ?? [],
        ...(clean.length > 0 ? { projectNotes: clean } : {}),
      });
    },
  }), [jobId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDraft("");
    setEditingIndex(null);
    setEditingText("");
    setProfile(null);

    const load = () => {
      readContextProfile(jobId)
        .then((loaded) => {
          if (cancelled || activeJobRef.current !== jobId) return;
          setProfile(loaded);
        })
        .catch((err) => {
          if (cancelled || activeJobRef.current !== jobId) return;
          setError(err instanceof Error ? err.message : "Could not load project memory.");
        })
        .finally(() => {
          if (!cancelled && activeJobRef.current === jobId) setLoading(false);
        });
    };
    load();
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string }>).detail;
      if (!detail?.projectId || detail.projectId === jobId) load();
    };
    window.addEventListener(PROJECT_MEMORY_CHANGED_EVENT, onChanged);

    return () => {
      cancelled = true;
      window.removeEventListener(PROJECT_MEMORY_CHANGED_EVENT, onChanged);
    };
  }, [jobId]);

  const projectNotes = sanitiseProjectNotes(profile?.projectNotes);
  const slotNotes = profile?.notes ?? [];
  const busy = disabled || loading || saving;

  /** Saves one change to the notes. Changes made while an earlier one is still saving wait for it instead of being lost. */
  async function persistProjectNotes(change: ProjectNotesChange): Promise<boolean> {
    const ownerJob = jobId;
    if (!ownerJob || activeJobRef.current !== ownerJob) return false;
    pendingSaves.current += 1;
    setSaving(true);
    setError(null);
    try {
      const saved = await writeNotes(change);
      if (activeJobRef.current === ownerJob) setProfile(saved);
      return true;
    } catch (err) {
      if (activeJobRef.current === ownerJob) {
        setError(err instanceof Error ? err.message : "Could not save project memory.");
      }
      return false;
    } finally {
      pendingSaves.current -= 1;
      if (activeJobRef.current === ownerJob && pendingSaves.current === 0) setSaving(false);
    }
  }

  async function handleAdd() {
    const clean = sanitiseProjectNotes([draft]);
    if (!clean.length || projectNotes.length >= MAX_PROJECT_NOTES) return;
    // The box is cleared at once so the next note can be typed while this one saves; if the save fails the words come back.
    setDraft("");
    const ok = await persistProjectNotes(appendProjectNote(clean[0]!));
    if (!ok && activeJobRef.current === jobId) setDraft((current) => current || clean[0]!);
  }

  async function handleSaveEdit(index: number) {
    const clean = sanitiseProjectNotes([editingText]);
    if (!clean.length) return;
    await persistProjectNotes((saved) => saved.map((note, idx) => (idx === index ? clean[0]! : note)));
    if (activeJobRef.current === jobId) {
      setEditingIndex(null);
      setEditingText("");
    }
  }

  async function handleDelete(index: number) {
    await persistProjectNotes((saved) => saved.filter((_, idx) => idx !== index));
    if (activeJobRef.current === jobId && editingIndex === index) {
      setEditingIndex(null);
      setEditingText("");
    }
  }

  async function handleClearAll() {
    await persistProjectNotes(() => []);
    if (activeJobRef.current === jobId) {
      setEditingIndex(null);
      setEditingText("");
    }
  }

  const totalCount = projectNotes.length + slotNotes.length;

  return (
    <details className="assistant-memory-card" data-testid="assistant-memory-card">
      <summary className="assistant-memory-summary">
        <BookMarked size={14} aria-hidden="true" />
        <span>What X-Ray remembers ({totalCount})</span>
      </summary>
      <div className="assistant-memory-body">
        <p className="assistant-memory-hint">
          Saved for this project only and carried into new chats. Keep facts short and factual.
        </p>
        {error && (
          <p className="assistant-memory-error" role="alert" data-testid="memory-card-error">
            {safeErrorText(error, "Could not update project memory.")}
          </p>
        )}
        {slotNotes.length > 0 && (
          <div className="assistant-memory-slots">
            <small>Stated preferences</small>
            <ul>
              {slotNotes.map((note, idx) => (
                <li key={`slot-${idx}`}>{note}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="assistant-memory-add">
          <label className="sr-only" htmlFor={`memory-note-input-${jobId}`}>
            Add a project memory note
          </label>
          <input
            id={`memory-note-input-${jobId}`}
            type="text"
            data-testid="memory-note-input"
            maxLength={PROJECT_NOTE_MAX}
            disabled={disabled || loading || projectNotes.length >= MAX_PROJECT_NOTES}
            placeholder="e.g. Colorbond Monument 1800mm boundary"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleAdd();
              }
            }}
          />
          <button
            type="button"
            className="assistant-pill"
            data-testid="memory-note-add"
            disabled={disabled || loading || !sanitiseProjectNotes([draft]).length || projectNotes.length >= MAX_PROJECT_NOTES}
            onClick={() => void handleAdd()}
          >
            <Plus size={14} aria-hidden="true" />
            Add
          </button>
        </div>
        {loading ? (
          <p className="assistant-memory-empty" role="status">Loading project memory…</p>
        ) : projectNotes.length === 0 ? (
          <p className="assistant-memory-empty">No custom project memory notes saved yet.</p>
        ) : (
          <>
            <ul className="assistant-memory-list" aria-label="Project memory notes">
              {projectNotes.map((note, index) => (
                <li key={`${index}-${note}`} className="assistant-memory-item">
                  {editingIndex === index ? (
                    <div className="assistant-memory-edit-row">
                      <input
                        type="text"
                        aria-label={`Edit memory note ${index + 1}`}
                        data-testid="memory-note-edit-input"
                        maxLength={PROJECT_NOTE_MAX}
                        disabled={busy}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleSaveEdit(index);
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            setEditingIndex(null);
                            setEditingText("");
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="assistant-pill"
                        aria-label="Save memory note"
                        data-testid="memory-note-save"
                        disabled={busy || !sanitiseProjectNotes([editingText]).length}
                        onClick={() => void handleSaveEdit(index)}
                      >
                        <Check size={14} aria-hidden="true" />
                        Save
                      </button>
                      <button
                        type="button"
                        className="assistant-pill"
                        aria-label="Cancel editing memory note"
                        disabled={busy}
                        onClick={() => {
                          setEditingIndex(null);
                          setEditingText("");
                        }}
                      >
                        <X size={14} aria-hidden="true" />
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <span>{note}</span>
                      <div className="assistant-memory-actions">
                        <button
                          type="button"
                          className="assistant-pill"
                          aria-label={`Edit memory note ${index + 1}`}
                          data-testid="memory-note-edit"
                          disabled={busy}
                          onClick={() => {
                            setEditingIndex(index);
                            setEditingText(note);
                          }}
                        >
                          <Pencil size={13} aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="assistant-pill"
                          aria-label={`Delete memory note ${index + 1}`}
                          data-testid="memory-note-delete"
                          disabled={busy}
                          onClick={() => void handleDelete(index)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <div className="assistant-memory-footer">
              <button
                type="button"
                className="assistant-pill"
                data-testid="memory-note-clear"
                disabled={busy}
                onClick={() => void handleClearAll()}
              >
                Clear all
              </button>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
