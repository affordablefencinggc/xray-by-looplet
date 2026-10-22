import { useEffect, useId, useRef, useState } from 'react';
import { listWorkPackets, readWorkEvents } from './workPacketStore';
import { COST_RATE_EVENT, describeCost, operationCost, readCostRate } from './usageCost';
import type { WorkPacket } from './workPacket';
import { useStudio } from '../store';
import './workPacket.css';

export type WorkPacketOperation = { projectId: string; generation: number };
export type WorkPacketOperationScope = {
  sync(projectId: string): void;
  cancel(): void;
  capture(): WorkPacketOperation;
  isCurrent(operation: WorkPacketOperation): boolean;
};

/** Project-bound export operations cannot settle into a later project session. */
export function createWorkPacketOperationScope(projectId: string, readCurrentProjectId?: () => string): WorkPacketOperationScope {
  let activeProjectId = projectId;
  let generation = 0;
  const currentProjectId = readCurrentProjectId ?? (() => activeProjectId);
  const syncCurrentProject = () => {
    const nextProjectId = currentProjectId();
    if (activeProjectId === nextProjectId) return;
    activeProjectId = nextProjectId;
    generation++;
  };
  return {
    sync(nextProjectId) {
      if (activeProjectId === nextProjectId) return;
      activeProjectId = nextProjectId;
      generation++;
    },
    cancel() { generation++; },
    capture() {
      syncCurrentProject();
      return { projectId: activeProjectId, generation };
    },
    isCurrent(operation) {
      syncCurrentProject();
      return operation.projectId === activeProjectId && operation.generation === generation;
    },
  };
}

/**
 * Work-event records may be slow IndexedDB reads. Do not create a blob URL,
 * click a download anchor, or show an error when the request belongs to an
 * outgoing project.
 */
export async function exportWorkPacketInScope(
  scope: WorkPacketOperationScope,
  packet: WorkPacket,
  readEvents: (packetId: string) => Promise<unknown>,
  createObjectUrl: (blob: Blob) => string,
  clickDownload: (url: string, filename: string) => void,
  revokeObjectUrl: (url: string) => void,
  reportError: (error: unknown) => void,
): Promise<boolean> {
  const operation = scope.capture();
  if (packet.projectId !== operation.projectId) return false;
  try {
    const events = await readEvents(packet.id);
    if (!scope.isCurrent(operation)) return false;
    const blob = new Blob([JSON.stringify({ packet, events, scope: 'Internal unreviewed task record. Local hash chain; no professional signature or issue authority.' }, null, 2)], { type: 'application/json' });
    const url = createObjectUrl(blob);
    if (!scope.isCurrent(operation)) { revokeObjectUrl(url); return false; }
    clickDownload(url, `work-packet-${packet.id}.json`);
    revokeObjectUrl(url);
    return true;
  } catch (error) {
    if (scope.isCurrent(operation)) reportError(error);
    return false;
  }
}

