import { useEffect, useState } from "react";
import { Camera, Download, FolderOpen, Trash2, X, ExternalLink } from "lucide-react";
import {
  deleteProjectSnapshot,
  listProjectSnapshots,
  renameProjectSnapshot,
  snapshotFileName,
  subscribeProjectSnapshots,
  type ProjectSnapshot,
} from "./snapshotStore.ts";

export function useProjectSnapshots(projectId: string) {
  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>([]);
  useEffect(() => {
    let live = true;
    const refresh = () => {
      void listProjectSnapshots(projectId).then((rows) => {
        if (live) setSnapshots(rows);
      });
    };
    refresh();
    const unsub = subscribeProjectSnapshots((changedId) => {
      if (changedId === projectId) refresh();
    });
    return () => {
      live = false;
      unsub();
    };
  }, [projectId]);
  return snapshots;
}

const SOURCE_LABELS: Record<ProjectSnapshot["source"], string> = {
  "2d-plan": "2D Plan",
  "3d-model": "3D Model",
  "bim-3d": "3D / BIM Viewer",
  drawing: "Drawing Sheet",
};

export function SnapshotsFolderDrawer({
  projectId,
  open,
  onClose,
}: {
  projectId: string;
  open: boolean;
  onClose: () => void;
}) {
  const snapshots = useProjectSnapshots(projectId);
  const [preview, setPreview] = useState<ProjectSnapshot | null>(null);

  if (!open) return null;

  function downloadOne(snap: ProjectSnapshot) {
    const a = document.createElement("a");
    a.href = snap.dataUrl;
    a.download = snapshotFileName(snap);
    a.click();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Project Snapshots folder"
      data-testid="snapshots-folder-dialog"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-line bg-paper text-ink shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-line bg-cream/60 px-4 py-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="size-5" />
            <div>
              <h2 className="text-base font-semibold">Project Snapshots Folder</h2>
              <p className="text-xs text-muted">
                {snapshots.length} saved snapshot{snapshots.length === 1 ? "" : "s"} for this project · stored locally on this device
              </p>
            </div>
          </div>
          <button
            type="button"
            className="pill inline-flex items-center gap-1"
            onClick={onClose}
            aria-label="Close Snapshots folder"
            data-testid="snapshots-folder-close"
          >
            <X className="size-4" /> Close
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {snapshots.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-cream/30 py-12 text-center text-xs text-muted">
              <Camera className="size-8 opacity-60" />
              <p className="text-sm font-medium text-ink">No snapshots saved in this folder yet</p>
              <p className="max-w-md">
                Click the <strong>Snap</strong> button on any 2D plan, 3D model, or BIM viewport to capture and save views here automatically.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="snapshots-folder-grid">
              {snapshots.map((snap) => (
                <article
                  key={snap.id}
                  className="flex flex-col overflow-hidden rounded-lg border border-line bg-card"
                  data-testid="snapshot-card"
                >
                  <button
                    type="button"
                    className="relative aspect-[16/10] w-full overflow-hidden border-b border-line bg-black/5 p-0"
                    onClick={() => setPreview(snap)}
                    title="Click to inspect full-size snapshot"
                  >
                    <img
                      src={snap.dataUrl}
                      alt={snap.title}
                      className="h-full w-full object-contain"
                    />
                  </button>
                  <div className="flex flex-1 flex-col gap-1.5 p-2.5 text-xs">
                    <input
                      type="text"
                      className="w-full rounded border border-line bg-paper px-2 py-1 text-xs font-semibold text-ink"
                      defaultValue={snap.title}
                      aria-label={`Snapshot title for ${snap.title}`}
                      onBlur={(e) => {
                        const next = e.currentTarget.value.trim();
                        if (next && next !== snap.title) {
                          void renameProjectSnapshot(projectId, snap.id, next);
                        }
                      }}
                    />
                    <div className="flex items-center justify-between text-xs text-muted">
                      <span>{SOURCE_LABELS[snap.source]}</span>
                      <span>{new Date(snap.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    <div className="mt-auto flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        className="pill inline-flex flex-1 items-center justify-center gap-1"
                        onClick={() => downloadOne(snap)}
                      >
                        <Download className="size-3.5" /> Save PNG
                      </button>
                      <button
                        type="button"
                        className="pill inline-flex items-center justify-center"
                        onClick={() => setPreview(snap)}
                        aria-label={`View ${snap.title} full size`}
                        title="Open full-size"
                      >
                        <ExternalLink className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        className="pill inline-flex items-center justify-center text-red-700"
                        onClick={() => void deleteProjectSnapshot(projectId, snap.id)}
                        aria-label={`Delete ${snap.title}`}
                        title="Delete snapshot"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {preview && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-6"
          onClick={(e) => {
            e.stopPropagation();
            setPreview(null);
          }}
        >
          <div className="relative max-h-[90vh] max-w-[92vw]" onClick={(e) => e.stopPropagation()}>
            <img
              src={preview.dataUrl}
              alt={preview.title}
              className="max-h-[82vh] max-w-full rounded-lg border border-white/20 bg-paper object-contain"
            />
            <div className="mt-2 flex items-center justify-between gap-3 text-xs text-white">
              <span>{preview.title}</span>
              <div className="flex gap-2">
                <button type="button" className="pill" onClick={() => downloadOne(preview)}>
                  <Download className="size-3.5" /> Download PNG
                </button>
                <button type="button" className="pill" onClick={() => setPreview(null)}>
                  Close preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
