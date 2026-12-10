import { useEffect, useRef, useState, type ReactNode } from "react";
import { executeWorkspaceRestore, type RestoreOperation } from "./workspaceRestore";
import { browserRestorePorts, finishPendingRestore, readPendingRestore } from "./workspaceRestoreStorage";
import { readProjectBackup } from "./projectBackupStorage";
import { recoverStoredJournal } from "./persistence/recoveryJournal";
import { describeInterruptedSave, forgetInterruptedSave, readInterruptedSaveNote, rememberInterruptedSave, type InterruptedSaveNote } from "./persistence/interruptedSave";
import { InterruptedSaveNotice } from "./persistence/InterruptedSaveNotice";
import { ProjectNoteCard } from "./persistence/ProjectNoteCard";
import { PROJECT_NOTE_EVENT, noteFromEvent, type ProjectNoteContent } from "./persistence/projectNote";
import {
  browserLockBackend,
  browserLockBus,
  openWorkspaceLock,
  WorkspaceLockUnavailableError,
  type WorkspaceLockSession,
} from "./persistence/workspaceLock";
import { createWorkspaceSessionManager } from "./persistence/workspaceSessionManager";
import { useStudio } from "./store";
import { canMountStudio, WorkspaceRecoveryScreen } from "./workspaceRecoveryScreen";
import { setReadOnlyWindow } from "./persistence/readOnlyWindow";
import "./workspaceStartup.css";

const READONLY_EDIT_TEXT_RE =
  /^\+$|^(new|add|create|rename|delete|remove|clear|reset|save|edit|apply|import|upload|sync|issue|lock scale|unlock|set scale|open drawing|open plans|choose 3d|choose file|start new|duplicate|restore|take over|replace|merge|split|undo|redo|draw|wall|door|window|slab|roof|stair|column|beam|section|room tag|finish trace|record|confirm|accept|reject|generate|rotate left|rotate right|rotate source page|rotate page)\b|\b(add priced line|add line|add item|new project|rename this project|close project tab|delete|remove|import|upload|sync to|save project|open drawing|open plans|rotate left|rotate right|rotate source page|rotate page)\b/i;

const READONLY_ALLOW_NAV_RE =
  /^(drawings|takeoff|design|visualise|estimate|checks|measure|quantities|sketch|3d viewer|renders|costs|worksheets|solid|x-ray|wireframe|iso|plan|front|back|left|right|top|fit|zoom|orbit|fly|walk|close|back|forward|menu|help\?|settings|commands|mcp|show|hide|filter|all trades|export|download|report a problem|diagnostics|review|inspect)\b/i;

function shouldDisableInReadOnly(el: HTMLElement): boolean {
  if (el.closest(".workspace-readonly-banner")) return false;
  const tag = el.tagName;
  if (tag === "TEXTAREA") return true;
  if (tag === "INPUT") {
    const input = el as HTMLInputElement;
    if (input.type === "search") return false;
    // Allow view toggles (checkboxes inside viewbars/filters) only if clearly display-only
    if (input.type === "checkbox" || input.type === "radio") {
      const label = (input.getAttribute("aria-label") || input.closest("label")?.textContent || "").trim();
      return /\b(include|entourage|tax|gst|lock|edit|auto|write|save|sync|delete)\b/i.test(label);
    }
    return true;
  }
  if (tag === "BUTTON") {
    if (el.matches(".project-tab-add, .project-tab-close, .project-name, .source-ingest-action, .document-page-rotation-button")) return true;
    const role = el.getAttribute("role");
    if (role === "tab" || el.hasAttribute("aria-current")) return false;
    const label = (
      el.getAttribute("aria-label") ||
      el.getAttribute("title") ||
      el.textContent ||
      ""
    ).replace(/\s+/g, " ").trim();
    if (!label) return false;
    if (READONLY_ALLOW_NAV_RE.test(label) && !READONLY_EDIT_TEXT_RE.test(label)) return false;
    return READONLY_EDIT_TEXT_RE.test(label);
  }
  return false;
}

function applyReadOnlyControlLocks(container: HTMLElement) {
  const controls = container.querySelectorAll<HTMLElement>("button, input, textarea");
  for (const el of controls) {
    if (shouldDisableInReadOnly(el)) {
      if ("disabled" in el) {
        (el as HTMLButtonElement | HTMLInputElement | HTMLTextAreaElement).disabled = true;
      }
      el.setAttribute("aria-disabled", "true");
      el.setAttribute("data-readonly-disabled", "true");
      if (!el.getAttribute("title") || !el.getAttribute("title")!.includes("read-only")) {
        el.setAttribute("title", "Read-only view — click Switch editing here to make changes.");
      }
    }
  }
}

