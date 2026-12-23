/**
 * X-Ray Billable Hours Engine — per-project & multi-customer auto-tracking,
 * 15-minute idle auto-stop, Pause/Stop controls, concurrent multi-project/customer
 * Autopilot charging, 20-minute embedded proof screenshots, optional rates,
 * and dual web + native desktop backend log persistence.
 */
import { create } from "zustand";
import { detectHost } from "../engine.ts";

export const BILLABLE_IDLE_STOP_MS = 15 * 60 * 1000;
export const BILLABLE_PROOF_INTERVAL_MS = 20 * 60 * 1000;
export const BILLABLE_MAX_PROOF_SHOTS_PER_SESSION = 24;
export const BILLABLE_MAX_LOG_ENTRIES = 500;

// Hyphenated storage keys (kept separate from xray:* keys so adversarialStores stays clean).
const SETTINGS_STORAGE_KEY = "xray-billable-settings-v1";
const LOGS_STORAGE_KEY = "xray-billable-logs-v1";
const PROFILES_STORAGE_KEY = "xray-billable-profiles-v1";

export type BillableMode = "manual" | "autopilot";

export interface BillableProjectProfile {
  customerName?: string;
  customerEmail?: string;
  loopletCustomerId?: string;
  loopletInvoiceId?: string;
  externalJobRef?: string;
  /** Strictly optional — leave null/undefined when superiors or Looplet CRM apply rates. */
  hourlyRate?: number | null;
  currency?: string;
}

export interface BillableProofShot {
  id: string;
  capturedAt: string;
  pane: string;
  mimeType: "image/jpeg" | "image/webp" | "image/png";
  dataUrl: string;
  sha256: string;
  note?: string;
}

export interface ActiveBillableTimer {
  sessionId: string;
  projectId: string;
  projectName: string;
  customerName?: string;
  customerEmail?: string;
  loopletCustomerId?: string;
  loopletInvoiceId?: string;
  externalJobRef?: string;
  hourlyRate?: number | null;
  currency?: string;
  mode: BillableMode;
  status: "running" | "paused";
  startedAt: number;
  lastActivityAt: number;
  pausedAt: number | null;
  accumulatedPausedMs: number;
  lastProofAt: number;
  proofShots: BillableProofShot[];
}

export interface BillableSessionLog {
  sessionId: string;
  projectId: string;
  projectName: string;
  customerName?: string;
  customerEmail?: string;
  loopletCustomerId?: string;
  loopletInvoiceId?: string;
  externalJobRef?: string;
  hourlyRate?: number | null;
  currency?: string;
  mode: BillableMode;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  pausedSec: number;
  endReason: "manual-stop" | "idle-timeout" | "project-closed";
  proofShots: BillableProofShot[];
}

export interface BillableSettings {
  visible: boolean;
  autoStart: boolean;
  captureProofEvery20m: boolean;
  allowConcurrentAutopilot: boolean;
  /** Default false so staff hand off verified hours + proof to superiors without rates. */
  includeRatesInExports: boolean;
  loopletCrmEndpoint: string;
}

export const DEFAULT_BILLABLE_SETTINGS: BillableSettings = {
  visible: true,
  autoStart: true,
  captureProofEvery20m: true,
  allowConcurrentAutopilot: true,
  includeRatesInExports: false,
  loopletCrmEndpoint: "https://app.looplet.com.au",
};

function readSettings(): BillableSettings {
  if (typeof localStorage === "undefined") return DEFAULT_BILLABLE_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_BILLABLE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<BillableSettings>;
    return {
      visible: typeof parsed.visible === "boolean" ? parsed.visible : true,
      autoStart: typeof parsed.autoStart === "boolean" ? parsed.autoStart : true,
      captureProofEvery20m:
        typeof parsed.captureProofEvery20m === "boolean" ? parsed.captureProofEvery20m : true,
      allowConcurrentAutopilot:
        typeof parsed.allowConcurrentAutopilot === "boolean" ? parsed.allowConcurrentAutopilot : true,
      includeRatesInExports:
        typeof parsed.includeRatesInExports === "boolean" ? parsed.includeRatesInExports : false,
      loopletCrmEndpoint:
        typeof parsed.loopletCrmEndpoint === "string" && parsed.loopletCrmEndpoint.trim()
          ? parsed.loopletCrmEndpoint.trim()
          : DEFAULT_BILLABLE_SETTINGS.loopletCrmEndpoint,
    };
  } catch {
    return DEFAULT_BILLABLE_SETTINGS;
  }
}

