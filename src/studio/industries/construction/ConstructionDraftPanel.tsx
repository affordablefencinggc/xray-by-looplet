import { useId, useState } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel";
import { ConstructionDraftResult } from "./ConstructionDraftResult.tsx";
import {
  createEmptyConstructionDrawing,
  createEmptyConstructionAsBuiltRedline,
  createEmptyConstructionClaim,
  createEmptyConstructionClaimItem,
  createEmptyConstructionClaimLine,
  createEmptyConstructionDeliveryDocket,
  createEmptyConstructionDeliveryDocketLine,
  createEmptyConstructionDeliveryInvoice,
  createEmptyConstructionDeliveryInvoiceLine,
  createEmptyConstructionDeliveryReturn,
  createEmptyConstructionDeliveryReturnLine,
  createEmptyConstructionDeliveryOrder,
  createEmptyConstructionDeliveryOrderLine,
  createEmptyConstructionAsBuiltSource,
  createEmptyConstructionItpStep,
  createEmptyConstructionOfflineBundled,
  createEmptyConstructionOfflineExpected,
  createEmptyConstructionOfflineRequired,
  createEmptyConstructionDsrAttachment,
  createEmptyConstructionDsrLabour,
  createEmptyConstructionDsrPlant,
  createEmptyConstructionDsrReport,
  createEmptyConstructionDsrWork,
  createEmptyConstructionPunchEvidence,
  createEmptyConstructionPunchTask,
  createEmptyConstructionReview,
  createEmptyConstructionSyncPush,
  createEmptyConstructionSyncServer,
  createEmptyConstructionTwChartPoint,
  createEmptyConstructionTwCrane,
  createEmptyConstructionTwItem,
  createEmptyConstructionTwLift,
  createEmptyConstructionSafetyObservation,
  createEmptyConstructionSafetyPermit,
  createEmptyConstructionSafetyWork,
  createEmptyConstructionTimesheetEntry,
  createEmptyConstructionTimesheetOutput,
  createEmptyConstructionRfi,
  createEmptyConstructionSubmission,
  createEmptyConstructionSubmittal,
  evaluateConstructionForm,
  offlineProjectItems,
  type ConstructionForm,
} from "./constructionForm.ts";
import { EMPTY_PROJECT_RECORDS, projectRevisionLabel } from "../projectRecords.ts";
import { FIELD_COPY_MAX_BYTES, bringBackFieldCopy, fieldExchangeSentence, fieldKeptStateText, fieldSectionDifferences, openFieldCopy, parseFieldCopyFile, resolveFieldConflict, saveFieldCopy } from "./fieldCopies.ts";
import { fieldSectionLabel } from "./fieldSections.ts";

