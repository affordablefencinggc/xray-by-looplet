import { useEffect, useRef, useState } from 'react';
import { getAssistantFile, listAssistantFiles, type AssistantFile } from './attachmentFiles';
import { useStudio } from '../store';
import './assistantFiles.css';

export type AssistantFileOperation = { projectId: string; generation: number };
export type AssistantFileOperationScope = {
  sync(projectId: string): void;
  cancel(): void;
  capture(): AssistantFileOperation;
  isCurrent(operation: AssistantFileOperation): boolean;
};

/**
 * Browser downloads are a disclosure boundary. A project switch invalidates
 * every pending read, including an A → B → A handoff that returns to the same
 * project ID before an old IndexedDB request settles.
 */
export function createAssistantFileOperationScope(projectId: string, readCurrentProjectId?: () => string): AssistantFileOperationScope {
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
 * Resolves an original attachment only while the project that requested it is
 * still current. This deliberately guards the URL and anchor side effects,
 * rather than relying on a later React state update to hide an old result.
 */
export async function downloadAssistantFileInScope(
  scope: AssistantFileOperationScope,
  file: Pick<AssistantFile, 'id' | 'name' | 'projectId'>,
  readFile: (projectId: string, fileId: string) => Promise<{ blob: Blob }>,
  createObjectUrl: (blob: Blob) => string,
  clickDownload: (url: string, filename: string) => void,
  revokeObjectUrl: (url: string) => void,
  reportError: (error: unknown) => void,
): Promise<boolean> {
  const operation = scope.capture();
  if (file.projectId !== operation.projectId) return false;
  try {
    const { blob } = await readFile(operation.projectId, file.id);
    if (!scope.isCurrent(operation)) return false;
    const url = createObjectUrl(blob);
    if (!scope.isCurrent(operation)) { revokeObjectUrl(url); return false; }
    clickDownload(url, file.name);
    setTimeout(() => revokeObjectUrl(url), 1000);
    return true;
  } catch (error) {
    if (scope.isCurrent(operation)) reportError(error);
    return false;
  }
}

export function AssistantFiles({ projectId, refresh, onAttach, disabled }: { projectId: string; refresh: number; onAttach: (file: AssistantFile) => void; disabled: boolean }) {
  const [files, setFiles] = useState<AssistantFile[]>([]);
  const [error, setError] = useState<{ projectId: string; message: string } | null>(null);
  const scopeRef = useRef<AssistantFileOperationScope | null>(null);
  const scope = scopeRef.current ?? (scopeRef.current = createAssistantFileOperationScope(projectId, () => useStudio.getState().job.id));
  scope.sync(projectId);
  const visibleFiles = files.filter(file => file.projectId === projectId);
  const visibleError = error?.projectId === projectId ? error.message : '';
  useEffect(() => () => { scope.cancel(); }, [scope]);
  useEffect(() => {
    let active = true;
    const operation = scope.capture();
    setFiles([]); setError(null);
    void listAssistantFiles(operation.projectId).then(value => {
      if (active && scope.isCurrent(operation)) setFiles(value.filter(file => file.projectId === operation.projectId));
    }, e => {
      if (active && scope.isCurrent(operation)) setError({ projectId: operation.projectId, message: String(e) });
    });
    return () => { active = false; };
  }, [projectId, refresh, scope]);
  if (!visibleFiles.length && !visibleError) return null;
  return <details className="assistant-files"><summary>Project files · {visibleFiles.length}</summary>
    {visibleError && <p role="alert">{visibleError}</p>}
    <div className="assistant-files-list">{visibleFiles.map(file => <div key={file.id}>
      <span title={file.name}>{file.name}<small>{(file.size / 1024 / 1024).toFixed(1)} MB · original saved</small></span>
      <button type="button" disabled={disabled} onClick={() => {
        const operation = scope.capture();
        if (file.projectId === operation.projectId && scope.isCurrent(operation)) onAttach(file);
      }} aria-label={`Attach ${file.name}`}>Attach</button>
      <button type="button" aria-label={`Download original ${file.name}`} onClick={() => {
        void downloadAssistantFileInScope(scope, file, getAssistantFile, URL.createObjectURL, (url, filename) => {
          const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
        }, URL.revokeObjectURL, e => setError({ projectId: file.projectId, message: String(e) }));
      }}>↓</button>
    </div>)}</div>
  </details>;
}