function writeSettings(settings: BillableSettings): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore storage quota failures */
  }
}

function readProfiles(): Record<string, BillableProjectProfile> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, BillableProjectProfile>)
      : {};
  } catch {
    return {};
  }
}

function writeProfiles(profiles: Record<string, BillableProjectProfile>): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    /* ignore */
  }
}

function readLogs(): BillableSessionLog[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BillableSessionLog[]) : [];
  } catch {
    return [];
  }
}

function writeLogs(logs: BillableSessionLog[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(logs.slice(0, BILLABLE_MAX_LOG_ENTRIES)));
  } catch {
    try {
      const trimmed = logs.slice(0, BILLABLE_MAX_LOG_ENTRIES).map((entry, idx) =>
        idx < 25 ? entry : { ...entry, proofShots: [] },
      );
      localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      /* ignore */
    }
  }
}

async function persistDesktopLog(entry: BillableSessionLog): Promise<void> {
  if (detectHost() !== "tauri") return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("xray_billable_log_save", { entryJson: JSON.stringify(entry) });
  } catch {
    /* non-fatal: localStorage copy is already persisted */
  }
}

export function computeElapsedMs(timer: ActiveBillableTimer, now = Date.now()): number {
  const effectiveEnd = timer.status === "paused" && timer.pausedAt !== null ? timer.pausedAt : now;
  const raw = effectiveEnd - timer.startedAt - timer.accumulatedPausedMs;
  return Math.max(0, raw);
}

export function formatBillableDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, "0")).join(":");
}

/** Backwards-compatible CSV export helper (omits rates unless `includeRates` is explicitly true). */
export function buildBillableCsv(
  logs: readonly BillableSessionLog[],
  includeRates = false,
): string {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const header = [
    "Session ID",
    "Customer",
    "Looplet Customer ID",
    "Project ID",
    "Project Name",
    "External Ref",
    "Looplet Invoice ID",
    "Mode",
    "Started At",
    "Ended At",
    "Billable Seconds",
    "Billable Hours",
    "Paused Seconds",
    "End Reason",
    "Proof Screenshots",
    ...(includeRates ? ["Hourly Rate", "Currency", "Amount"] : []),
  ];
  const rows = logs.map((l) => [
    l.sessionId,
    l.customerName ?? "",
    l.loopletCustomerId ?? "",
    l.projectId,
    l.projectName,
    l.externalJobRef ?? "",
    l.loopletInvoiceId ?? "",
    l.mode,
    l.startedAt,
    l.endedAt,
    l.durationSec,
    (l.durationSec / 3600).toFixed(4),
    l.pausedSec,
    l.endReason,
    l.proofShots.length,
    ...(includeRates
      ? [
          l.hourlyRate ?? "",
          l.hourlyRate ? l.currency || "AUD" : "",
          l.hourlyRate ? ((l.durationSec / 3600) * l.hourlyRate).toFixed(2) : "",
        ]
      : []),
  ]);
  return [header, ...rows].map((row) => row.map(esc).join(",")).join("\n");
}