/** Hands the person a file to keep or carry to another device. */
function downloadText(text: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = fileName; anchor.rel = "noopener";
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ConstructionDraftPanel({ value, onChange, disabled, projectId, projectName, projectRecords, openSourceDocument, checkDeviceCopies }: IndustryDraftPanelProps<ConstructionForm>) {
  const records = projectRecords ?? EMPTY_PROJECT_RECORDS;
  const registered = records.drawings.flatMap((drawing) => drawing.revisions.map((revision) => ({ drawing, revision })));
  const takeoffItems = records.takeoff?.items ?? [];
  const supportingDocuments = records.supportingDocuments;
  const photos = records.photos;
  const storedPhoto = (photoId: string) => photoId === "" ? null : photos.find((candidate) => candidate.photoId === photoId) ?? null;
  const prefix = useId();
  const [openError, setOpenError] = useState("");
  const [deviceChecking, setDeviceChecking] = useState(false);
  // F-14: field copies travel between devices as files; the outcome of each exchange is said here.
  const [fieldBusy, setFieldBusy] = useState(false);
  const [fieldMessage, setFieldMessage] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [jurisdiction, setJurisdiction] = useState<"AU" | "NZ">("AU");
  const fieldFailed = (failure: unknown) => setFieldError(failure instanceof Error ? failure.message : "The field copy could not be read.");
  const saveCopy = () => {
    if (!projectId || fieldBusy) return;
    setFieldBusy(true); setFieldError(""); setFieldMessage("");
    saveFieldCopy(value, { projectId, projectName: projectName ?? "", now: new Date().toISOString() })
      .then(({ file, text, form }) => {
        const stamp = (file.kind === "field-copy" ? file.takenAt : file.returnedAt).slice(0, 16).replace(/[^0-9]/g, "");
        const base = (projectName ?? "").replace(/[^a-zA-Z0-9 _-]/g, "_").slice(0, 80) || "Worksheet";
        downloadText(text, `${base} ${file.kind === "field-copy" ? "field copy" : "field copy return"} ${stamp}.xray-field-copy.json`);
        change(form);
        setFieldMessage(file.kind === "field-copy"
          ? `Field copy saved as a file from ${file.takenBy}. Open it on the other device with Open a copy from another device.`
          : `Return saved as a file from ${file.returnedBy}. Bring it back on ${file.takenBy} with Open a copy from another device.`);
      })
      .catch(fieldFailed)
      .finally(() => setFieldBusy(false));
  };
  const openCopy = (file: File) => {
    if (!projectId || fieldBusy) return;
    if (file.size > FIELD_COPY_MAX_BYTES) { setFieldError("This file is not a worksheet field copy: it is larger than a worksheet can be."); return; }
    setFieldBusy(true); setFieldError(""); setFieldMessage("");
    file.text()
      .then(async (text) => {
        const parsed = parseFieldCopyFile(text, projectId);
        const now = new Date().toISOString();
        const outcome = parsed.kind === "field-copy" ? await openFieldCopy(value, parsed, { now }) : await bringBackFieldCopy(value, parsed, { now });
        change(outcome.form);
        setFieldMessage(fieldExchangeSentence(outcome.exchange));
      })
      .catch(fieldFailed)
      .finally(() => setFieldBusy(false));
  };
  const chooseVersion = (keptId: string, choice: "this-device" | "field-copy") => {
    setFieldError("");
    try {
      const entry = value.fieldKept.find((candidate) => candidate.keptId === keptId);
      change(resolveFieldConflict(value, keptId, choice, new Date().toISOString()));
      setFieldMessage(`${fieldSectionLabel(entry?.sectionId ?? "")}: ${choice === "field-copy" ? "the field copy's version is now in the worksheet; this device's is kept" : "this device's version stays; the field copy's is kept"} in the kept copies.`);
    } catch (failure) { fieldFailed(failure); }
  };
  const awaitingConflicts = value.fieldKept.filter((entry) => entry.state === "awaiting-review");
  const thisDevice = value.fieldDeviceName.trim() || "this device";
  const offlineItems = offlineProjectItems(records);
  const checkDevice = () => {
    if (!checkDeviceCopies || deviceChecking) return;
    setDeviceChecking(true);
    checkDeviceCopies(offlineItems.map((item) => item.documentId))
      .then((copies) => change({ ...value, offlineDeviceCopies: copies, offlineDeviceCheckedAt: new Date().toISOString() }))
      .catch((failure: unknown) => setOpenError(failure instanceof Error ? failure.message : "This device's storage could not be read."))
      .finally(() => setDeviceChecking(false));
  };
  const openIssue = (documentId: string) => {
    if (!openSourceDocument) return;
    setOpenError("");
    Promise.resolve(openSourceDocument(documentId)).catch((failure: unknown) => setOpenError(failure instanceof Error ? failure.message : "That drawing issue could not be opened in Measure."));
  };
  // Any edit clears the calculated flag, so a result never stays on screen after its inputs change.
  const change = (next: ConstructionForm) => { onChange({ ...next, calculated: false }); };
  const evaluation = value.calculated ? evaluateConstructionForm(value, records) : null;

  const textField = (id: string, label: string, current: string, set: (next: string) => void) => (
    <label htmlFor={`${prefix}-${id}`} key={id}>{label}<input id={`${prefix}-${id}`} value={current} onChange={event => set(event.target.value)} /></label>
  );

  return <form className="industry-form" data-construction-worksheet="true" onSubmit={event => {
    event.preventDefault();
    if (disabled) return;
    onChange({ ...value, calculated: true });
  }}>
    <p className="industry-note">Construction draft. Enter your records as they stand. Nothing here approves a response, releases work or replaces the project's own register.</p>
    <p className="industry-note">{records.drawings.length > 0 ? `An RFI can be linked to one of the ${records.drawings.length} ${records.drawings.length === 1 ? "drawing" : "drawings"} in this project's drawing register; the register then decides that drawing's current issue. Other values are the ones you type.` : "This project's drawing register is empty, so RFIs name their drawing and revision as typed. Register drawings under Project to link them."} Dates are YYYY-MM-DD.</p>
    <div className="industry-result" data-construction-jurisdiction-aid={jurisdiction}>
      <div className="industry-fields">
        <label htmlFor={`${prefix}-jurisdiction`}>
          Construction jurisdiction reference
          <select
            id={`${prefix}-jurisdiction`}
            aria-label="Construction jurisdiction reference"
            value={jurisdiction}
            onChange={event => setJurisdiction(event.target.value === "NZ" ? "NZ" : "AU")}
          >
            <option value="AU">Australia (AS 4000:1997 · State SOP · NCC 2022 Inspections)</option>
            <option value="NZ">New Zealand (NZS 3910:2023 · CCA 2002 · BCA PS3/PS4)</option>
          </select>
        </label>
      </div>
      {jurisdiction === "AU" ? (
        <p className="industry-note">
          Reference aid only (Australia) — does not certify work, release hold points, or determine statutory entitlements. Criteria: AS 4000:1997 (Australia) / AS 2124:1992 (Australia), State Security of Payment (SOP) Acts (e.g. BIF Act 2017 QLD, SOP Act 1999 NSW), NCC 2022 Mandatory Stage Inspections (Australia), AS 2550.1:2011 &amp; AS 2550.5:2019 (Australia) cranes, AS 3610.1:2018 (Australia) formwork, and State WHS Regulations. ITP hold points and occupancy require release by a Registered Certifier / Building Surveyor or RPEQ.
        </p>
      ) : (
        <p className="industry-note">
          Reference aid only (New Zealand) — does not certify work, release hold points, or determine statutory entitlements. Criteria: NZS 3910:2023 (New Zealand), Construction Contracts Act 2002 (New Zealand), NZBC Territorial Authority / BCA Mandatory Inspections (New Zealand), Health and Safety at Work Act 2015 (New Zealand), and Approved Code of Practice for Cranes (New Zealand). ITP hold points and final sign-off require LBP Record of Work and CPEng Producer Statements (PS3 Construction / PS4 Construction Review) submitted to the New Zealand BCA.
        </p>
      )}
    </div>

    <fieldset disabled={disabled}>
      <legend>RFI register</legend>
      <p className="industry-note">Link each RFI to the drawing issue it is about in the project's drawing register, or type the drawing and revision. For a typed drawing that is not in the register, list its current revision here. The check flags a question on a superseded revision, dates out of order and open questions past their due date.</p>
      {openError && <p className="industry-error" role="alert">{openError}</p>}
      {textField("rfi-asof", "RFI as-of date", value.asOf, next => change({ ...value, asOf: next }))}
      {value.currentRevisions.map((entry, index) => <fieldset key={index}>
        <legend>Current drawing {index + 1}</legend>
        <div className="industry-fields">
          {textField(`cd-${index}-id`, "Current drawing", entry.drawingId, next => change({ ...value, currentRevisions: value.currentRevisions.map((row, i) => i === index ? { ...row, drawingId: next } : row) }))}
          {textField(`cd-${index}-rev`, "Current drawing revision", entry.revision, next => change({ ...value, currentRevisions: value.currentRevisions.map((row, i) => i === index ? { ...row, revision: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, currentRevisions: value.currentRevisions.filter((_, i) => i !== index) })}>Remove current drawing {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.currentRevisions.length >= 2000} onClick={() => change({ ...value, currentRevisions: [...value.currentRevisions, createEmptyConstructionDrawing()] })}>Add current drawing</button></div>
      {value.rfis.map((entry, index) => {
        const setRfi = (patch: Partial<typeof entry>) => change({ ...value, rfis: value.rfis.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>RFI {index + 1}</legend>
          <div className="industry-fields">
            {textField(`rfi-${index}-id`, "RFI", entry.rfiId, next => setRfi({ rfiId: next }))}
            {textField(`rfi-${index}-subject`, "RFI subject", entry.subject, next => setRfi({ subject: next }))}
            {textField(`rfi-${index}-by`, "RFI raised by", entry.raisedBy, next => setRfi({ raisedBy: next }))}
            {textField(`rfi-${index}-on`, "RFI raised date", entry.raisedOn, next => setRfi({ raisedOn: next }))}
          </div>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-rfi-${index}-link`}>RFI project drawing issue<select id={`${prefix}-rfi-${index}-link`} aria-label="RFI project drawing issue" value={entry.sourceDocumentId} onChange={event => {
              const picked = registered.find((option) => option.revision.documentId === event.target.value);
              setRfi(picked ? { sourceDocumentId: picked.revision.documentId, drawingId: picked.drawing.label, drawingRevision: projectRevisionLabel(picked.revision) } : { sourceDocumentId: "" });
            }}>
              <option value="">Typed below (not in the project's drawing register)</option>
              {entry.sourceDocumentId !== "" && !registered.some((option) => option.revision.documentId === entry.sourceDocumentId) && <option value={entry.sourceDocumentId}>No longer in the register ({entry.drawingId} {entry.drawingRevision})</option>}
              {registered.map(({ drawing, revision }) => <option key={revision.documentId} value={revision.documentId}>{drawing.label} revision {projectRevisionLabel(revision)} ({revision.status === "current" ? "current" : revision.status === "superseded" ? "superseded" : "needs review"}){revision.fileName ? ` - ${revision.fileName}` : ""}</option>)}
            </select></label>
            {entry.sourceDocumentId !== "" && registered.some((option) => option.revision.documentId === entry.sourceDocumentId) && openSourceDocument && <button type="button" onClick={() => openIssue(entry.sourceDocumentId)}>Open RFI {index + 1} drawing issue in Measure</button>}
          </div>
          <div className="industry-fields">
            {entry.sourceDocumentId !== "" ? <p className="industry-note" data-rfi-linked={entry.sourceDocumentId}>Drawing {entry.drawingId} revision {entry.drawingRevision}, linked to the project's drawing register.</p> : <>
            {textField(`rfi-${index}-dwg`, "RFI drawing", entry.drawingId, next => setRfi({ drawingId: next }))}
            {textField(`rfi-${index}-rev`, "RFI drawing revision", entry.drawingRevision, next => setRfi({ drawingRevision: next }))}</>}
            {textField(`rfi-${index}-due`, "RFI due date (optional)", entry.dueOn, next => setRfi({ dueOn: next }))}
            <label htmlFor={`${prefix}-rfi-${index}-status`}>RFI status<select aria-label="RFI status" id={`${prefix}-rfi-${index}-status`} value={entry.status} onChange={event => setRfi({ status: event.target.value === "closed" ? "closed" : event.target.value === "answered" ? "answered" : "open" })}><option value="open">Open</option><option value="answered">Answered</option><option value="closed">Closed</option></select></label>
          </div>
          <div className="industry-fields">
            {textField(`rfi-${index}-ansby`, "RFI answered by", entry.answeredBy, next => setRfi({ answeredBy: next }))}
            {textField(`rfi-${index}-anson`, "RFI answered date", entry.answeredOn, next => setRfi({ answeredOn: next }))}
            {textField(`rfi-${index}-resp`, "RFI response", entry.responseText, next => setRfi({ responseText: next }))}
            {textField(`rfi-${index}-closed`, "RFI closed date", entry.closedOn, next => setRfi({ closedOn: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, rfis: value.rfis.filter((_, i) => i !== index) })}>Remove RFI {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.rfis.length >= 5000} onClick={() => change({ ...value, rfis: [...value.rfis, createEmptyConstructionRfi()] })}>Add RFI</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Submittal register</legend>
      <p className="industry-note" data-submittal-files-note="true">{supportingDocuments.length > 0 ? `A submission's file can be one of the ${supportingDocuments.length} ${supportingDocuments.length === 1 ? "document" : "documents"} in this project's supporting documents; it is then compared by that file's own fingerprint.` : "Add submitted files under Project, Supporting documents, to compare submissions by the files themselves; otherwise type each file's SHA-256."}</p>
      <p className="industry-note">List each submittal with its review route in order (names separated by commas), then each submission with its revision number (0 for the first) and the SHA-256 fingerprint of the file, then each review. The check flags a resubmission with an unchanged file, reviews out of order and reviews dated before the submission.</p>
      {textField("sub-asof", "Submittal as-of date", value.submittalAsOf, next => change({ ...value, submittalAsOf: next }))}
      {value.submittals.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, submittals: value.submittals.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Submittal {index + 1}</legend>
          <div className="industry-fields">
            {textField(`st-${index}-id`, "Submittal", entry.submittalId, next => setItem({ submittalId: next }))}
            {textField(`st-${index}-title`, "Submittal title", entry.title, next => setItem({ title: next }))}
            {textField(`st-${index}-route`, "Submittal review route", entry.reviewRoute, next => setItem({ reviewRoute: next }))}
            {textField(`st-${index}-due`, "Submittal review due date (optional)", entry.reviewDueOn, next => setItem({ reviewDueOn: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, submittals: value.submittals.filter((_, i) => i !== index) })}>Remove submittal {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.submittals.length >= 2000} onClick={() => change({ ...value, submittals: [...value.submittals, createEmptyConstructionSubmittal()] })}>Add submittal</button></div>
      {value.submissions.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, submissions: value.submissions.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Submission {index + 1}</legend>
          <div className="industry-fields">
            {textField(`sm-${index}-id`, "Submission submittal", entry.submittalId, next => setItem({ submittalId: next }))}
            {textField(`sm-${index}-rev`, "Submission revision", entry.revisionNumber, next => setItem({ revisionNumber: next }))}
            {textField(`sm-${index}-on`, "Submission submitted date", entry.submittedOn, next => setItem({ submittedOn: next }))}
            <label htmlFor={`${prefix}-sm-${index}-file`}>Submission file<select id={`${prefix}-sm-${index}-file`} aria-label="Submission file" value={entry.supportingEntryId} onChange={event => {
              const picked = supportingDocuments.find((candidate) => candidate.entryId === event.target.value);
              setItem(picked ? { supportingEntryId: picked.entryId, fileSha256: picked.sha256 } : { supportingEntryId: "" });
            }}>
              <option value="">Typed fingerprint (not a project file)</option>
              {entry.supportingEntryId !== "" && !supportingDocuments.some((candidate) => candidate.entryId === entry.supportingEntryId) && <option value={entry.supportingEntryId}>A file no longer in the project</option>}
              {supportingDocuments.map((candidate) => <option key={candidate.entryId} value={candidate.entryId}>{candidate.title}{candidate.fileName ? ` - ${candidate.fileName}` : ""}</option>)}
            </select></label>
            {supportingDocuments.some((candidate) => candidate.entryId === entry.supportingEntryId)
              ? <p className="industry-note" data-submission-file={entry.supportingEntryId}>File {supportingDocuments.find((candidate) => candidate.entryId === entry.supportingEntryId)!.fileName ?? "in the project"}, fingerprint {entry.fileSha256.slice(0, 12)}..., from the project's supporting documents.</p>
              : textField(`sm-${index}-hash`, "Submission file fingerprint (SHA-256)", entry.fileSha256, next => setItem({ fileSha256: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, submissions: value.submissions.filter((_, i) => i !== index) })}>Remove submission {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.submissions.length >= 10000} onClick={() => change({ ...value, submissions: [...value.submissions, createEmptyConstructionSubmission()] })}>Add submission</button></div>
      {value.reviews.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, reviews: value.reviews.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Review {index + 1}</legend>
          <div className="industry-fields">
            {textField(`rv-${index}-id`, "Review submittal", entry.submittalId, next => setItem({ submittalId: next }))}
            {textField(`rv-${index}-rev`, "Review revision", entry.revisionNumber, next => setItem({ revisionNumber: next }))}
            {textField(`rv-${index}-who`, "Reviewer", entry.reviewer, next => setItem({ reviewer: next }))}
            {textField(`rv-${index}-on`, "Review date", entry.reviewedOn, next => setItem({ reviewedOn: next }))}
            <label htmlFor={`${prefix}-rv-${index}-outcome`}>Review outcome<select aria-label="Review outcome" id={`${prefix}-rv-${index}-outcome`} value={entry.outcome} onChange={event => setItem({ outcome: (["approved", "approved-as-noted", "revise-and-resubmit", "rejected"] as const).find((o) => o === event.target.value) ?? "approved" })}><option value="approved">Approved</option><option value="approved-as-noted">Approved as noted</option><option value="revise-and-resubmit">Revise and resubmit</option><option value="rejected">Rejected</option></select></label>
          </div>
          <button type="button" onClick={() => change({ ...value, reviews: value.reviews.filter((_, i) => i !== index) })}>Remove review {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.reviews.length >= 50000} onClick={() => change({ ...value, reviews: [...value.reviews, createEmptyConstructionReview()] })}>Add review</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Inspection test plan</legend>
      <p className="industry-note">Give the plan, the people allowed to release a hold point (separated by commas), then each step in order. A hold point blocks every later step until it is completed and released by one of those people. Times need their time zone, like 2026-10-20T09:30:00+10:00.</p>
      <p className="industry-note" data-itp-record-note="true">A hold point's release can rest on an inspection record in this project's supporting documents. It then counts only while that record is confirmed current there and its file is unchanged; otherwise later work is held.</p>
      {textField("itp-plan", "Inspection plan", value.itpPlanId, next => change({ ...value, itpPlanId: next }))}
      {textField("itp-releasers", "People who may release a hold", value.itpReleasers, next => change({ ...value, itpReleasers: next }))}
      {value.itpSteps.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, itpSteps: value.itpSteps.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Step {index + 1}</legend>
          <div className="industry-fields">
            {textField(`is-${index}-id`, "Step", entry.stepId, next => setItem({ stepId: next }))}
            {textField(`is-${index}-desc`, "Step description", entry.description, next => setItem({ description: next }))}
            <label htmlFor={`${prefix}-is-${index}-kind`}>Step type<select aria-label="Step type" id={`${prefix}-is-${index}-kind`} value={entry.kind} onChange={event => setItem({ kind: event.target.value === "hold" ? "hold" : event.target.value === "witness" ? "witness" : "surveillance" })}><option value="hold">Hold point</option><option value="witness">Witness point</option><option value="surveillance">Surveillance</option></select></label>
          </div>
          <div className="industry-fields">
            {textField(`is-${index}-at`, "Step completed at", entry.completedAt, next => setItem({ completedAt: next }))}
            {textField(`is-${index}-by`, "Step completed by", entry.completedBy, next => setItem({ completedBy: next }))}
            {textField(`is-${index}-relby`, "Step released by", entry.releasedBy, next => setItem({ releasedBy: next }))}
            {textField(`is-${index}-relat`, "Step released at", entry.releasedAt, next => setItem({ releasedAt: next }))}
            {entry.kind === "hold" && <label htmlFor={`${prefix}-is-${index}-record`}>Step release record<select id={`${prefix}-is-${index}-record`} aria-label="Step release record" value={entry.releaseRecordEntryId} onChange={event => setItem({ releaseRecordEntryId: event.target.value })}>
              <option value="">None (the typed release only)</option>
              {entry.releaseRecordEntryId !== "" && !supportingDocuments.some((candidate) => candidate.entryId === entry.releaseRecordEntryId) && <option value={entry.releaseRecordEntryId}>A record no longer in the project</option>}
              {supportingDocuments.map((candidate) => <option key={candidate.entryId} value={candidate.entryId}>{candidate.title}{candidate.fileName ? ` - ${candidate.fileName}` : ""} ({candidate.reviewState === "confirmed-current" ? "confirmed current" : candidate.reviewState === "superseded" ? "older evidence" : "needs review"})</option>)}
            </select></label>}
          </div>
          <button type="button" onClick={() => change({ ...value, itpSteps: value.itpSteps.filter((_, i) => i !== index) })}>Remove step {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.itpSteps.length >= 5000} onClick={() => change({ ...value, itpSteps: [...value.itpSteps, createEmptyConstructionItpStep()] })}>Add step</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>As-built redlines</legend>
      <p className="industry-note" data-redline-register-note="true">{registered.length > 0
        ? "A redline can be linked to a drawing issue in this project's drawing register: the object it changes is then chosen from what is recorded on that issue's plan in Measure, and its position from a mark drawn there."
        : "This project's drawing register is empty, so redlines name their drawing, objects and positions as typed. Register drawings under Project to link them."}</p>
      <p className="industry-note">For a typed redline, list each drawing with its current revision and the objects in it (separated by commas), then each redline with the exact drawing revision it marks up. An add needs a position, a move needs from and to, a remove names the object and has no positions. Two redlines on one object are reported as conflicting. Times need their time zone.</p>
      {value.asBuiltSources.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, asBuiltSources: value.asBuiltSources.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>As-built drawing {index + 1}</legend>
          <div className="industry-fields">
            {textField(`ab-${index}-id`, "As-built drawing", entry.drawingId, next => setItem({ drawingId: next }))}
            {textField(`ab-${index}-rev`, "As-built drawing revision", entry.revision, next => setItem({ revision: next }))}
            {textField(`ab-${index}-objs`, "As-built drawing objects", entry.objectIds, next => setItem({ objectIds: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, asBuiltSources: value.asBuiltSources.filter((_, i) => i !== index) })}>Remove as-built drawing {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.asBuiltSources.length >= 2000} onClick={() => change({ ...value, asBuiltSources: [...value.asBuiltSources, createEmptyConstructionAsBuiltSource()] })}>Add as-built drawing</button></div>
      {value.asBuiltRedlines.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, asBuiltRedlines: value.asBuiltRedlines.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Redline {index + 1}</legend>
          <div className="industry-fields">
            {textField(`rl-${index}-id`, "Redline", entry.redlineId, next => setItem({ redlineId: next }))}
            <label htmlFor={`${prefix}-rl-${index}-link`}>Redline project drawing issue<select id={`${prefix}-rl-${index}-link`} aria-label="Redline project drawing issue" value={entry.sourceDocumentId} onChange={event => {
              const picked = registered.find((option) => option.revision.documentId === event.target.value);
              setItem(picked ? { sourceDocumentId: picked.revision.documentId, drawingId: picked.drawing.label, revision: projectRevisionLabel(picked.revision), targetEntityKey: "", markupEntityKey: "" } : { sourceDocumentId: "", targetEntityKey: "", markupEntityKey: "" });
            }}>
              <option value="">Typed (not in the project's drawing register)</option>
              {entry.sourceDocumentId !== "" && !registered.some((option) => option.revision.documentId === entry.sourceDocumentId) && <option value={entry.sourceDocumentId}>No longer in the register ({entry.drawingId} {entry.revision})</option>}
              {registered.map(({ drawing, revision }) => <option key={revision.documentId} value={revision.documentId}>{drawing.label} revision {projectRevisionLabel(revision)} ({revision.status === "current" ? "current" : revision.status === "superseded" ? "superseded" : "needs review"}){revision.fileName ? ` - ${revision.fileName}` : ""}</option>)}
            </select></label>
            {entry.sourceDocumentId === "" && <>
            {textField(`rl-${index}-dwg`, "Redline drawing", entry.drawingId, next => setItem({ drawingId: next }))}
            {textField(`rl-${index}-rev`, "Redline drawing revision", entry.revision, next => setItem({ revision: next }))}</>}
            <label htmlFor={`${prefix}-rl-${index}-change`}>Redline change<select aria-label="Redline change" id={`${prefix}-rl-${index}-change`} value={entry.change} onChange={event => setItem({ change: event.target.value === "remove" ? "remove" : event.target.value === "move" ? "move" : "add" })}><option value="add">Add an object</option><option value="move">Move an object</option><option value="remove">Remove an object</option></select></label>
            {entry.sourceDocumentId !== "" ? (() => {
              const objects = registered.find((option) => option.revision.documentId === entry.sourceDocumentId)?.revision.objects ?? [];
              const marks = objects.filter((object) => object.kind === "marker" || object.kind === "sketch");
              const describe = (object: (typeof objects)[number]) => `${object.label} (${object.kind === "run" ? "run" : object.kind === "gate" ? "gate" : object.kind === "marker" ? "marker" : object.kind === "area" ? "area" : "trace"}, sheet ${object.sheet + 1})`;
              return <>
                <label htmlFor={`${prefix}-rl-${index}-obj`}>Redline object on the drawing<select id={`${prefix}-rl-${index}-obj`} aria-label="Redline object on the drawing" value={entry.targetEntityKey} onChange={event => setItem({ targetEntityKey: event.target.value })}>
                  <option value="">None (a new object)</option>
                  {entry.targetEntityKey !== "" && !objects.some((object) => object.key === entry.targetEntityKey) && <option value={entry.targetEntityKey}>An object no longer on this issue</option>}
                  {objects.map((object) => <option key={object.key} value={object.key}>{describe(object)}</option>)}
                </select></label>
                <label htmlFor={`${prefix}-rl-${index}-mark`}>Redline position mark<select id={`${prefix}-rl-${index}-mark`} aria-label="Redline position mark" value={entry.markupEntityKey} onChange={event => setItem({ markupEntityKey: event.target.value })}>
                  <option value="">None (a removal)</option>
                  {entry.markupEntityKey !== "" && !marks.some((object) => object.key === entry.markupEntityKey) && <option value={entry.markupEntityKey}>A mark no longer on this issue</option>}
                  {marks.map((object) => <option key={object.key} value={object.key}>{describe(object)}</option>)}
                </select></label>
                {objects.length === 0 && <p className="industry-note">Nothing is recorded on this drawing issue yet. Open it in Measure, then draw the object and a marker where the change goes.</p>}
              </>;
            })() : textField(`rl-${index}-target`, "Redline object", entry.targetObjectId, next => setItem({ targetObjectId: next }))}
          </div>
          <div className="industry-fields">
            {entry.sourceDocumentId === "" && textField(`rl-${index}-fx`, "Redline from x", entry.fromX, next => setItem({ fromX: next }))}
            {entry.sourceDocumentId === "" && textField(`rl-${index}-fy`, "Redline from y", entry.fromY, next => setItem({ fromY: next }))}
            {entry.sourceDocumentId === "" && textField(`rl-${index}-tx`, "Redline to x", entry.toX, next => setItem({ toX: next }))}
            {entry.sourceDocumentId === "" && textField(`rl-${index}-ty`, "Redline to y", entry.toY, next => setItem({ toY: next }))}
          </div>
          <div className="industry-fields">
            {textField(`rl-${index}-by`, "Redline captured by", entry.capturedBy, next => setItem({ capturedBy: next }))}
            {textField(`rl-${index}-at`, "Redline captured at", entry.capturedAt, next => setItem({ capturedAt: next }))}
            {textField(`rl-${index}-note`, "Redline note (optional)", entry.note, next => setItem({ note: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, asBuiltRedlines: value.asBuiltRedlines.filter((_, i) => i !== index) })}>Remove redline {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.asBuiltRedlines.length >= 20000} onClick={() => change({ ...value, asBuiltRedlines: [...value.asBuiltRedlines, createEmptyConstructionAsBuiltRedline()] })}>Add redline</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Delivery receiving</legend>
      <p className="industry-note">List each order with its lines, then each delivery docket with its lines. Quantities have at most three decimals. Enter 0 for a rejected quantity when nothing was rejected, and say why when something was. Then any returns to the supplier and any supplier invoices or credit notes, each with its lines. The check compares every document with the order it names, in the unit the order uses.</p>
      {value.deliveryOrders.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, deliveryOrders: value.deliveryOrders.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Order {index + 1}</legend>
          <div className="industry-fields">
            {textField(`do-${index}-id`, "Order", entry.orderId, next => setItem({ orderId: next }))}
            {textField(`do-${index}-on`, "Order date", entry.orderedOn, next => setItem({ orderedOn: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, deliveryOrders: value.deliveryOrders.filter((_, i) => i !== index) })}>Remove order {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.deliveryOrders.length >= 2000} onClick={() => change({ ...value, deliveryOrders: [...value.deliveryOrders, createEmptyConstructionDeliveryOrder()] })}>Add order</button></div>
      {value.deliveryOrderLines.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, deliveryOrderLines: value.deliveryOrderLines.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Order line {index + 1}</legend>
          <div className="industry-fields">
            {textField(`dol-${index}-order`, "Order line order", entry.orderId, next => setItem({ orderId: next }))}
            {textField(`dol-${index}-item`, "Order line item", entry.itemCode, next => setItem({ itemCode: next }))}
            {textField(`dol-${index}-unit`, "Order line unit", entry.unit, next => setItem({ unit: next }))}
            {textField(`dol-${index}-qty`, "Order line ordered quantity", entry.orderedQty, next => setItem({ orderedQty: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, deliveryOrderLines: value.deliveryOrderLines.filter((_, i) => i !== index) })}>Remove order line {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.deliveryOrderLines.length >= 20000} onClick={() => change({ ...value, deliveryOrderLines: [...value.deliveryOrderLines, createEmptyConstructionDeliveryOrderLine()] })}>Add order line</button></div>
      {value.deliveryDockets.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, deliveryDockets: value.deliveryDockets.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Docket {index + 1}</legend>
          <div className="industry-fields">
            {textField(`dd-${index}-no`, "Docket", entry.docketNumber, next => setItem({ docketNumber: next }))}
            {textField(`dd-${index}-order`, "Docket order", entry.orderId, next => setItem({ orderId: next }))}
            {textField(`dd-${index}-on`, "Docket delivered date", entry.deliveredOn, next => setItem({ deliveredOn: next }))}
            {textField(`dd-${index}-by`, "Docket received by", entry.receivedBy, next => setItem({ receivedBy: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, deliveryDockets: value.deliveryDockets.filter((_, i) => i !== index) })}>Remove docket {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.deliveryDockets.length >= 20000} onClick={() => change({ ...value, deliveryDockets: [...value.deliveryDockets, createEmptyConstructionDeliveryDocket()] })}>Add docket</button></div>
      {value.deliveryDocketLines.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, deliveryDocketLines: value.deliveryDocketLines.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Docket line {index + 1}</legend>
          <div className="industry-fields">
            {textField(`ddl-${index}-docket`, "Docket line docket", entry.docketNumber, next => setItem({ docketNumber: next }))}
            {textField(`ddl-${index}-item`, "Docket line item", entry.itemCode, next => setItem({ itemCode: next }))}
            {textField(`ddl-${index}-unit`, "Docket line unit", entry.unit, next => setItem({ unit: next }))}
            {textField(`ddl-${index}-del`, "Docket line delivered quantity", entry.deliveredQty, next => setItem({ deliveredQty: next }))}
            {textField(`ddl-${index}-rej`, "Docket line rejected quantity", entry.rejectedQty, next => setItem({ rejectedQty: next }))}
            {textField(`ddl-${index}-why`, "Docket line rejection reason", entry.rejectionReason, next => setItem({ rejectionReason: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, deliveryDocketLines: value.deliveryDocketLines.filter((_, i) => i !== index) })}>Remove docket line {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.deliveryDocketLines.length >= 100000} onClick={() => change({ ...value, deliveryDocketLines: [...value.deliveryDocketLines, createEmptyConstructionDeliveryDocketLine()] })}>Add docket line</button></div>
      {value.deliveryReturns.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, deliveryReturns: value.deliveryReturns.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Return {index + 1}</legend>
          <div className="industry-fields">
            {textField(`dr-${index}-no`, "Return", entry.returnNumber, next => setItem({ returnNumber: next }))}
            {textField(`dr-${index}-order`, "Return order", entry.orderId, next => setItem({ orderId: next }))}
            {textField(`dr-${index}-on`, "Return date", entry.returnedOn, next => setItem({ returnedOn: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, deliveryReturns: value.deliveryReturns.filter((_, i) => i !== index) })}>Remove return {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.deliveryReturns.length >= 20000} onClick={() => change({ ...value, deliveryReturns: [...value.deliveryReturns, createEmptyConstructionDeliveryReturn()] })}>Add return</button></div>
      {value.deliveryReturnLines.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, deliveryReturnLines: value.deliveryReturnLines.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Return line {index + 1}</legend>
          <div className="industry-fields">
            {textField(`drl-${index}-no`, "Return line return", entry.returnNumber, next => setItem({ returnNumber: next }))}
            {textField(`drl-${index}-item`, "Return line item", entry.itemCode, next => setItem({ itemCode: next }))}
            {textField(`drl-${index}-unit`, "Return line unit", entry.unit, next => setItem({ unit: next }))}
            {textField(`drl-${index}-qty`, "Return line returned quantity", entry.returnedQty, next => setItem({ returnedQty: next }))}
            {textField(`drl-${index}-why`, "Return line reason", entry.reason, next => setItem({ reason: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, deliveryReturnLines: value.deliveryReturnLines.filter((_, i) => i !== index) })}>Remove return line {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.deliveryReturnLines.length >= 100000} onClick={() => change({ ...value, deliveryReturnLines: [...value.deliveryReturnLines, createEmptyConstructionDeliveryReturnLine()] })}>Add return line</button></div>
      {value.deliveryInvoices.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, deliveryInvoices: value.deliveryInvoices.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Invoice {index + 1}</legend>
          <div className="industry-fields">
            {textField(`di-${index}-no`, "Invoice", entry.invoiceNumber, next => setItem({ invoiceNumber: next }))}
            {textField(`di-${index}-order`, "Invoice order", entry.orderId, next => setItem({ orderId: next }))}
            {textField(`di-${index}-on`, "Invoice date", entry.invoicedOn, next => setItem({ invoicedOn: next }))}
            <label htmlFor={`${prefix}-di-${index}-kind`}>Invoice type<select aria-label="Invoice type" id={`${prefix}-di-${index}-kind`} value={entry.kind} onChange={event => setItem({ kind: event.target.value === "credit-note" ? "credit-note" : "invoice" })}><option value="invoice">Invoice</option><option value="credit-note">Credit note</option></select></label>
          </div>
          <button type="button" onClick={() => change({ ...value, deliveryInvoices: value.deliveryInvoices.filter((_, i) => i !== index) })}>Remove invoice {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.deliveryInvoices.length >= 20000} onClick={() => change({ ...value, deliveryInvoices: [...value.deliveryInvoices, createEmptyConstructionDeliveryInvoice()] })}>Add invoice or credit note</button></div>
      {value.deliveryInvoiceLines.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, deliveryInvoiceLines: value.deliveryInvoiceLines.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Invoice line {index + 1}</legend>
          <div className="industry-fields">
            {textField(`dil-${index}-no`, "Invoice line invoice", entry.invoiceNumber, next => setItem({ invoiceNumber: next }))}
            {textField(`dil-${index}-item`, "Invoice line item", entry.itemCode, next => setItem({ itemCode: next }))}
            {textField(`dil-${index}-unit`, "Invoice line unit", entry.unit, next => setItem({ unit: next }))}
            {textField(`dil-${index}-qty`, "Invoice line quantity", entry.qty, next => setItem({ qty: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, deliveryInvoiceLines: value.deliveryInvoiceLines.filter((_, i) => i !== index) })}>Remove invoice line {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.deliveryInvoiceLines.length >= 100000} onClick={() => change({ ...value, deliveryInvoiceLines: [...value.deliveryInvoiceLines, createEmptyConstructionDeliveryInvoiceLine()] })}>Add invoice line</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Crew timesheets</legend>
      <p className="industry-note">List each entry with the worker, date, cost code and hours (up to two decimals, no more than 24 in one entry), and who approved the hours and when. Only hours approved by someone other than the worker, on or after the day worked, count towards productivity; the rest are shown as not approved. Then, for each cost code you want productivity for, link the takeoff item that measures the installed work, or type the unit and installed quantity. Without an installed quantity or approved hours, productivity shows Unknown, not zero.</p>
      <p className="industry-note" data-timesheet-takeoff-note="true">{takeoffItems.length > 0
        ? `A cost code can take its installed quantity from one of the ${takeoffItems.length} takeoff ${takeoffItems.length === 1 ? "item" : "items"} in this project${records.takeoff?.documentName ? `, as measured on ${records.takeoff.documentName}` : ""}.`
        : "This project has no takeoff items yet, so installed quantities are typed."}</p>
      {value.timesheetEntries.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, timesheetEntries: value.timesheetEntries.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Timesheet entry {index + 1}</legend>
          <div className="industry-fields">
            {textField(`te-${index}-id`, "Timesheet entry", entry.entryId, next => setItem({ entryId: next }))}
            {textField(`te-${index}-worker`, "Timesheet worker", entry.worker, next => setItem({ worker: next }))}
            {textField(`te-${index}-date`, "Timesheet date", entry.workDate, next => setItem({ workDate: next }))}
            {textField(`te-${index}-code`, "Timesheet cost code", entry.costCode, next => setItem({ costCode: next }))}
            {textField(`te-${index}-hours`, "Timesheet hours", entry.hours, next => setItem({ hours: next }))}
            {textField(`te-${index}-appby`, "Timesheet approved by", entry.approvedBy, next => setItem({ approvedBy: next }))}
            {textField(`te-${index}-appon`, "Timesheet approved date", entry.approvedOn, next => setItem({ approvedOn: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, timesheetEntries: value.timesheetEntries.filter((_, i) => i !== index) })}>Remove timesheet entry {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.timesheetEntries.length >= 50000} onClick={() => change({ ...value, timesheetEntries: [...value.timesheetEntries, createEmptyConstructionTimesheetEntry()] })}>Add timesheet entry</button></div>
      {value.timesheetOutputs.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, timesheetOutputs: value.timesheetOutputs.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Output {index + 1}</legend>
          <div className="industry-fields">
            {textField(`to-${index}-code`, "Output cost code", entry.costCode, next => setItem({ costCode: next }))}
            <label htmlFor={`${prefix}-to-${index}-takeoff`}>Output measured by<select id={`${prefix}-to-${index}-takeoff`} aria-label="Output measured by" value={entry.takeoffItemId} onChange={event => {
              const picked = takeoffItems.find((candidate) => candidate.itemId === event.target.value);
              setItem(picked ? { takeoffItemId: picked.itemId, unit: picked.unit, installedQty: "" } : { takeoffItemId: "" });
            }}>
              <option value="">Typed below (not from the project's takeoff)</option>
              {entry.takeoffItemId !== "" && !takeoffItems.some((candidate) => candidate.itemId === entry.takeoffItemId) && <option value={entry.takeoffItemId}>A takeoff item no longer in the project</option>}
              {takeoffItems.map((candidate) => <option key={candidate.itemId} value={candidate.itemId}>{candidate.name} ({candidate.unit})</option>)}
            </select></label>
            {entry.takeoffItemId !== "" && takeoffItems.some((candidate) => candidate.itemId === entry.takeoffItemId)
              ? <p className="industry-note" data-output-linked={entry.takeoffItemId}>Unit {entry.unit} and the installed quantity come from the linked takeoff item.</p>
              : <>
                {textField(`to-${index}-unit`, "Output unit", entry.unit, next => setItem({ unit: next }))}
                {textField(`to-${index}-qty`, "Output installed quantity (optional)", entry.installedQty, next => setItem({ installedQty: next }))}
              </>}
          </div>
          <button type="button" onClick={() => change({ ...value, timesheetOutputs: value.timesheetOutputs.filter((_, i) => i !== index) })}>Remove output {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.timesheetOutputs.length >= 5000} onClick={() => change({ ...value, timesheetOutputs: [...value.timesheetOutputs, createEmptyConstructionTimesheetOutput()] })}>Add output</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Permits and safety observations</legend>
      <p className="industry-note">List each permit with its dates, its conditions and the conditions acknowledged (each list separated by semicolons), then each piece of work with the permit types it needs (separated by semicolons), then each safety observation. To close an observation, give the date, who closed it and the SHA-256 fingerprint of the evidence file. Permit types and condition names are matched exactly as typed.</p>
      {textField("saf-asof", "Site safety as-of date", value.safetyAsOf, next => change({ ...value, safetyAsOf: next }))}
      {value.safetyPermits.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, safetyPermits: value.safetyPermits.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Permit {index + 1}</legend>
          <div className="industry-fields">
            {textField(`sp-${index}-id`, "Permit", entry.permitId, next => setItem({ permitId: next }))}
            {textField(`sp-${index}-type`, "Permit type", entry.permitType, next => setItem({ permitType: next }))}
            {textField(`sp-${index}-holder`, "Permit holder", entry.holder, next => setItem({ holder: next }))}
            {textField(`sp-${index}-by`, "Permit issued by", entry.issuedBy, next => setItem({ issuedBy: next }))}
            {textField(`sp-${index}-from`, "Permit valid from", entry.validFrom, next => setItem({ validFrom: next }))}
            {textField(`sp-${index}-to`, "Permit valid to", entry.validTo, next => setItem({ validTo: next }))}
          </div>
          {textField(`sp-${index}-cond`, "Permit conditions", entry.conditions, next => setItem({ conditions: next }))}
          {textField(`sp-${index}-ack`, "Permit conditions acknowledged", entry.acknowledgedConditions, next => setItem({ acknowledgedConditions: next }))}
          <label htmlFor={`${prefix}-sp-${index}-doc`}>Permit document<select id={`${prefix}-sp-${index}-doc`} aria-label="Permit document" value={entry.permitEntryId} onChange={event => setItem({ permitEntryId: event.target.value })}>
            <option value="">None (the typed permit only)</option>
            {entry.permitEntryId !== "" && !supportingDocuments.some((candidate) => candidate.entryId === entry.permitEntryId) && <option value={entry.permitEntryId}>A document no longer in the project</option>}
            {supportingDocuments.map((candidate) => <option key={candidate.entryId} value={candidate.entryId}>{candidate.title}{candidate.fileName ? ` - ${candidate.fileName}` : ""} ({candidate.reviewState === "confirmed-current" ? "confirmed current" : candidate.reviewState === "superseded" ? "older evidence" : "needs review"})</option>)}
          </select></label>
          <button type="button" onClick={() => change({ ...value, safetyPermits: value.safetyPermits.filter((_, i) => i !== index) })}>Remove permit {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.safetyPermits.length >= 5000} onClick={() => change({ ...value, safetyPermits: [...value.safetyPermits, createEmptyConstructionSafetyPermit()] })}>Add permit</button></div>
      {value.safetyWork.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, safetyWork: value.safetyWork.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Work {index + 1}</legend>
          <div className="industry-fields">
            {textField(`sw-${index}-id`, "Work", entry.workId, next => setItem({ workId: next }))}
            {textField(`sw-${index}-desc`, "Work description", entry.description, next => setItem({ description: next }))}
            {textField(`sw-${index}-date`, "Work date", entry.workDate, next => setItem({ workDate: next }))}
            {textField(`sw-${index}-req`, "Work permit types needed", entry.requiredPermitTypes, next => setItem({ requiredPermitTypes: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, safetyWork: value.safetyWork.filter((_, i) => i !== index) })}>Remove work {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.safetyWork.length >= 20000} onClick={() => change({ ...value, safetyWork: [...value.safetyWork, createEmptyConstructionSafetyWork()] })}>Add work</button></div>
      {value.safetyObservations.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, safetyObservations: value.safetyObservations.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Observation {index + 1}</legend>
          <div className="industry-fields">
            {textField(`so-${index}-id`, "Observation", entry.observationId, next => setItem({ observationId: next }))}
            {textField(`so-${index}-on`, "Observation raised date", entry.raisedOn, next => setItem({ raisedOn: next }))}
            {textField(`so-${index}-by`, "Observation raised by", entry.raisedBy, next => setItem({ raisedBy: next }))}
            <label htmlFor={`${prefix}-so-${index}-sev`}>Observation severity<select aria-label="Observation severity" id={`${prefix}-so-${index}-sev`} value={entry.severity} onChange={event => setItem({ severity: event.target.value === "high" ? "high" : event.target.value === "medium" ? "medium" : "low" })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
          </div>
          {textField(`so-${index}-desc`, "Observation description", entry.description, next => setItem({ description: next }))}
          <div className="industry-fields">
            {textField(`so-${index}-due`, "Observation corrective action due date (optional)", entry.correctiveActionDueOn, next => setItem({ correctiveActionDueOn: next }))}
            {textField(`so-${index}-closed`, "Observation closed date", entry.closedOn, next => setItem({ closedOn: next }))}
            {textField(`so-${index}-closedby`, "Observation closed by", entry.closedBy, next => setItem({ closedBy: next }))}
            <label htmlFor={`${prefix}-so-${index}-photo`}>Observation closing photo<select id={`${prefix}-so-${index}-photo`} aria-label="Observation closing photo" value={entry.evidencePhotoId} onChange={event => {
              const picked = photos.find((candidate) => candidate.photoId === event.target.value);
              setItem(picked ? { evidencePhotoId: picked.photoId, evidenceSha256: picked.sha256 ?? entry.evidenceSha256 } : { evidencePhotoId: "" });
            }}>
              <option value="">Typed fingerprint (no photo stored in the project)</option>
              {entry.evidencePhotoId !== "" && !photos.some((candidate) => candidate.photoId === entry.evidencePhotoId) && <option value={entry.evidencePhotoId}>A photo no longer in the project</option>}
              {photos.map((candidate) => <option key={candidate.photoId} value={candidate.photoId}>{candidate.name}{candidate.caption ? ` - ${candidate.caption}` : ""}</option>)}
            </select></label>
            {storedPhoto(entry.evidencePhotoId)
              ? <p className="industry-note" data-observation-photo={entry.evidencePhotoId}>Stored photo {storedPhoto(entry.evidencePhotoId)!.name}, fingerprint {(storedPhoto(entry.evidencePhotoId)!.sha256 ?? "").slice(0, 12)}..., kept in this project.</p>
              : textField(`so-${index}-hash`, "Observation closing evidence fingerprint (SHA-256)", entry.evidenceSha256, next => setItem({ evidenceSha256: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, safetyObservations: value.safetyObservations.filter((_, i) => i !== index) })}>Remove observation {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.safetyObservations.length >= 20000} onClick={() => change({ ...value, safetyObservations: [...value.safetyObservations, createEmptyConstructionSafetyObservation()] })}>Add observation</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Progress claims</legend>
      <p className="industry-note">List each contract item with its unit, contract quantity and rate (in whole currency units, at most two decimals, like 12.50). Then each claim with its number (1, 2, 3 in order) and period end, and for each claim the cumulative quantity complete to that date for each item. An item left out of a later claim is carried at its previous figure and flagged, not treated as zero.</p>
      <p className="industry-note" data-claim-takeoff-note="true">{takeoffItems.length > 0
        ? `A contract item can be measured by one of the ${takeoffItems.length} takeoff ${takeoffItems.length === 1 ? "item" : "items"} in this project (for example, one whose runs mark the installed work); the latest claim is then checked against what that item measures now${records.takeoff?.documentName ? ` on ${records.takeoff.documentName}` : ""}.`
        : "This project has no takeoff items yet, so claims are not checked against a measurement. Name items under Takeoff and assign measurements to them to link them here."}</p>
      {value.claimItems.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, claimItems: value.claimItems.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Contract item {index + 1}</legend>
          <div className="industry-fields">
            {textField(`ci-${index}-code`, "Contract item", entry.itemCode, next => setItem({ itemCode: next }))}
            <label htmlFor={`${prefix}-ci-${index}-takeoff`}>Contract item measured by<select id={`${prefix}-ci-${index}-takeoff`} aria-label="Contract item measured by" value={entry.takeoffItemId} onChange={event => {
              const picked = takeoffItems.find((candidate) => candidate.itemId === event.target.value);
              setItem(picked ? { takeoffItemId: picked.itemId, unit: picked.unit } : { takeoffItemId: "" });
            }}>
              <option value="">Not linked to the project's takeoff</option>
              {entry.takeoffItemId !== "" && !takeoffItems.some((candidate) => candidate.itemId === entry.takeoffItemId) && <option value={entry.takeoffItemId}>A takeoff item no longer in the project</option>}
              {takeoffItems.map((candidate) => <option key={candidate.itemId} value={candidate.itemId}>{candidate.name} ({candidate.unit})</option>)}
            </select></label>
            {entry.takeoffItemId !== "" && takeoffItems.some((candidate) => candidate.itemId === entry.takeoffItemId)
              ? <p className="industry-note" data-claim-item-linked={entry.takeoffItemId}>Unit {entry.unit}, from the linked takeoff item.</p>
              : textField(`ci-${index}-unit`, "Contract item unit", entry.unit, next => setItem({ unit: next }))}
            {textField(`ci-${index}-qty`, "Contract item contract quantity", entry.contractQty, next => setItem({ contractQty: next }))}
            {textField(`ci-${index}-rate`, "Contract item rate", entry.rate, next => setItem({ rate: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, claimItems: value.claimItems.filter((_, i) => i !== index) })}>Remove contract item {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.claimItems.length >= 5000} onClick={() => change({ ...value, claimItems: [...value.claimItems, createEmptyConstructionClaimItem()] })}>Add contract item</button></div>
      {value.claims.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, claims: value.claims.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Claim {index + 1}</legend>
          <div className="industry-fields">
            {textField(`cl-${index}-no`, "Claim number", entry.claimNumber, next => setItem({ claimNumber: next }))}
            {textField(`cl-${index}-end`, "Claim period end", entry.periodEnd, next => setItem({ periodEnd: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, claims: value.claims.filter((_, i) => i !== index) })}>Remove claim {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.claims.length >= 1000} onClick={() => change({ ...value, claims: [...value.claims, createEmptyConstructionClaim()] })}>Add claim</button></div>
      {value.claimLines.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, claimLines: value.claimLines.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Claim line {index + 1}</legend>
          <div className="industry-fields">
            {textField(`cn-${index}-no`, "Claim line claim", entry.claimNumber, next => setItem({ claimNumber: next }))}
            {textField(`cn-${index}-item`, "Claim line item", entry.itemCode, next => setItem({ itemCode: next }))}
            {textField(`cn-${index}-qty`, "Claim line cumulative quantity", entry.cumulativeQty, next => setItem({ cumulativeQty: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, claimLines: value.claimLines.filter((_, i) => i !== index) })}>Remove claim line {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.claimLines.length >= 100000} onClick={() => change({ ...value, claimLines: [...value.claimLines, createEmptyConstructionClaimLine()] })}>Add claim line</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Temporary works and crane lifts</legend>
      <p className="industry-note" data-tw-package-note="true">{supportingDocuments.length > 0
        ? `Link each temporary works item to its calculation package among the ${supportingDocuments.length} ${supportingDocuments.length === 1 ? "document" : "documents"} in this project's supporting documents; a package counts as checked only once it is confirmed current there and its file is unchanged.`
        : "This project has no supporting documents yet. Add the calculation package under Project, Supporting documents, to link it here."}</p>
      <p className="industry-note">List each temporary works item with who designed, checked and approved it and when it is first relied on; leave the checker and approval blank if there is none. Then each crane with the points of its load chart (radius and capacity in kilograms, as the manufacturer gives them), then each lift with the crane, radius, load, rigging and hook block masses. Masses have at most three decimals; enter 0 for rigging or hook block if there is none.</p>
      {value.twItems.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, twItems: value.twItems.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Temporary works item {index + 1}</legend>
          <div className="industry-fields">
            {textField(`tw-${index}-id`, "Temporary works item", entry.itemId, next => setItem({ itemId: next }))}
            {textField(`tw-${index}-desc`, "Temporary works description", entry.description, next => setItem({ description: next }))}
            {textField(`tw-${index}-des`, "Temporary works designed by", entry.designedBy, next => setItem({ designedBy: next }))}
            {textField(`tw-${index}-chk`, "Temporary works checked by (optional)", entry.checkedBy, next => setItem({ checkedBy: next }))}
            {textField(`tw-${index}-app`, "Temporary works approved by (optional)", entry.approvedBy, next => setItem({ approvedBy: next }))}
            {textField(`tw-${index}-appon`, "Temporary works approval date (optional)", entry.approvedOn, next => setItem({ approvedOn: next }))}
            {textField(`tw-${index}-use`, "Temporary works first used on", entry.inUseFrom, next => setItem({ inUseFrom: next }))}
            <label htmlFor={`${prefix}-tw-${index}-pkg`}>Temporary works calculation package<select id={`${prefix}-tw-${index}-pkg`} aria-label="Temporary works calculation package" value={entry.calcPackageEntryId} onChange={event => setItem({ calcPackageEntryId: event.target.value })}>
              <option value="">Not linked</option>
              {entry.calcPackageEntryId !== "" && !supportingDocuments.some((candidate) => candidate.entryId === entry.calcPackageEntryId) && <option value={entry.calcPackageEntryId}>A package no longer in the project</option>}
              {supportingDocuments.map((candidate) => <option key={candidate.entryId} value={candidate.entryId}>{candidate.title}{candidate.fileName ? ` - ${candidate.fileName}` : ""} ({candidate.reviewState === "confirmed-current" ? "confirmed current" : candidate.reviewState === "superseded" ? "older evidence" : "needs review"})</option>)}
            </select></label>
          </div>
          <button type="button" onClick={() => change({ ...value, twItems: value.twItems.filter((_, i) => i !== index) })}>Remove temporary works item {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.twItems.length >= 5000} onClick={() => change({ ...value, twItems: [...value.twItems, createEmptyConstructionTwItem()] })}>Add temporary works item</button></div>
      {value.twCranes.map((entry, index) => <fieldset key={index}>
        <legend>Crane {index + 1}</legend>
        {textField(`tc-${index}-id`, "Crane", entry.craneId, next => change({ ...value, twCranes: value.twCranes.map((row, i) => i === index ? { ...row, craneId: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, twCranes: value.twCranes.filter((_, i) => i !== index) })}>Remove crane {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.twCranes.length >= 500} onClick={() => change({ ...value, twCranes: [...value.twCranes, createEmptyConstructionTwCrane()] })}>Add crane</button></div>
      {value.twChart.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, twChart: value.twChart.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Chart point {index + 1}</legend>
          <div className="industry-fields">
            {textField(`tp-${index}-crane`, "Chart point crane", entry.craneId, next => setItem({ craneId: next }))}
            {textField(`tp-${index}-r`, "Chart point radius (m)", entry.radiusM, next => setItem({ radiusM: next }))}
            {textField(`tp-${index}-cap`, "Chart point capacity (kg)", entry.capacityKg, next => setItem({ capacityKg: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, twChart: value.twChart.filter((_, i) => i !== index) })}>Remove chart point {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.twChart.length >= 20000} onClick={() => change({ ...value, twChart: [...value.twChart, createEmptyConstructionTwChartPoint()] })}>Add chart point</button></div>
      {value.twLifts.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, twLifts: value.twLifts.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Lift {index + 1}</legend>
          <div className="industry-fields">
            {textField(`tl-${index}-id`, "Lift", entry.liftId, next => setItem({ liftId: next }))}
            {textField(`tl-${index}-crane`, "Lift crane", entry.craneId, next => setItem({ craneId: next }))}
            {textField(`tl-${index}-r`, "Lift radius (m)", entry.radiusM, next => setItem({ radiusM: next }))}
            {textField(`tl-${index}-load`, "Lift load (kg)", entry.loadKg, next => setItem({ loadKg: next }))}
            {textField(`tl-${index}-rig`, "Lift rigging mass (kg)", entry.riggingKg, next => setItem({ riggingKg: next }))}
            {textField(`tl-${index}-hook`, "Lift hook block mass (kg)", entry.hookBlockKg, next => setItem({ hookBlockKg: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, twLifts: value.twLifts.filter((_, i) => i !== index) })}>Remove lift {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.twLifts.length >= 20000} onClick={() => change({ ...value, twLifts: [...value.twLifts, createEmptyConstructionTwLift()] })}>Add lift</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Offline field package</legend>
      <label><input type="checkbox" checked={value.offlineFromProject} onChange={event => change({ ...value, offlineFromProject: event.target.checked })} /> Take this project's current drawings and confirmed documents offline</label>
      {value.offlineFromProject && <div data-offline-project="true">
        <p className="industry-note">{offlineItems.length === 0 ? "This project has no current drawing in its register and no confirmed supporting document yet." : `The crew needs ${offlineItems.length} ${offlineItems.length === 1 ? "file" : "files"}: ${offlineItems.map((item) => item.kind === "drawing" ? `${item.itemId} revision ${item.revision}` : item.itemId).join("; ")}.`} {value.offlineDeviceCheckedAt ? `This device was last checked at ${value.offlineDeviceCheckedAt}.` : "This device has not been checked yet."}</p>
        <div className="industry-actions"><button type="button" disabled={!checkDeviceCopies || deviceChecking || offlineItems.length === 0} onClick={checkDevice}>{deviceChecking ? "Checking this device" : "Check what this device holds"}</button></div>
      </div>}
      {!value.offlineFromProject && <>
      <p className="industry-note">List what the field crew must be able to open without a connection, then what was actually bundled with its SHA-256 fingerprint and size in bytes, then the fingerprint each item had when the package was assembled. The check finds missing items, the wrong revision, files changed since assembly and extras.</p>
      {value.offlineRequired.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, offlineRequired: value.offlineRequired.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Required item {index + 1}</legend>
          <div className="industry-fields">
            {textField(`or-${index}-id`, "Required item", entry.itemId, next => setItem({ itemId: next }))}
            <label htmlFor={`${prefix}-or-${index}-kind`}>Required item type<select aria-label="Required item type" id={`${prefix}-or-${index}-kind`} value={entry.kind} onChange={event => setItem({ kind: event.target.value === "checklist" ? "checklist" : "drawing" })}><option value="drawing">Drawing</option><option value="checklist">Checklist</option></select></label>
            {textField(`or-${index}-rev`, "Required item revision", entry.revision, next => setItem({ revision: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, offlineRequired: value.offlineRequired.filter((_, i) => i !== index) })}>Remove required item {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.offlineRequired.length >= 20000} onClick={() => change({ ...value, offlineRequired: [...value.offlineRequired, createEmptyConstructionOfflineRequired()] })}>Add required item</button></div>
      {value.offlineBundled.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, offlineBundled: value.offlineBundled.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Bundled item {index + 1}</legend>
          <div className="industry-fields">
            {textField(`ob-${index}-id`, "Bundled item", entry.itemId, next => setItem({ itemId: next }))}
            {textField(`ob-${index}-rev`, "Bundled item revision", entry.revision, next => setItem({ revision: next }))}
            {textField(`ob-${index}-size`, "Bundled item size (bytes)", entry.sizeBytes, next => setItem({ sizeBytes: next }))}
          </div>
          {textField(`ob-${index}-hash`, "Bundled item fingerprint (SHA-256)", entry.sha256, next => setItem({ sha256: next }))}
          <button type="button" onClick={() => change({ ...value, offlineBundled: value.offlineBundled.filter((_, i) => i !== index) })}>Remove bundled item {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.offlineBundled.length >= 20000} onClick={() => change({ ...value, offlineBundled: [...value.offlineBundled, createEmptyConstructionOfflineBundled()] })}>Add bundled item</button></div>
      {value.offlineExpected.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, offlineExpected: value.offlineExpected.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Assembly fingerprint {index + 1}</legend>
          {textField(`oe-${index}-id`, "Assembly fingerprint item", entry.itemId, next => setItem({ itemId: next }))}
          {textField(`oe-${index}-hash`, "Assembly fingerprint (SHA-256)", entry.sha256, next => setItem({ sha256: next }))}
          <button type="button" onClick={() => change({ ...value, offlineExpected: value.offlineExpected.filter((_, i) => i !== index) })}>Remove assembly fingerprint {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.offlineExpected.length >= 20000} onClick={() => change({ ...value, offlineExpected: [...value.offlineExpected, createEmptyConstructionOfflineExpected()] })}>Add assembly fingerprint</button></div>
      </>}
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Offline synchronisation</legend>
      <div className="field-copies" data-field-copies="true">
        <p className="industry-note">Take this worksheet to another device as a file: save a field copy here, open it on the other device, and bring its return back here. Each section is compared with the version the copy was taken from: a section changed on one device only is taken from it, and a section changed differently on both is kept twice until you choose. There is no live sync and no team storage: copies travel as files you move.</p>
        <div className="industry-fields">{textField("field-device", "This device's name", value.fieldDeviceName, next => change({ ...value, fieldDeviceName: next }))}</div>
        {value.fieldCopyOf && <p className="industry-note" data-field-copy-of="true">This worksheet is a field copy from {value.fieldCopyOf.takenBy}, taken at {value.fieldCopyOf.takenAt}. Save the field copy to return it, then bring it back on {value.fieldCopyOf.takenBy}.</p>}
        <div className="industry-actions">
          <button type="button" disabled={!projectId || fieldBusy} onClick={saveCopy}>{value.fieldCopyOf ? "Save the field copy to return it" : "Save a field copy"}</button>
          <label className="industry-file-pick">Open a copy from another device<input type="file" accept=".json,application/json" disabled={!projectId || fieldBusy} onChange={event => { const picked = event.target.files?.[0]; event.target.value = ""; if (picked) openCopy(picked); }} /></label>
        </div>
        {fieldMessage && <p className="industry-note" role="status" data-field-message="true">{fieldMessage}</p>}
        {fieldError && <p className="industry-error" role="alert">{fieldError}</p>}
        {awaitingConflicts.map((entry) => {
          const label = fieldSectionLabel(entry.sectionId);
          const differences = fieldSectionDifferences(value, entry);
          return <section key={entry.keptId} className="field-conflict" data-field-conflict={entry.sectionId} aria-label={`${label}: changed on both devices`}>
            <p><strong>{label}</strong> was changed differently on this device and in the field copy from {entry.from}. Both versions are kept until you choose one; the one you do not choose stays in the kept copies.</p>
            <div className="industry-table-wrap" tabIndex={0} role="region" aria-label={`${label}: the two versions`}><table>
              <thead><tr><th>Where</th><th>This device ({thisDevice})</th><th>Field copy from {entry.from}</th></tr></thead>
              <tbody>{differences.map((line) => <tr key={line.where}><td>{line.where}</td><td>{line.here}</td><td>{line.there}</td></tr>)}</tbody>
            </table></div>
            <div className="industry-actions">
              <button type="button" onClick={() => chooseVersion(entry.keptId, "this-device")}>Keep this device's version of {label}</button>
              <button type="button" onClick={() => chooseVersion(entry.keptId, "field-copy")}>Use the field copy's version of {label}</button>
            </div>
          </section>;
        })}
        {value.fieldKept.length > 0 && <details className="field-kept" data-field-kept="true">
          <summary>Kept copies on this device ({value.fieldKept.length})</summary>
          <ul>{value.fieldKept.map((entry) => <li key={entry.keptId} data-kept-state={entry.state} data-kept-section={entry.sectionId}>{fieldSectionLabel(entry.sectionId)}: {fieldKeptStateText[entry.state]}, from {entry.from}, kept {entry.keptAt}{entry.resolvedAt ? `, decided ${entry.resolvedAt}` : ""}.</li>)}</ul>
        </details>}
      </div>
      <p className="industry-note">Or, typed: list each shared record as the server holds it now (its version number and SHA-256 fingerprint), then each push an offline device wants to send back: the device, the record, the version it edited from, the fingerprint of what it now holds and when it edited (with its time zone). The check never merges and never chooses a winner.</p>
      {value.syncServer.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, syncServer: value.syncServer.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Server record {index + 1}</legend>
          <div className="industry-fields">
            {textField(`ss-${index}-id`, "Server record", entry.recordId, next => setItem({ recordId: next }))}
            {textField(`ss-${index}-ver`, "Server record version", entry.version, next => setItem({ version: next }))}
          </div>
          {textField(`ss-${index}-hash`, "Server record fingerprint (SHA-256)", entry.sha256, next => setItem({ sha256: next }))}
          <button type="button" onClick={() => change({ ...value, syncServer: value.syncServer.filter((_, i) => i !== index) })}>Remove server record {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.syncServer.length >= 20000} onClick={() => change({ ...value, syncServer: [...value.syncServer, createEmptyConstructionSyncServer()] })}>Add server record</button></div>
      {value.syncPushes.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, syncPushes: value.syncPushes.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Push {index + 1}</legend>
          <div className="industry-fields">
            {textField(`sp2-${index}-dev`, "Push device", entry.device, next => setItem({ device: next }))}
            {textField(`sp2-${index}-rec`, "Push record", entry.recordId, next => setItem({ recordId: next }))}
            {textField(`sp2-${index}-base`, "Push edited from version", entry.baseVersion, next => setItem({ baseVersion: next }))}
            {textField(`sp2-${index}-at`, "Push edit time", entry.editedAt, next => setItem({ editedAt: next }))}
          </div>
          {textField(`sp2-${index}-hash`, "Push fingerprint (SHA-256)", entry.sha256, next => setItem({ sha256: next }))}
          <button type="button" onClick={() => change({ ...value, syncPushes: value.syncPushes.filter((_, i) => i !== index) })}>Remove push {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.syncPushes.length >= 50000} onClick={() => change({ ...value, syncPushes: [...value.syncPushes, createEmptyConstructionSyncPush()] })}>Add push</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Daily site reports</legend>
      <p className="industry-note">List each report with its site, date, author and the time it was created (with its time zone), and the weather if the author stated it. Then, for each report, its labour (trade, workers, hours each), plant (item, hours), work records and attachments with their SHA-256 fingerprints. Hours have at most two decimals. Leave the weather hours lost blank if it was not stated: it then shows as Unknown, not zero.</p>
      {value.dsrReports.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, dsrReports: value.dsrReports.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Report {index + 1}</legend>
          <div className="industry-fields">
            {textField(`dr-${index}-id`, "Report", entry.reportId, next => setItem({ reportId: next }))}
            {textField(`dr-${index}-site`, "Report site", entry.siteId, next => setItem({ siteId: next }))}
            {textField(`dr-${index}-date`, "Report date", entry.reportDate, next => setItem({ reportDate: next }))}
            {textField(`dr-${index}-created`, "Report created at", entry.createdAt, next => setItem({ createdAt: next }))}
            {textField(`dr-${index}-author`, "Report author", entry.authorName, next => setItem({ authorName: next }))}
            {textField(`dr-${index}-role`, "Report author role", entry.authorRole, next => setItem({ authorRole: next }))}
            {textField(`dr-${index}-weather`, "Report weather conditions (optional)", entry.weatherConditions, next => setItem({ weatherConditions: next }))}
            {textField(`dr-${index}-lost`, "Report weather hours lost (optional)", entry.weatherHoursLost, next => setItem({ weatherHoursLost: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, dsrReports: value.dsrReports.filter((_, i) => i !== index) })}>Remove report {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.dsrReports.length >= 5000} onClick={() => change({ ...value, dsrReports: [...value.dsrReports, createEmptyConstructionDsrReport()] })}>Add report</button></div>
      {value.dsrLabour.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, dsrLabour: value.dsrLabour.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Labour line {index + 1}</legend>
          <div className="industry-fields">
            {textField(`dl-${index}-r`, "Labour line report", entry.reportId, next => setItem({ reportId: next }))}
            {textField(`dl-${index}-t`, "Labour line trade", entry.trade, next => setItem({ trade: next }))}
            {textField(`dl-${index}-w`, "Labour line workers", entry.workers, next => setItem({ workers: next }))}
            {textField(`dl-${index}-h`, "Labour line hours each", entry.hoursEach, next => setItem({ hoursEach: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, dsrLabour: value.dsrLabour.filter((_, i) => i !== index) })}>Remove labour line {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.dsrLabour.length >= 50000} onClick={() => change({ ...value, dsrLabour: [...value.dsrLabour, createEmptyConstructionDsrLabour()] })}>Add labour line</button></div>
      {value.dsrPlant.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, dsrPlant: value.dsrPlant.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Plant line {index + 1}</legend>
          <div className="industry-fields">
            {textField(`dp-${index}-r`, "Plant line report", entry.reportId, next => setItem({ reportId: next }))}
            {textField(`dp-${index}-i`, "Plant line item", entry.item, next => setItem({ item: next }))}
            {textField(`dp-${index}-h`, "Plant line hours", entry.hours, next => setItem({ hours: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, dsrPlant: value.dsrPlant.filter((_, i) => i !== index) })}>Remove plant line {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.dsrPlant.length >= 50000} onClick={() => change({ ...value, dsrPlant: [...value.dsrPlant, createEmptyConstructionDsrPlant()] })}>Add plant line</button></div>
      {value.dsrWork.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, dsrWork: value.dsrWork.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Work record {index + 1}</legend>
          <div className="industry-fields">
            {textField(`dw-${index}-r`, "Work record report", entry.reportId, next => setItem({ reportId: next }))}
            {textField(`dw-${index}-d`, "Work record description", entry.description, next => setItem({ description: next }))}
            {textField(`dw-${index}-l`, "Work record location (optional)", entry.locationRef, next => setItem({ locationRef: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, dsrWork: value.dsrWork.filter((_, i) => i !== index) })}>Remove work record {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.dsrWork.length >= 50000} onClick={() => change({ ...value, dsrWork: [...value.dsrWork, createEmptyConstructionDsrWork()] })}>Add work record</button></div>
      {value.dsrAttachments.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, dsrAttachments: value.dsrAttachments.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Attachment {index + 1}</legend>
          <div className="industry-fields">
            {textField(`da-${index}-r`, "Attachment report", entry.reportId, next => setItem({ reportId: next }))}
            {textField(`da-${index}-id`, "Attachment", entry.attachmentId, next => setItem({ attachmentId: next }))}
            <label htmlFor={`${prefix}-da-${index}-photo`}>Attachment stored photo<select id={`${prefix}-da-${index}-photo`} aria-label="Attachment stored photo" value={entry.photoId} onChange={event => {
              const picked = photos.find((candidate) => candidate.photoId === event.target.value);
              setItem(picked ? { photoId: picked.photoId, attachmentId: entry.attachmentId.trim() || picked.name, sha256: picked.sha256 ?? entry.sha256, fileName: picked.name } : { photoId: "" });
            }}>
              <option value="">Typed (no photo stored in the project)</option>
              {entry.photoId !== "" && !photos.some((candidate) => candidate.photoId === entry.photoId) && <option value={entry.photoId}>A photo no longer in the project</option>}
              {photos.map((candidate) => <option key={candidate.photoId} value={candidate.photoId}>{candidate.name}{candidate.capturedAt ? `, taken ${candidate.capturedAt}` : ""}{candidate.caption ? ` - ${candidate.caption}` : ""}</option>)}
            </select></label>
            {!storedPhoto(entry.photoId) && textField(`da-${index}-f`, "Attachment file name", entry.fileName, next => setItem({ fileName: next }))}
            {textField(`da-${index}-a`, "Attachment author", entry.authorName, next => setItem({ authorName: next }))}
            {textField(`da-${index}-c`, storedPhoto(entry.photoId)?.capturedAt ? "Attachment captured at (optional: the photo's own time is used)" : "Attachment captured at", entry.capturedAt, next => setItem({ capturedAt: next }))}
          </div>
          {storedPhoto(entry.photoId)
            ? <p className="industry-note" data-attachment-photo={entry.photoId}>Stored photo {storedPhoto(entry.photoId)!.name}, fingerprint {(storedPhoto(entry.photoId)!.sha256 ?? "").slice(0, 12)}..., kept in this project.</p>
            : textField(`da-${index}-h`, "Attachment fingerprint (SHA-256)", entry.sha256, next => setItem({ sha256: next }))}
          <button type="button" onClick={() => change({ ...value, dsrAttachments: value.dsrAttachments.filter((_, i) => i !== index) })}>Remove attachment {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.dsrAttachments.length >= 100000} onClick={() => change({ ...value, dsrAttachments: [...value.dsrAttachments, createEmptyConstructionDsrAttachment()] })}>Add attachment</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Punch list</legend>
      <p className="industry-note">List each task with its area, where it is (a mark drawn on one of the project's drawing issues in Measure, or a typed plan point), who it is assigned to, its due date and its status. To close a task, set the status to closed, say who closed it and when (with the time zone), and add at least one piece of evidence: a photo stored in the project (Checks, Evidence and exports) or a typed SHA-256 fingerprint. A task due today is not overdue.</p>
      {textField("pl-asof", "Punch list as-of date", value.punchAsOf, next => change({ ...value, punchAsOf: next }))}
      {value.punchTasks.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, punchTasks: value.punchTasks.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Task {index + 1}</legend>
          <div className="industry-fields">
            {textField(`pt-${index}-id`, "Task", entry.taskId, next => setItem({ taskId: next }))}
            {textField(`pt-${index}-title`, "Task title", entry.title, next => setItem({ title: next }))}
            {textField(`pt-${index}-area`, "Task area", entry.area, next => setItem({ area: next }))}
            {textField(`pt-${index}-who`, "Task assigned to (optional)", entry.assignee, next => setItem({ assignee: next }))}
            {textField(`pt-${index}-due`, "Task due date (optional)", entry.dueDate, next => setItem({ dueDate: next }))}
            <label htmlFor={`${prefix}-pt-${index}-status`}>Task status<select aria-label="Task status" id={`${prefix}-pt-${index}-status`} value={entry.status} onChange={event => setItem({ status: event.target.value === "closed" ? "closed" : event.target.value === "in-progress" ? "in-progress" : "open" })}><option value="open">Open</option><option value="in-progress">In progress</option><option value="closed">Closed</option></select></label>
          </div>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-pt-${index}-dwg`}>Task drawing issue<select id={`${prefix}-pt-${index}-dwg`} aria-label="Task drawing issue" value={entry.sourceDocumentId} onChange={event => setItem({ sourceDocumentId: event.target.value, markupEntityKey: "" })}>
              <option value="">Typed plan point (not on a project drawing)</option>
              {entry.sourceDocumentId !== "" && !registered.some((option) => option.revision.documentId === entry.sourceDocumentId) && <option value={entry.sourceDocumentId}>No longer in the register</option>}
              {registered.map(({ drawing, revision }) => <option key={revision.documentId} value={revision.documentId}>{drawing.label} revision {projectRevisionLabel(revision)} ({revision.status === "current" ? "current" : revision.status === "superseded" ? "superseded" : "needs review"}){revision.fileName ? ` - ${revision.fileName}` : ""}</option>)}
            </select></label>
            {entry.sourceDocumentId !== "" ? (() => {
              const marks = (registered.find((option) => option.revision.documentId === entry.sourceDocumentId)?.revision.objects ?? []).filter((object) => object.kind === "marker" || object.kind === "sketch");
              return <label htmlFor={`${prefix}-pt-${index}-mark`}>Task location mark<select id={`${prefix}-pt-${index}-mark`} aria-label="Task location mark" value={entry.markupEntityKey} onChange={event => setItem({ markupEntityKey: event.target.value })}>
                <option value="">Choose the mark drawn where the defect is</option>
                {entry.markupEntityKey !== "" && !marks.some((object) => object.key === entry.markupEntityKey) && <option value={entry.markupEntityKey}>A mark no longer on this issue</option>}
                {marks.map((object) => <option key={object.key} value={object.key}>{object.label} ({object.kind === "marker" ? "marker" : "trace"}, sheet {object.sheet + 1})</option>)}
              </select></label>;
            })() : <>
              {textField(`pt-${index}-x`, "Task plan x (optional)", entry.planX, next => setItem({ planX: next }))}
              {textField(`pt-${index}-y`, "Task plan y (optional)", entry.planY, next => setItem({ planY: next }))}
            </>}
            {textField(`pt-${index}-by`, "Task closed by", entry.closedBy, next => setItem({ closedBy: next }))}
            {textField(`pt-${index}-at`, "Task closed at", entry.closedAt, next => setItem({ closedAt: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, punchTasks: value.punchTasks.filter((_, i) => i !== index) })}>Remove task {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.punchTasks.length >= 20000} onClick={() => change({ ...value, punchTasks: [...value.punchTasks, createEmptyConstructionPunchTask()] })}>Add task</button></div>
      {value.punchEvidence.map((entry, index) => {
        const setItem = (patch: Partial<typeof entry>) => change({ ...value, punchEvidence: value.punchEvidence.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Evidence {index + 1}</legend>
          <div className="industry-fields">
            {textField(`pe-${index}-task`, "Evidence task", entry.taskId, next => setItem({ taskId: next }))}
            {textField(`pe-${index}-id`, "Evidence", entry.attachmentId, next => setItem({ attachmentId: next }))}
            <label htmlFor={`${prefix}-pe-${index}-photo`}>Evidence stored photo<select id={`${prefix}-pe-${index}-photo`} aria-label="Evidence stored photo" value={entry.photoId} onChange={event => {
              const picked = photos.find((candidate) => candidate.photoId === event.target.value);
              setItem(picked ? { photoId: picked.photoId, attachmentId: entry.attachmentId.trim() || picked.name, sha256: picked.sha256 ?? entry.sha256 } : { photoId: "" });
            }}>
              <option value="">Typed (no photo stored in the project)</option>
              {entry.photoId !== "" && !photos.some((candidate) => candidate.photoId === entry.photoId) && <option value={entry.photoId}>A photo no longer in the project</option>}
              {photos.map((candidate) => <option key={candidate.photoId} value={candidate.photoId}>{candidate.name}{candidate.capturedAt ? `, taken ${candidate.capturedAt}` : ""}{candidate.caption ? ` - ${candidate.caption}` : ""}</option>)}
            </select></label>
            {textField(`pe-${index}-author`, "Evidence author", entry.authorName, next => setItem({ authorName: next }))}
            {textField(`pe-${index}-at`, storedPhoto(entry.photoId)?.capturedAt ? "Evidence captured at (optional: the photo's own time is used)" : "Evidence captured at", entry.capturedAt, next => setItem({ capturedAt: next }))}
          </div>
          {storedPhoto(entry.photoId)
            ? <p className="industry-note" data-evidence-photo={entry.photoId}>Stored photo {storedPhoto(entry.photoId)!.name}, fingerprint {(storedPhoto(entry.photoId)!.sha256 ?? "").slice(0, 12)}..., kept in this project.</p>
            : textField(`pe-${index}-hash`, "Evidence fingerprint (SHA-256)", entry.sha256, next => setItem({ sha256: next }))}
          <button type="button" onClick={() => change({ ...value, punchEvidence: value.punchEvidence.filter((_, i) => i !== index) })}>Remove evidence {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.punchEvidence.length >= 100000} onClick={() => change({ ...value, punchEvidence: [...value.punchEvidence, createEmptyConstructionPunchEvidence()] })}>Add evidence</button></div>
    </fieldset>

    <div className="industry-actions"><button type="submit" disabled={disabled}>Calculate construction draft</button></div>
    {evaluation && evaluation.error && <p className="industry-error" role="alert" data-construction-error="true">{evaluation.error}</p>}
    {evaluation && evaluation.result && <ConstructionDraftResult result={evaluation.result} />}
  </form>;
}
