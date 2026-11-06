import { safeErrorText } from "../../lib/credentialShapes";
import { useEffect, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { useStudio } from "../store";
import { createBrowserPlanStore } from "../documents";
import { createBrowserPhotoStore } from "../evidence";
import { BACKUP_EXCLUSIONS, backupContents, captureProjectBackup, parseProjectBackup, type ProjectBackup } from "../projectBackup";
import { readBackupRecords } from "../projectBackupStorage";
import { BackupRestoreReview } from "../BackupRestoreReview";
import { withProjectActivity } from "../projectActivity.ts";
import { createProjectArchive, MAX_ARCHIVE_BYTES, parseProjectArchive } from "./projectArchive";

type Props = { busy: boolean; ready: boolean; onBusyChange(value: boolean): void };

export type PortableArchiveOperation = {
  projectId: string;
  generation: number;
};

export type PortableArchiveOperationScope = {
  sync(projectId: string): void;
  cancel(): void;
  capture(): PortableArchiveOperation;
  isCurrent(operation: PortableArchiveOperation): boolean;
};

type PortableArchiveProjectState = { job: { id: string } };

/** A portable archive operation belongs to the project open when it began. */
export function createPortableArchiveOperationScope(projectId: string): PortableArchiveOperationScope {
  let activeProjectId = projectId;
  let generation = 0;
  return {
    sync(nextProjectId) {
      if (activeProjectId === nextProjectId) return;
      activeProjectId = nextProjectId;
      generation += 1;
    },
    cancel() { generation += 1; },
    capture() { return { projectId: activeProjectId, generation }; },
    isCurrent(operation) {
      return operation.projectId === activeProjectId && operation.generation === generation;
    },
  };
}

export function portableArchiveOperationIsCurrent(
  scope: PortableArchiveOperationScope,
  operation: PortableArchiveOperation,
  state: PortableArchiveProjectState,
): boolean {
  return state.job.id === operation.projectId && scope.isCurrent(operation);
}

/** Do not let an outgoing archive request release a successor project's busy state. */
export function releasePortableArchiveBusyInScope(
  scope: PortableArchiveOperationScope,
  operation: PortableArchiveOperation,
  currentState: () => PortableArchiveProjectState,
  onBusyChange: (value: boolean) => void,
): boolean {
  if (!portableArchiveOperationIsCurrent(scope, operation, currentState())) return false;
  onBusyChange(false);
  return true;
}

type ArchiveBuild = { bytes: Uint8Array };

/**
 * Archive capture and ZIP creation both await storage and hashing work.  The
 * project identity is rechecked at every boundary before a browser object URL,
 * download click or confirmation can expose an outgoing project's contents.
 */
export async function exportPortableArchiveInScope(
  scope: PortableArchiveOperationScope,
  operation: PortableArchiveOperation,
  currentState: () => PortableArchiveProjectState,
  captureBackup: () => Promise<ProjectBackup>,
  buildArchive: (backup: ProjectBackup) => Promise<ArchiveBuild>,
  createObjectUrl: (blob: Blob) => string,
  clickDownload: (url: string, filename: string) => void,
  revokeObjectUrl: (url: string) => void,
  reportNotice: (message: string) => void,
  scheduleRevoke: (callback: () => void) => void = callback => { setTimeout(callback, 30000); },
  stopped: () => boolean = () => false,
  onStep: (step: "collecting" | "packing") => void = () => undefined,
): Promise<boolean> {
  // U-08: a stop asked for by the person counts like a project change at every boundary: nothing past it is delivered.
  const current = () => portableArchiveOperationIsCurrent(scope, operation, currentState()) && !stopped();
  if (!current()) return false;

  // Collecting and packing hold the page for a second or more with a large drawing. A click on Stop export made meanwhile
  // waits in the browser's queue; giving the queue one turn before each check lets that click count at this boundary.
  const queueTurn = () => new Promise<void>(resolve => { setTimeout(resolve, 0); });
  onStep("collecting");
  const backup = await captureBackup();
  await queueTurn();
  if (!current()) return false;

  onStep("packing");
  const archive = await buildArchive(backup);
  await queueTurn();
  if (!current()) return false;

  const url = createObjectUrl(new Blob([Uint8Array.from(archive.bytes).buffer], { type: "application/zip" }));
  if (!current()) {
    revokeObjectUrl(url);
    return false;
  }

  const filename = `${backup.job.name.replace(/[^a-zA-Z0-9 _-]/g, "_").slice(0, 100) || "Project"}.xray`;
  clickDownload(url, filename);
  scheduleRevoke(() => revokeObjectUrl(url));
  if (!current()) return false;

  reportNotice(`Archive prepared for ${backup.job.name}, revision ${backup.job.revision}. Download requested; retain the file outside this app.`);
  return true;
}

export function ProjectPortableArchive({ busy, ready, onBusyChange }: Props) {
  const projectId = useStudio(state => state.job.id);
  const [client, setClient] = useState("");
  const [notice, setNotice] = useState<{ projectId: string; message: string } | null>(null);
  const [error, setError] = useState<{ projectId: string; message: string } | null>(null);
  const [working, setWorking] = useState<PortableArchiveOperation | null>(null);
  // U-08: what the running export is doing, and whether the person asked it to stop. Import is not covered.
  const [exportStep, setExportStep] = useState<"collecting" | "packing" | "stopping" | null>(null);
  const stopRequested = useRef<PortableArchiveOperation | null>(null);
  const [preview, setPreview] = useState<{ projectId: string; backup: ProjectBackup; client: string | null } | null>(null);
  const input = useRef<HTMLInputElement>(null), flight = useRef(false);
  const scopeRef = useRef<PortableArchiveOperationScope | null>(null);
  const scope = scopeRef.current ?? (scopeRef.current = createPortableArchiveOperationScope(projectId));
  scope.sync(projectId);
  const visibleWorking = working?.projectId === projectId;
  const visibleNotice = notice?.projectId === projectId ? notice.message : "";
  const visibleError = error?.projectId === projectId ? error.message : "";
  const visiblePreview = preview?.projectId === projectId ? preview : null;

  // React also runs this cleanup when it hides the tree (and only the setup when it shows it again, with the state kept). The operation cancelled here finishes without lowering the busy flag it raised
  // (releasePortableArchiveBusyInScope refuses a cancelled operation), so lower it here, or the parent stays busy and Export and Import stay disabled for good.
  const busyChange = useRef(onBusyChange); busyChange.current = onBusyChange;
  useEffect(() => () => { scope.cancel(); if (flight.current) busyChange.current(false); }, [scope]);
  useEffect(() => {
    setWorking(value => value?.projectId === projectId ? value : null);
    setNotice(value => value?.projectId === projectId ? value : null);
    setError(value => value?.projectId === projectId ? value : null);
    setPreview(value => value?.projectId === projectId ? value : null);
  }, [projectId]);

  async function run(action: (operation: PortableArchiveOperation) => Promise<void>) {
    if (busy || flight.current) return;
    const operation = scope.capture();
    const current = () => portableArchiveOperationIsCurrent(scope, operation, useStudio.getState());
    if (!current()) return;
    flight.current = true; setWorking(operation); onBusyChange(true); setError(null); setNotice(null);
    try {
      await withProjectActivity(async () => {
        if (!current()) return;
        await action(operation);
      });
    }
    catch (failure) {
      if (current()) {
        setError({ projectId: operation.projectId, message: failure instanceof Error && failure.name !== "ZodError" ? failure.message : "Archive validation failed. No saved project was changed." });
      }
    }
    finally {
      flight.current = false;
      setWorking(value => value?.projectId === operation.projectId && value.generation === operation.generation ? null : value);
      releasePortableArchiveBusyInScope(scope, operation, useStudio.getState, onBusyChange);
    }
  }
  async function exportCurrent() {
    await run(async operation => {
      stopRequested.current = null;
      const state = useStudio.getState();
      if (!state.persistenceHydrated || state.hydrationStatus !== "ready" || state.persistenceRecoveryBlocked)
        throw Error("Wait for the workspace to finish opening before exporting.");
      if (state.persistenceError || state.bomPersistenceError || state.inventoryPersistenceError)
        throw Error("Resolve the workspace save errors before exporting its archive.");
      const plans = createBrowserPlanStore(), photos = createBrowserPhotoStore();
      const delivered = await exportPortableArchiveInScope(
        scope,
        operation,
        useStudio.getState,
        () => captureProjectBackup(state.job, state.job.name.slice(0, 120), {
          records: readBackupRecords, plan: (id, revision) => plans.get(id, revision), photo: (id, photoId, expected) => photos.get(id, photoId, expected),
          currentJob: () => useStudio.getState().job,
        }),
        backup => createProjectArchive(backup, client.trim() || null),
        URL.createObjectURL,
        (url, filename) => {
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = filename;
          document.body.append(anchor);
          try { anchor.click(); } finally { anchor.remove(); }
        },
        URL.revokeObjectURL,
        message => setNotice({ projectId: operation.projectId, message }),
        undefined,
        () => stopRequested.current === operation,
        step => setExportStep(step),
      );
      if (!delivered && stopAsked(operation) && portableArchiveOperationIsCurrent(scope, operation, useStudio.getState()))
        setNotice({ projectId: operation.projectId, message: "Archive export stopped. No file was downloaded." });
    }).finally(() => { setExportStep(null); stopRequested.current = null; });
  }
  function stopAsked(operation: PortableArchiveOperation) { return stopRequested.current === operation; }
  function stopExport() {
    if (!working || exportStep === null) return;
    stopRequested.current = working;
    setExportStep("stopping");
  }
  async function importFile(file: File) {
    await run(async operation => {
      const current = () => portableArchiveOperationIsCurrent(scope, operation, useStudio.getState());
      if (!current()) return;
      setPreview(null);
      if (!file.size || file.size > MAX_ARCHIVE_BYTES) throw Error("Select a nonempty archive no larger than 200 MB.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!current()) return;
      let parsed: { backup: ProjectBackup; client: string | null };
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
        const value = await parseProjectArchive(bytes);
        if (!current()) return;
        parsed = { backup: value.backup, client: value.manifest.client ?? null };
      } else {
        const backup = await parseProjectBackup(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
        if (!current()) return;
        parsed = { backup, client: null };
      }
      if (!current()) return;
      setPreview({ projectId: operation.projectId, ...parsed });
      setNotice({ projectId: operation.projectId, message: "Archive verified. Review the restore impact before replacing saved work." });
    });
  }
  return <section className="project-archive-review" aria-label="Portable project archive" aria-busy={visibleWorking}>
    <h3>Portable project archive</h3>
    <p>Keep saved design, measurements, schedules and stored original drawings together in a .xray file.</p>
    <label>Client for archive (optional)<input value={client} maxLength={300} disabled={busy} onChange={e => setClient(e.target.value)} /></label>
    <div className="project-library-toolbar">
      <button className="pill" disabled={busy || !ready} onClick={() => void exportCurrent()}><Download size={15} />Export Portable Archive (.xray)</button>
      <button className="pill" disabled={busy || !ready} onClick={() => input.current?.click()}><Upload size={15} />Import Archive</button>
      <input ref={input} type="file" hidden aria-label="Import portable archive file" accept=".xray,.zip,.json" onChange={e => {
        const file = e.target.files?.[0]; e.target.value = ""; if (file) void importFile(file);
      }} />
    </div>
    <details><summary>Archive contents and limits</summary>
      <p>Includes saved project records and every referenced original PDF, DXF, SVG and photo held in this workspace. Every file is checked before restoration. Original DWG source bytes are not yet retained by this archive workflow.</p>
      <ul>{BACKUP_EXCLUSIONS.map(item => <li key={item}>{item}</li>)}</ul>
      <p>Legacy JSON backups remain readable. The current recovery reader has a 200 MB limit, including its encoded drawing data.</p>
    </details>
    {visibleWorking && (exportStep ? <p role="status" className="import-status">
      <span>{exportStep === "stopping" ? "Stopping the archive export: the step under way finishes, then nothing is downloaded."
        : exportStep === "collecting" ? "Exporting the archive: collecting saved records and original drawings. Nothing is downloaded until it is packed."
        : "Exporting the archive: packing and checking the files. Nothing is downloaded until it is packed."}</span>
      {exportStep !== "stopping" && <button type="button" className="pill" aria-label="Stop archive export" onClick={stopExport}>Stop export</button>}
    </p> : <p role="status">Preparing and verifying project files…</p>)}
    {visibleNotice && <p role="status">{safeErrorText(visibleNotice, "")}</p>}{visibleError && <p role="alert">{safeErrorText(visibleError, "")}</p>}
    {visiblePreview && <section aria-label="Portable archive contents">
      <h4>{visiblePreview.backup.job.name} · revision {visiblePreview.backup.job.revision}</h4>
      <p>{backupContents(visiblePreview.backup).plans} original drawings · {backupContents(visiblePreview.backup).photos} photos · file hashes verified</p>
      {visiblePreview.client && <p>Client: {visiblePreview.client}</p>}
      <BackupRestoreReview backup={visiblePreview.backup} />
      <button className="pill" disabled={busy} onClick={() => setPreview(null)}>Close archive review</button>
    </section>}
  </section>;
}
