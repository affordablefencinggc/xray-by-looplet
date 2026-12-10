import { useEffect, useState } from "react";
import { useStudio } from "./store";
import { FENCING_JOB_STORAGE_KEY, loadFencingJob } from "./persistence";
import { loadArchitectSyncPreferred, saveArchitectPrimary } from "./architect/architectIdb";
import { revise } from "./architect/model";
import "./projectDetails.css";

type ProjectRenameEdit = { projectId: string; name: string; jobText: string; stored: string | null };
type ProjectScopedText = { projectId: string; text: string };

/**
 * The Project Library can replace the open job while this component stays mounted. Keep local
 * editor state tied to the project that created it so a Project A rename cannot appear in, or
 * act on, Project B during that transition.
 */
export function projectRenameEditForProject(
  edit: ProjectRenameEdit | null,
  projectId: string,
): ProjectRenameEdit | null {
  return edit?.projectId === projectId ? edit : null;
}

export function projectScopedTextForProject(
  value: ProjectScopedText | null,
  projectId: string,
): string {
  return value?.projectId === projectId ? value.text : "";
}

/** This status deliberately covers the main job only, not unsaved editors or cloud sync. */
export function ProjectDetails({ autoRename = false }: { autoRename?: boolean } = {}) {
  const job = useStudio(s => s.job), hydrated = useStudio(s => s.persistenceHydrated);
  const persistenceError = useStudio(s => s.persistenceError);
  const savedRevision = useStudio(s => s.lastSavedJobRevision);
  const [edit, setEdit] = useState<ProjectRenameEdit | null>(null);
  const [syncDesignName, setSyncDesignName] = useState(true);
  const [message, setMessage] = useState<ProjectScopedText | null>(null);
  const [error, setError] = useState<ProjectScopedText | null>(null);
  const visibleEdit = projectRenameEditForProject(edit, job.id);
  const visibleMessage = projectScopedTextForProject(message, job.id);
  const visibleError = projectScopedTextForProject(error, job.id);

  // The derived visible values above fail closed during the first Project B render. Clear the
  // outgoing state afterwards too, so it cannot be revived by a later event handler.
  useEffect(() => {
    setEdit(current => projectRenameEditForProject(current, job.id));
    setMessage(current => current?.projectId === job.id ? current : null);
    setError(current => current?.projectId === job.id ? current : null);
  }, [job.id]);

  // Opened from the project name in the header: the name editor is already open.
  useEffect(() => { if (autoRename && hydrated && !persistenceError) begin(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRename, hydrated]);
  function begin() {
    const currentJob = useStudio.getState().job;
    try {
      const loaded = loadFencingJob();
      if (loaded.error) throw Error(loaded.error);
      if (loaded.job && JSON.stringify(loaded.job) !== JSON.stringify(currentJob))
        throw Error("A different project revision is saved on this device. Reload the workspace before renaming so newer work is preserved.");
      setEdit({ projectId: currentJob.id, name: currentJob.name, jobText: JSON.stringify(currentJob), stored: localStorage.getItem(FENCING_JOB_STORAGE_KEY) });
      setError(null); setMessage(null);
    } catch (failure) {
      setError({
        projectId: currentJob.id,
        text: failure instanceof Error ? failure.message : "Project storage is unavailable. The current name is unchanged.",
      });
    }
  }
  function save() {
    const currentEdit = projectRenameEditForProject(edit, useStudio.getState().job.id);
    if (!currentEdit?.name.trim()) return;
    try {
      const beforeSave = useStudio.getState().job;
      if (
        currentEdit.projectId !== beforeSave.id ||
        JSON.stringify(beforeSave) !== currentEdit.jobText ||
        localStorage.getItem(FENCING_JOB_STORAGE_KEY) !== currentEdit.stored
      )
        throw Error("The project changed while you edited its name. Cancel and reopen the name editor to use the latest version.");
      const trimmedName = currentEdit.name.trim();
      useStudio.getState().updateJobName(trimmedName);
      const current = useStudio.getState();
      if (current.job.id !== currentEdit.projectId)
        throw Error("The project changed while you edited its name. Cancel and reopen the name editor to use the latest version.");
      if (current.persistenceError) throw Error(current.persistenceError);
      if (localStorage.getItem(FENCING_JOB_STORAGE_KEY) !== JSON.stringify(current.job))
        throw Error("The new name is in the open workspace but could not be verified in storage. Keep the app open and retry after resolving the save error.");
      // #217: Keep the architectural design name (and its DXF/IFC/DWG export file names) in step with the project name.
      if (syncDesignName) {
        try {
          const arch = loadArchitectSyncPreferred(currentEdit.projectId);
          if (!arch.blocked && arch.raw !== null && arch.value.name !== trimmedName) {
            const nextArch = revise(arch.value, { ...arch.value, name: trimmedName }, { ignoreLocks: true });
            const { session: savedArch } = saveArchitectPrimary(arch, nextArch, false, { prevalidated: true });
            if (!savedArch.error) {
              window.dispatchEvent(
                new CustomEvent("xray-architect-name-synced", {
                  detail: { projectId: currentEdit.projectId, name: trimmedName, session: savedArch },
                }),
              );
            }
          } else if (!arch.blocked && arch.raw === null) {
            // No design has been persisted yet: notify a mounted Design workspace to rename its live session in place
            // without creating a second emptyProject with a mismatched level UUID.
            window.dispatchEvent(
              new CustomEvent("xray-architect-name-synced", {
                detail: { projectId: currentEdit.projectId, name: trimmedName },
              }),
            );
          }
        } catch {
          // Do not block saving the project name if the optional architectural session could not be updated.
        }
      }
      setEdit(value => value?.projectId === currentEdit.projectId ? null : value);
      setMessage({
        projectId: currentEdit.projectId,
        text: syncDesignName
          ? "Project and design names saved on this device. New exports and backups use this name."
          : "Project name saved on this device. New backups use this name.",
      });
      setError(null);
    } catch (failure) {
      setError({
        projectId: currentEdit.projectId,
        text: failure instanceof Error ? failure.message : "Project name could not be saved.",
      });
    }
  }
  return <section className="project-details" aria-label="Current project">
    <div><span className="kicker">Current project</span><h2>{job.name}</h2>
      <p>{hydrated ? `Job revision ${job.revision} · local workspace` : "Restoring project…"}</p>
    <p role="status" data-project-record-save={hydrated && !persistenceError && savedRevision === job.revision ? "saved" : "unconfirmed"}>
      {hydrated && !persistenceError && savedRevision === job.revision ? `Project record saved on this device · revision ${savedRevision}` : "Project record save is not confirmed"}
    </p></div>
    <button className="pill" disabled={!hydrated || Boolean(persistenceError)} onClick={begin}>Rename project</button>
    {visibleEdit && <form onSubmit={e => { e.preventDefault(); save(); }}>
      <label>Project name<input value={visibleEdit.name} maxLength={200} onChange={e => setEdit({ ...visibleEdit, name: e.target.value })} onFocus={e => e.currentTarget.select()} autoFocus /></label>
      <label className="project-rename-sync" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
        <input type="checkbox" checked={syncDesignName} onChange={e => setSyncDesignName(e.target.checked)} />
        Also rename the architectural design
      </label>
      <button className="pill" disabled={!visibleEdit.name.trim()}>Save project name</button>
      <button className="pill" type="button" onClick={() => { setEdit(null); setError(null); }}>Cancel name edit</button>
    </form>}
    {(visibleError || persistenceError) && <p role="alert">{visibleError || persistenceError}</p>}
    {visibleMessage && <p role="status">{visibleMessage}</p>}
    <small>Original drawing names stay intact. Save a project backup to keep a portable copy of committed work and original files.</small>
  </section>;
}