export function WorkPacketPanel({ projectId, current }: { projectId: string; current?: WorkPacket }) {
  const [saved, setSaved] = useState<WorkPacket[]>([]);
  const [error, setError] = useState<{ projectId: string; message: string } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyId = useId();
  const [rate, setRate] = useState(() => readCostRate(typeof localStorage === 'undefined' ? null : localStorage));
  useEffect(() => { const sync = () => setRate(readCostRate(localStorage)); window.addEventListener(COST_RATE_EVENT, sync); return () => window.removeEventListener(COST_RATE_EVENT, sync); }, []);
  const scopeRef = useRef<WorkPacketOperationScope | null>(null);
  const scope = scopeRef.current ?? (scopeRef.current = createWorkPacketOperationScope(projectId, () => useStudio.getState().job.id));
  scope.sync(projectId);
  const visibleError = error?.projectId === projectId ? error.message : '';
  useEffect(() => () => { scope.cancel(); }, [scope]);
  useEffect(() => {
    let live = true;
    const operation = scope.capture();
    void listWorkPackets(operation.projectId).then(rows => {
      if (live && scope.isCurrent(operation)) { setSaved(rows.filter(row => row.projectId === operation.projectId)); setError(null); }
    }, e => {
      if (live && scope.isCurrent(operation)) setError({ projectId: operation.projectId, message: e instanceof Error ? e.message : 'Work packets could not be read.' });
    });
    return () => { live = false; };
  }, [projectId, current?.sequence, current?.id, scope]);
  const packet = current?.projectId === projectId ? current : saved.find(p => p.projectId === projectId);
  const history = [ ...(current?.projectId === projectId ? [current] : []), ...saved.filter(p => p.projectId === projectId && p.id !== current?.id) ];
  const exportRecord = async () => {
    if (!packet) return;
    await exportWorkPacketInScope(scope, packet, readWorkEvents, URL.createObjectURL, (url, filename) => {
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
    }, URL.revokeObjectURL, e => setError({ projectId: packet.projectId, message: e instanceof Error ? e.message : 'Task export failed.' }));
  };
  return <section className="assistant-work-packet-shell" aria-label="Work packet" onKeyDown={e => { if (e.key === 'Escape' && historyOpen) { e.stopPropagation(); setHistoryOpen(false); e.currentTarget.querySelector<HTMLButtonElement>('.assistant-work-history-toggle')?.focus(); } }}>
    <button type="button" className="assistant-work-history-toggle" aria-label="Task history" title="Task history" aria-expanded={historyOpen} aria-controls={historyId} onClick={() => setHistoryOpen(v => !v)}>
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="2.5" y="2.5" width="15" height="15" rx="2"/><path d="M8 3v14M11 7h4M11 10h4M11 13h3"/></svg>
    </button>
    <details className="assistant-work-packet" data-packet-id={packet?.id} data-packet-state={packet?.state}>
    <summary>Work packet <span>{packet ? packet.state.replaceAll('-', ' ') : 'Ready for a task'}</span></summary>
    {visibleError && <p role="alert">{visibleError}</p>}
    {packet ? <div>
      <p><strong>{packet.snapshot.projectName}</strong> · Project revision {packet.snapshot.projectRevision}{packet.snapshot.designRevision ? ` · Design revision ${packet.snapshot.designRevision}` : ''}</p>
      <p>{packet.objective.slice(0, 350)}</p>
      <dl><dt>Governing revisions</dt><dd>Not established</dd><dt>Decision owner</dt><dd>{packet.decisionOwner || 'Unassigned'}</dd><dt>Authority</dt><dd>Internal draft only · professional authority unverified</dd></dl>
      {packet.snapshot.sources.length > 0 && <ul>{packet.snapshot.sources.slice(0, 6).map(s => <li key={s.id}>{s.name} · {s.revision || 'Revision unknown'} · {s.informationStatus}</li>)}</ul>}
      <p>{packet.nextAction}</p>
      {packet.provenance ? <p data-instructions-sha256={packet.provenance.manualSha256}>Instructions in force: operating manual {packet.provenance.manualSha256.slice(0, 12)} · {packet.provenance.policyVersion} · {packet.provenance.workflowVersion} · {packet.provenance.provider}</p> : <p>Instructions in force: not recorded for this older task.</p>}
      <p data-usage-cost={operationCost(packet.tokenUsage, rate).status}>{describeCost(operationCost(packet.tokenUsage, rate))}</p>
      <p>{packet.sequence} saved audit events · {saved.length} task records on this device</p>
      <button type="button" onClick={() => void exportRecord()}>Export task record</button>
    </div> : <p>Each assistant request creates a saved task record. Sources, revisions and unknowns stay separate from the conversation.</p>}
  </details>
  {historyOpen && <section id={historyId} className="assistant-work-history" aria-label="Task history">
    <header><strong>History</strong><span>{history.length} topics · this project</span></header>
    <p className="assistant-work-history-note">Saved on this device · reported tokens across recorded responses</p>
    {visibleError && <p role="alert">{visibleError}</p>}
    {history.length ? <ol>{history.map(item => <li key={item.id}>
      <details>
        <summary><strong>{item.objective.replace(/^#+\s*/, '').split('\n').find(line => line.trim()) || 'Untitled task'}</strong>
          <span className="assistant-work-history-meta"><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
          <span>{item.tokenUsage?.recordedResponses ? `${item.tokenUsage.total.toLocaleString()} tokens${item.tokenUsage.missingResponses ? ' · partial' : ''}` : 'Tokens · Not recorded'}</span></span>
        </summary>
        <div className="assistant-work-history-detail"><span>{item.state.replaceAll('-', ' ')}</span><p>{item.objective}</p><p>{item.nextAction}</p><p data-usage-cost={operationCost(item.tokenUsage, rate).status}>{describeCost(operationCost(item.tokenUsage, rate))}</p></div>
      </details>
    </li>)}</ol> : <p>No saved topics yet. Your first task will appear here.</p>}
  </section>}
  </section>;
}
