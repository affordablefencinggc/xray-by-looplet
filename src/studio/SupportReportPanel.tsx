import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { useStudio } from "./store";
import { useAssistantConnection } from "./assistant/session";
import { useAssistantProvider } from "./assistant/provider";
import { usePermissions } from "./assistant/permissions";
import { readExecutionBudget } from "./assistant/executionBudget";
import { readChatArchive, type ChatArchive } from "./assistant/chatHistory";
import { readRegistry } from "./projectRegistry";
import type { DiagnosticEntry } from "./diagnosticsBuffer";
import {
  SUPPORT_REPORT_EXCLUDES,
  buildSupportReport,
  collectPrivateTexts,
  readBuildIdentity,
  sealSupportReport,
  supportTicketFor,
  supportTicketId,
} from "./supportReport";
import { addSupportTicket, readSupportTickets, resolveSupportTicket, type TicketList } from "./supportTickets";
import "./supportReport.css";

type Outcome = { kind: "done" | "error"; text: string; ticketId?: string };

const storage = () => (typeof localStorage === "undefined" ? null : localStorage);
const tickets = (): TicketList => readSupportTickets(storage());
const kilobytes = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

/**
 * U-14, Z-11: Diagnostics > Report a problem. One short form and one download: the person says what went wrong, the app writes a
 * support report file (this browser, this build, the workspace state, the errors on screen, this session's log, the recovery steps)
 * with every credential shape and every private text removed, downloads it, and records a ticket on this device that names the file by
 * SHA-256. Nothing is sent from here.
 */
