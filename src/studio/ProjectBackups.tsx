import { safeErrorText } from "../lib/credentialShapes";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Archive, ArchiveRestore, Download, FolderArchive, Save, Upload } from "lucide-react";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { BackupRestoreReview } from "./BackupRestoreReview";
import { useStudio } from "./store";
import { createBrowserPlanStore } from "./documents";
import { createBrowserPhotoStore } from "./evidence";
import { BACKUP_EXCLUSIONS, MAX_BACKUP_BYTES, backupContents, backupImportProblem, captureProjectBackup, parseProjectBackup, type BackupRecords, type ProjectBackup } from "./projectBackup";
import { projectBackupAccessForProject, readBackupRecords, storeProjectBackup, storeProjectBackupForProject, updateProjectBackupSummaryForProject, type BackupSummary } from "./projectBackupStorage";
import { checkReferencedFiles, missingFilesSentence, type ReferencedFilePorts, type ReferencedFilesReport } from "./referencedFiles";
import { ReferencedFiles } from "./ReferencedFilesPanel";
import { assessStorageQuota, type StorageAssessment } from "./persistence/storageQuotaManager";
import { measureLocalStorageUsage } from "./architect/architectIdb";
import "./projectBackups.css";

/** I-10: read each referenced original the way a backup does (the project's own namespace, no migration). */
function referencePorts(): ReferencedFilePorts {
  const plans = createBrowserPlanStore(), photos = createBrowserPhotoStore();
  return { plan: (projectId, revision) => plans.get(projectId, revision), photo: (projectId, id, expected) => photos.get(projectId, id, expected) };
}

/** One label per record a backup can hold: the type makes a new record kind impossible to add without a name for the contents list. */
const labels: Record<keyof BackupRecords, string> = { architecture: "Architectural design and sheet layout", bom: "BOM and review state",
  components: "Component inventory", recipes: "Fencing recipes", modelFederation: "Saved model alignment (models' hashes, names, versions, disciplines, origins and rotations)", sourceTakeoff: "Source takeoff and material rates",
  connectionReview: "Connection review", materials: "Project materials and evidence", referenceRates: "Project reference price sheet (unapplied)",
  sheetMetadata: "Source sheet names, order and archive state", priceBooks: "Supplier price books and priced worksheet",
  industryDrafts: "Industry drafts", modelViews: "Recorded model views (camera, selection and note)", modelIssues: "3D model issues and comment threads",
  presentScenes: "Present Mode saved camera scenes and sun presets",
  collaborationPins: "Mid-drawing 2D/3D approval tags and staff/client review threads",
  bcfIssues: "BCF design-review topics, comments and viewpoints",
  siteSurvey: "Surveyed lot boundary, 1 m AHD contours, TPZ, easements and covenant rules",
  projectMemory: "Project memory notes (What X-Ray remembers)",
  scopeChecklist: "Scope completeness checklist & N/A trade decisions" };