function ReadOnlyBodyGuard({ children }: { children: ReactNode }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = bodyRef.current;
    if (!node) return;
    applyReadOnlyControlLocks(node);
    const observer = new MutationObserver(() => applyReadOnlyControlLocks(node));
    observer.observe(node, { childList: true, subtree: true });
    const blockEditClick = (event: MouseEvent) => {
      const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>("button, input, textarea") : null;
      if (target && shouldDisableInReadOnly(target)) {
        applyReadOnlyControlLocks(node);
        event.preventDefault();
        event.stopPropagation();
      }
    };
    node.addEventListener("click", blockEditClick, true);
    return () => {
      observer.disconnect();
      node.removeEventListener("click", blockEditClick, true);
    };
  }, []);
  return <div ref={bodyRef} className="workspace-readonly-body">{children}</div>;
}

function download(serialized: string, name: string) {
  const url = URL.createObjectURL(new Blob([serialized], { type: "application/json" }));
  const link = document.createElement("a"); link.href = url; link.download = `${name}.xray-backup.json`;
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}

let releaseTimer: ReturnType<typeof setTimeout> | null = null;
let pagehideBound = false;

const pageSessions = createWorkspaceSessionManager((projectId) => openWorkspaceLock({
  projectId,
  backend: browserLockBackend(),
  bus: browserLockBus(),
}).catch((error: unknown) => {
  throw error;
}));

function bindPagehide() {
  if (pagehideBound || typeof window === "undefined") return;
  pagehideBound = true;
  window.addEventListener("pagehide", () => {
    void pageSessions.release();
  });
}

function acquirePageSession(projectId: string): Promise<WorkspaceLockSession> {
  bindPagehide();
  if (releaseTimer) {
    clearTimeout(releaseTimer);
    releaseTimer = null;
  }
  return pageSessions.acquire(projectId);
}

function schedulePageRelease() {
  if (releaseTimer) clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => {
    releaseTimer = null;
    void pageSessions.release();
  }, 0);
}

