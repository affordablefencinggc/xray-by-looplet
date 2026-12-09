export const BATCH_QUEUE_STORAGE_KEY = "xray.batch-queue.v1";

export type BatchJobStatus = "queued" | "running" | "paused" | "completed" | "failed" | "cancelled";

export interface BatchJobRecord {
  readonly id: string;
  readonly label: string;
  readonly kind: "benchmark" | "clash-check" | "export-verify";
  readonly status: BatchJobStatus;
  readonly attempts: number;
  readonly diagnosis: string;
  readonly updatedAt: string;
}

export interface BatchQueueState {
  readonly version: 1;
  readonly paused: boolean;
  readonly jobs: readonly BatchJobRecord[];
}

export function createEmptyBatchQueue(): BatchQueueState {
  return { version: 1, paused: false, jobs: [] };
}

export function enqueueBatchJob(
  state: BatchQueueState,
  input: { id: string; label: string; kind: BatchJobRecord["kind"] },
  nowIso = new Date().toISOString(),
): BatchQueueState {
  if (state.jobs.some((j) => j.id === input.id)) {
    throw new Error(`Batch job ${input.id} already exists.`);
  }
  const next: BatchJobRecord = {
    id: input.id,
    label: input.label.trim() || input.id,
    kind: input.kind,
    status: "queued",
    attempts: 0,
    diagnosis: "Queued and waiting to run.",
    updatedAt: nowIso,
  };
  return { ...state, jobs: [...state.jobs, next] };
}

export function pauseBatchQueue(state: BatchQueueState, nowIso = new Date().toISOString()): BatchQueueState {
  return {
    ...state,
    paused: true,
    jobs: state.jobs.map((j) =>
      j.status === "running"
        ? { ...j, status: "paused", diagnosis: "Paused by user; ready to resume.", updatedAt: nowIso }
        : j,
    ),
  };
}

export function resumeBatchQueue(state: BatchQueueState, nowIso = new Date().toISOString()): BatchQueueState {
  return {
    ...state,
    paused: false,
    jobs: state.jobs.map((j) =>
      j.status === "paused"
        ? { ...j, status: "queued", diagnosis: "Resumed and queued.", updatedAt: nowIso }
        : j,
    ),
  };
}

export function cancelBatchJob(state: BatchQueueState, jobId: string, nowIso = new Date().toISOString()): BatchQueueState {
  return {
    ...state,
    jobs: state.jobs.map((j) => {
      if (j.id !== jobId) return j;
      if (j.status === "completed") return j;
      return { ...j, status: "cancelled", diagnosis: "Cancelled by user; skipped during execution.", updatedAt: nowIso };
    }),
  };
}

export function runNextBatchJob(
  state: BatchQueueState,
  executor: (job: BatchJobRecord) => { ok: boolean; diagnosis: string },
  nowIso = new Date().toISOString(),
): BatchQueueState {
  if (state.paused) return state;
  const target = state.jobs.find((j) => j.status === "queued");
  if (!target) return state;
  let outcome: { ok: boolean; diagnosis: string };
  try {
    outcome = executor(target);
  } catch (err) {
    outcome = { ok: false, diagnosis: err instanceof Error ? err.message : String(err) };
  }
  return {
    ...state,
    jobs: state.jobs.map((j) =>
      j.id === target.id
        ? {
            ...j,
            status: outcome.ok ? "completed" : "failed",
            attempts: j.attempts + 1,
            diagnosis: outcome.diagnosis,
            updatedAt: nowIso,
          }
        : j,
    ),
  };
}

export function dedupeQueuedBatchJobs(state: BatchQueueState): BatchQueueState {
  const seenQueued = new Set<string>();
  const jobs: BatchJobRecord[] = [];
  for (const job of state.jobs) {
    if (job.status === "queued") {
      const key = `${job.kind}:${job.label.trim().toLowerCase()}`;
      if (seenQueued.has(key)) continue;
      seenQueued.add(key);
    }
    jobs.push(job);
  }
  return jobs.length === state.jobs.length ? state : { ...state, jobs };
}

export function loadBatchQueue(storage?: Pick<Storage, "getItem"> | null): BatchQueueState {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    const raw = store?.getItem(BATCH_QUEUE_STORAGE_KEY);
    if (!raw) return createEmptyBatchQueue();
    const parsed = JSON.parse(raw) as Partial<BatchQueueState>;
    if (parsed.version !== 1 || !Array.isArray(parsed.jobs)) return createEmptyBatchQueue();
    return dedupeQueuedBatchJobs({
      version: 1,
      paused: Boolean(parsed.paused),
      jobs: parsed.jobs,
    });
  } catch {
    return createEmptyBatchQueue();
  }
}

export function saveBatchQueue(state: BatchQueueState, storage?: Pick<Storage, "setItem"> | null): boolean {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    if (!store) return false;
    store.setItem(BATCH_QUEUE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
