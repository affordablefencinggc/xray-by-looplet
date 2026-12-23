import { useEffect, useMemo, useRef, useState } from "react";
import {
  Briefcase,
  Camera,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileJson,
  FileSpreadsheet,
  Mail,
  Pause,
  Play,
  Plus,
  Sparkles,
  Square,
  Users,
  X,
} from "lucide-react";
import { useStudio } from "../store";
import { displayProjectName } from "../projectIdentity";
import { detectHost } from "../engine";
import {
  BILLABLE_IDLE_STOP_MS,
  captureWorkspaceProofThumbnail,
  computeElapsedMs,
  formatBillableDuration,
  useBillableHours,
  type BillableSessionLog,
} from "./billableHoursStore";
import {
  DEFAULT_LOOPL_CRM_ENDPOINTS,
  XLSX_MIME,
  buildBillableHandoffZip,
  buildBillableTimesheetXlsx,
  buildGoogleSheetsTsv,
  buildLoopletCrmBillablePayload,
  buildSupervisorMailtoUrl,
  buildSyncTimesheetCsv,
  publishLoopletCrmBillableHandoff,
  validateLoopletCrmEndpoint,
} from "./billableExportContract";
import "./billableHours.css";

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Compact bottom-right Billable Hours pill + popover.
 * - Auto-starts on first real user action for the active project.
 * - Auto-stops & saves after 15 minutes of inactivity (trimming idle time).
 * - Multi-project & multi-customer concurrent Autopilot billing via `+ Add project`.
 * - 20-minute embedded workspace proof screenshots with SHA-256 hashes.
 * - Architect / draftsman exports: Excel (.xlsx), CSV (Xero/MYOB/QuickBooks/Harvest/Synergy),
 *   1-click Copy for Google Sheets (TSV), Supervisor Pack (.zip), Email Superior (no rates by default),
 *   open JSON, and direct handoff to Looplet CRM `+Tools -> Billable Hours`.
 * - Can be hidden completely via Settings -> Appearance -> Billable Hours.
 */