export async function captureWorkspaceProofThumbnail(pane: string, note?: string): Promise<BillableProofShot | null> {
  if (typeof document === "undefined") return null;
  try {
    const targetCanvas =
      document.querySelector<HTMLCanvasElement>(".architect-3d canvas, .source-model-canvas canvas, .takeoff-canvas, canvas") ??
      null;
    const out = document.createElement("canvas");
    out.width = 640;
    out.height = 360;
    const ctx = out.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#18221e";
    ctx.fillRect(0, 0, out.width, out.height);

    let drewCanvas = false;
    if (targetCanvas && targetCanvas.width > 0 && targetCanvas.height > 0) {
      try {
        ctx.drawImage(targetCanvas, 0, 0, out.width, out.height);
        drewCanvas = true;
      } catch {
        drewCanvas = false;
      }
    }
    if (!drewCanvas) {
      ctx.fillStyle = "#faf8f3";
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.fillStyle = "#1c1812";
      ctx.font = "600 18px system-ui, sans-serif";
      ctx.fillText("X-Ray by Looplet · Billable Proof Snapshot", 24, 48);
      ctx.font = "14px system-ui, sans-serif";
      ctx.fillStyle = "#4b5563";
      ctx.fillText(`Active workspace pane: ${pane}`, 24, 82);
      ctx.fillText(`Captured: ${new Date().toLocaleString()}`, 24, 108);
      if (note) ctx.fillText(note.slice(0, 80), 24, 136);
    }

    ctx.fillStyle = "rgba(18, 28, 24, 0.82)";
    ctx.fillRect(0, out.height - 28, out.width, 28);
    ctx.fillStyle = "#f4f6f2";
    ctx.font = "12px system-ui, sans-serif";
    const capturedAt = new Date().toISOString();
    ctx.fillText(`X-Ray Billable Proof · ${pane} · ${capturedAt}`, 10, out.height - 10);

    const dataUrl = out.toDataURL("image/jpeg", 0.72);
    const bytes = new TextEncoder().encode(dataUrl);
    const hashBuf = await crypto.subtle.digest("SHA-256", bytes);
    const sha256 = Array.from(new Uint8Array(hashBuf), (b) => b.toString(16).padStart(2, "0")).join("");
    return {
      id: `proof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      capturedAt,
      pane,
      mimeType: "image/jpeg",
      dataUrl,
      sha256,
      ...(note ? { note } : {}),
    };
  } catch {
    return null;
  }
}

export interface AddConcurrentTimerInput extends BillableProjectProfile {
  projectId?: string;
  projectName: string;
  mode?: BillableMode;
}

interface BillableHoursState {
  settings: BillableSettings;
  profiles: Record<string, BillableProjectProfile>;
  activeTimers: Record<string, ActiveBillableTimer>;
  logs: BillableSessionLog[];
  updateSettings: (patch: Partial<BillableSettings>) => void;
  setProjectProfile: (projectId: string, patch: Partial<BillableProjectProfile>) => void;
  recordActivity: (projectId: string, projectName: string, now?: number) => void;
  startTimer: (projectId: string, projectName: string, mode?: BillableMode, now?: number) => void;
  startConcurrentTimer: (input: AddConcurrentTimerInput, now?: number) => string;
  pauseTimer: (projectId: string, now?: number) => void;
  resumeTimer: (projectId: string, now?: number) => void;
  togglePause: (projectId: string, projectName: string, now?: number) => void;
  stopTimer: (
    projectId: string,
    endReason?: BillableSessionLog["endReason"],
    now?: number,
  ) => BillableSessionLog | null;
  attachProofShot: (projectId: string, shot: BillableProofShot, now?: number) => void;
  tickMaintenance: (
    now?: number,
    onProofDue?: (projectId: string, timer: ActiveBillableTimer) => void,
  ) => BillableSessionLog[];
  clearLogsForProject: (projectId: string) => void;
}

export const useBillableHours = create<BillableHoursState>((set, get) => ({
  settings: readSettings(),
  profiles: readProfiles(),
  activeTimers: {},
  logs: readLogs(),

  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    writeSettings(next);
    set({ settings: next });
  },

  setProjectProfile: (projectId, patch) => {
    if (!projectId) return;
    const prevProfiles = get().profiles;
    const merged: BillableProjectProfile = { ...(prevProfiles[projectId] ?? {}), ...patch };
    const nextProfiles = { ...prevProfiles, [projectId]: merged };
    writeProfiles(nextProfiles);

    const active = get().activeTimers[projectId];
    if (active) {
      set({
        profiles: nextProfiles,
        activeTimers: {
          ...get().activeTimers,
          [projectId]: {
            ...active,
            customerName: merged.customerName,
            customerEmail: merged.customerEmail,
            loopletCustomerId: merged.loopletCustomerId,
            loopletInvoiceId: merged.loopletInvoiceId,
            externalJobRef: merged.externalJobRef,
            hourlyRate: merged.hourlyRate,
            currency: merged.currency,
          },
        },
      });
    } else {
      set({ profiles: nextProfiles });
    }
  },

  recordActivity: (projectId, projectName, now = Date.now()) => {
    const { settings, activeTimers } = get();
    if (!projectId) return;
    const existing = activeTimers[projectId];
    if (existing) {
      if (existing.status === "running") {
        set({
          activeTimers: {
            ...activeTimers,
            [projectId]: { ...existing, projectName: projectName || existing.projectName, lastActivityAt: now },
          },
        });
      }
      return;
    }
    if (!settings.autoStart || !settings.visible) return;
    get().startTimer(projectId, projectName, "manual", now);
  },

  startTimer: (projectId, projectName, mode = "manual", now = Date.now()) => {
    const { settings, activeTimers, profiles } = get();
    if (!projectId) return;
    const profile = profiles[projectId] ?? {};
    const nextTimers: Record<string, ActiveBillableTimer> = { ...activeTimers };
    if (mode === "manual") {
      for (const [otherId, other] of Object.entries(nextTimers)) {
        if (otherId !== projectId && other.mode === "manual" && other.status === "running") {
          nextTimers[otherId] = { ...other, status: "paused", pausedAt: now };
        }
      }
    } else if (!settings.allowConcurrentAutopilot) {
      for (const [otherId, other] of Object.entries(nextTimers)) {
        if (otherId !== projectId && other.status === "running") {
          nextTimers[otherId] = { ...other, status: "paused", pausedAt: now };
        }
      }
    }

    const existing = nextTimers[projectId];
    if (existing) {
      const addedPause = existing.status === "paused" && existing.pausedAt !== null ? Math.max(0, now - existing.pausedAt) : 0;
      nextTimers[projectId] = {
        ...existing,
        projectName: projectName || existing.projectName,
        customerName: profile.customerName ?? existing.customerName,
        customerEmail: profile.customerEmail ?? existing.customerEmail,
        loopletCustomerId: profile.loopletCustomerId ?? existing.loopletCustomerId,
        loopletInvoiceId: profile.loopletInvoiceId ?? existing.loopletInvoiceId,
        externalJobRef: profile.externalJobRef ?? existing.externalJobRef,
        hourlyRate: profile.hourlyRate !== undefined ? profile.hourlyRate : existing.hourlyRate,
        currency: profile.currency ?? existing.currency,
        mode,
        status: "running",
        pausedAt: null,
        accumulatedPausedMs: existing.accumulatedPausedMs + addedPause,
        lastActivityAt: now,
      };
    } else {
      nextTimers[projectId] = {
        sessionId: `bill-${now}-${Math.random().toString(36).slice(2, 7)}`,
        projectId,
        projectName: projectName || "Untitled project",
        customerName: profile.customerName,
        customerEmail: profile.customerEmail,
        loopletCustomerId: profile.loopletCustomerId,
        loopletInvoiceId: profile.loopletInvoiceId,
        externalJobRef: profile.externalJobRef,
        hourlyRate: profile.hourlyRate ?? null,
        currency: profile.currency ?? "AUD",
        mode,
        status: "running",
        startedAt: now,
        lastActivityAt: now,
        pausedAt: null,
        accumulatedPausedMs: 0,
        lastProofAt: now,
        proofShots: [],
      };
    }
    set({ activeTimers: nextTimers });
  },

  startConcurrentTimer: (input, now = Date.now()) => {
    const projectId =
      input.projectId?.trim() ||
      `bill-job-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    get().setProjectProfile(projectId, {
      customerName: input.customerName?.trim() || undefined,
      customerEmail: input.customerEmail?.trim() || undefined,
      loopletCustomerId: input.loopletCustomerId?.trim() || undefined,
      loopletInvoiceId: input.loopletInvoiceId?.trim() || undefined,
      externalJobRef: input.externalJobRef?.trim() || undefined,
      hourlyRate: input.hourlyRate ?? null,
      currency: input.currency ?? "AUD",
    });
    get().startTimer(projectId, input.projectName.trim() || "Untitled project", input.mode ?? "autopilot", now);
    return projectId;
  },

  pauseTimer: (projectId, now = Date.now()) => {
    const timer = get().activeTimers[projectId];
    if (!timer || timer.status === "paused") return;
    set({
      activeTimers: {
        ...get().activeTimers,
        [projectId]: { ...timer, status: "paused", pausedAt: now },
      },
    });
  },

  resumeTimer: (projectId, now = Date.now()) => {
    const timer = get().activeTimers[projectId];
    if (!timer || timer.status === "running") return;
    const addedPause = timer.pausedAt !== null ? Math.max(0, now - timer.pausedAt) : 0;
    set({
      activeTimers: {
        ...get().activeTimers,
        [projectId]: {
          ...timer,
          status: "running",
          pausedAt: null,
          accumulatedPausedMs: timer.accumulatedPausedMs + addedPause,
          lastActivityAt: now,
        },
      },
    });
  },

  togglePause: (projectId, projectName, now = Date.now()) => {
    const timer = get().activeTimers[projectId];
    if (!timer) {
      get().startTimer(projectId, projectName, "manual", now);
    } else if (timer.status === "running") {
      get().pauseTimer(projectId, now);
    } else {
      get().resumeTimer(projectId, now);
    }
  },

  stopTimer: (projectId, endReason = "manual-stop", now = Date.now()) => {
    const { activeTimers, logs } = get();
    const timer = activeTimers[projectId];
    if (!timer) return null;

    const endMs = endReason === "idle-timeout" ? Math.max(timer.startedAt, timer.lastActivityAt) : now;
    const pausedMs =
      timer.accumulatedPausedMs +
      (timer.status === "paused" && timer.pausedAt !== null ? Math.max(0, endMs - timer.pausedAt) : 0);
    const activeMs = Math.max(0, endMs - timer.startedAt - pausedMs);

    const entry: BillableSessionLog = {
      sessionId: timer.sessionId,
      projectId: timer.projectId,
      projectName: timer.projectName,
      customerName: timer.customerName,
      customerEmail: timer.customerEmail,
      loopletCustomerId: timer.loopletCustomerId,
      loopletInvoiceId: timer.loopletInvoiceId,
      externalJobRef: timer.externalJobRef,
      hourlyRate: timer.hourlyRate ?? null,
      currency: timer.currency ?? "AUD",
      mode: timer.mode,
      startedAt: new Date(timer.startedAt).toISOString(),
      endedAt: new Date(endMs).toISOString(),
      durationSec: Math.round(activeMs / 1000),
      pausedSec: Math.round(pausedMs / 1000),
      endReason,
      proofShots: timer.proofShots,
    };

    const rest = { ...activeTimers };
    delete rest[projectId];
    const nextLogs = [entry, ...logs].slice(0, BILLABLE_MAX_LOG_ENTRIES);
    writeLogs(nextLogs);
    set({ activeTimers: rest, logs: nextLogs });
    void persistDesktopLog(entry);
    return entry;
  },

  attachProofShot: (projectId, shot, now = Date.now()) => {
    const timer = get().activeTimers[projectId];
    if (!timer) return;
    const shots = [...timer.proofShots, shot].slice(-BILLABLE_MAX_PROOF_SHOTS_PER_SESSION);
    set({
      activeTimers: {
        ...get().activeTimers,
        [projectId]: { ...timer, lastProofAt: now, proofShots: shots },
      },
    });
  },

  tickMaintenance: (now = Date.now(), onProofDue) => {
    const { settings, activeTimers } = get();
    const finalized: BillableSessionLog[] = [];
    for (const [projectId, timer] of Object.entries(activeTimers)) {
      if (timer.status !== "running") continue;
      if (timer.mode === "manual" && now - timer.lastActivityAt >= BILLABLE_IDLE_STOP_MS) {
        const saved = get().stopTimer(projectId, "idle-timeout", now);
        if (saved) finalized.push(saved);
        continue;
      }
      if (settings.captureProofEvery20m && now - timer.lastProofAt >= BILLABLE_PROOF_INTERVAL_MS) {
        const current = get().activeTimers[projectId];
        if (current) {
          set({
            activeTimers: {
              ...get().activeTimers,
              [projectId]: { ...current, lastProofAt: now },
            },
          });
          onProofDue?.(projectId, current);
        }
      }
    }
    return finalized;
  },

  clearLogsForProject: (projectId) => {
    const nextLogs = get().logs.filter((entry) => entry.projectId !== projectId);
    writeLogs(nextLogs);
    set({ logs: nextLogs });
  },
}));
