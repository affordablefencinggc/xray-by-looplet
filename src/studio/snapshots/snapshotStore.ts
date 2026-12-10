/**
 * Project-scoped Snapshots folder stored in IndexedDB (`xray-snapshots-v1`) with an in-memory fallback.
 * Captures 2D plan views, 3D architectural views, and imported 3D/BIM views in one obvious folder per project.
 */

export interface ProjectSnapshot {
  id: string;
  projectId: string;
  title: string;
  source: "2d-plan" | "3d-model" | "bim-3d" | "drawing";
  createdAt: string;
  dataUrl: string;
  width?: number;
  height?: number;
}

const DB_NAME = "xray-snapshots-v1";
const STORE_NAME = "snapshots";
const MAX_SNAPSHOTS_PER_PROJECT = 80;

const memoryStore = new Map<string, ProjectSnapshot[]>();
const listeners = new Set<(projectId: string) => void>();

function notify(projectId: string) {
  for (const fn of listeners) fn(projectId);
}

export function subscribeProjectSnapshots(fn: (projectId: string) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function openSnapshotDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("byProject", "projectId", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listProjectSnapshots(projectId: string): Promise<ProjectSnapshot[]> {
  const db = await openSnapshotDb();
  if (!db) {
    return [...(memoryStore.get(projectId) ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const idx = tx.objectStore(STORE_NAME).index("byProject");
      const req = idx.getAll(projectId);
      req.onsuccess = () => {
        const rows = (Array.isArray(req.result) ? (req.result as ProjectSnapshot[]) : []).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        );
        memoryStore.set(projectId, rows);
        resolve(rows);
      };
      req.onerror = () => resolve([...(memoryStore.get(projectId) ?? [])]);
    } catch {
      resolve([...(memoryStore.get(projectId) ?? [])]);
    }
  });
}

export async function saveProjectSnapshot(input: {
  projectId: string;
  title: string;
  source: ProjectSnapshot["source"];
  dataUrl: string;
  width?: number;
  height?: number;
}): Promise<ProjectSnapshot> {
  const entry: ProjectSnapshot = {
    id:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `snap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    projectId: input.projectId,
    title: input.title.trim() || "Snapshot",
    source: input.source,
    createdAt: new Date().toISOString(),
    dataUrl: input.dataUrl,
    ...(input.width ? { width: input.width } : {}),
    ...(input.height ? { height: input.height } : {}),
  };

  const existing = [entry, ...(memoryStore.get(input.projectId) ?? [])].slice(0, MAX_SNAPSHOTS_PER_PROJECT);
  memoryStore.set(input.projectId, existing);

  const db = await openSnapshotDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  notify(input.projectId);
  return entry;
}

export async function renameProjectSnapshot(
  projectId: string,
  snapshotId: string,
  title: string,
): Promise<void> {
  const clean = title.trim();
  if (!clean) return;
  const current = await listProjectSnapshots(projectId);
  const target = current.find((s) => s.id === snapshotId);
  if (!target) return;
  const updated: ProjectSnapshot = { ...target, title: clean };
  memoryStore.set(
    projectId,
    current.map((s) => (s.id === snapshotId ? updated : s)),
  );
  const db = await openSnapshotDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(updated);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  notify(projectId);
}

export async function deleteProjectSnapshot(projectId: string, snapshotId: string): Promise<void> {
  const current = (memoryStore.get(projectId) ?? []).filter((s) => s.id !== snapshotId);
  memoryStore.set(projectId, current);
  const db = await openSnapshotDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(snapshotId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  notify(projectId);
}

/** Rasterizes an SVG element (e.g. the 2D Architectural Plan) into a crisp PNG data URL. */
export async function captureSvgElementToPng(
  svgEl: SVGSVGElement,
  background = "#fffefa",
): Promise<{ dataUrl: string; width: number; height: number }> {
  const rect = svgEl.getBoundingClientRect();
  const width = Math.max(640, Math.round((rect.width || 1200) * Math.min(window.devicePixelRatio || 1, 2)));
  const height = Math.max(420, Math.round((rect.height || 800) * Math.min(window.devicePixelRatio || 1, 2)));
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  const serialized = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not render 2D SVG snapshot."));
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Snapshot canvas context unavailable.");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return { dataUrl: canvas.toDataURL("image/png"), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function snapshotFileName(snap: ProjectSnapshot): string {
  const safe = snap.title.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "snapshot";
  const stamp = snap.createdAt.slice(0, 19).replace(/[:T]/g, "-");
  return `${safe}-${stamp}.png`;
}
