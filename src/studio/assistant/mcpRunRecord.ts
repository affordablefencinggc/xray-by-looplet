/**
 * X-Ray Durable Run Record (Looplet CRM Q7 Run Record Parity).
 *
 * Multi-step architectural & engineering workflows survive dropped connections, new chats,
 * or switching AI providers mid-project (e.g., starting a tower in ChatGPT and auditing it in Claude).
 * Stored deterministically per project with idempotency-key deduplication & one-sentence nextAction steering.
 */
import { z } from "zod";

export const RUN_RECORD_STORAGE_PREFIX = "xray:mcp-runs:v1:";

export type RunStepStatus = "pending" | "claimed" | "done" | "failed";
export type RunStatus = "open" | "done" | "cancelled";

export interface McpRunStep {
  key: string;
  title: string;
  status: RunStepStatus;
  claimedBy?: string | null;
  claimedAt?: string | null;
  writeKey?: string | null;
  resultRef?: string | null;
  note?: string | null;
  completedAt?: string | null;
}

export interface McpRunRecord {
  id: string;
  projectId: string;
  kind: string;
  title: string;
  status: RunStatus;
  createdAt: string;
  updatedAt: string;
  nextAction: string;
  steps: McpRunStep[];
  idempotencyKeys: string[];
}

const stepInputSchema = z.object({
  key: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9_.-]{0,59}$/),
  title: z.string().trim().min(1).max(160),
}).strict();

export const startRunSchema = z.object({
  expectedJobId: z.string().min(1).max(100),
  kind: z.string().trim().min(1).max(60),
  title: z.string().trim().min(1).max(200),
  steps: z.array(stepInputSchema).min(1).max(30),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
}).strict();

export const claimStepSchema = z.object({
  expectedJobId: z.string().min(1).max(100),
  runId: z.string().min(1).max(100),
  stepKey: z.string().trim().min(1).max(60),
  actor: z.string().trim().min(1).max(80).optional(),
  takeOver: z.boolean().optional(),
}).strict();

export const completeStepSchema = z.object({
  expectedJobId: z.string().min(1).max(100),
  runId: z.string().min(1).max(100),
  stepKey: z.string().trim().min(1).max(60),
  resultRef: z.string().trim().max(240).optional(),
  note: z.string().trim().max(400).optional(),
  failed: z.boolean().optional(),
  nextAction: z.string().trim().max(300).optional(),
}).strict();

export const closeRunSchema = z.object({
  expectedJobId: z.string().min(1).max(100),
  runId: z.string().min(1).max(100),
  outcome: z.enum(["done", "cancelled"]),
}).strict();

function storageKey(projectId: string): string {
  return `${RUN_RECORD_STORAGE_PREFIX}${encodeURIComponent(projectId)}`;
}

function defaultStorage(override?: Pick<Storage, "getItem" | "setItem">): Pick<Storage, "getItem" | "setItem"> | null {
  if (override) return override;
  return typeof localStorage !== "undefined" ? localStorage : null;
}

function isValidRunStep(value: unknown): value is McpRunStep {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.key === "string" &&
    s.key.length > 0 &&
    typeof s.title === "string" &&
    (s.status === "pending" || s.status === "claimed" || s.status === "done" || s.status === "failed")
  );
}

function isValidRunRecord(value: unknown, projectId: string): value is McpRunRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    r.id.length > 0 &&
    r.projectId === projectId &&
    typeof r.kind === "string" &&
    r.kind.length > 0 &&
    typeof r.title === "string" &&
    (r.status === "open" || r.status === "done" || r.status === "cancelled") &&
    typeof r.createdAt === "string" &&
    typeof r.updatedAt === "string" &&
    typeof r.nextAction === "string" &&
    Array.isArray(r.steps) &&
    r.steps.every(isValidRunStep) &&
    Array.isArray(r.idempotencyKeys) &&
    r.idempotencyKeys.every((k) => typeof k === "string")
  );
}

export function loadProjectRuns(projectId: string, storage?: Pick<Storage, "getItem" | "setItem">): McpRunRecord[] {
  const store = defaultStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(storageKey(projectId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is McpRunRecord => isValidRunRecord(item, projectId));
  } catch {
    return [];
  }
}

function saveProjectRuns(projectId: string, runs: McpRunRecord[], storage?: Pick<Storage, "getItem" | "setItem">): void {
  const store = defaultStorage(storage);
  if (!store) return;
  store.setItem(storageKey(projectId), JSON.stringify(runs.slice(0, 25)));
}

function computeNextAction(run: McpRunRecord): string {
  if (run.status !== "open") return `Run "${run.title}" is ${run.status}.`;
  const claimed = run.steps.find((s) => s.status === "claimed");
  if (claimed) return `Continue claimed step "${claimed.key}" (${claimed.title}) and call complete_step once verified.`;
  const pending = run.steps.find((s) => s.status === "pending");
  if (pending) return `Call claim_step for "${pending.key}" (${pending.title}).`;
  const failed = run.steps.find((s) => s.status === "failed");
  if (failed) return `Resolve failed step "${failed.key}" (${failed.note || failed.title}) or close_run.`;
  return `All ${run.steps.length} steps are done. Call close_run with outcome "done".`;
}

export function getRunState(
  projectId: string,
  runId?: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): { projectId: string; openRuns: McpRunRecord[]; activeRun: McpRunRecord | null; nextAction: string } {
  const runs = loadProjectRuns(projectId, storage);
  const openRuns = runs.filter((r) => r.status === "open");
  const activeRun = runId
    ? runs.find((r) => r.id === runId) ?? null
    : openRuns[0] ?? null;
  const nextAction = activeRun
    ? computeNextAction(activeRun)
    : "No open engineering run on this project. Call start_run before multi-step work so progress survives chat/provider switches.";
  return { projectId, openRuns, activeRun, nextAction };
}

