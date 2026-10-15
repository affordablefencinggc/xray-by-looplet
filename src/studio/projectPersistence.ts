import { sheetScale } from "./scale";
import { useStudio, type StudioState } from "./store";

const DATABASE_NAME = "xray-studio-local-projects";
const DATABASE_VERSION = 1;
const STORE_NAME = "projects";
const ACTIVE_PROJECT_KEY = "active";

const persistedFields = [
  "pane", "sheet", "skin", "lifted", "chromeHidden", "showSrc", "showBld", "showRoof", "showMan",
  "pose", "cam", "height", "az", "el", "dist", "planName", "takeoff", "model", "sourceFile",
  "sourcePageCount", "viewMap", "engineNote", "scaleM", "scaleBySheet", "tool", "pending", "markups", "trades", "capsOpen",
  "rightCollapsed", "zoom2d", "pan2d", "snappingEnabled", "floors", "explodeFloors", "activeFloor",
  "showSurfaces", "selectedModelPart",
] as const satisfies readonly (keyof StudioState)[];

type PersistedField = (typeof persistedFields)[number];
type PersistedStudioState = Pick<StudioState, PersistedField>;
type StoredProject = { version: 1; savedAt: number; state: PersistedStudioState };

let startup: Promise<void> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let database: Promise<IDBDatabase> | null = null;

export function startStudioPersistence(): Promise<void> {
  startup ??= restoreAndSubscribe();
  return startup;
}

function restoreAndSubscribe(): Promise<void> {
  return (async () => {
    if (typeof window === "undefined" || !window.indexedDB) return;
    const db = await openDatabase();
    const saved = await readProject(db);
    if (saved?.version === 1 && saved.state && typeof saved.state === "object") {
      const sourceFile = saved.state.sourceFile instanceof Blob ? saved.state.sourceFile : null;
      // Projects saved before per-sheet scale carried one global scaleM; it was
      // set against the sheet that was open, so attribute it to that sheet only.
      const savedScaleBySheet =
        saved.state.scaleBySheet && typeof saved.state.scaleBySheet === "object"
          ? saved.state.scaleBySheet
          : typeof saved.state.scaleM === "number" && saved.state.scaleM !== 1
            ? { [saved.state.sheet ?? 0]: saved.state.scaleM }
            : {};
      useStudio.setState({
        ...saved.state,
        scaleBySheet: savedScaleBySheet,
        scaleM: sheetScale(savedScaleBySheet, saved.state.sheet ?? 0) ?? 1,
        sourceFile,
        sourcePreviewUrl: sourceFile ? URL.createObjectURL(sourceFile) : null,
        sourceBuilding: null,
      });
    }
    useStudio.subscribe(() => scheduleSave());
  })();
}

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("The local project store could not be opened."));
  });
  return database;
}

function readProject(db: IDBDatabase): Promise<StoredProject | null> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(ACTIVE_PROJECT_KEY);
    request.onsuccess = () => resolve((request.result as StoredProject | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error("The saved local project could not be read."));
  });
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void writeProject();
  }, 300);
}

async function writeProject() {
  try {
    const db = await openDatabase();
    const current = useStudio.getState();
    const state = {} as PersistedStudioState;
    for (const field of persistedFields) {
      (state as Record<PersistedField, unknown>)[field] = current[field];
    }
    const record: StoredProject = { version: 1, savedAt: Date.now(), state };
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(record, ACTIVE_PROJECT_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("The local project could not be saved."));
      transaction.onabort = () => reject(transaction.error ?? new Error("The local project save was interrupted."));
    });
  } catch {
    // The workspace remains usable if this browser blocks local persistence.
  }
}