export function SupportReportPanel({ entries }: { entries: readonly DiagnosticEntry[] }) {
  const [whatHappened, setWhatHappened] = useState("");
  const [steps, setSteps] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [list, setList] = useState<TicketList>(tickets);
  const outcomeLine = useRef<HTMLParagraphElement>(null);
  useEffect(() => setList(tickets()), []);
  // After a report, bring its outcome and the new ticket's recovery steps into view inside the drawer.
  useEffect(() => { if (outcome) outcomeLine.current?.scrollIntoView({ block: "start" }); }, [outcome]);

  async function makeReport() {
    setBusy(true);
    setOutcome(null);
    try {
      const state = useStudio.getState(), connection = useAssistantConnection.getState(), now = new Date();
      let archive: ChatArchive | null = null, chatChecked = true;
      try { archive = await readChatArchive(state.job.id); } catch { chatChecked = false; }
      const task = archive?.threads.find((thread) => thread.id === archive?.activeId) ?? null;
      const report = buildSupportReport({
        ticketId: supportTicketId(now, crypto.getRandomValues(new Uint8Array(3))),
        createdAt: now.toISOString(),
        build: readBuildIdentity(import.meta.env),
        environment: {
          userAgent: navigator.userAgent, platform: navigator.platform, language: navigator.language,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, viewport: { width: innerWidth, height: innerHeight },
          devicePixelRatio, online: navigator.onLine,
        },
        workspace: {
          projectId: state.job.id, projectRevision: state.job.revision, pane: state.pane, sheet: state.sheet,
          hydration: state.hydrationStatus, recoveryBlocked: state.persistenceRecoveryBlocked, documentReadiness: state.assetReadiness.document.state,
          documents: state.job.documents.map((d) => ({ id: d.id, kind: d.kind, pageCount: d.pageCount, sha256: d.sha256, name: d.name })),
          photoCount: state.job.photos.length,
          errors: {
            "Import error": state.documentError, "Persistence error": state.persistenceError, "Photo error": state.photoError,
            "Trace error": state.traceError, "Calibration error": state.calibrationError, "Quantity persistence error": state.bomPersistenceError,
            "Source error": /missing|corrupt|mismatch|unavailable/i.test(state.assetReadiness.document.state) ? state.assetReadiness.document.message : null,
          },
        },
        assistant: {
          provider: useAssistantProvider.getState().provider, connected: connection.connected, toolCount: connection.names.length,
          connectionError: connection.error, permissionMode: usePermissions.getState().mode, execution: readExecutionBudget(storage()),
          chatError: task?.error ?? null,
          task: task?.workPacket ? { id: task.workPacket.id, state: task.workPacket.state, nextAction: task.workPacket.nextAction, sequence: task.workPacket.sequence } : null,
        },
        sessionLog: entries,
        chatChecked,
        privateTexts: [
          state.planName ?? "", state.activePlanBinary?.name ?? "",
          ...collectPrivateTexts(state.job, readRegistry(localStorage).entries.map((entry) => entry.name), archive),
        ],
        person: { whatHappened, steps },
      });
      const sealed = await sealSupportReport(report);
      const url = URL.createObjectURL(new Blob([sealed.text], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = sealed.fileName;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      const recorded = addSupportTicket(localStorage, supportTicketFor(report, sealed));
      setList(tickets());
      setOutcome(recorded.ok
        ? { kind: "done", ticketId: report.ticket.id, text: `Downloaded ${sealed.fileName} (${kilobytes(sealed.bytes)}). Send that file to support and quote ticket ${report.ticket.id}. The steps below are what the app recommends now.` }
        : { kind: "error", ticketId: report.ticket.id, text: `Downloaded ${sealed.fileName}, but the ticket could not be recorded on this device: ${recorded.reason}` });
      if (recorded.ok) { setWhatHappened(""); setSteps(""); }
    } catch (error) {
      setOutcome({ kind: "error", text: `The support report could not be made: ${error instanceof Error ? error.message : String(error)}. Nothing was downloaded.` });
    } finally {
      setBusy(false);
    }
  }

  function resolve(id: string) {
    const result = resolveSupportTicket(localStorage, id, new Date().toISOString());
    if (!result.ok) setOutcome({ kind: "error", text: result.reason });
    setList(tickets());
  }

  return (
    <div className="support-report" data-testid="support-report">
      <p className="support-report-lead">
        Stuck? Say what went wrong and download a support report to send to support. It is a file on this device: nothing is sent from here.
      </p>
      <form onSubmit={(event) => { event.preventDefault(); void makeReport(); }}>
        <label>
          What went wrong
          <textarea value={whatHappened} maxLength={2000} rows={2} onChange={(event) => setWhatHappened(event.target.value)} />
        </label>
        <label>
          What you were doing just before (optional)
          <textarea value={steps} maxLength={2000} rows={2} onChange={(event) => setSteps(event.target.value)} />
        </label>
        <details>
          <summary>What the report leaves out</summary>
          <ul>{SUPPORT_REPORT_EXCLUDES.map((line) => <li key={line}>{line}</li>)}</ul>
        </details>
        <button type="submit" className="support-report-download" disabled={busy}>
          <Download size={13} aria-hidden="true" />
          {busy ? "Making the report…" : "Download support report"}
        </button>
      </form>
      {outcome && <p ref={outcomeLine} role="status" className="support-report-outcome" data-outcome={outcome.kind}>{outcome.text}</p>}
      <h4>Support tickets on this device</h4>
      {!list.readable ? (
        <p className="support-report-outcome" data-outcome="error">{list.reason}</p>
      ) : list.tickets.length === 0 ? (
        <p className="support-report-empty">No support reports made on this device.</p>
      ) : (
        <ol className="support-tickets" aria-label="Support tickets on this device">
          {list.tickets.map((ticket) => (
            <li key={ticket.id} data-ticket-id={ticket.id} data-ticket-status={ticket.status}>
              <div className="support-ticket-head">
                <strong>{ticket.id}</strong>
                <span>{ticket.status === "open" ? "Open" : "Resolved"}</span>
                <time dateTime={ticket.createdAt}>{new Date(ticket.createdAt).toLocaleString()}</time>
              </div>
              <dl>
                <div><dt>Build</dt><dd data-ticket-build>{ticket.build.label}</dd></div>
                <div><dt>Report</dt><dd>{ticket.reportFile} · {kilobytes(ticket.reportBytes)}</dd></div>
                <div><dt>SHA-256</dt><dd><code data-ticket-sha256>{ticket.reportSha256}</code></dd></div>
                <div><dt>Recorded</dt><dd>{ticket.failures.length ? ticket.failures.join(", ") : "No failure was showing"}</dd></div>
              </dl>
              <details open={ticket.id === outcome?.ticketId}>
                <summary>Recovery steps ({ticket.recovery.length})</summary>
                <ol data-ticket-recovery>{ticket.recovery.map((step) => <li key={step}>{step}</li>)}</ol>
              </details>
              {ticket.status === "open"
                ? <button type="button" onClick={() => resolve(ticket.id)}>Mark resolved</button>
                : <span className="support-ticket-resolved">Resolved {ticket.resolvedAt ? new Date(ticket.resolvedAt).toLocaleString() : ""}</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