const size = (bytes: number) => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
type BackupPreview = { projectId: string; value: ProjectBackup; imported: boolean; label: string };
function problem(error: unknown) {
  if (error instanceof Error && error.name === "ZodError") return "Saved data did not pass the supported backup format checks. Nothing was overwritten.";
  return error instanceof Error ? error.message : "The backup operation failed. Previous backups are preserved.";
}
function downloadBackup(serialized: string, name: string) {
  const url = URL.createObjectURL(new Blob([serialized], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = `${name.replace(/[^a-zA-Z0-9 _-]/g, "_").slice(0, 100) || "X-Ray backup"}.xray-backup.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function ProjectBackups() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // Keep the dialog within the theme root, outside responsive header visibility rules.
  return <><button ref={trigger} className="pill backup-trigger" onClick={() => setOpen(true)}><FolderArchive size={15} /> Backups</button>
    {open && createPortal(<BackupLibrary onClose={() => setOpen(false)} />, trigger.current?.closest(".workbench") ?? document.body)}</>;
}
function BackupLibrary({ onClose }: { onClose: () => void }) {
  const job = useStudio(s => s.job);
  const [items, setItems] = useState<BackupSummary[]>([]), [name, setName] = useState(`${job.name} — ${new Date().toLocaleDateString()}`);
  const [filter, setFilter] = useState(""), [archived, setArchived] = useState(false);
  const [busy, setBusy] = useState(false), [ready, setReady] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [referenceReport, setReferenceReport] = useState<ReferencedFilesReport | null>(null);
  const [renaming, setRenaming] = useState<BackupSummary | null>(null), [newName, setNewName] = useState("");
  const [storageInfo, setStorageInfo] = useState<{ usage: number | null; quota: number | null; assessment: StorageAssessment; lsBytes: number }>({
    usage: null,
    quota: null,
    assessment: assessStorageQuota(null),
    lsBytes: 0,
  });
  const input = useRef<HTMLInputElement>(null), flight = useRef<symbol | null>(null), activeProject = useRef(job.id);
  async function refreshStorageUsage() {
    const lsBytes = measureLocalStorageUsage().totalBytes;
    try {
      const estimate = typeof navigator !== "undefined" && navigator.storage?.estimate ? await navigator.storage.estimate() : null;
      const assessment = assessStorageQuota(estimate);
      setStorageInfo({
        usage: typeof estimate?.usage === "number" ? estimate.usage : null,
        quota: typeof estimate?.quota === "number" ? estimate.quota : null,
        assessment,
        lsBytes,
      });
    } catch {
      setStorageInfo({ usage: null, quota: null, assessment: assessStorageQuota(null), lsBytes });
    }
  }
  function backupScopeMatches(projectId: string) {
    return activeProject.current === projectId && useStudio.getState().job.id === projectId;
  }
  function assertBackupScope(projectId: string) {
    if (!backupScopeMatches(projectId)) throw Error("The active project changed before this backup operation finished.");
  }
  async function refresh(projectId: string, isLive = () => true) {
    const next = await projectBackupAccessForProject(projectId).list();
    if (!isLive() || !backupScopeMatches(projectId)) return false;
    setItems(next); setReady(true);
    void refreshStorageUsage();
    return true;
  }
  async function run(projectId: string, action: () => Promise<void>) {
    if (flight.current) return;
    const operation = Symbol("project-backup-operation");
    flight.current = operation;
    if (backupScopeMatches(projectId)) { setBusy(true); setError(""); setMessage(""); }
    try { await action(); }
    catch (failure) { if (backupScopeMatches(projectId)) setError(problem(failure)); }
    finally {
      if (flight.current === operation) flight.current = null;
      if (backupScopeMatches(projectId)) setBusy(false);
    }
  }
  useEffect(() => {
    const projectId = job.id;
    activeProject.current = projectId;
    // Clear before the project-specific IndexedDB query resolves: a previous project's
    // summaries and contents must never remain visible during a switch.
    flight.current = null; setBusy(false); setItems([]); setReady(false); setPreview(null); setRenaming(null);
    setFilter(""); setArchived(false); setName(`${job.name} — ${new Date().toLocaleDateString()}`); setMessage(""); setError("");
    let live = true;
    void refresh(projectId, () => live).catch(failure => {
      if (live && backupScopeMatches(projectId)) { setError(problem(failure)); setReady(true); }
    });
    return () => { live = false; };
  }, [job.id]);
  // I-10: the referenced originals are checked when the dialog opens, whenever the project record changes, and on Check again.
  async function recheck(projectId: string) {
    setReferenceReport(null);
    const report = await checkReferencedFiles(useStudio.getState().job, referencePorts());
    if (backupScopeMatches(projectId) && report.projectId === projectId) setReferenceReport(report);
  }
  useEffect(() => { void recheck(job.id); }, [job.id, job.revision]);
  async function save(projectId: string, backupName: string) {
    await run(projectId, async () => {
      const state = useStudio.getState();
      assertBackupScope(projectId);
      if (!state.persistenceHydrated || state.hydrationStatus !== "ready") throw Error("Wait for the workspace to finish restoring before saving a backup.");
      if (state.persistenceError || state.bomPersistenceError || state.inventoryPersistenceError)
        throw Error("Resolve the workspace's save errors before creating a backup, so no working data is omitted.");
      // I-10: every referenced original is checked first, so all the missing ones are named at once and nothing is captured half-way.
      const report = await checkReferencedFiles(state.job, referencePorts());
      if (report.missing.length) throw Error(missingFilesSentence(report));
      const plans = createBrowserPlanStore(), photos = createBrowserPhotoStore();
      const value = await captureProjectBackup(state.job, backupName, {
        records: readBackupRecords, plan: (projectId, revision) => plans.get(projectId, revision), photo: (projectId, id, expected) => photos.get(projectId, id, expected),
        currentJob: () => useStudio.getState().job,
      });
      assertBackupScope(projectId);
      await storeProjectBackupForProject(projectId, value); assertBackupScope(projectId);
      await refresh(projectId); assertBackupScope(projectId); setArchived(false); setFilter("");
      setMessage(`“${value.name}” saved and verified on this device. Download a copy to keep it outside this app.`);
    });
  }
  async function importFile(projectId: string, file: File) {
    await run(projectId, async () => {
      assertBackupScope(projectId);
      if (file.size > MAX_BACKUP_BYTES) throw Error("Backup exceeds the 200 MB package limit.");
      let value: ProjectBackup;
      try { value = await parseProjectBackup(await file.text()); }
      catch (failure) { throw Error(backupImportProblem(failure)); }
      assertBackupScope(projectId);
      setPreview({ projectId, value, imported: true, label: value.name });
    });
  }
  // Effects run after a render. Keep old state invisible in the one render during a
  // project switch as well as after the project-specific refresh completes.
  const projectItems = items.filter(item => item.jobId === job.id);
  const visible = projectItems.filter(i => i.archived === archived && i.name.toLowerCase().includes(filter.toLowerCase()));
  const scopedPreview = preview?.projectId === job.id ? preview : null;
  const scopedRenaming = renaming?.jobId === job.id ? renaming : null;
  const backupName = activeProject.current === job.id ? name : `${job.name} — ${new Date().toLocaleDateString()}`;
  return <WorkspaceDialog title={`Project backups · ${job.name}`} onClose={() => { if (!flight.current) onClose(); }}>
    <div className="project-backups" aria-busy={busy}>
      <p>Keep a named copy of this project’s committed work and its original files. Backups stay on this device; download a package for storage elsewhere or a later handoff.</p>
      <div className="backup-storage-status" data-testid="backup-storage-quota">
        <p className="backup-storage-meter" role="status">
          {storageInfo.assessment.measurable && storageInfo.usage !== null && storageInfo.quota !== null
            ? `Device storage: ${size(storageInfo.usage)} used of ${size(storageInfo.quota)} (${Math.round(storageInfo.assessment.ratio * 100)}%) · Quick settings cache: ${size(storageInfo.lsBytes)}`
            : `Quick settings cache: ${size(storageInfo.lsBytes)} (browser storage quota estimate unavailable)`}
        </p>
        {storageInfo.assessment.measurable && storageInfo.assessment.promptArchive && (
          <p className="backup-notice" role="alert">
            Device storage is over 80% full ({Math.round(storageInfo.assessment.ratio * 100)}%). Download a backup package and archive or remove unused projects to free space.
          </p>
        )}
      </div>
      <ReferencedFiles job={job} report={referenceReport} onCheck={() => void recheck(job.id)} />
      <div className="backup-save-row">
        <label>Backup name<input maxLength={120} value={backupName} onChange={e => setName(e.target.value)} /></label>
        <button className="pill" disabled={busy || !ready || !backupName.trim()} onClick={() => void save(job.id, backupName)}><Save size={16} /> Save project backup</button>
        <button className="pill" disabled={busy} onClick={() => input.current?.click()}><Upload size={16} /> Import backup</button>
        <input ref={input} hidden aria-label="Import project backup file" type="file" accept=".json" onChange={e => {
          const file = e.target.files?.[0]; e.target.value = ""; if (file) void importFile(job.id, file);
        }} />
      </div>
      <details className="backup-scope"><summary>What this package includes</summary>
        <p>Current job, document workspaces, calibration, measurements, annotations and evidence; saved design, sheet layout, quantities, recipes, reviews, materials, reference rates and recorded model views; every referenced original plan and photo. Missing or corrupt originals or recorded views block the backup.</p>
        <p>Not included:</p><ul>{BACKUP_EXCLUSIONS.map(item => <li key={item}>{item}</li>)}</ul>
        <p>New v4 packages also include saved source sheet names, order and archive state, supplier price books and their priced worksheet, recorded model views, 3D issue records with comment threads, Present Mode saved scenes, and 2D/3D approval tags. Existing v2 and v3 packages can still be reviewed and restored; older v1 packages can be inspected and imported but not restored.</p>
        <p>Import adds a verified package to this library. Review a v2 snapshot before restoring it; restoration preserves a recovery copy and reloads the workspace. Stored backups are not cloud sync or a staff delivery receipt.</p>
      </details>
      {busy && <p role="status">Checking files and saving data…</p>}
      {message && <p className="backup-notice" role="status">{safeErrorText(message, "")}</p>}
      {error && <p className="backup-notice" role="alert">{safeErrorText(error, "")}</p>}
      {scopedPreview && <section className="backup-preview" aria-label="Backup contents review">
        <h3>{scopedPreview.imported ? "Review imported backup" : "Verified backup contents"}</h3>
        <b>{scopedPreview.label}</b>
        <p>{scopedPreview.value.job.name} · revision {scopedPreview.value.job.revision} · {new Date(scopedPreview.value.createdAt).toLocaleString()}</p>
        <p>{backupContents(scopedPreview.value).plans} original plans · {backupContents(scopedPreview.value).photos} original photos · hashes verified</p>
        <ul><li>Job, document workspaces, measurements and evidence</li>{backupContents(scopedPreview.value).records.map(key => <li key={key}>{labels[key as keyof BackupRecords] ?? key}</li>)}</ul>
        <p>The open workspace remains unchanged.</p>
        <BackupRestoreReview key={scopedPreview.value.createdAt + scopedPreview.value.job.id} backup={scopedPreview.value} />
        <div className="backup-actions">
          <button className="pill" disabled={busy} onClick={() => setPreview(null)}>{scopedPreview.imported ? "Cancel import" : "Close contents"}</button>
          {scopedPreview.imported && <button className="pill" disabled={busy} onClick={() => void run(job.id, async () => {
            assertBackupScope(job.id); await storeProjectBackup(scopedPreview.value); assertBackupScope(job.id); await refresh(job.id); assertBackupScope(job.id); setPreview(null); setArchived(false); setFilter("");
            setMessage("Verified package added to the library. The open workspace was not changed.");
          })}>Add to backup library</button>}
        </div>
      </section>}
      {scopedRenaming && <form className="backup-rename" onSubmit={e => { e.preventDefault(); void run(job.id, async () => {
        assertBackupScope(job.id); await updateProjectBackupSummaryForProject(job.id, scopedRenaming, { name: newName }); assertBackupScope(job.id); setRenaming(null); await refresh(job.id); assertBackupScope(job.id); setMessage("Backup label updated. The original snapshot is unchanged.");
      }); }}>
        <label>New backup label<input value={newName} maxLength={120} onChange={e => setNewName(e.target.value)} autoFocus /></label>
        <button className="pill" disabled={busy || !newName.trim()} type="submit">Save label</button>
        <button className="pill" disabled={busy} type="button" onClick={() => setRenaming(null)}>Cancel rename</button>
      </form>}
      <div className="backup-toolbar">
        <label>Search this project’s backups<input type="search" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Backup name" /></label>
        <div className="backup-actions">
          <button className="pill" aria-pressed={!archived} onClick={() => setArchived(false)}>Active ({projectItems.filter(i => !i.archived).length})</button>
          <button className="pill" aria-pressed={archived} onClick={() => setArchived(true)}>Archived ({projectItems.filter(i => i.archived).length})</button>
          <button className="pill" disabled={busy} onClick={() => void run(job.id, async () => { await refresh(job.id); })}>Refresh library</button>
        </div>
      </div>
      <div className="backup-list">
        {!visible.length && ready && <p>{filter ? "No backups match this search." : archived ? "No archived backups. Archive a saved copy to store it away without deleting it." : "No active backups yet. Save the current project or import a package."}</p>}
        {visible.map(item => <article className="backup-item" key={item.id}>
          <div><h3>{item.name}</h3><p>{item.jobName} · revision {item.jobRevision} · {size(item.sizeBytes)}</p>
            <p>{item.plans} plans · {item.photos} photos · saved {new Date(item.storedAt).toLocaleString()}</p></div>
          <div className="backup-actions">
            <button className="pill" disabled={busy} onClick={() => void run(job.id, async () => {
              const { value } = await projectBackupAccessForProject(job.id).inspect(item.id); assertBackupScope(job.id); setPreview({ projectId: job.id, value, imported: false, label: item.name });
            })}>Inspect</button>
            <button className="pill" disabled={busy} onClick={() => void run(job.id, async () => {
              const { serialized } = await projectBackupAccessForProject(job.id).download(item.id); assertBackupScope(job.id); downloadBackup(serialized, item.name);
              setMessage("Package verified; download requested. Keep the file with your project records.");
            })}><Download size={15} /> Download</button>
            <button className="pill" disabled={busy} onClick={() => { setRenaming(item); setNewName(item.name); }}>Rename</button>
            <button className="pill" disabled={busy} onClick={() => void run(job.id, async () => {
              assertBackupScope(job.id); await updateProjectBackupSummaryForProject(job.id, item, { archived: !item.archived }); assertBackupScope(job.id); await refresh(job.id); assertBackupScope(job.id);
              setMessage(item.archived ? "Backup returned to the active library." : "Backup archived. Its data is retained in Archived.");
            })}>{item.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}{item.archived ? "Unarchive" : "Archive"}</button>
          </div>
        </article>)}
      </div>
    </div>
  </WorkspaceDialog>;
}
