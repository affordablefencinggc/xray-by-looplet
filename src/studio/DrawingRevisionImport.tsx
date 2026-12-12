import { useState } from "react";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { useImportState } from "./importProgress";
import { pdfLabels, shortRevisionLabel, type PdfRevisionRequest } from "./pdfRevision.ts";
import { useReadOnlyWindow } from "./persistence/readOnlyWindow";
import { sourceDrawingRevisionStatus } from "./sourceDrawingRevisionStatus.ts";
import { useStudio } from "./store";

function useCurrentRevision() {
  const job = useStudio(state => state.job);
  const source = job.documents.find(d => d.id === job.activeDocumentId);
  const drawing = job.sourceDrawingRegister?.drawings.find(d => d.revisions.some(r => r.documentId === source?.id));
  const issue = drawing?.revisions.find(r => r.documentId === source?.id);
  if (!drawing || !issue || !source || issue.sourceSha256 !== source.sha256) return null;
  const status = sourceDrawingRevisionStatus(drawing, source.id);
  const number = drawing.drawingNumber || drawing.title;
  const label = issue.revisionLabel ? " · Rev " + shortRevisionLabel(issue.revisionLabel) : "";
  return { job, drawing, source, issue, status, title: number + label };
}

export function DrawingRevisionCaption() {
  const current = useCurrentRevision();
  if (!current) return null;
  return <div style={{ overflowWrap: "anywhere" }}>
    <strong>{current.title}</strong> · {current.status === "current" ? "Current" :
      current.status === "superseded" ? "Superseded · Open the current PDF from Project" : "Check the drawing register in Project"}
  </div>;
}

// SheetsPane keys this control by project, document and job revision. A change closes
// the form, and the same identifiers travel with the file through asynchronous checks.
export function DrawingRevisionImport({ onImport }: { onImport: (files: File[], revision: PdfRevisionRequest) => void }) {
  const current = useCurrentRevision();
  const busy = useImportState()?.phase;
  const readOnly = useReadOnlyWindow();
  const ready = useStudio(s => s.persistenceHydrated && !s.persistenceRecoveryBlocked &&
    !s.projectWriteStale && s.assetReadiness.document.state === "ready");
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [confirmedNumber, setConfirmedNumber] = useState(false);
  const close = () => { setOpen(false); setFile(null); setLabel(""); setConfirmedNumber(false); };
  const enabled = current?.status === "current" && ready && !readOnly && busy !== "working" && busy !== "saving";
  const normalized = shortRevisionLabel(label);
  const duplicate = normalized && current?.drawing.revisions.some(r =>
    shortRevisionLabel(r.revisionLabel ?? "").toLowerCase() === normalized.toLowerCase());
  const suggestion = file && pdfLabels(file.name);
  const differentNumber = suggestion?.number && current?.drawing.drawingNumber &&
    suggestion.number.toUpperCase() !== current.drawing.drawingNumber.toUpperCase();
  const validPdf = file && /\.pdf$/i.test(file.name);
  const canSubmit = enabled && validPdf && normalized && !duplicate && (!differentNumber || confirmedNumber);
  return <>
    <button type="button" className="pill" style={{ minHeight: 44 }} disabled={!enabled} onClick={() => setOpen(true)}
      title={enabled ? "Add the next PDF revision of this drawing" : "Open the current, confirmed PDF in an editable project"}>
      Add revision
    </button>
    {open && current && <div onDragOver={event => event.stopPropagation()} onDrop={event => event.stopPropagation()}>
      <WorkspaceDialog title="Add revision" onClose={close}>
        <form className="project-menu-content" style={{ gridTemplateColumns: "minmax(0, 1fr)", overflowWrap: "anywhere" }}
          onSubmit={event => {
            event.preventDefault();
            if (!canSubmit || !file) return;
            onImport([file], {
              projectId: current.job.id, jobRevision: current.job.revision, drawingId: current.drawing.id,
              supersedesDocumentId: current.source.id, sourceSha256: current.issue.sourceSha256, revisionLabel: normalized,
            });
            close();
          }}>
          <p>This PDF will supersede <strong>{current.title}</strong> ({current.source.name}) in <strong>{current.job.name}</strong>.
            {" "}For a separate plan, use Add drawing.</p>
          <label className="grid gap-2">New revision PDF
            <input type="file" accept=".pdf,application/pdf" required data-testid="revision-pdf-input"
              aria-label="New revision PDF" className="file:min-h-[44px] file:px-3 file:mr-2 file:rounded-md file:border"
              style={{ minHeight: 44, minWidth: 0, maxWidth: "100%" }} onChange={event => {
                const next = event.currentTarget.files?.[0] ?? null;
                setFile(next);
                setLabel(next ? pdfLabels(next.name).label ?? "" : "");
                setConfirmedNumber(false);
              }} />
          </label>
          {file && !validPdf && <p role="alert">Choose a PDF file.</p>}
          {file && validPdf && <p>Selected <strong>{file.name}</strong></p>}
          {differentNumber && <label style={{ minHeight: 44 }}><input type="checkbox" checked={confirmedNumber}
            onChange={event => setConfirmedNumber(event.currentTarget.checked)} /> The filename says {suggestion?.number}.
            {" "}I confirm this is a revision of {current.drawing.drawingNumber}.</label>}
          <label className="grid gap-2">New revision label
            <input aria-label="New revision label" type="text" value={label} required maxLength={80}
              placeholder="e.g. B" style={{ minHeight: 44, minWidth: 0 }} onChange={event => setLabel(event.currentTarget.value)} />
          </label>
          {duplicate && <p role="alert">That revision label is already in use on this drawing.</p>}
          <p>Open earlier PDFs and their measurements from Project. Set the scale and measure again on this revision.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="pill" style={{ minHeight: 44 }} onClick={close}>Cancel</button>
            <button type="submit" className="pill" style={{ minHeight: 44 }} disabled={!canSubmit}>Make revision current</button>
          </div>
        </form>
      </WorkspaceDialog>
    </div>}
  </>;
}
