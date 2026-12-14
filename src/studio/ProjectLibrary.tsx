import { useEffect, useState } from "react";
import { FolderOpen } from "lucide-react";
import { useStudio } from "./store";
import { saveFencingJob } from "./persistence";
import { createBrowserPlanStore } from "./documents";
import { createBrowserPhotoStore } from "./evidence";
import { defaultProjectText, switchProject } from "./assistant/projectSwitch";
import {
  shelfKey, PROJECT_REGISTRY_KEY, copyProjectDuplicateAssets, entriesNewestFirst, parseRegistry,
  planProjectDuplicate, readRegistryStrict, upsertEntry, type ProjectSummary,
} from "./projectRegistry";
import { PROJECT_LIBRARY_CHANGED, setProjectArchived, withProjectLifecycle } from "./projectArchive";
import { PROJECT_ACTIVITY_BUSY_MESSAGE, useProjectActivity } from "./projectActivity.ts";
import { assessStorageQuota } from "./persistence/storageQuotaManager";
import { deleteArchitectFromIdb, measureLocalStorageUsage } from "./architect/architectIdb";
import { deleteModuleRecordsFromIdb } from "./persistence/moduleIdbCache";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { ProjectPortableArchive } from "./persistence/ProjectPortableArchive";
import { MigrationAuditPanel } from "./persistence/MigrationAuditPanel";
import { copyPriceBooksToDuplicate, removeDuplicatedPriceBooks } from "./pricing/projectDuplicatePriceBooks";
import {
  PURGE_EXPIRED_CONFIRMATION, compressBinnedProject, binRetention, describeProjectDeletion, expiredBinEntries, libraryEntries, moveProjectToBin, permanentlyDeleteProject, purgeExpiredBin, restoreProjectFromBin, type LibraryView,
} from "./projectRecycleBin";
import { describeRetention } from "./persistence/retention";
import { browserMaterialsPort, browserProjectRecordStores } from "./projectDataBrowser";
import { MODULES_NOT_COPIED, copyModuleRecordsToDuplicate, describeDuplicate } from "./projectDuplicateModules";
import { projectFailureText } from "./projectFailureText";
import { announceProjectNote } from "./persistence/projectNote";
import { isCompressedShelf } from "./persistence/binCompression.ts";
import { projectPlaceOf } from "./projectData.ts";
import { isQuotaError } from "../lib/storageErrors.ts";
import "./projectLibrary.css";

function localUsage() {
  const byProject = new Map<string, number>(), compressed = new Set<string>();
  let total = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key === null) continue;
    const value = localStorage.getItem(key) ?? "";
    const size = key.length + value.length;
    total += size;
    const place = projectPlaceOf(key);
    const id = place && ("id" in place ? place.id : place.list[0]);
    if (typeof id !== "string") continue;
    byProject.set(id, (byProject.get(id) ?? 0) + size);
    if (key === shelfKey(id) && isCompressedShelf(value)) compressed.add(id);
  }
  return { total, byProject, compressed, cacheChars: localStorage.getItem("transient-render-cache")?.length ?? 0, ls: measureLocalStorageUsage(localStorage) };
}

function formatStorageMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(2);
}

function formatStorageKb(bytes: number): string {
  return (bytes / 1024).toFixed(1);
}

export function ProjectLibrary() {
  const [open, setOpen] = useState(false);
  return <><button className="pill project-library-trigger" onClick={() => setOpen(true)}><FolderOpen size={14} />Project library</button>
    {open && <WorkspaceDialog title="Project library" onClose={() => setOpen(false)}><LibraryContents /></WorkspaceDialog>}</>;
}