/** Nothing in Studio mounts before this tab holds the exclusive workspace lease. */
export function WorkspaceStartup({ children }: { children: ReactNode }) {
  const projectId = useStudio((state) => state.job.id);
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(true);
  const [operation, setOperation] = useState<RestoreOperation | null>(null), [error, setError] = useState("");
  const [exclusive, setExclusive] = useState(false), [readOnly, setReadOnly] = useState(false);
  const [quarantined, setQuarantined] = useState(false), [foreignHolderId, setForeignHolderId] = useState<string | null>(null);
  const [boundProjectId, setBoundProjectId] = useState<string | null>(null);
  const sessionRef = useRef<WorkspaceLockSession | null>(null);
  const takeoverBusy = useRef(false);
  const [interruptedNote, setInterruptedNote] = useState<InterruptedSaveNote | null>(null);
  const [projectNote, setProjectNote] = useState<ProjectNoteContent | null>(null);
  // The project dialog closes when a copy opens, so what the copy did and did not carry is shown here, over the page.
  useEffect(() => {
    const listen = (event: Event) => { const note = noteFromEvent(event); if (note) setProjectNote(note); };
    window.addEventListener(PROJECT_NOTE_EVENT, listen);
    return () => window.removeEventListener(PROJECT_NOTE_EVENT, listen);
  }, []);
  // A reload of the same tab keeps the note until it is dismissed; read after mount so server and client render the same first frame.
  useEffect(() => { try { setInterruptedNote(current => current ?? readInterruptedSaveNote(window.sessionStorage)); } catch { /* storage blocked: the note is only shown when it is first produced */ } }, []);

  useEffect(() => {
    let disposed = false;
    let unsubscribe = () => {};
    let entered = false;
    let paused = false;
    const storage = window.localStorage;
    setBusy(true);
    setError("");
    setReady(false);
    setExclusive(false);
    setReadOnly(false);
    setBoundProjectId(null);
    setForeignHolderId(null);

    async function enterExclusive(session: WorkspaceLockSession) {
      if (disposed || paused || entered || session.mode !== "exclusive" || session.projectId !== projectId) return;
      entered = true;
      const pending = await readPendingRestore();
      if (disposed || session.mode !== "exclusive") {
        entered = false;
        return;
      }
      if (pending) {
        setOperation(pending);
        setExclusive(true);
        setReadOnly(false);
        setReady(false);
        try {
          const result = await executeWorkspaceRestore(pending, browserRestorePorts());
          if (!disposed && session.mode === "exclusive") setOperation(result);
        } catch (failure) {
          if (!disposed) {
            setError(failure instanceof Error ? failure.message : "Restoration did not finish.");
            setOperation(await readPendingRestore());
          }
        }
        if (!disposed) setBusy(false);
        return;
      }
      setExclusive(true);
      setReadOnly(false);
      setReady(true);
      setBoundProjectId(projectId);
      setBusy(false);
    }

    async function start() {
      const recovery = recoverStoredJournal(storage);
      if (disposed) return;
      if (recovery.status === "rolled-back") {
        const note = describeInterruptedSave(recovery.interrupted, key => { try { return storage.getItem(key) !== null; } catch { return false; } });
        try { rememberInterruptedSave(window.sessionStorage, note); } catch { /* shown for this load only */ }
        setInterruptedNote(note);
      }
      if (recovery.status === "quarantined") {
        paused = true;
        setQuarantined(true);
        setError(recovery.reason);
        setReady(false);
      }
      let session: WorkspaceLockSession;
      try {
        session = await acquirePageSession(projectId);
      } catch (failure) {
        if (disposed) return;
        setExclusive(false);
        setError(failure instanceof WorkspaceLockUnavailableError || failure instanceof Error ? failure.message : String(failure));
        setBusy(false);
        return;
      }
      if (disposed) return;
      sessionRef.current = session;
      const apply = () => {
        if (disposed) return;
        setForeignHolderId(session.foreignHolderId);
        if (session.mode === "read-only") {
          entered = false;
          setReadOnlyWindow(true);
          setExclusive(false);
          setReadOnly(true);
          setReady(false);
          setBoundProjectId(projectId);
          if (!takeoverBusy.current) setBusy(false);
          return;
        }
        setReadOnlyWindow(false);
        setExclusive(true);
        setReadOnly(false);
        if (paused) {
          setBusy(false);
          return;
        }
        void enterExclusive(session).catch((failure: unknown) => {
          if (disposed) return;
          paused = true;
          setReady(false);
          setBoundProjectId(null);
          setError(failure instanceof Error ? failure.message : String(failure));
          setBusy(false);
        });
      };
      unsubscribe = session.subscribe(apply);
      apply();
    }

    void start().catch((failure) => {
      if (!disposed) {
        setExclusive(false);
        setError(failure instanceof Error ? failure.message : String(failure));
        setBusy(false);
      }
    });
    return () => {
      disposed = true;
      unsubscribe();
      sessionRef.current = null;
      schedulePageRelease();
    };
  }, [projectId]);

  async function finish() {
    if (!operation || !exclusive) return;
    setBusy(true); setError("");
    try { await finishPendingRestore(operation); location.reload(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false); }
  }

  async function takeOver() {
    const session = sessionRef.current;
    if (!session || quarantined || takeoverBusy.current) return;
    takeoverBusy.current = true;
    setBusy(true); setError("");
    try {
      const result = await session.requestTakeover();
      if (result === "still-held") {
        setError("The other window still has this project open. Editing stays locked.");
        setBusy(false);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      setBusy(false);
    } finally {
      takeoverBusy.current = false;
    }
  }

  const notice = (interruptedNote || projectNote) && <div className="page-notes">
    {interruptedNote && <InterruptedSaveNotice note={interruptedNote} onDismiss={() => { try { forgetInterruptedSave(window.sessionStorage); } catch { /* nothing stored */ } setInterruptedNote(null); }} />}
    {projectNote && <ProjectNoteCard note={projectNote} onDismiss={() => setProjectNote(null)} />}
  </div>;
  if (canMountStudio({ ready, readOnly, quarantined }) && boundProjectId === projectId) return <>{children}{notice}</>;
  // #184: Second window opens a real read-only view so users can browse drawings, sheets, and 3D freely without taking over.
  if (readOnly && !quarantined && !busy && !operation) {
    return (
      <div className="workspace-readonly-shell" data-workspace-access="read-only">
        <div className="workspace-readonly-banner" role="status" data-testid="readonly-workspace-banner">
          <span>
            <strong>Read-only view</strong> — this project is open for editing in another window. You can browse drawings, sheets, and 3D freely without taking over.
          </span>
          <div className="workspace-readonly-actions">
            {error && <span role="alert" className="workspace-readonly-error">{error}</span>}
            <button type="button" onClick={() => void takeOver()} disabled={busy}>
              Switch editing here
            </button>
          </div>
        </div>
        <ReadOnlyBodyGuard>{children}</ReadOnlyBodyGuard>
        {notice}
      </div>
    );
  }
  return <>{notice}<WorkspaceRecoveryScreen
    busy={busy}
    error={error}
    operation={operation}
    exclusive={exclusive}
    readOnly={readOnly}
    quarantined={quarantined}
    foreignHolderId={foreignHolderId}
    onRetry={() => location.reload()}
    onFinish={() => void finish()}
    onTakeOver={() => void takeOver()}
    onDownloadRequested={() => { if (operation) download(operation.backup, "Requested restore"); }}
    onDownloadRecovery={() => {
      if (!operation?.plan) return;
      void readProjectBackup(operation.plan.recoveryBackupId)
        .then((value) => download(value.serialized, "Before restore"))
        .catch((failure) => setError(String(failure)));
    }}
  /></>;
}
