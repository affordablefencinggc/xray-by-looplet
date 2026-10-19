import { create } from "zustand";
import { browserSingleton } from "./browserSingleton.ts";

export const PROJECT_LIFECYCLE_LOCK = "xray:project-lifecycle:v1";
export const PROJECT_ACTIVITY_BUSY_MESSAGE = "Wait for the current assistant or file activity to finish before changing projects.";
const PROJECT_ACTIVITY_OTHER_TAB_MESSAGE = "A project activity is running in another tab. Wait for it to finish, then try again.";

export class ProjectActivityBusyError extends Error {
  constructor(message = PROJECT_ACTIVITY_BUSY_MESSAGE) {
    super(message);
    this.name = "ProjectActivityBusyError";
  }
}

/** Small synchronous gate used before any async work can start. */
export function createProjectActivityGate() {
  const activities = new Set<symbol>();
  let switchReservation: symbol | null = null;
  return {
    beginActivity(): (() => void) | null {
      if (switchReservation) return null;
      const token = Symbol("project-activity");
      activities.add(token);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        activities.delete(token);
      };
    },
    beginSwitch(): (() => void) | null {
      if (switchReservation || activities.size > 0) return null;
      const token = Symbol("project-switch");
      switchReservation = token;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        if (switchReservation === token) switchReservation = null;
      };
    },
    activeCount: () => activities.size,
    switching: () => switchReservation !== null,
  };
}

type ProjectActivityGate = ReturnType<typeof createProjectActivityGate>;
type ProjectActivityStore = {
  activeActivities: number;
  switching: boolean;
};

const runtime = browserSingleton("xray.project-activity-runtime.v1", () => ({
  gate: createProjectActivityGate(),
  useStore: create<ProjectActivityStore>(() => ({ activeActivities: 0, switching: false })),
}));
const { gate, useStore } = runtime.value;
export const useProjectActivity = useStore;

function publishGateState() {
  useStore.setState({ activeActivities: gate.activeCount(), switching: gate.switching() });
}

/** Acquire a held same-origin Web Lock. Local SSR/tests use only the synchronous gate. */
function holdWebLock(mode: "shared" | "exclusive"): Promise<(() => void) | null> {
  if (typeof window === "undefined") return Promise.resolve(() => {});
  if (!navigator.locks) return Promise.reject(new Error("Project activity locking needs a browser with Web Locks support."));

  let releaseLock!: () => void;
  const held = new Promise<void>((resolve) => { releaseLock = resolve; });
  return new Promise((resolve, reject) => {
    void navigator.locks.request(PROJECT_LIFECYCLE_LOCK, { mode, ifAvailable: true }, async (lock) => {
      if (!lock) {
        resolve(null);
        return;
      }
      resolve(() => releaseLock());
      await held;
    }).catch(reject);
  });
}

/** Hold a shared same-origin lease through assistant work or file intake. */
export async function withProjectActivity<T>(action: () => Promise<T> | T): Promise<T> {
  const releaseLocal = gate.beginActivity();
  if (!releaseLocal) throw new ProjectActivityBusyError();
  publishGateState();
  let releaseWeb: (() => void) | null = null;
  try {
    releaseWeb = await holdWebLock("shared");
    if (!releaseWeb) throw new ProjectActivityBusyError(PROJECT_ACTIVITY_OTHER_TAB_MESSAGE);
    return await action();
  } finally {
    releaseWeb?.();
    releaseLocal();
    publishGateState();
  }
}

/** Reserve project lifecycle changes exclusively, including against work in another tab. */
export async function withProjectLifecycleLock<T>(action: () => Promise<T> | T): Promise<T> {
  const releaseLocal = gate.beginSwitch();
  if (!releaseLocal) throw new ProjectActivityBusyError();
  publishGateState();
  let releaseWeb: (() => void) | null = null;
  try {
    releaseWeb = await holdWebLock("exclusive");
    if (!releaseWeb) throw new ProjectActivityBusyError(PROJECT_ACTIVITY_OTHER_TAB_MESSAGE);
    return await action();
  } finally {
    releaseWeb?.();
    releaseLocal();
    publishGateState();
  }
}

export function isProjectActivityBusy(): boolean {
  return gate.activeCount() > 0 || gate.switching();
}