function LibraryContents() {
  const job = useStudio(s => s.job), ready = useStudio(s => s.hydrationStatus === "ready" && !s.persistenceRecoveryBlocked);
  const projectActivityBusy = useProjectActivity(state => state.activeActivities > 0 || state.switching);
  const [raw, setRaw] = useState<string | null>(null), [filter, setFilter] = useState("");
  const [view, setView] = useState<LibraryView>("active"), [busy, setBusy] = useState(false);
  const archived = view === "archived", inBin = view === "bin", setArchived = (value: boolean) => setView(value ? "archived" : "active");
  const [binReview, setBinReview] = useState<ProjectSummary | null>(null), [typedName, setTypedName] = useState("");
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [name, setName] = useState("");
  const [review, setReview] = useState<ProjectSummary | null>(null);
  const [reviewRaw, setReviewRaw] = useState<string | null>(null);
  const [usage, setUsage] = useState<ReturnType<typeof localUsage> | null>(null);
  const [storageEstimate, setStorageEstimate] = useState<{ usage?: number; quota?: number } | null>(null);
  const [quotaNotice, setQuotaNotice] = useState("");
  // Save As: the copy's name is asked for before it is made. Delete review: the exact counts are read before anything is removed.
  const [copyOpen, setCopyOpen] = useState(false), [copyName, setCopyName] = useState("");
  // The counts are kept with the project they were read for, so a slow count for one project can never show under another's review.
  const [deletePlan, setDeletePlan] = useState<(Awaited<ReturnType<typeof describeProjectDeletion>> & { projectId: string }) | null>(null), [purgeTyped, setPurgeTyped] = useState("");
  const refresh = () => { try { setRaw(localStorage.getItem(PROJECT_REGISTRY_KEY)); setUsage(localUsage()); } catch { setError("Project storage is unavailable."); } };
  useEffect(() => {
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener(PROJECT_LIBRARY_CHANGED, refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener(PROJECT_LIBRARY_CHANGED, refresh); };
  }, [job.id]);
  useEffect(() => {
    const estimate = navigator.storage?.estimate?.bind(navigator.storage);
    if (!estimate) return;
    let cancelled = false;
    void estimate().then((value) => {
      if (cancelled) return;
      setStorageEstimate(value);
      const assessment = assessStorageQuota(value);
      if (assessment.promptArchive) {
        setQuotaNotice(
          `Warning: Device storage is at ${(assessment.ratio * 100).toFixed(1)}% (above 80% of estimated quota). Clear transient render cache or archive/compress older projects.`,
        );
      } else if (assessment.measurable && assessment.ratio >= 0.7) {
        setQuotaNotice(
          `Notice: Device storage is at ${(assessment.ratio * 100).toFixed(1)}%, approaching the 80% quota threshold.`,
        );
      } else {
        setQuotaNotice("");
      }
    }).catch(() => { if (!cancelled) { setStorageEstimate(null); setQuotaNotice(""); } });
    return () => { cancelled = true; };
  }, [usage?.total]);
  const registry = upsertEntry(parseRegistry(raw), job);
  const rows = libraryEntries(registry, view).filter(e => `${e.name} ${e.id}`.toLowerCase().includes(filter.toLowerCase()));
  if (inBin && usage) rows.sort((a, b) => (usage.byProject.get(b.id) ?? 0) - (usage.byProject.get(a.id) ?? 0));
  const clearRenderCache = () => {
    try { localStorage.removeItem("transient-render-cache"); refresh(); setNotice("Temporary render cache cleared. Saved projects were kept."); }
    catch { setError("The temporary render cache could not be cleared."); }
  };
  async function openProject(id: string | null) {
    if (busy) return;
    if (projectActivityBusy) { setError(PROJECT_ACTIVITY_BUSY_MESSAGE); return; }
    setBusy(true); setError(""); setNotice(""); setReview(null);
    try {
      const result = await switchProject(id, {
        store: { getState: useStudio.getState, setState: patch => useStudio.setState(patch) },
        storage: localStorage, saveJob: (value, options) => saveFencingJob(value, undefined, options), busy: false,
        createJobText: () => { const value = JSON.parse(defaultProjectText()); value.name = name.trim() || "New project"; return JSON.stringify(value); },
      });
      if (!result.ok) throw Error(result.error);
      setNotice(`Opened ${result.target.name}.`); setName(""); setArchived(false); setFilter("");
      window.dispatchEvent(new Event(PROJECT_LIBRARY_CHANGED)); refresh();
    } catch (failure) { setError(projectFailureText(failure, "open", "Project could not be opened.")); }
    finally { setBusy(false); }
  }
  async function duplicateCurrentProject(chosenName: string) {
    if (busy) return;
    if (projectActivityBusy) { setError(PROJECT_ACTIVITY_BUSY_MESSAGE); return; }
    if (!ready) { setError("Wait for this project to finish loading before duplicating it."); return; }
    setBusy(true); setError(""); setNotice(""); setReview(null);
    let cleanup: (() => Promise<void>) | null = null;
    setCopyOpen(false);
    try {
      const source = structuredClone(useStudio.getState().job);
      const sourceText = JSON.stringify(source);
      const id = `job-${crypto.randomUUID()}`;
      const targetName = (chosenName.trim() || `${source.name} copy`).slice(0, 200);
      const duplicate = planProjectDuplicate(source, {
        id,
        name: targetName,
        createdAt: new Date().toISOString(),
        createPhotoId: () => `photo-${crypto.randomUUID()}`,
      }, readRegistryStrict(localStorage));
      cleanup = await copyProjectDuplicateAssets(source, duplicate, createBrowserPlanStore(), createBrowserPhotoStore());
      const assetCleanup = cleanup;
      const copiedPriceBooks = copyPriceBooksToDuplicate(localStorage, source.id, id).copied;
      if (copiedPriceBooks) cleanup = async () => { removeDuplicatedPriceBooks(localStorage, id); await assetCleanup(); };
      // B-03: the module workspaces (design, takeoff, recipes, drafts, settings, sheet organisation, materials...) travel too.
      // The module copy undoes itself on failure; a later failure also undoes it through the cleanup below.
      const modules = await copyModuleRecordsToDuplicate(localStorage, source, duplicate.job, browserMaterialsPort());
      const priceCleanup = cleanup;
      cleanup = async () => { await modules.undo(); await priceCleanup(); };
      const result = await switchProject(null, {
        store: { getState: useStudio.getState, setState: patch => useStudio.setState(patch) },
        storage: localStorage, saveJob: (value, options) => saveFencingJob(value, undefined, options), busy: false,
        createJobText: () => {
          if (JSON.stringify(useStudio.getState().job) !== sourceText)
            throw Error("The source project changed while its copy was being prepared. Nothing was opened; try again.");
          return JSON.stringify(duplicate.job);
        },
      });
      if (!result.ok) {
        if (result.stage === "reload") cleanup = null; // The main project write succeeded; keep its source assets and price books for recovery.
        throw Error(result.error);
      }
      cleanup = null;
      const copySummary = describeDuplicate(result.target.name, modules.outcomes, copiedPriceBooks);
      announceProjectNote({ title: "Copy created", body: copySummary });
      setNotice(copySummary);
      setArchived(false); setFilter("");
      window.dispatchEvent(new Event(PROJECT_LIBRARY_CHANGED)); refresh();
    } catch (failure) {
      if (cleanup) await cleanup().catch(() => undefined);
      setError(projectFailureText(failure, "duplicate", "The project could not be duplicated."));
    } finally { setBusy(false); }
  }
  async function compress(entry: ProjectSummary) {
    if (busy || projectActivityBusy || !ready) return;
    setBusy(true); setError(""); setNotice(""); setBinReview(null); setTypedName("");
    try {
      const freed = await withProjectLifecycle(async () => compressBinnedProject(localStorage, entry.id, raw));
      setNotice(freed > 0
        ? `${entry.name} stays in the bin. Compression freed ${freed.toLocaleString()} characters. Retry your last action.`
        : "No further space could be saved for this project. Try another project in the bin.");
    } catch {
      setError("Compression could not finish. The project was not deleted. Refresh the library and check the project before retrying.");
    } finally { refresh(); setBusy(false); }
  }
  async function changeBin(entry: ProjectSummary, action: "move" | "restore") {
    if (busy) return;
    if (projectActivityBusy) { setError(PROJECT_ACTIVITY_BUSY_MESSAGE); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await withProjectLifecycle(async () => action === "move" ? moveProjectToBin(localStorage, entry.id, raw, new Date().toISOString()) : restoreProjectFromBin(localStorage, entry.id, raw));
      setNotice(action === "move" ? `${entry.name} moved to the recycle bin. Its records and files are kept until you delete it permanently.` : `${entry.name} restored to ${entry.archived ? "Archived" : "Active"} projects.`);
      window.dispatchEvent(new Event(PROJECT_LIBRARY_CHANGED)); refresh();
    } catch (failure) { setError(isQuotaError(failure) ? "The browser has no space for this change. Compress a project in the recycle bin and retry." : projectFailureText(failure, "bin", "The recycle bin change failed.")); refresh(); }
    finally { setBusy(false); }
  }
  async function deleteForever(entry: ProjectSummary) {
    if (busy) return;
    if (projectActivityBusy) { setError(PROJECT_ACTIVITY_BUSY_MESSAGE); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await withProjectLifecycle(() => permanentlyDeleteProject(localStorage, entry.id, raw, typedName, { plans: createBrowserPlanStore(), photos: createBrowserPhotoStore(), records: browserProjectRecordStores() }));
      await Promise.allSettled([deleteArchitectFromIdb(entry.id), deleteModuleRecordsFromIdb(entry.id)]);
      setBinReview(null); setTypedName(""); setDeletePlan(null);
      setNotice(`${entry.name} was deleted permanently: ${result.removedKeys.length} saved records, ${result.removedPlans} source drawing${result.removedPlans === 1 ? "" : "s"} and ${result.removedPhotos} evidence photo${result.removedPhotos === 1 ? "" : "s"} removed${result.removedRecords.some(r => r.count) ? `, and held elsewhere: ${result.removedRecords.filter(r => r.count).map(r => `${r.label.toLowerCase()} (${r.count})`).join(", ")}` : ""}. Saved backups of the project were kept.`);
      window.dispatchEvent(new Event(PROJECT_LIBRARY_CHANGED)); refresh();
    } catch (failure) { setError(projectFailureText(failure, "delete", "The project could not be deleted.")); }
    finally { setBusy(false); }
  }
  async function purgeExpired() {
    if (busy) return;
    if (projectActivityBusy) { setError(PROJECT_ACTIVITY_BUSY_MESSAGE); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await withProjectLifecycle(() => purgeExpiredBin(localStorage, purgeTyped, new Date(), { plans: createBrowserPlanStore(), photos: createBrowserPhotoStore(), records: browserProjectRecordStores() }));
      await Promise.allSettled(result.deleted.flatMap(id => [deleteArchitectFromIdb(id), deleteModuleRecordsFromIdb(id)]));
      setPurgeTyped("");
      if (result.failed.length) setError(`${result.failed.map(f => `${f.name} could not be deleted and stays in the bin: ${f.error}`).join(" ")}`);
      setNotice(`${result.deleted.length} expired project${result.deleted.length === 1 ? " was" : "s were"} deleted permanently. Projects that were not past their retention period were kept.`);
      window.dispatchEvent(new Event(PROJECT_LIBRARY_CHANGED)); refresh();
    } catch (failure) { setError(projectFailureText(failure, "purge", "The expired projects could not be deleted.")); }
    finally { setBusy(false); }
  }
  async function changeArchive(entry: ProjectSummary, value: boolean) {
    if (busy) return;
    if (projectActivityBusy) { setError(PROJECT_ACTIVITY_BUSY_MESSAGE); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await withProjectLifecycle(async () => setProjectArchived(localStorage, entry.id, value, value ? reviewRaw : raw));
      setReview(null); setNotice(`${entry.name} ${value ? "archived. Its saved work is kept on this device." : "restored to Active projects."}`);
      window.dispatchEvent(new Event(PROJECT_LIBRARY_CHANGED)); refresh();
    } catch (failure) { setError(projectFailureText(failure, "archive", "Project archive change failed.")); }
    finally { setBusy(false); }
  }
  return <section className="project-library" aria-busy={busy || projectActivityBusy}>
    <p>Open saved projects or put finished work away. Archiving keeps drawings, design, rates and conversation history on this device.</p>
    {usage && (() => {
      const assessment = assessStorageQuota(storageEstimate);
      const totalUsedBytes = typeof storageEstimate?.usage === "number" && Number.isFinite(storageEstimate.usage)
        ? storageEstimate.usage
        : usage.ls.totalBytes;
      const quotaMb = typeof storageEstimate?.quota === "number" && Number.isFinite(storageEstimate.quota) && storageEstimate.quota > 0
        ? formatStorageMb(storageEstimate.quota)
        : null;
      return (
        <p className="project-storage" aria-label="Local storage use">
          <strong data-testid="project-library-storage-meter">
            Storage: {formatStorageMb(totalUsedBytes)} MB used{quotaMb ? ` of ${quotaMb} MB` : ""}{assessment.measurable ? ` (${(assessment.ratio * 100).toFixed(1)}%)` : ""}
          </strong>
          <span>
            localStorage: {formatStorageKb(usage.ls.totalBytes)} KB ({formatStorageMb(usage.ls.totalBytes)} MB) · {usage.total.toLocaleString()} characters in local storage across {usage.ls.keyCount} keys.
          </span>
          <span>Includes all projects, the bin and other data for this site. Archiving and moving to the bin keep the records.</span>
          <span>{inBin ? "Compress shrinks eligible saved records and keeps the project in the bin. Restore needs room to expand the records. Use this version of X-Ray to restore them." : "To free space without deleting a project, choose Recycle bin and compress a large project."}</span>
        </p>
      );
    })()}
    {quotaNotice && <p role="status">{quotaNotice}</p>}
    {Boolean(usage?.cacheChars) && <p>Temporary renders use {usage?.cacheChars.toLocaleString()} characters. Clearing them keeps your saved projects. <button className="pill" type="button" onClick={clearRenderCache}>Clear render cache</button></p>}
    <ProjectPortableArchive busy={busy || projectActivityBusy} ready={ready} onBusyChange={setBusy} />
    <MigrationAuditPanel projectId={job.id} busy={busy || projectActivityBusy} />
    <div className="project-library-new"><label>New project name<input aria-label="New project name" maxLength={120} value={name} onChange={e => setName(e.target.value)} disabled={busy || projectActivityBusy} placeholder="Project name" /></label>
      <button className="pill" disabled={busy || projectActivityBusy || !ready} onClick={() => void openProject(null)}>Create project</button></div>
    <div className="project-library-toolbar"><div role="group" aria-label="Project list"><button className="pill" aria-pressed={view === "active"} onClick={() => { setArchived(false); setReview(null); setBinReview(null); }}>Active</button><button className="pill" aria-pressed={archived} onClick={() => { setArchived(true); setReview(null); setBinReview(null); }}>Archived</button><button className="pill" aria-pressed={inBin} onClick={() => { setView("bin"); setReview(null); setBinReview(null); }}>Recycle bin</button></div>
      <label>Find a project<input aria-label="Find a project" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Name or project ID" /></label><button className="pill" disabled={busy} onClick={() => { refresh(); setReview(null); }}>Refresh</button></div>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {copyOpen && <section className="project-archive-review" aria-label="Save a copy"><h3>Save a copy of {job.name}</h3>
      <label>Name for the copy<input aria-label="Name for the copy" maxLength={200} value={copyName} onChange={e => setCopyName(e.target.value)} autoComplete="off" /></label>
      <p>The copy gets a new project identity and its own stored records, so editing one never changes the other. It carries the saved record, exact original drawings, evidence photos, supplier price books (without issued quotes), and the module workspaces: design, component inventory, recipes, source takeoff, connection review, reference rates, industry drafts, framing defaults, workspace settings, sheet organisation and project materials.</p>
      <p>Not carried over: {MODULES_NOT_COPIED.map(m => m.label).join("; ")}.</p>
      <div><button className="pill" disabled={busy || projectActivityBusy || !ready || !copyName.trim()} onClick={() => void duplicateCurrentProject(copyName)}>Create copy</button><button className="pill" disabled={busy} onClick={() => setCopyOpen(false)}>Cancel</button></div></section>}
    {review && <section className="project-archive-review" aria-label="Archive project review"><h3>Archive {review.name}?</h3><p>This removes it from Active projects and the assistant's project tabs. Its saved records and original files stay intact. Restore it from Archived whenever you need it.</p><p>Project ID: <code>{review.id}</code></p><div><button className="pill" disabled={busy || projectActivityBusy} onClick={() => void changeArchive(review, true)}>Confirm archive</button><button className="pill" disabled={busy} onClick={() => setReview(null)}>Cancel</button></div></section>}
    {binReview && <section className="project-archive-review" aria-label="Delete project permanently"><h3>Delete {binReview.name} permanently?</h3><p>This cannot be undone. It removes the project's saved record and the records X-Ray keeps for it on this device: price books, module workspaces, sheet organisation, recorded views and notes, original drawings, evidence photos, project materials, assistant conversations, notes and files, and saved site models. Saved backups of the project are kept. Export a portable archive first if you might need it.</p>{deletePlan && deletePlan.projectId === binReview.id ? <p data-delete-counts>This will remove {deletePlan.keys} saved records, {deletePlan.plans} source drawing{deletePlan.plans === 1 ? "" : "s"}, {deletePlan.photos} evidence photo{deletePlan.photos === 1 ? "" : "s"}{deletePlan.records.some(r => r.count) ? `, and held elsewhere: ${deletePlan.records.filter(r => r.count).map(r => `${r.label.toLowerCase()} (${r.count})`).join(", ")}` : ""}.</p> : <p>Counting what will be removed...</p>}<p>Project ID: <code>{binReview.id}</code></p>
      <label>Type the project name to confirm<input aria-label="Type the project name to confirm" value={typedName} onChange={e => setTypedName(e.target.value)} autoComplete="off" /></label>
      <div><button className="pill" disabled={busy || projectActivityBusy || typedName !== binReview.name} onClick={() => void deleteForever(binReview)}>Delete permanently</button><button className="pill" disabled={busy} onClick={() => { setBinReview(null); setTypedName(""); }}>Cancel</button></div></section>}
    {inBin && expiredBinEntries(registry, new Date()).length > 0 && <section className="project-archive-review" aria-label="Delete expired projects"><h3>{expiredBinEntries(registry, new Date()).length} project{expiredBinEntries(registry, new Date()).length === 1 ? " is" : "s are"} past the 30 day retention period</h3>
      <p>Nothing is deleted automatically. Type the phrase below to delete only these, permanently: {expiredBinEntries(registry, new Date()).map(e => e.name).join(", ")}. Saved backups are kept. Anything younger stays in the bin.</p>
      <label>Type {PURGE_EXPIRED_CONFIRMATION} to confirm<input aria-label="Delete expired confirmation" value={purgeTyped} onChange={e => setPurgeTyped(e.target.value)} autoComplete="off" /></label>
      <div><button className="pill" disabled={busy || projectActivityBusy || !ready || purgeTyped !== PURGE_EXPIRED_CONFIRMATION} onClick={() => void purgeExpired()}>Delete expired projects permanently</button></div></section>}
    <ul className="project-library-list" aria-label={inBin ? "Recycle bin" : archived ? "Archived projects" : "Active projects"}>{rows.map(entry => <li key={entry.id} data-project-id={entry.id}>
      <div><strong>{entry.name}</strong><small>{entry.id === job.id ? "Open now · " : ""}Revision {entry.revision} · {new Date(entry.updatedAt).toLocaleDateString()}{entry.deletedAt ? ` · In bin since ${new Date(entry.deletedAt).toLocaleDateString()}` : ""}</small>{entry.deletedAt && <small data-bin-retention={binRetention(entry, new Date()).expired ? "expired" : "kept"}>{describeRetention(binRetention(entry, new Date()))}</small>}{inBin && usage && <small>{(usage.byProject.get(entry.id) ?? 0).toLocaleString()} local characters{usage.compressed.has(entry.id) ? " · Compressed" : ""}</small>}<code>{entry.id}</code></div>
      <div className="project-library-actions">{inBin ? <><button className="pill" disabled={busy || projectActivityBusy || !ready} onClick={() => void compress(entry)}>Compress</button><button className="pill" disabled={busy || projectActivityBusy || !ready} onClick={() => void changeBin(entry, "restore")}>Restore</button><button className="pill" disabled={busy || projectActivityBusy || !ready} onClick={() => { setError(""); setTypedName(""); setDeletePlan(null); setBinReview(entry); void describeProjectDeletion(localStorage, entry.id, { photos: createBrowserPhotoStore() }, browserProjectRecordStores()).then(plan => setDeletePlan({ ...plan, projectId: entry.id })).catch(failure => setError(projectFailureText(failure, "delete", "The delete review could not count this project's records."))); }}>Delete permanently</button></> : archived ? <><button className="pill" disabled={busy || projectActivityBusy || !ready} onClick={() => void changeArchive(entry, false)}>Restore</button><button className="pill" disabled={busy || projectActivityBusy || !ready} onClick={() => void changeBin(entry, "move")}>Move to bin</button></> : <><button className="pill" disabled={busy || projectActivityBusy || !ready || entry.id === job.id} onClick={() => void openProject(entry.id)}>Open</button>{entry.id === job.id && <button className="pill" disabled={busy || projectActivityBusy || !ready} onClick={() => { setError(""); setNotice(""); setReview(null); setCopyName(`${job.name} copy`.slice(0, 200)); setCopyOpen(true); }}>Duplicate</button>}<button className="pill" disabled={busy || projectActivityBusy || !ready || entry.id === job.id} title={entry.id === job.id ? "Open another project before archiving this one" : "Archive project"} onClick={() => { setError(""); setReviewRaw(raw); setReview(entry); }}>Archive</button><button className="pill" disabled={busy || projectActivityBusy || !ready || entry.id === job.id} title={entry.id === job.id ? "Open another project before removing this one" : "Move project to the recycle bin"} onClick={() => void changeBin(entry, "move")}>Move to bin</button></>}</div>
    </li>)}</ul>
    {!rows.length && <p>{filter ? "No projects match your search." : inBin ? "The recycle bin is empty." : archived ? "No archived projects." : "No active projects."}</p>}
    {inBin && <p className="project-library-note">A project in the bin is hidden from Active and Archived and from the assistant, and is kept for 30 days. Nothing is deleted until you choose Delete permanently, and nothing is ever deleted automatically. Restore brings it back exactly as it was.</p>}
    {view === "active" && <p className="project-library-note">Duplicate asks for a name, then copies the open project's saved record, exact original drawings, evidence photos, supplier price books (without issued quotes) and module workspaces under a new identity. What it does not carry is listed in full before the copy is made. To archive the open project, first open or create another project. Active and Archived lists stay on this device; export a portable archive to keep a separate copy.</p>}
  </section>;
}