export function startRun(
  input: z.input<typeof startRunSchema>,
  storage?: Pick<Storage, "getItem" | "setItem">,
): { replayed: boolean; run: McpRunRecord } {
  const args = startRunSchema.parse(input);
  const runs = loadProjectRuns(args.expectedJobId, storage);
  // Idempotency replay or existing open run of same kind
  if (args.idempotencyKey) {
    const existingByKey = runs.find((r) => r.idempotencyKeys.includes(args.idempotencyKey!));
    if (existingByKey) return { replayed: true, run: existingByKey };
  }
  const existingOpen = runs.find((r) => r.status === "open" && r.kind === args.kind);
  if (existingOpen) return { replayed: true, run: existingOpen };

  const now = new Date().toISOString();
  const seen = new Set<string>();
  const steps: McpRunStep[] = [];
  for (const s of args.steps) {
    if (seen.has(s.key)) throw Error(`Duplicate step key "${s.key}" in start_run.`);
    seen.add(s.key);
    steps.push({ key: s.key, title: s.title, status: "pending" });
  }
  const run: McpRunRecord = {
    id: `run-${crypto.randomUUID().slice(0, 12)}`,
    projectId: args.expectedJobId,
    kind: args.kind,
    title: args.title,
    status: "open",
    createdAt: now,
    updatedAt: now,
    nextAction: "",
    steps,
    idempotencyKeys: args.idempotencyKey ? [args.idempotencyKey] : [],
  };
  run.nextAction = computeNextAction(run);
  saveProjectRuns(args.expectedJobId, [run, ...runs], storage);
  return { replayed: false, run };
}

export function claimStep(
  input: z.input<typeof claimStepSchema>,
  storage?: Pick<Storage, "getItem" | "setItem">,
): { run: McpRunRecord; step: McpRunStep; writeKey: string } {
  const args = claimStepSchema.parse(input);
  const runs = loadProjectRuns(args.expectedJobId, storage);
  const idx = runs.findIndex((r) => r.id === args.runId);
  if (idx < 0) throw Error(`Run "${args.runId}" was not found in this project.`);
  const run = structuredClone(runs[idx]!);
  if (run.status !== "open") throw Error(`Run "${args.runId}" is already ${run.status}.`);
  const step = run.steps.find((s) => s.key === args.stepKey);
  if (!step) throw Error(`Step "${args.stepKey}" does not exist in run "${args.runId}".`);
  if (step.status === "done") throw Error(`Step "${args.stepKey}" is already done and cannot be re-run.`);
  if (step.status === "claimed" && !args.takeOver && step.claimedBy && args.actor && step.claimedBy !== args.actor) {
    throw Error(`Step "${args.stepKey}" is currently held by ${step.claimedBy}. Pass takeOver: true to resume it.`);
  }
  const writeKey = step.writeKey || `${run.id}:${step.key}`;
  step.status = "claimed";
  step.claimedBy = args.actor ?? "assistant";
  step.claimedAt = new Date().toISOString();
  step.writeKey = writeKey;
  run.updatedAt = step.claimedAt;
  run.nextAction = computeNextAction(run);
  runs[idx] = run;
  saveProjectRuns(args.expectedJobId, runs, storage);
  return { run, step, writeKey };
}

export function completeStep(
  input: z.input<typeof completeStepSchema>,
  storage?: Pick<Storage, "getItem" | "setItem">,
): { run: McpRunRecord; step: McpRunStep } {
  const args = completeStepSchema.parse(input);
  const runs = loadProjectRuns(args.expectedJobId, storage);
  const idx = runs.findIndex((r) => r.id === args.runId);
  if (idx < 0) throw Error(`Run "${args.runId}" was not found in this project.`);
  const run = structuredClone(runs[idx]!);
  if (run.status !== "open") throw Error(`Run "${args.runId}" is already ${run.status}.`);
  const step = run.steps.find((s) => s.key === args.stepKey);
  if (!step) throw Error(`Step "${args.stepKey}" does not exist in run "${args.runId}".`);
  const now = new Date().toISOString();
  step.status = args.failed ? "failed" : "done";
  step.resultRef = args.resultRef ?? step.resultRef ?? null;
  step.note = args.note ?? step.note ?? null;
  step.completedAt = now;
  run.updatedAt = now;
  run.nextAction = args.nextAction || computeNextAction(run);
  runs[idx] = run;
  saveProjectRuns(args.expectedJobId, runs, storage);
  return { run, step };
}

export function closeRun(
  input: z.input<typeof closeRunSchema>,
  storage?: Pick<Storage, "getItem" | "setItem">,
): { run: McpRunRecord } {
  const args = closeRunSchema.parse(input);
  const runs = loadProjectRuns(args.expectedJobId, storage);
  const idx = runs.findIndex((r) => r.id === args.runId);
  if (idx < 0) throw Error(`Run "${args.runId}" was not found in this project.`);
  const run = structuredClone(runs[idx]!);
  if (args.outcome === "done") {
    const incomplete = run.steps.filter((s) => s.status !== "done");
    if (incomplete.length > 0) {
      throw Error(`Cannot mark run done while ${incomplete.length} step(s) remain incomplete (${incomplete.map((s) => s.key).join(", ")}).`);
    }
  }
  run.status = args.outcome;
  run.updatedAt = new Date().toISOString();
  run.nextAction = computeNextAction(run);
  runs[idx] = run;
  saveProjectRuns(args.expectedJobId, runs, storage);
  return { run };
}
