import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Clock, Download, Pause, Play, Sparkles, Square, X } from "lucide-react";
import { useStudio } from "../store";
import { displayProjectName } from "../projectIdentity";
import {
  BILLABLE_IDLE_STOP_MS,
  buildBillableCsv,
  captureWorkspaceProofThumbnail,
  computeElapsedMs,
  formatBillableDuration,
  useBillableHours,
  type BillableSessionLog,
} from "./billableHoursStore";
import "./billableHours.css";

/**
 * Compact bottom-right Billable Hours pill + popover.
 * - Auto-starts on first real user action for the active project.
 * - Auto-stops & saves after 15 minutes of inactivity (trimming idle time).
 * - Click to pause/resume, stop & save, toggle concurrent multi-project Autopilot billing,
 *   capture/inspect 20-minute proof screenshots, or export per-project timesheet CSV.
 * - Can be hidden completely via Settings -> Appearance -> Billable Hours.
 */
export function BillableHoursWidget({ compact = false }: { compact?: boolean }) {
  const jobId = useStudio((s) => s.job.id);
  const jobName = useStudio((s) => displayProjectName(s.job.name));
  const pane = useStudio((s) => s.pane);

  const settings = useBillableHours((s) => s.settings);
  const activeTimers = useBillableHours((s) => s.activeTimers);
  const logs = useBillableHours((s) => s.logs);
  const recordActivity = useBillableHours((s) => s.recordActivity);
  const startTimer = useBillableHours((s) => s.startTimer);
  const togglePause = useBillableHours((s) => s.togglePause);
  const stopTimer = useBillableHours((s) => s.stopTimer);
  const attachProofShot = useBillableHours((s) => s.attachProofShot);
  const tickMaintenance = useBillableHours((s) => s.tickMaintenance);

  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [selectedLogProject, setSelectedLogProject] = useState<string>("current");
  const [proofNotice, setProofNotice] = useState<string>("");
  const rootRef = useRef<HTMLDivElement>(null);
  const lastActivitySentRef = useRef<number>(0);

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

  const currentTimer = activeTimers[jobId] ?? null;
  const allActive = useMemo(() => Object.values(activeTimers), [activeTimers]);
  const runningCount = allActive.filter((t) => t.status === "running").length;
  const currentElapsedMs = currentTimer ? computeElapsedMs(currentTimer, now) : 0;

  const filteredLogs: BillableSessionLog[] = useMemo(() => {
    if (selectedLogProject === "all") return logs;
    return logs.filter((entry) => entry.projectId === jobId);
  }, [logs, selectedLogProject, jobId]);

  const totalLoggedSecForProject = useMemo(
    () =>
      logs
        .filter((l) => l.projectId === jobId)
        .reduce((sum, l) => sum + l.durationSec, 0),
    [logs, jobId],
  );

  if (!settings.visible) return null;

  const handleCaptureNow = async () => {
    if (!currentTimer) startTimer(jobId, jobName, "manual", Date.now());
    const shot = await captureWorkspaceProofThumbnail(pane, "Manual billable proof");
    if (shot) {
      attachProofShot(jobId, shot, Date.now());
      setProofNotice(`Proof captured (${shot.sha256.slice(0, 8)})`);
      window.setTimeout(() => setProofNotice(""), 3000);
    }
  };

  const handleExportCsv = () => {
    const target = selectedLogProject === "all" ? logs : filteredLogs;
    if (target.length === 0) return;
    const csv = buildBillableCsv(target);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `xray-billable-hours-${selectedLogProject === "all" ? "all-projects" : jobId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusKind = !currentTimer
    ? "idle"
    : currentTimer.status === "paused"
      ? "paused"
      : currentTimer.mode === "autopilot"
        ? "autopilot"
        : "running";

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
        title={`Billable hours for ${jobName} · auto-stops after ${BILLABLE_IDLE_STOP_MS / 60000}m idle · click to pause, stop or view logs`}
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
            <div>
              <strong>Billable hours</strong>
              <small>{jobName}</small>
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
                onClick={() => stopTimer(jobId, "manual-stop", Date.now())}
              >
                <Square size={12} /> Stop &amp; save
              </button>
              {settings.allowConcurrentAutopilot && (
                <button
                  type="button"
                  className={`xray-billable-btn${currentTimer?.mode === "autopilot" ? " is-autopilot" : ""}`}
                  data-testid="billable-autopilot-btn"
                  title="Keep billing this project in parallel while working on other/duplicate projects"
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
              Auto-stops after 15m idle · Proof shot every 20m ({currentTimer?.proofShots.length ?? 0} in session) · Saved total: {formatBillableDuration(totalLoggedSecForProject * 1000)}
            </p>
            {proofNotice && <p className="xray-billable-notice" role="status">{proofNotice}</p>}
          </div>

          {allActive.length > 1 && (
            <div className="xray-billable-concurrent">
              <strong>Active concurrent projects ({allActive.length})</strong>
              <ul>
                {allActive.map((t) => (
                  <li key={t.projectId}>
                    <span>
                      {t.projectName} <em>({t.mode})</em>
                    </span>
                    <code>{formatBillableDuration(computeElapsedMs(t, now))}</code>
                    <button type="button" onClick={() => stopTimer(t.projectId, "manual-stop", Date.now())}>
                      Stop
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="xray-billable-logs">
            <div className="xray-billable-logs-bar">
              <div className="xray-billable-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedLogProject === "current"}
                  onClick={() => setSelectedLogProject("current")}
                >
                  This project ({logs.filter((l) => l.projectId === jobId).length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedLogProject === "all"}
                  onClick={() => setSelectedLogProject("all")}
                >
                  All projects ({logs.length})
                </button>
              </div>
              <button
                type="button"
                className="xray-billable-export"
                disabled={filteredLogs.length === 0}
                onClick={handleExportCsv}
              >
                <Download size={12} /> CSV
              </button>
            </div>

            {filteredLogs.length === 0 ? (
              <p className="xray-billable-empty">
                No completed billable sessions logged yet. Work normally and click Stop &amp; save (or pause 15m) to log a session.
              </p>
            ) : (
              <ul className="xray-billable-log-list">
                {filteredLogs.slice(0, 12).map((entry) => (
                  <li key={entry.sessionId}>
                    <div className="xray-billable-log-row">
                      <strong>{entry.projectName}</strong>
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