export function BillableHoursWidget({ compact = false }: { compact?: boolean }) {
  const jobId = useStudio((s) => s.job.id);
  const jobName = useStudio((s) => displayProjectName(s.job.name));
  const pane = useStudio((s) => s.pane);

  const settings = useBillableHours((s) => s.settings);
  const profiles = useBillableHours((s) => s.profiles);
  const activeTimers = useBillableHours((s) => s.activeTimers);
  const logs = useBillableHours((s) => s.logs);
  const updateSettings = useBillableHours((s) => s.updateSettings);
  const setProjectProfile = useBillableHours((s) => s.setProjectProfile);
  const recordActivity = useBillableHours((s) => s.recordActivity);
  const startTimer = useBillableHours((s) => s.startTimer);
  const startConcurrentTimer = useBillableHours((s) => s.startConcurrentTimer);
  const togglePause = useBillableHours((s) => s.togglePause);
  const stopTimer = useBillableHours((s) => s.stopTimer);
  const attachProofShot = useBillableHours((s) => s.attachProofShot);
  const tickMaintenance = useBillableHours((s) => s.tickMaintenance);

  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [selectedTab, setSelectedTab] = useState<"current" | "customers" | "all">("current");
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [showAddConcurrent, setShowAddConcurrent] = useState(false);
  const [newProjName, setNewProjName] = useState("");
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newJobRef, setNewJobRef] = useState("");
  const [newLoopletCustId, setNewLoopletCustId] = useState("");
  const [notice, setNotice] = useState<{ text: string; tone?: "ok" | "warn" } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const lastActivitySentRef = useRef<number>(0);

  const flashNotice = (text: string, tone: "ok" | "warn" = "ok") => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  // Auto-start & activity heartbeat on user interactions (throttled to every 4s).
  useEffect(() => {
    if (!settings.visible) return;
    const onUserAction = () => {
      const t = Date.now();
      if (t - lastActivitySentRef.current < 4000) return;
      lastActivitySentRef.current = t;
      recordActivity(jobId, jobName, t);
    };
    window.addEventListener("pointerdown", onUserAction, { passive: true });
    window.addEventListener("keydown", onUserAction, { passive: true });
    window.addEventListener("wheel", onUserAction, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onUserAction);
      window.removeEventListener("keydown", onUserAction);
      window.removeEventListener("wheel", onUserAction);
    };
  }, [jobId, jobName, recordActivity, settings.visible]);

  // 1-second display clock + 10-second idle-timeout / 20-minute proof maintenance check.
  useEffect(() => {
    if (!settings.visible) return;
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    const maint = window.setInterval(() => {
      const t = Date.now();
      tickMaintenance(t, (projectId) => {
        void captureWorkspaceProofThumbnail(pane, "20-minute automatic billable proof").then((shot) => {
          if (shot) attachProofShot(projectId, shot, Date.now());
        });
      });
    }, 10_000);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(maint);
    };
  }, [attachProofShot, pane, settings.visible, tickMaintenance]);

  // Close popover on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const currentProfile = profiles[jobId] ?? {};
  const currentTimer = activeTimers[jobId] ?? null;
  const allActive = useMemo(() => Object.values(activeTimers), [activeTimers]);
  const runningCount = allActive.filter((t) => t.status === "running").length;
  const currentElapsedMs = currentTimer ? computeElapsedMs(currentTimer, now) : 0;

  const projectLogs = useMemo(
    () => logs.filter((entry) => entry.projectId === jobId),
    [logs, jobId],
  );

  const exportTargetLogs: BillableSessionLog[] = useMemo(() => {
    if (selectedTab === "current") return projectLogs;
    return logs;
  }, [logs, projectLogs, selectedTab]);

  const customerGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        customerName: string;
        loopletCustomerId: string | null;
        projects: Set<string>;
        sessions: BillableSessionLog[];
        totalSec: number;
        proofCount: number;
      }
    >();
    for (const entry of logs) {
      const name = entry.customerName?.trim() || "Unassigned customer";
      const cid = entry.loopletCustomerId?.trim() || null;
      const key = cid || name.toLowerCase();
      let g = map.get(key);
      if (!g) {
        g = {
          key,
          customerName: name,
          loopletCustomerId: cid,
          projects: new Set<string>(),
          sessions: [],
          totalSec: 0,
          proofCount: 0,
        };
        map.set(key, g);
      }
      g.projects.add(entry.projectId);
      g.sessions.push(entry);
      g.totalSec += entry.durationSec;
      g.proofCount += entry.proofShots.length;
    }
    return Array.from(map.values());
  }, [logs]);

  const totalLoggedSecForProject = useMemo(
    () => projectLogs.reduce((sum, l) => sum + l.durationSec, 0),
    [projectLogs],
  );

  if (!settings.visible) return null;

  const includeRates = settings.includeRatesInExports;
  const scopeSlug = selectedTab === "current" ? jobId : "all-customers";
  const rateSlug = includeRates ? "with-rates" : "hours-only";

  const handleCaptureNow = async (targetProjectId = jobId, targetProjectName = jobName) => {
    if (!activeTimers[targetProjectId]) {
      startTimer(targetProjectId, targetProjectName, "manual", Date.now());
    }
    const shot = await captureWorkspaceProofThumbnail(pane, "Manual billable proof");
    if (shot) {
      attachProofShot(targetProjectId, shot, Date.now());
      flashNotice(`Proof captured (${shot.sha256.slice(0, 8)})`);
    }
  };

  const handleAddConcurrentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newProjName.trim();
    if (!trimmedName) {
      flashNotice("Enter a project name to start a concurrent timer.", "warn");
      return;
    }
    startConcurrentTimer(
      {
        projectName: trimmedName,
        customerName: newCustomerName.trim() || undefined,
        externalJobRef: newJobRef.trim() || undefined,
        loopletCustomerId: newLoopletCustId.trim() || undefined,
        mode: "autopilot",
      },
      Date.now(),
    );
    setNewProjName("");
    setNewCustomerName("");
    setNewJobRef("");
    setNewLoopletCustId("");
    setShowAddConcurrent(false);
    flashNotice(`Started Autopilot billing for "${trimmedName}"`);
  };

  const handleExportXlsx = () => {
    if (exportTargetLogs.length === 0) return;
    const bytes = buildBillableTimesheetXlsx(exportTargetLogs, { includeRates });
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: XLSX_MIME });
    triggerDownload(blob, `xray-billable-${scopeSlug}-${rateSlug}.xlsx`);
    flashNotice(`Downloaded Excel workbook (.xlsx · ${includeRates ? "with rates" : "hours only"})`);
  };

  const handleExportCsv = () => {
    if (exportTargetLogs.length === 0) return;
    const csv = buildSyncTimesheetCsv(exportTargetLogs, { includeRates });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    triggerDownload(blob, `xray-billable-${scopeSlug}-${rateSlug}.csv`);
    flashNotice(`Downloaded CSV (${includeRates ? "with rates" : "hours only"})`);
  };

  const handleCopySheetsTsv = async () => {
    if (exportTargetLogs.length === 0) return;
    const tsv = buildGoogleSheetsTsv(exportTargetLogs, { includeRates });
    try {
      await navigator.clipboard.writeText(tsv);
      flashNotice("Copied for Google Sheets / Excel — press Ctrl+V in any sheet");
    } catch {
      const blob = new Blob([tsv], { type: "text/tab-separated-values;charset=utf-8" });
      triggerDownload(blob, `xray-billable-${scopeSlug}-${rateSlug}.tsv`);
      flashNotice("Downloaded .tsv (clipboard unavailable)");
    }
  };

  const handleExportZip = () => {
    if (exportTargetLogs.length === 0) return;
    const { bytes, fileName } = buildBillableHandoffZip(exportTargetLogs, { includeRates });
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/zip" });
    triggerDownload(blob, fileName);
    flashNotice(`Downloaded Supervisor Pack (.zip · XLSX + CSV + JSON + proof)`);
  };

  const handleExportJson = () => {
    if (exportTargetLogs.length === 0) return;
    const payload = buildLoopletCrmBillablePayload(exportTargetLogs, { includeRates });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    triggerDownload(blob, `xray-billable-${payload.batchId}.json`);
    flashNotice(`Downloaded open JSON (${payload.batchId})`);
  };

  const handleEmailSuperior = async () => {
    if (exportTargetLogs.length === 0) return;
    const payload = buildLoopletCrmBillablePayload(exportTargetLogs, { includeRates });
    const mailto = buildSupervisorMailtoUrl(payload);
    if (detectHost() === "tauri") {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("xray_open_mail_draft", { url: mailto });
        flashNotice("Opened email draft in your default mail app");
        return;
      } catch {
        /* fallback below */
      }
    }
    window.location.href = mailto;
    flashNotice("Opened email draft for supervisor / accounts");
  };

  const handleSendToLoopletCrm = async () => {
    if (exportTargetLogs.length === 0) return;
    try {
      const safeEndpoint = validateLoopletCrmEndpoint(settings.loopletCrmEndpoint);
      const { launchUrl, payload } = publishLoopletCrmBillableHandoff(safeEndpoint, exportTargetLogs, {
        includeRates,
        crmTargets: {
          linkToCustomer: true,
          attachToInvoice: true,
          fileProofInDocuments: true,
        },
      });
      if (detectHost() === "tauri") {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("xray_open_looplet_url", { url: launchUrl });
          flashNotice(`Opened Looplet CRM +Tools in your browser (${payload.summary.totalHours.toFixed(2)}h · ${payload.batchId})`);
          return;
        } catch {
          /* fallback to window.open */
        }
      }
      window.open(launchUrl, "_blank", "noopener,noreferrer");
      flashNotice(`Sent ${payload.summary.totalHours.toFixed(2)}h to Looplet CRM +Tools (${payload.batchId})`);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : "Invalid Looplet CRM endpoint", "warn");
    }
  };

  const statusKind = !currentTimer
    ? "idle"
    : currentTimer.status === "paused"
      ? "paused"
      : currentTimer.mode === "autopilot"
        ? "autopilot"
        : "running";

  const profileSummary = [
    currentProfile.customerName,
    currentProfile.externalJobRef ? `#${currentProfile.externalJobRef}` : null,
    currentProfile.loopletCustomerId ? `CRM:${currentProfile.loopletCustomerId}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className={`xray-billable-root${compact ? " is-compact" : ""}`}
      ref={rootRef}
      data-testid="billable-hours-widget"
    >
      <button
        type="button"
        className={`xray-billable-pill is-${statusKind}`}
        data-testid="billable-hours-pill"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Billable hours: ${formatBillableDuration(currentElapsedMs)}, ${statusKind}`}
        title={`Billable hours for ${jobName} · auto-stops after ${BILLABLE_IDLE_STOP_MS / 60000}m idle · click to manage projects, customers & exports`}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="xray-billable-dot" aria-hidden="true" />
        <Clock size={12} aria-hidden="true" />
        <span className="xray-billable-time">{formatBillableDuration(currentElapsedMs)}</span>
        {runningCount > 1 && (
          <span className="xray-billable-multi" title={`${runningCount} concurrent projects billing`}>
            ×{runningCount}
          </span>
        )}
      </button>

      {open && (
        <section
          className="xray-billable-popover"
          role="dialog"
          aria-label="Billable hours tracker"
          data-testid="billable-hours-popover"
        >
          <header className="xray-billable-head">
            <div className="xray-billable-head-title">
              <strong>Billable hours</strong>
              <small>
                {jobName}
                {currentProfile.customerName ? ` · ${currentProfile.customerName}` : ""}
              </small>
            </div>
            <button
              type="button"
              className="xray-billable-close"
              aria-label="Close billable hours"
              onClick={() => setOpen(false)}
            >
              <X size={14} />
            </button>
          </header>

          {/* Active project timer */}
          <div className="xray-billable-hero">
            <div className="xray-billable-readout">
              <span className="xray-billable-big-time">
                {formatBillableDuration(currentElapsedMs)}
              </span>
              <span className={`xray-billable-badge is-${statusKind}`}>
                {statusKind === "running"
                  ? "Tracking"
                  : statusKind === "paused"
                    ? "Paused"
                    : statusKind === "autopilot"
                      ? "Autopilot billing"
                      : "Ready · starts on action"}
              </span>
            </div>
            <div className="xray-billable-controls">
              <button
                type="button"
                className="xray-billable-btn is-primary"
                data-testid="billable-toggle-pause"
                onClick={() => togglePause(jobId, jobName, Date.now())}
              >
                {currentTimer?.status === "running" ? (
                  <>
                    <Pause size={13} /> Pause
                  </>
                ) : (
                  <>
                    <Play size={13} /> {currentTimer ? "Resume" : "Start"}
                  </>
                )}
              </button>
              <button
                type="button"
                className="xray-billable-btn"
                data-testid="billable-stop-save"
                disabled={!currentTimer}
                onClick={() => {
                  const saved = stopTimer(jobId, "manual-stop", Date.now());
                  if (saved) flashNotice(`Saved ${formatBillableDuration(saved.durationSec * 1000)} to log`);
                }}
              >
                <Square size={12} /> Stop &amp; save
              </button>
              {settings.allowConcurrentAutopilot && (
                <button
                  type="button"
                  className={`xray-billable-btn${currentTimer?.mode === "autopilot" ? " is-autopilot" : ""}`}
                  data-testid="billable-autopilot-btn"
                  title="Keep billing this project in parallel while working on other projects or customers"
                  onClick={() =>
                    startTimer(
                      jobId,
                      jobName,
                      currentTimer?.mode === "autopilot" ? "manual" : "autopilot",
                      Date.now(),
                    )
                  }
                >
                  <Sparkles size={12} /> {currentTimer?.mode === "autopilot" ? "Autopilot ON" : "Autopilot"}
                </button>
              )}
              <button
                type="button"
                className="xray-billable-btn"
                data-testid="billable-capture-proof"
                title="Capture an embedded proof screenshot into this billable session"
                onClick={() => void handleCaptureNow()}
              >
                <Camera size={12} /> Proof
              </button>
            </div>
            <p className="xray-billable-meta">
              Auto-stops 15m idle · Proof every 20m ({currentTimer?.proofShots.length ?? 0} in session) · Saved: {formatBillableDuration(totalLoggedSecForProject * 1000)}
            </p>
            {notice && (
              <p
                className={`xray-billable-notice${notice.tone === "warn" ? " is-warn" : ""}`}
                role="status"
                data-testid="billable-notice"
              >
                {notice.text}
              </p>
            )}
          </div>

          {/* Collapsible Customer & Looplet CRM Linkage */}
          <div className="xray-billable-section">
            <button
              type="button"
              className="xray-billable-accordion-btn"
              data-testid="billable-profile-toggle"
              aria-expanded={showProfileEditor}
              onClick={() => setShowProfileEditor((v) => !v)}
            >
              <span className="xray-billable-accordion-label">
                <Briefcase size={13} aria-hidden="true" />
                <span>Customer &amp; CRM link</span>
              </span>
              <span className="xray-billable-accordion-value">
                {profileSummary || "Optional · assign customer"}
                {showProfileEditor ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </span>
            </button>

            {showProfileEditor && (
              <div className="xray-billable-form-grid" data-testid="billable-profile-form">
                <label>
                  <span>Customer / Client</span>
                  <input
                    type="text"
                    data-testid="billable-customer-name"
                    placeholder="e.g. Knight Office"
                    value={currentProfile.customerName ?? ""}
                    onChange={(e) => setProjectProfile(jobId, { customerName: e.target.value })}
                  />
                </label>
                <label>
                  <span>Job / PO Ref</span>
                  <input
                    type="text"
                    placeholder="e.g. DD-2026-11"
                    value={currentProfile.externalJobRef ?? ""}
                    onChange={(e) => setProjectProfile(jobId, { externalJobRef: e.target.value })}
                  />
                </label>
                <label>
                  <span>Looplet Customer ID</span>
                  <input
                    type="text"
                    placeholder="Optional CRM ID"
                    value={currentProfile.loopletCustomerId ?? ""}
                    onChange={(e) => setProjectProfile(jobId, { loopletCustomerId: e.target.value })}
                  />
                </label>
                <label>
                  <span>Looplet Invoice ID</span>
                  <input
                    type="text"
                    placeholder="Optional Invoice ID"
                    value={currentProfile.loopletInvoiceId ?? ""}
                    onChange={(e) => setProjectProfile(jobId, { loopletInvoiceId: e.target.value })}
                  />
                </label>
                <label className="is-full">
                  <span>Hourly rate (optional — leave blank for supervisor / CRM pricing)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    placeholder="Blank = omitted from supervisor handoffs"
                    value={currentProfile.hourlyRate ?? ""}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      setProjectProfile(jobId, {
                        hourlyRate: v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null,
                      });
                    }}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Multi-project / Multi-customer Concurrent Timers */}
          <div className="xray-billable-section">
            <div className="xray-billable-section-bar">
              <strong className="xray-billable-section-title">
                <Users size={13} aria-hidden="true" />
                Active timers ({allActive.length})
              </strong>
              {settings.allowConcurrentAutopilot && (
                <button
                  type="button"
                  className="xray-billable-mini-btn is-accent"
                  data-testid="billable-add-concurrent-btn"
                  aria-expanded={showAddConcurrent}
                  onClick={() => setShowAddConcurrent((v) => !v)}
                >
                  <Plus size={12} /> {showAddConcurrent ? "Cancel" : "Add project / customer"}
                </button>
              )}
            </div>

            {showAddConcurrent && (
              <form
                className="xray-billable-form-grid xray-billable-add-form"
                data-testid="billable-add-concurrent-form"
                onSubmit={handleAddConcurrentSubmit}
              >
                <label>
                  <span>Project name *</span>
                  <input
                    type="text"
                    required
                    data-testid="billable-new-project-name"
                    placeholder="e.g. Crown Wharf Block A4"
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                  />
                </label>
                <label>
                  <span>Customer / Client</span>
                  <input
                    type="text"
                    data-testid="billable-new-customer-name"
                    placeholder="e.g. Meriton Group"
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                  />
                </label>
                <label>
                  <span>Job / PO Ref</span>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={newJobRef}
                    onChange={(e) => setNewJobRef(e.target.value)}
                  />
                </label>
                <label>
                  <span>Looplet Customer ID</span>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={newLoopletCustId}
                    onChange={(e) => setNewLoopletCustId(e.target.value)}
                  />
                </label>
                <div className="xray-billable-form-actions is-full">
                  <button
                    type="submit"
                    className="xray-billable-btn is-autopilot"
                    data-testid="billable-start-concurrent-submit"
                  >
                    <Sparkles size={12} /> Start parallel Autopilot timer
                  </button>
                </div>
              </form>
            )}

            {allActive.length > 0 && (
              <ul className="xray-billable-concurrent-list" data-testid="billable-concurrent-list">
                {allActive.map((t) => (
                  <li key={t.projectId}>
                    <div className="xray-billable-concurrent-info">
                      <strong>{t.projectName}</strong>
                      <small>
                        {t.customerName ? `${t.customerName} · ` : ""}
                        {t.mode} · {t.status}
                      </small>
                    </div>
                    <div className="xray-billable-concurrent-actions">
                      <code>{formatBillableDuration(computeElapsedMs(t, now))}</code>
                      <button
                        type="button"
                        className="xray-billable-mini-btn"
                        aria-label={t.status === "running" ? `Pause ${t.projectName}` : `Resume ${t.projectName}`}
                        onClick={() => togglePause(t.projectId, t.projectName, Date.now())}
                      >
                        {t.status === "running" ? <Pause size={11} /> : <Play size={11} />}
                      </button>
                      <button
                        type="button"
                        className="xray-billable-mini-btn"
                        onClick={() => {
                          const saved = stopTimer(t.projectId, "manual-stop", Date.now());
                          if (saved) flashNotice(`Saved ${t.projectName}`);
                        }}
                      >
                        Stop
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Sync, Sheets & Supervisor / Looplet CRM Handoff */}
          <div className="xray-billable-section xray-billable-sync" data-testid="billable-sync-panel">
            <div className="xray-billable-section-bar">
              <strong className="xray-billable-section-title">Sync, Sheets &amp; Handoff</strong>
              <label
                className="xray-billable-rate-toggle"
                title="Leave unchecked to send verified hours & proof ONLY (no rates or $ amounts) to superiors or Looplet CRM"
              >
                <input
                  type="checkbox"
                  data-testid="billable-include-rates-toggle"
                  checked={includeRates}
                  onChange={(e) => updateSettings({ includeRatesInExports: e.target.checked })}
                />
                <span>{includeRates ? "Include rates" : "Hours only (no rates)"}</span>
              </label>
            </div>

            <div className="xray-billable-export-grid">
              <button
                type="button"
                className="xray-billable-export"
                data-testid="billable-export-xlsx"
                disabled={exportTargetLogs.length === 0}
                title="Download 3-sheet Excel workbook (Summary, Sessions, Proof Register) — opens in Excel, Google Sheets, Numbers & LibreOffice"
                onClick={handleExportXlsx}
              >
                <FileSpreadsheet size={12} /> Excel (.xlsx)
              </button>
              <button
                type="button"
                className="xray-billable-export"
                data-testid="billable-export-csv"
                disabled={exportTargetLogs.length === 0}
                title="Download formula-safe CSV for Xero, MYOB, QuickBooks, Harvest, Total Synergy, Simpro & Google Sheets"
                onClick={handleExportCsv}
              >
                <Download size={12} /> CSV
              </button>
              <button
                type="button"
                className="xray-billable-export"
                data-testid="billable-copy-sheets"
                disabled={exportTargetLogs.length === 0}
                title="Copy tab-separated rows to paste directly into Google Sheets or Excel"
                onClick={() => void handleCopySheetsTsv()}
              >
                <Copy size={12} /> Copy for Sheets
              </button>
              <button
                type="button"
                className="xray-billable-export"
                data-testid="billable-export-zip"
                disabled={exportTargetLogs.length === 0}
                title="Download Supervisor Pack (.zip) containing Excel, CSV, JSON, plain-text summary & 20-min JPEG proof screenshots"
                onClick={handleExportZip}
              >
                <FileArchive size={12} /> Supervisor Pack (.zip)
              </button>
              <button
                type="button"
                className="xray-billable-export"
                data-testid="billable-email-superior"
                disabled={exportTargetLogs.length === 0}
                title="Open email draft with customer/project hours summary (no rates unless enabled)"
                onClick={handleEmailSuperior}
              >
                <Mail size={12} /> Email Superior
              </button>
              <button
                type="button"
                className="xray-billable-export"
                data-testid="billable-export-json"
                disabled={exportTargetLogs.length === 0}
                title="Download open JSON (looplet.crm-timesheet-handoff/v1) for Zapier, n8n, webhooks or external ERP sync"
                onClick={handleExportJson}
              >
                <FileJson size={12} /> Open JSON
              </button>
            </div>

            <div className="xray-billable-crm-row">
              <button
                type="button"
                className="xray-billable-btn is-primary xray-billable-crm-send"
                data-testid="billable-send-looplet-crm"
                disabled={exportTargetLogs.length === 0}
                title="Send verified sessions & proof manifest to Looplet CRM (+Tools -> Billable Hours) to link Customer, Invoices & Documents"
                onClick={handleSendToLoopletCrm}
              >
                <ExternalLink size={12} /> Send to Looplet CRM (+Tools)
              </button>
              <select
                aria-label="Looplet CRM destination"
                className="xray-billable-crm-select"
                value={settings.loopletCrmEndpoint}
                onChange={(e) => updateSettings({ loopletCrmEndpoint: e.target.value })}
              >
                {DEFAULT_LOOPL_CRM_ENDPOINTS.map((ep) => (
                  <option key={ep.id} value={ep.url}>
                    {ep.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Saved Logs */}
          <div className="xray-billable-logs">
            <div className="xray-billable-logs-bar">
              <div className="xray-billable-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  data-testid="billable-tab-current"
                  aria-selected={selectedTab === "current"}
                  onClick={() => setSelectedTab("current")}
                >
                  This project ({projectLogs.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="billable-tab-customers"
                  aria-selected={selectedTab === "customers"}
                  onClick={() => setSelectedTab("customers")}
                >
                  By customer ({customerGroups.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="billable-tab-all"
                  aria-selected={selectedTab === "all"}
                  onClick={() => setSelectedTab("all")}
                >
                  All ({logs.length})
                </button>
              </div>
            </div>

            {selectedTab === "customers" ? (
              customerGroups.length === 0 ? (
                <p className="xray-billable-empty">
                  No customer totals logged yet. Stop &amp; save a session to see customer-grouped hours.
                </p>
              ) : (
                <ul className="xray-billable-log-list" data-testid="billable-customer-summary-list">
                  {customerGroups.map((group) => (
                    <li key={group.key}>
                      <div className="xray-billable-log-row">
                        <strong>{group.customerName}</strong>
                        <code>{formatBillableDuration(group.totalSec * 1000)}</code>
                      </div>
                      <small>
                        {group.projects.size} project{group.projects.size === 1 ? "" : "s"} ·{" "}
                        {group.sessions.length} session{group.sessions.length === 1 ? "" : "s"} ·{" "}
                        {group.proofCount} proof
                        {group.loopletCustomerId ? ` · CRM:${group.loopletCustomerId}` : ""}
                      </small>
                    </li>
                  ))}
                </ul>
              )
            ) : exportTargetLogs.length === 0 ? (
              <p className="xray-billable-empty">
                No completed billable sessions logged yet. Work normally and click Stop &amp; save (or pause 15m) to log a session and unlock Sheets / Excel / CRM sync.
              </p>
            ) : (
              <ul className="xray-billable-log-list">
                {exportTargetLogs.slice(0, 12).map((entry) => (
                  <li key={entry.sessionId}>
                    <div className="xray-billable-log-row">
                      <strong>
                        {entry.projectName}
                        {entry.customerName ? (
                          <span className="xray-billable-cust-tag">{entry.customerName}</span>
                        ) : null}
                      </strong>
                      <code>{formatBillableDuration(entry.durationSec * 1000)}</code>
                    </div>
                    <small>
                      {new Date(entry.startedAt).toLocaleString([], {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      · {entry.mode} · {entry.endReason.replace("-", " ")} · {entry.proofShots.length} proof
                      {entry.externalJobRef ? ` · #${entry.externalJobRef}` : ""}
                    </small>
                    {entry.proofShots.length > 0 && (
                      <div className="xray-billable-proof-strip">
                        {entry.proofShots.slice(-3).map((shot) => (
                          <img
                            key={shot.id}
                            src={shot.dataUrl}
                            alt={`Billable proof ${shot.pane} at ${shot.capturedAt}`}
                            title={`${shot.pane} · ${new Date(shot.capturedAt).toLocaleTimeString()} · ${shot.sha256.slice(0, 10)}`}
                          />
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
