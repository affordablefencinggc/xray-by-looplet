import { z, ZodError } from "zod";
import { checkRfiRegister } from "./rfiRegister.ts";
import { AS_BUILT_LABEL, checkAsBuiltMarkup } from "./asBuiltMarkup.ts";
import { checkSiteSafety } from "./permitsAndObservations.ts";
import { safetyVisibilityIssues, type SafetyVisibilityIssue } from "./safetyVisibility.ts";
import { summariseProgressClaims } from "./progressClaims.ts";
import { checkDailySiteReports } from "./dailySiteReport.ts";
import { checkOfflinePackage } from "./offlinePackage.ts";
import { checkPunchList } from "./punchList.ts";
import { checkSyncConflicts } from "./syncConflicts.ts";
import { fieldSectionLabel } from "./fieldSections.ts";
import { checkTemporaryWorksAndLifts } from "./temporaryWorksAndLifts.ts";
import { summariseTimesheets } from "./crewTimesheets.ts";
import { checkDeliveryReceiving } from "./deliveryReceiving.ts";
import { checkInspectionTestPlan } from "./inspectionTestPlan.ts";
import { checkSubmittalRegister } from "./submittalRegister.ts";
import { EMPTY_PROJECT_RECORDS, findProjectRevision, projectRevisionLabel, type IndustryProjectRecords, type ProjectPhoto, type ProjectSupportingDocument } from "../projectRecords.ts";

const text = z.string().max(2000);

const drawingForm = z.object({ drawingId: text, revision: text }).strict();
const rfiForm = z.object({
  rfiId: text,
  subject: text,
  raisedBy: text,
  raisedOn: text,
  drawingId: text,
  drawingRevision: text,
  dueOn: text,
  status: z.enum(["open", "answered", "closed"]),
  answeredBy: text,
  answeredOn: text,
  responseText: text,
  closedOn: text,
  // The project's own drawing issue this question is about (a source drawing register document id). Empty means the
  // drawing and revision are typed. A draft saved before RFIs could be linked opens unlinked.
  sourceDocumentId: text.default(""),
}).strict();

const submittalForm = z.object({ submittalId: text, title: text, reviewRoute: text, reviewDueOn: text }).strict();
// supportingEntryId links a submission's file to an entry of the project's supporting documents; empty means typed.
const submissionForm = z.object({ submittalId: text, revisionNumber: text, submittedOn: text, fileSha256: text, supportingEntryId: text.default("") }).strict();
const reviewForm = z.object({
  submittalId: text, revisionNumber: text, reviewer: text, reviewedOn: text,
  outcome: z.enum(["approved", "approved-as-noted", "revise-and-resubmit", "rejected"]),
}).strict();

// releaseRecordEntryId rests a hold point's release on an inspection record in the project's supporting documents; empty means
// the release is typed only. Older drafts open without records.
const itpStepForm = z.object({
  stepId: text, description: text, kind: z.enum(["hold", "witness", "surveillance"]),
  completedAt: text, completedBy: text, releasedBy: text, releasedAt: text, releaseRecordEntryId: text.default(""),
}).strict();

const asBuiltSourceForm = z.object({ drawingId: text, revision: text, objectIds: text }).strict();
const asBuiltRedlineForm = z.object({
  redlineId: text, drawingId: text, revision: text, change: z.enum(["add", "remove", "move"]), targetObjectId: text,
  fromX: text, fromY: text, toX: text, toY: text, capturedBy: text, capturedAt: text, note: text,
  // Linked to the project's records: the drawing issue in the register, the object recorded on it that the redline changes and
  // the mark drawn on the plan that gives its position. Empty means typed; an older draft opens typed.
  sourceDocumentId: text.default(""), targetEntityKey: text.default(""), markupEntityKey: text.default(""),
}).strict();

const deliveryOrderForm = z.object({ orderId: text, orderedOn: text }).strict();
const deliveryOrderLineForm = z.object({ orderId: text, itemCode: text, unit: text, orderedQty: text }).strict();
const deliveryDocketForm = z.object({ docketNumber: text, orderId: text, deliveredOn: text, receivedBy: text }).strict();
const deliveryDocketLineForm = z.object({ docketNumber: text, itemCode: text, unit: text, deliveredQty: text, rejectedQty: text, rejectionReason: text.default("") }).strict();
// Returns to the supplier and supplier invoices or credit notes, each a header with lines, like dockets. Older drafts open with none.
const deliveryReturnForm = z.object({ returnNumber: text, orderId: text, returnedOn: text }).strict();
const deliveryReturnLineForm = z.object({ returnNumber: text, itemCode: text, unit: text, returnedQty: text, reason: text }).strict();
const deliveryInvoiceForm = z.object({ invoiceNumber: text, orderId: text, invoicedOn: text, kind: z.enum(["invoice", "credit-note"]) }).strict();
const deliveryInvoiceLineForm = z.object({ invoiceNumber: text, itemCode: text, unit: text, qty: text }).strict();

// approvedBy and approvedOn record who approved the hours and when; takeoffItemId links a cost code's installed quantity to
// one of the project's takeoff items. All default to empty so a draft saved before them opens unapproved and unlinked.
const timesheetEntryForm = z.object({ entryId: text, worker: text, workDate: text, costCode: text, hours: text, approvedBy: text.default(""), approvedOn: text.default("") }).strict();
const timesheetOutputForm = z.object({ costCode: text, unit: text, installedQty: text, takeoffItemId: text.default("") }).strict();

// permitEntryId rests a permit on its document in the project's supporting documents; evidencePhotoId closes an observation with
// a photo stored in the project. Empty means typed; older drafts open typed.
const safetyPermitForm = z.object({
  permitId: text, permitType: text, holder: text, validFrom: text, validTo: text, conditions: text, acknowledgedConditions: text, issuedBy: text,
  permitEntryId: text.default(""),
}).strict();
const safetyWorkForm = z.object({ workId: text, description: text, workDate: text, requiredPermitTypes: text }).strict();
const safetyObservationForm = z.object({
  observationId: text, raisedOn: text, raisedBy: text, severity: z.enum(["low", "medium", "high"]), description: text,
  correctiveActionDueOn: text, closedOn: text, closedBy: text, evidenceSha256: text, evidencePhotoId: text.default(""),
}).strict();

// takeoffItemId links a contract item to one of the project's takeoff items (its measured evidence). Empty means not
// linked; a draft saved before items could be linked opens unlinked.
const claimItemForm = z.object({ itemCode: text, unit: text, contractQty: text, rate: text, takeoffItemId: text.default("") }).strict();
const claimForm = z.object({ claimNumber: text, periodEnd: text }).strict();
const claimLineForm = z.object({ claimNumber: text, itemCode: text, cumulativeQty: text }).strict();

// calcPackageEntryId links the item to its calculation package in the project's supporting documents; empty means not
// linked, and a draft saved before items could be linked opens unlinked.
const twItemForm = z.object({ itemId: text, description: text, designedBy: text, checkedBy: text, approvedBy: text, approvedOn: text, inUseFrom: text, calcPackageEntryId: text.default("") }).strict();
const twCraneForm = z.object({ craneId: text }).strict();
const twChartForm = z.object({ craneId: text, radiusM: text, capacityKg: text }).strict();
const twLiftForm = z.object({ liftId: text, craneId: text, radiusM: text, loadKg: text, riggingKg: text, hookBlockKg: text }).strict();

const offlineRequiredForm = z.object({ itemId: text, kind: z.enum(["drawing", "checklist"]), revision: text }).strict();
const offlineBundledForm = z.object({ itemId: text, revision: text, sha256: text, sizeBytes: text }).strict();
const offlineExpectedForm = z.object({ itemId: text, sha256: text }).strict();

const syncServerForm = z.object({ recordId: text, version: text, sha256: text }).strict();
const syncPushForm = z.object({ device: text, recordId: text, baseVersion: text, sha256: text, editedAt: text }).strict();
// F-14: a field copy's state on this device. Each section's SHA-256 as the copy was taken; copies kept when a section was
// replaced or changed differently on both devices (never deleted); and each exchange of copies.
const fieldPrintForm = z.object({ sectionId: text, sha256: text }).strict();
const fieldCopyOfForm = z.object({ copyId: text, takenAt: text, takenBy: text, base: z.array(fieldPrintForm).max(100) }).strict();
const fieldKeptForm = z.object({
  keptId: text, sectionId: text, state: z.enum(["awaiting-review", "chosen", "not-chosen", "before-field-copy"]),
  from: text, keptAt: text, resolvedAt: text.default(""), value: z.string().max(1_000_000),
}).strict();
const fieldExchangeForm = z.object({
  at: text, kind: z.enum(["saved-copy", "saved-return", "opened", "brought-back"]), from: text, copyId: text,
  taken: z.array(text).max(100), kept: z.array(text).max(100), same: z.array(text).max(100), conflicts: z.array(text).max(100),
  prints: z.array(fieldPrintForm).max(100).default([]),
  /** Review finding 11: on a return brought back, the sections whose base in the file did not match what this device issued. */
  unmatched: z.array(text).max(100).default([]),
}).strict();

const dsrReportForm = z.object({
  reportId: text, siteId: text, reportDate: text, authorName: text, authorRole: text, createdAt: text, weatherConditions: text, weatherHoursLost: text,
}).strict();
const dsrLabourForm = z.object({ reportId: text, trade: text, workers: text, hoursEach: text }).strict();
const dsrPlantForm = z.object({ reportId: text, item: text, hours: text }).strict();
const dsrWorkForm = z.object({ reportId: text, description: text, locationRef: text }).strict();
// photoId links an attachment to a photo stored in the project; empty means typed. Older drafts open typed.
const dsrAttachmentForm = z.object({ reportId: text, attachmentId: text, fileName: text, sha256: text, authorName: text, capturedAt: text, photoId: text.default("") }).strict();

// sourceDocumentId and markupEntityKey locate a task by a mark drawn on a drawing issue in the project's register; photoId links
// evidence to a photo stored in the project. Empty means typed; older drafts open typed.
const punchTaskForm = z.object({
  taskId: text, title: text, area: text, planX: text, planY: text, assignee: text, dueDate: text,
  status: z.enum(["open", "in-progress", "closed"]), closedBy: text, closedAt: text,
  sourceDocumentId: text.default(""), markupEntityKey: text.default(""),
}).strict();
const punchEvidenceForm = z.object({ taskId: text, attachmentId: text, sha256: text, authorName: text, capturedAt: text, photoId: text.default("") }).strict();

export const constructionFormSchema = z.object({
  asOf: text,
  currentRevisions: z.array(drawingForm).max(2000),
  rfis: z.array(rfiForm).max(5000),
  // The submittal fields default to empty so a draft saved before they existed still opens.
  submittalAsOf: text.default(""),
  submittals: z.array(submittalForm).max(2000).default([]),
  submissions: z.array(submissionForm).max(10000).default([]),
  reviews: z.array(reviewForm).max(50000).default([]),
  punchAsOf: text.default(""),
  punchTasks: z.array(punchTaskForm).max(20000).default([]),
  punchEvidence: z.array(punchEvidenceForm).max(100000).default([]),
  dsrReports: z.array(dsrReportForm).max(5000).default([]),
  dsrLabour: z.array(dsrLabourForm).max(50000).default([]),
  dsrPlant: z.array(dsrPlantForm).max(50000).default([]),
  dsrWork: z.array(dsrWorkForm).max(50000).default([]),
  dsrAttachments: z.array(dsrAttachmentForm).max(100000).default([]),
  syncServer: z.array(syncServerForm).max(20000).default([]),
  syncPushes: z.array(syncPushForm).max(50000).default([]),
  offlineRequired: z.array(offlineRequiredForm).max(20000).default([]),
  offlineBundled: z.array(offlineBundledForm).max(20000).default([]),
  offlineExpected: z.array(offlineExpectedForm).max(20000).default([]),
  // From the project: the required list is the project's current drawings and confirmed documents, and what is held is what this
  // device's own storage held when it was last checked. Older drafts open typed.
  offlineFromProject: z.boolean().default(false),
  offlineDeviceCheckedAt: text.default(""),
  offlineDeviceCopies: z.array(z.object({ documentId: text, sha256: text, sizeBytes: text }).strict()).max(20000).default([]),
  // F-14: this device's own name and field-copy state; none of it travels in a copy. Older drafts open without it.
  fieldDeviceName: text.default(""),
  fieldCopyOf: fieldCopyOfForm.nullable().default(null),
  fieldKept: z.array(fieldKeptForm).max(2000).default([]),
  fieldExchanges: z.array(fieldExchangeForm).max(2000).default([]),
  twItems: z.array(twItemForm).max(5000).default([]),
  twCranes: z.array(twCraneForm).max(500).default([]),
  twChart: z.array(twChartForm).max(20000).default([]),
  twLifts: z.array(twLiftForm).max(20000).default([]),
  claimItems: z.array(claimItemForm).max(5000).default([]),
  claims: z.array(claimForm).max(1000).default([]),
  claimLines: z.array(claimLineForm).max(100000).default([]),
  safetyAsOf: text.default(""),
  safetyPermits: z.array(safetyPermitForm).max(5000).default([]),
  safetyWork: z.array(safetyWorkForm).max(20000).default([]),
  safetyObservations: z.array(safetyObservationForm).max(20000).default([]),
  timesheetEntries: z.array(timesheetEntryForm).max(50000).default([]),
  timesheetOutputs: z.array(timesheetOutputForm).max(5000).default([]),
  deliveryOrders: z.array(deliveryOrderForm).max(2000).default([]),
  deliveryOrderLines: z.array(deliveryOrderLineForm).max(20000).default([]),
  deliveryDockets: z.array(deliveryDocketForm).max(20000).default([]),
  deliveryDocketLines: z.array(deliveryDocketLineForm).max(100000).default([]),
  deliveryReturns: z.array(deliveryReturnForm).max(20000).default([]),
  deliveryReturnLines: z.array(deliveryReturnLineForm).max(100000).default([]),
  deliveryInvoices: z.array(deliveryInvoiceForm).max(20000).default([]),
  deliveryInvoiceLines: z.array(deliveryInvoiceLineForm).max(100000).default([]),
  asBuiltSources: z.array(asBuiltSourceForm).max(2000).default([]),
  asBuiltRedlines: z.array(asBuiltRedlineForm).max(20000).default([]),
  itpPlanId: text.default(""),
  itpReleasers: text.default(""),
  itpSteps: z.array(itpStepForm).max(5000).default([]),
  calculated: z.boolean(),
}).strict();

export type ConstructionForm = z.infer<typeof constructionFormSchema>;
export type ConstructionDrawingForm = ConstructionForm["currentRevisions"][number];
export type ConstructionRfiForm = ConstructionForm["rfis"][number];

export const createEmptyConstructionDrawing = (): ConstructionDrawingForm => ({ drawingId: "", revision: "" });
export const createEmptyConstructionRfi = (): ConstructionRfiForm => ({
  rfiId: "", subject: "", raisedBy: "", raisedOn: "", drawingId: "", drawingRevision: "", dueOn: "",
  status: "open", answeredBy: "", answeredOn: "", responseText: "", closedOn: "", sourceDocumentId: "",
});
export const createEmptyConstructionSubmittal = (): ConstructionForm["submittals"][number] => ({ submittalId: "", title: "", reviewRoute: "", reviewDueOn: "" });
export const createEmptyConstructionSubmission = (): ConstructionForm["submissions"][number] => ({ submittalId: "", revisionNumber: "", submittedOn: "", fileSha256: "", supportingEntryId: "" });
export const createEmptyConstructionReview = (): ConstructionForm["reviews"][number] => ({ submittalId: "", revisionNumber: "", reviewer: "", reviewedOn: "", outcome: "approved" });
export const createEmptyConstructionItpStep = (): ConstructionForm["itpSteps"][number] => ({ stepId: "", description: "", kind: "surveillance", completedAt: "", completedBy: "", releasedBy: "", releasedAt: "", releaseRecordEntryId: "" });
export const createEmptyConstructionAsBuiltSource = (): ConstructionForm["asBuiltSources"][number] => ({ drawingId: "", revision: "", objectIds: "" });
export const createEmptyConstructionAsBuiltRedline = (): ConstructionForm["asBuiltRedlines"][number] => ({
  redlineId: "", drawingId: "", revision: "", change: "add", targetObjectId: "", fromX: "", fromY: "", toX: "", toY: "", capturedBy: "", capturedAt: "", note: "",
  sourceDocumentId: "", targetEntityKey: "", markupEntityKey: "",
});
export const createEmptyConstructionDeliveryOrder = (): ConstructionForm["deliveryOrders"][number] => ({ orderId: "", orderedOn: "" });
export const createEmptyConstructionDeliveryOrderLine = (): ConstructionForm["deliveryOrderLines"][number] => ({ orderId: "", itemCode: "", unit: "", orderedQty: "" });
export const createEmptyConstructionDeliveryDocket = (): ConstructionForm["deliveryDockets"][number] => ({ docketNumber: "", orderId: "", deliveredOn: "", receivedBy: "" });
export const createEmptyConstructionDeliveryDocketLine = (): ConstructionForm["deliveryDocketLines"][number] => ({ docketNumber: "", itemCode: "", unit: "", deliveredQty: "", rejectedQty: "", rejectionReason: "" });
export const createEmptyConstructionDeliveryReturn = (): ConstructionForm["deliveryReturns"][number] => ({ returnNumber: "", orderId: "", returnedOn: "" });
export const createEmptyConstructionDeliveryReturnLine = (): ConstructionForm["deliveryReturnLines"][number] => ({ returnNumber: "", itemCode: "", unit: "", returnedQty: "", reason: "" });
export const createEmptyConstructionDeliveryInvoice = (): ConstructionForm["deliveryInvoices"][number] => ({ invoiceNumber: "", orderId: "", invoicedOn: "", kind: "invoice" });
export const createEmptyConstructionDeliveryInvoiceLine = (): ConstructionForm["deliveryInvoiceLines"][number] => ({ invoiceNumber: "", itemCode: "", unit: "", qty: "" });
export const createEmptyConstructionTimesheetEntry = (): ConstructionForm["timesheetEntries"][number] => ({ entryId: "", worker: "", workDate: "", costCode: "", hours: "", approvedBy: "", approvedOn: "" });
export const createEmptyConstructionTimesheetOutput = (): ConstructionForm["timesheetOutputs"][number] => ({ costCode: "", unit: "", installedQty: "", takeoffItemId: "" });
export const createEmptyConstructionSafetyPermit = (): ConstructionForm["safetyPermits"][number] => ({ permitId: "", permitType: "", holder: "", validFrom: "", validTo: "", conditions: "", acknowledgedConditions: "", issuedBy: "", permitEntryId: "" });
export const createEmptyConstructionSafetyWork = (): ConstructionForm["safetyWork"][number] => ({ workId: "", description: "", workDate: "", requiredPermitTypes: "" });
export const createEmptyConstructionSafetyObservation = (): ConstructionForm["safetyObservations"][number] => ({ observationId: "", raisedOn: "", raisedBy: "", severity: "low", description: "", correctiveActionDueOn: "", closedOn: "", closedBy: "", evidenceSha256: "", evidencePhotoId: "" });
export const createEmptyConstructionClaimItem = (): ConstructionForm["claimItems"][number] => ({ itemCode: "", unit: "", contractQty: "", rate: "", takeoffItemId: "" });
export const createEmptyConstructionClaim = (): ConstructionForm["claims"][number] => ({ claimNumber: "", periodEnd: "" });
export const createEmptyConstructionClaimLine = (): ConstructionForm["claimLines"][number] => ({ claimNumber: "", itemCode: "", cumulativeQty: "" });
export const createEmptyConstructionTwItem = (): ConstructionForm["twItems"][number] => ({ itemId: "", description: "", designedBy: "", checkedBy: "", approvedBy: "", approvedOn: "", inUseFrom: "", calcPackageEntryId: "" });
export const createEmptyConstructionTwCrane = (): ConstructionForm["twCranes"][number] => ({ craneId: "" });
export const createEmptyConstructionTwChartPoint = (): ConstructionForm["twChart"][number] => ({ craneId: "", radiusM: "", capacityKg: "" });
export const createEmptyConstructionTwLift = (): ConstructionForm["twLifts"][number] => ({ liftId: "", craneId: "", radiusM: "", loadKg: "", riggingKg: "", hookBlockKg: "" });
export const createEmptyConstructionOfflineRequired = (): ConstructionForm["offlineRequired"][number] => ({ itemId: "", kind: "drawing", revision: "" });
export const createEmptyConstructionOfflineBundled = (): ConstructionForm["offlineBundled"][number] => ({ itemId: "", revision: "", sha256: "", sizeBytes: "" });
export const createEmptyConstructionOfflineExpected = (): ConstructionForm["offlineExpected"][number] => ({ itemId: "", sha256: "" });
export const createEmptyConstructionSyncServer = (): ConstructionForm["syncServer"][number] => ({ recordId: "", version: "", sha256: "" });
export const createEmptyConstructionSyncPush = (): ConstructionForm["syncPushes"][number] => ({ device: "", recordId: "", baseVersion: "", sha256: "", editedAt: "" });
export const createEmptyConstructionDsrReport = (): ConstructionForm["dsrReports"][number] => ({ reportId: "", siteId: "", reportDate: "", authorName: "", authorRole: "", createdAt: "", weatherConditions: "", weatherHoursLost: "" });
export const createEmptyConstructionDsrLabour = (): ConstructionForm["dsrLabour"][number] => ({ reportId: "", trade: "", workers: "", hoursEach: "" });
export const createEmptyConstructionDsrPlant = (): ConstructionForm["dsrPlant"][number] => ({ reportId: "", item: "", hours: "" });
export const createEmptyConstructionDsrWork = (): ConstructionForm["dsrWork"][number] => ({ reportId: "", description: "", locationRef: "" });
export const createEmptyConstructionDsrAttachment = (): ConstructionForm["dsrAttachments"][number] => ({ reportId: "", attachmentId: "", fileName: "", sha256: "", authorName: "", capturedAt: "", photoId: "" });
export const createEmptyConstructionPunchTask = (): ConstructionForm["punchTasks"][number] => ({ taskId: "", title: "", area: "", planX: "", planY: "", assignee: "", dueDate: "", status: "open", closedBy: "", closedAt: "", sourceDocumentId: "", markupEntityKey: "" });
export const createEmptyConstructionPunchEvidence = (): ConstructionForm["punchEvidence"][number] => ({ taskId: "", attachmentId: "", sha256: "", authorName: "", capturedAt: "", photoId: "" });
export const createEmptyConstructionForm = (): ConstructionForm => ({
  asOf: "",
  currentRevisions: [],
  rfis: [],
  submittalAsOf: "",
  submittals: [],
  submissions: [],
  reviews: [],
  punchAsOf: "",
  punchTasks: [],
  punchEvidence: [],
  dsrReports: [],
  dsrLabour: [],
  dsrPlant: [],
  dsrWork: [],
  dsrAttachments: [],
  syncServer: [],
  syncPushes: [],
  offlineRequired: [],
  offlineBundled: [],
  offlineExpected: [],
  offlineFromProject: false,
  offlineDeviceCheckedAt: "",
  offlineDeviceCopies: [],
  twItems: [],
  twCranes: [],
  twChart: [],
  twLifts: [],
  claimItems: [],
  claims: [],
  claimLines: [],
  safetyAsOf: "",
  safetyPermits: [],
  safetyWork: [],
  safetyObservations: [],
  timesheetEntries: [],
  timesheetOutputs: [],
  deliveryOrders: [],
  deliveryOrderLines: [],
  deliveryDockets: [],
  deliveryDocketLines: [],
  deliveryReturns: [],
  deliveryReturnLines: [],
  deliveryInvoices: [],
  deliveryInvoiceLines: [],
  asBuiltSources: [],
  asBuiltRedlines: [],
  itpPlanId: "",
  itpReleasers: "",
  itpSteps: [],
  fieldDeviceName: "",
  fieldCopyOf: null,
  fieldKept: [],
  fieldExchanges: [],
  calculated: false,
});

function requiredText(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the identifier.`);
  return trimmed;
}

/** A real calendar date typed as YYYY-MM-DD, refused in words. The clock is never read: the date is the user's. */
function dateFrom(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the date as YYYY-MM-DD.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) throw Error(`${label}: enter the date as YYYY-MM-DD.`);
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) throw Error(`${label}: that is not a real calendar date.`);
  return trimmed;
}

const optionalDateFrom = (value: string, label: string): string | undefined => (value.trim() === "" ? undefined : dateFrom(value, label));

/** A date and time with its time zone, like 2026-10-20T09:30:00+10:00 or 2026-10-20T09:30:00Z. The same check the engine makes. */
function timestampFrom(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the date and time with its time zone, like 2026-10-20T09:30:00+10:00.`);
  if (!z.string().datetime({ offset: true }).safeParse(trimmed).success) throw Error(`${label}: enter a real date and time with its time zone, like 2026-10-20T09:30:00+10:00.`);
  return trimmed;
}

/** A position coordinate as typed: any decimal including zero and negative. */
function pointCoordinateFrom(value: string, label: string): number {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the value.`);
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) throw Error(`${label}: enter an explicit decimal value.`);
  const number = Number(trimmed);
  if (!Number.isFinite(number)) throw Error(`${label}: value is outside the supported numeric range.`);
  return number;
}

/** A quantity as typed: a decimal of at most three places, so sums are exact in thousandths. Zero is allowed only where the caller says so. */
function quantityFrom(value: string, label: string, allowZero: boolean): number {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the value${allowZero ? " (0 if none)" : ""}.`);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) throw Error(`${label}: enter an explicit decimal value.`);
  const number = Number(trimmed);
  if (!Number.isFinite(number) || number > 1_000_000_000) throw Error(`${label}: value is outside the supported numeric range.`);
  if (!allowZero && number === 0) throw Error(`${label}: enter a value greater than zero.`);
  if (Math.abs(number * 1000 - Math.round(number * 1000)) > 1e-6) throw Error(`${label}: enter at most 3 decimal places.`);
  return number;
}

/** Hours as typed: more than 0, at most 24, at most two decimals, so totals are exact in hundredths. */
function hoursFrom(value: string, label: string): number {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the hours.`);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) throw Error(`${label}: enter an explicit decimal value.`);
  const number = Number(trimmed);
  if (!Number.isFinite(number)) throw Error(`${label}: value is outside the supported numeric range.`);
  if (!(number > 0)) throw Error(`${label}: enter a value greater than zero.`);
  if (number > 24) throw Error(`${label}: one entry cannot be more than 24 hours.`);
  if (Math.abs(number * 100 - Math.round(number * 100)) > 1e-6) throw Error(`${label}: enter at most 2 decimal places.`);
  return number;
}

/** A rate typed in whole currency units with at most two decimals (12.50), as whole minor units (1250). Exact: no floating point. */
function rateMinorFrom(value: string, label: string): number {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the rate.`);
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) throw Error(`${label}: enter an amount with at most 2 decimal places, like 12.50.`);
  const minor = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor > 1_000_000_000_000) throw Error(`${label}: value is outside the supported range.`);
  if (minor <= 0) throw Error(`${label}: enter a value greater than zero.`);
  return minor;
}

/** A file fingerprint as typed: 64 lowercase hex characters (a SHA-256), refused in words otherwise. */
function fingerprintFrom(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the 64-character lowercase hex SHA-256 of the file.`);
  if (!/^[a-f0-9]{64}$/.test(trimmed)) throw Error(`${label}: enter the 64-character lowercase hex SHA-256 of the file.`);
  return trimmed;
}

/** A revision number as typed: a whole number from zero (zero is the first submission). */
function revisionFrom(value: string, label: string): number {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the revision number (0 for the first submission).`);
  if (!/^\d{1,6}$/.test(trimmed)) throw Error(`${label}: enter a whole number, 0 or more.`);
  return Number(trimmed);
}

/** A row the user has not started yet is skipped. status has a value of its own, so it does not count. */
function rowIsBlank(fields: readonly string[]): boolean {
  return fields.every((field) => field.trim() === "");
}

export type ConstructionRfiLink = {
  rfiId: string; documentId: string; drawingLabel: string; revisionLabel: string;
  revisionStatus: "current" | "superseded" | "needs-review"; fileName: string | null;
};
export type ConstructionRfiBindingIssue = { kind: "linked-revision-missing"; rfiId: string; documentId: string };
export type ConstructionRfiResult = Omit<ReturnType<typeof checkRfiRegister>, "issues"> & {
  issues: Array<ReturnType<typeof checkRfiRegister>["issues"][number] | ConstructionRfiBindingIssue>;
  /** RFIs linked to an issue in the project's drawing register, with that issue's status from the register. */
  links: ConstructionRfiLink[];
};

/** A contract item linked to a takeoff item: the latest claim's cumulative quantity beside what the takeoff measures now. */
export type ConstructionClaimMeasured = {
  itemCode: string; takeoffItemId: string; takeoffName: string; unit: string; measuredQty: number;
  countedMeasurements: number; notCounted: number; claimNumber: number; claimedQty: number; documentName: string | null;
};
export type ConstructionClaimBindingIssue =
  | { kind: "claimed-more-than-measured"; claimNumber: number; itemCode: string; claimedQty: number; measuredQty: number; unit: string; takeoffName: string }
  | { kind: "takeoff-item-missing"; itemCode: string; takeoffItemId: string }
  | { kind: "unit-differs-from-takeoff"; itemCode: string; unit: string; takeoffUnit: string; takeoffName: string }
  | { kind: "measured-evidence-unavailable"; itemCode: string; reason: string }
  | { kind: "measurements-not-counted"; itemCode: string; takeoffName: string; count: number };
export type ConstructionClaimsResult = Omit<ReturnType<typeof summariseProgressClaims>, "issues"> & {
  issues: Array<ReturnType<typeof summariseProgressClaims>["issues"][number] | ConstructionClaimBindingIssue>;
  measured: ConstructionClaimMeasured[];
};

/** Where a cost code's installed quantity came from when it is read from the project's takeoff. */
export type ConstructionTimesheetInstalledFrom = { takeoffItemId: string; takeoffName: string; documentName: string | null; countedMeasurements: number };
export type ConstructionTimesheetBindingIssue =
  | { kind: "output-takeoff-item-missing"; costCode: string; takeoffItemId: string }
  | { kind: "output-unit-differs-from-takeoff"; costCode: string; unit: string; takeoffUnit: string; takeoffName: string }
  | { kind: "output-measured-evidence-unavailable"; costCode: string; reason: string }
  | { kind: "output-nothing-measured"; costCode: string; takeoffName: string }
  | { kind: "output-measurements-not-counted"; costCode: string; takeoffName: string; count: number };
type TimesheetSummary = ReturnType<typeof summariseTimesheets>;
export type ConstructionTimesheetResult = Omit<TimesheetSummary, "issues" | "byCostCode"> & {
  issues: Array<TimesheetSummary["issues"][number] | ConstructionTimesheetBindingIssue>;
  byCostCode: Array<TimesheetSummary["byCostCode"][number] & { installedFrom: ConstructionTimesheetInstalledFrom | null }>;
};

/** Each temporary works item beside the calculation package it relies on, read from the project's supporting documents. */
export type ConstructionCalcPackageRow = {
  itemId: string; entryId: string | null; title: string | null; type: string | null;
  reviewState: "needs-review" | "confirmed-current" | "superseded" | null; fileName: string | null; sha256: string | null;
  status: "checked" | "not-linked" | "missing" | "not-reviewed" | "superseded" | "file-changed";
};
export type ConstructionCalcPackageIssue =
  | { kind: "no-calculation-package"; itemId: string }
  | { kind: "calculation-package-missing"; itemId: string; entryId: string }
  | { kind: "calculation-package-not-reviewed"; itemId: string; title: string }
  | { kind: "calculation-package-superseded"; itemId: string; title: string }
  | ({ kind: "calculation-package-file-changed"; itemId: string; title: string } & FileProblem);
export type ConstructionTemporaryWorksResult = ReturnType<typeof checkTemporaryWorksAndLifts> & {
  packages: ConstructionCalcPackageRow[];
  /** Kept apart from the engine's issues, which compare the typed figures. */
  packageIssues: ConstructionCalcPackageIssue[];
};

/** A redline linked to the project's records, as resolved from them. */
export type ConstructionRedlineLink = {
  redlineId: string; documentId: string; drawingLabel: string; revisionLabel: string;
  revisionStatus: "current" | "superseded" | "needs-review"; fileName: string | null; change: "add" | "move" | "remove";
  target: { key: string; label: string } | null; markup: { key: string; label: string } | null;
  from: { x: number; y: number } | null; to: { x: number; y: number } | null;
};
export type ConstructionRedlineBindingIssue =
  | { kind: "redline-revision-missing"; redlineId: string; documentId: string }
  | { kind: "redline-mark-missing"; redlineId: string; markupEntityKey: string }
  | { kind: "redline-object-missing"; redlineId: string; targetEntityKey: string };
export type ConstructionAsBuiltResult = Omit<ReturnType<typeof checkAsBuiltMarkup>, "issues"> & {
  issues: Array<ReturnType<typeof checkAsBuiltMarkup>["issues"][number] | ConstructionRedlineBindingIssue>;
  links: ConstructionRedlineLink[];
};

/** A photo stored in the project, as used for a report attachment or a task's closing evidence. */
export type ConstructionStoredPhoto = { photoId: string; name: string; sha256: string; capturedAt: string };
/** Review finding 6: what this device found for a listed photo whose bytes it does not hold verified. */
export type ConstructionPhotoBytesProblem = "missing" | "corrupt" | "unreadable" | "unchecked";
/**
 * Review finding 6, and the chief's points 1 and 2 (2026-10-29): a photo chosen as evidence counts only while it is still in the
 * project and this device holds its bytes, verified against its fingerprint. A photo removed from the project, or listed without
 * verified bytes, proves nothing: neither the fingerprint stored when it was chosen nor the one listed in the records is used.
 * A record without `bytes` was built by a caller that did not check (every project record built by industryProjectRecordsFrom says).
 */
type LinkedPhoto = { state: "none" } | { state: "gone" } | { state: "unverified"; bytes: ConstructionPhotoBytesProblem } | { state: "held"; photo: ProjectPhoto };
function linkedPhoto(records: IndustryProjectRecords, photoId: string): LinkedPhoto {
  if (photoId === "") return { state: "none" };
  const listed = records.photos.find((candidate) => candidate.photoId === photoId);
  if (!listed) return { state: "gone" };
  if (listed.bytes !== undefined && listed.bytes !== "verified") return { state: "unverified", bytes: listed.bytes };
  return { state: "held", photo: listed };
}
export type ConstructionDsrResult = Omit<ReturnType<typeof checkDailySiteReports>, "issues"> & {
  issues: Array<ReturnType<typeof checkDailySiteReports>["issues"][number]
    | { kind: "attachment-photo-missing"; reportId: string; photoId: string; name: string }
    | { kind: "attachment-photo-unverified"; reportId: string; photoId: string; name: string; bytes: ConstructionPhotoBytesProblem }>;
  photos: Array<ConstructionStoredPhoto & { reportId: string }>;
};
export type ConstructionPunchLocation = {
  taskId: string; documentId: string; drawingLabel: string; revisionLabel: string; revisionStatus: "current" | "superseded" | "needs-review";
  fileName: string | null; mark: { key: string; label: string }; point: { x: number; y: number };
};
export type ConstructionPunchBindingIssue =
  | { kind: "punch-revision-missing"; taskId: string; documentId: string }
  | { kind: "punch-mark-missing"; taskId: string; markupEntityKey: string }
  | { kind: "punch-location-superseded"; taskId: string; drawingLabel: string; revisionLabel: string }
  | { kind: "evidence-photo-missing"; taskId: string; photoId: string; name: string }
  | { kind: "evidence-photo-unverified"; taskId: string; photoId: string; name: string; bytes: ConstructionPhotoBytesProblem }
  /** A task marked closed whose evidence all failed to count: it is counted as open. */
  | { kind: "closed-task-without-counted-evidence"; taskId: string };
export type ConstructionPunchResult = Omit<ReturnType<typeof checkPunchList>, "issues"> & {
  issues: Array<ReturnType<typeof checkPunchList>["issues"][number] | ConstructionPunchBindingIssue>;
  locations: ConstructionPunchLocation[];
  photos: Array<ConstructionStoredPhoto & { taskId: string }>;
};

/** A submission's file as read from the project's supporting documents. */
export type ConstructionSubmissionFile = { submittalId: string; revisionNumber: number; entryId: string; title: string; fileName: string | null; sha256: string };
export type ConstructionSubmittalResult = Omit<ReturnType<typeof checkSubmittalRegister>, "issues"> & {
  issues: Array<ReturnType<typeof checkSubmittalRegister>["issues"][number]
    | { kind: "submission-file-missing"; submittalId: string; revisionNumber: number; entryId: string }
    | ({ kind: "submission-file-changed"; submittalId: string; revisionNumber: number; title: string } & FileProblem)>;
  files: ConstructionSubmissionFile[];
};

/** A hold point's release record, as read from the project's supporting documents. */
export type ConstructionReleaseRecord = { stepId: string; entryId: string; title: string | null; fileName: string | null; sha256: string | null; status: "confirmed" | "not-confirmed" | "file-changed" | "missing" };
/** Review finding 6: why a supporting document's file does not count: other bytes, not in this device's storage, or not yet checked. */
type FileProblem = { fileState?: "changed" | "missing" | "unchecked" };
const fileProblem = (found: Pick<ProjectSupportingDocument, "fileState">): FileProblem => found.fileState && found.fileState !== "matches" ? { fileState: found.fileState } : {};
export type ConstructionItpBindingIssue =
  | { kind: "release-record-not-confirmed"; stepId: string; title: string }
  | ({ kind: "release-record-file-changed"; stepId: string; title: string } & FileProblem)
  | { kind: "release-record-missing"; stepId: string; entryId: string };
export type ConstructionItpResult = Omit<ReturnType<typeof checkInspectionTestPlan>, "issues"> & {
  issues: Array<ReturnType<typeof checkInspectionTestPlan>["issues"][number] | ConstructionItpBindingIssue>;
  releaseRecords: ConstructionReleaseRecord[];
};

/** A permit's document as read from the project's supporting documents. */
export type ConstructionPermitDocument = { permitId: string; entryId: string; title: string | null; fileName: string | null; sha256: string | null; status: "confirmed" | "not-confirmed" | "file-changed" | "missing" };
export type ConstructionSafetyBindingIssue =
  | { kind: "permit-document-not-confirmed"; permitId: string; title: string }
  | ({ kind: "permit-document-file-changed"; permitId: string; title: string } & FileProblem)
  | { kind: "permit-document-missing"; permitId: string; entryId: string }
  | { kind: "observation-photo-missing"; observationId: string; photoId: string }
  /** Review finding 6: the chosen photo is listed in the project but this device does not hold its verified bytes, so the observation is not closed. */
  | { kind: "observation-photo-unverified"; observationId: string; photoId: string; bytes: ConstructionPhotoBytesProblem };
export type ConstructionSafetyResult = Omit<ReturnType<typeof checkSiteSafety>, "issues"> & {
  issues: Array<ReturnType<typeof checkSiteSafety>["issues"][number] | ConstructionSafetyBindingIssue | SafetyVisibilityIssue>;
  permitDocuments: ConstructionPermitDocument[];
  observationPhotos: Array<{ observationId: string; photoId: string; name: string; sha256: string }>;
};

/** One file the crew needs offline, read from the project's records. */
export type OfflineProjectItem = { itemId: string; kind: "drawing" | "checklist"; revision: string; documentId: string; sha256: string; fileName: string | null };
export type ConstructionOfflineBindingIssue =
  | { kind: "offline-not-on-device"; itemId: string; itemKind: "drawing" | "checklist"; revision: string }
  | { kind: "offline-device-not-checked" }
  | { kind: "offline-drawing-unconfirmed"; itemId: string };
export type ConstructionOfflineResult = Omit<ReturnType<typeof checkOfflinePackage>, "issues"> & {
  issues: Array<ReturnType<typeof checkOfflinePackage>["issues"][number] | ConstructionOfflineBindingIssue>;
  deviceCheck: { checkedAt: string; items: Array<{ itemId: string; kind: "drawing" | "checklist"; revision: string; fileName: string | null; onDevice: boolean }> } | null;
};

/** The current issue of every drawing in the project's register and every supporting document confirmed current there. */
export function offlineProjectItems(records: IndustryProjectRecords): OfflineProjectItem[] {
  const drawings = records.drawings.flatMap((drawing) => {
    const current = drawing.revisions.find((revision) => revision.documentId === drawing.currentDocumentId && revision.status === "current");
    return current ? [{ itemId: drawing.label, kind: "drawing" as const, revision: projectRevisionLabel(current), documentId: current.documentId, sha256: current.sha256, fileName: current.fileName }] : [];
  });
  const documents = records.supportingDocuments.filter((entry) => entry.reviewState === "confirmed-current").map((entry) => ({
    itemId: entry.title, kind: "checklist" as const, revision: "as registered", documentId: entry.documentId, sha256: entry.sha256, fileName: entry.fileName,
  }));
  return [...drawings, ...documents];
}

export type ConstructionFieldCopiesResult = {
  fieldCopyOf: ConstructionForm["fieldCopyOf"];
  lastExchange: ConstructionForm["fieldExchanges"][number] | null;
  awaiting: Array<{ keptId: string; sectionId: string; sectionLabel: string; from: string; keptAt: string }>;
  keptCount: number;
  issues: Array<{ kind: "field-conflict-awaiting"; sectionLabel: string; from: string }>;
};

export type ConstructionFormResult = {
  rfiRegister: ConstructionRfiResult | null;
  submittalRegister: ConstructionSubmittalResult | null;
  inspectionTestPlan: ConstructionItpResult | null;
  asBuiltMarkup: ConstructionAsBuiltResult | null;
  deliveryReceiving: ReturnType<typeof checkDeliveryReceiving> | null;
  crewTimesheets: ConstructionTimesheetResult | null;
  siteSafety: ConstructionSafetyResult | null;
  progressClaims: ConstructionClaimsResult | null;
  temporaryWorksAndLifts: ConstructionTemporaryWorksResult | null;
  offlinePackage: ConstructionOfflineResult | null;
  syncConflicts: ReturnType<typeof checkSyncConflicts> | null;
  fieldCopies: ConstructionFieldCopiesResult | null;
  dailySiteReports: ConstructionDsrResult | null;
  punchList: ConstructionPunchResult | null;
};

/** Run every check the user has entered inputs for. A worksheet with nothing entered reports nothing rather
 * than a zero. Throws an Error with a plain message for the first row that is wrong. */
export function calculateConstructionForm(form: unknown, records: IndustryProjectRecords = EMPTY_PROJECT_RECORDS): ConstructionFormResult {
  const parsed = constructionFormSchema.parse(form);
  const drawings = parsed.currentRevisions.filter((entry) => !rowIsBlank([entry.drawingId, entry.revision]));
  const rfis = parsed.rfis.filter((entry) => !rowIsBlank([entry.rfiId, entry.subject, entry.raisedBy, entry.raisedOn, entry.drawingId, entry.drawingRevision, entry.dueOn, entry.answeredBy, entry.answeredOn, entry.responseText, entry.closedOn, entry.sourceDocumentId]));

  const rfiRegister = (): ConstructionRfiResult | null => {
    if (drawings.length === 0 && rfis.length === 0 && parsed.asOf.trim() === "") return null;
    if (rfis.length === 0) throw Error("RFI register: enter at least one RFI.");
    // The project's register decides the current issue of every drawing it holds; a typed current revision for the
    // same drawing is not used. A drawing with no confirmed current issue is passed as unconfirmed, never guessed.
    const registerCurrent = records.drawings.filter((drawing) => drawing.currentRevisionLabel !== null).map((drawing) => ({ drawingId: drawing.label, revision: drawing.currentRevisionLabel! }));
    const registerLabels = new Set(records.drawings.map((drawing) => drawing.label));
    const typedCurrent = drawings.map((entry, index) => ({
      drawingId: requiredText(entry.drawingId, `Current drawing ${index + 1} id`),
      revision: requiredText(entry.revision, `Current drawing ${index + 1} revision`),
    })).filter((entry) => !registerLabels.has(entry.drawingId));
    const bindingIssues: ConstructionRfiBindingIssue[] = [];
    const links: ConstructionRfiLink[] = [];
    const checked = checkRfiRegister({
      asOf: dateFrom(parsed.asOf, "RFI register as-of date"),
      currentRevisions: [...registerCurrent, ...typedCurrent],
      unconfirmedDrawingIds: records.drawings.filter((drawing) => drawing.currentRevisionLabel === null).map((drawing) => drawing.label),
      rfis: rfis.map((entry, index) => {
        const label = `RFI ${index + 1}`;
        const answered = entry.answeredBy.trim() !== "" || entry.answeredOn.trim() !== "" || entry.responseText.trim() !== "";
        const closedOn = optionalDateFrom(entry.closedOn, `${label} closing date`);
        if (entry.status === "open" && (answered || closedOn !== undefined)) throw Error(`${label}: an open RFI cannot carry a response or a closing date.`);
        if (entry.status !== "open" && !answered) throw Error(`${label}: an ${entry.status} RFI needs a response (who answered, when, and what).`);
        if (entry.status === "answered" && closedOn !== undefined) throw Error(`${label}: an answered RFI has no closing date. Set the status to closed, or clear the date.`);
        if (entry.status === "closed" && closedOn === undefined) throw Error(`${label} closing date: enter the date as YYYY-MM-DD.`);
        const dueOn = optionalDateFrom(entry.dueOn, `${label} due date`);
        return {
          rfiId: requiredText(entry.rfiId, `${label} id`),
          subject: requiredText(entry.subject, `${label} subject`),
          raisedBy: requiredText(entry.raisedBy, `${label} raised by`),
          raisedOn: dateFrom(entry.raisedOn, `${label} raised date`),
          drawing: (() => {
            const documentId = entry.sourceDocumentId.trim();
            if (documentId !== "") {
              const found = findProjectRevision(records, documentId);
              const rfiId = requiredText(entry.rfiId, `${label} id`);
              if (found) {
                const revisionLabel = projectRevisionLabel(found.revision);
                links.push({ rfiId, documentId, drawingLabel: found.drawing.label, revisionLabel, revisionStatus: found.revision.status, fileName: found.revision.fileName });
                return { drawingId: found.drawing.label, revision: revisionLabel };
              }
              // The linked issue is gone from the register: the copy stored when it was picked is checked instead.
              bindingIssues.push({ kind: "linked-revision-missing", rfiId, documentId });
            }
            return { drawingId: requiredText(entry.drawingId, `${label} drawing`), revision: requiredText(entry.drawingRevision, `${label} drawing revision`) };
          })(),
          ...(dueOn === undefined ? {} : { dueOn }),
          status: entry.status,
          ...(!answered ? {} : {
            response: {
              answeredBy: requiredText(entry.answeredBy, `${label} answered by`),
              answeredOn: dateFrom(entry.answeredOn, `${label} answered date`),
              text: requiredText(entry.responseText, `${label} response`),
            },
          }),
          ...(closedOn === undefined ? {} : { closedOn }),
        };
      }),
    });
    return { ...checked, issues: [...bindingIssues, ...checked.issues], links };
  };
  const submittalRows = parsed.submittals.filter((entry) => !rowIsBlank([entry.submittalId, entry.title, entry.reviewRoute, entry.reviewDueOn]));
  const submissionRows = parsed.submissions.filter((entry) => !rowIsBlank([entry.submittalId, entry.revisionNumber, entry.submittedOn, entry.fileSha256, entry.supportingEntryId]));
  const reviewRows = parsed.reviews.filter((entry) => !rowIsBlank([entry.submittalId, entry.revisionNumber, entry.reviewer, entry.reviewedOn]));
  const submittalRegister = (): ConstructionSubmittalResult | null => {
    const fileIssues: ConstructionSubmittalResult["issues"] = [];
    const submissionFiles: ConstructionSubmissionFile[] = [];
    if (submittalRows.length === 0 && submissionRows.length === 0 && reviewRows.length === 0 && parsed.submittalAsOf.trim() === "") return null;
    if (submittalRows.length === 0) throw Error("Submittal register: enter at least one submittal.");
    const ids = submittalRows.map((entry, index) => requiredText(entry.submittalId, `Submittal ${index + 1} id`));
    ids.forEach((id, index) => { if (ids.indexOf(id) !== index) throw Error(`Submittal ${index + 1}: ${id} is listed more than once.`); });
    submissionRows.forEach((entry, index) => {
      const id = entry.submittalId.trim();
      if (id === "") throw Error(`Submission ${index + 1} submittal: enter the identifier.`);
      if (!ids.includes(id)) throw Error(`Submission ${index + 1} submittal: ${id} is not in the list of submittals.`);
      // Check the submission's own revision before any review is matched against it, so a blank revision is named as such.
      revisionFrom(entry.revisionNumber, `Submission ${index + 1} revision`);
    });
    reviewRows.forEach((entry, index) => {
      const id = entry.submittalId.trim();
      if (id === "") throw Error(`Review ${index + 1} submittal: enter the identifier.`);
      const revision = revisionFrom(entry.revisionNumber, `Review ${index + 1} revision`);
      const found = submissionRows.some((submission) => submission.submittalId.trim() === id && submission.revisionNumber.trim() !== "" && Number(submission.revisionNumber.trim()) === revision);
      if (!found) throw Error(`Review ${index + 1}: ${id} has no submission with revision ${revision}.`);
    });
    const submittalChecked = checkSubmittalRegister({
      asOf: dateFrom(parsed.submittalAsOf, "Submittal register as-of date"),
      submittals: submittalRows.map((entry, index) => {
        const label = `Submittal ${index + 1}`;
        const route = entry.reviewRoute.split(",").map((name) => name.trim()).filter((name) => name !== "");
        if (route.length === 0) throw Error(`${label} review route: enter the reviewers in order, separated by commas.`);
        route.forEach((name, i) => { if (route.indexOf(name) !== i) throw Error(`${label} review route: ${name} is listed more than once.`); });
        const submissions = submissionRows.filter((submission) => submission.submittalId.trim() === ids[index]);
        if (submissions.length === 0) throw Error(`${label}: add at least one submission for ${ids[index]}.`);
        const reviewDueOn = optionalDateFrom(entry.reviewDueOn, `${label} review due date`);
        return {
          submittalId: ids[index],
          title: requiredText(entry.title, `${label} title`),
          reviewRoute: route,
          ...(reviewDueOn === undefined ? {} : { reviewDueOn }),
          submissions: submissions.map((submission) => {
            const n = submissionRows.indexOf(submission) + 1;
            const revisionNumber = revisionFrom(submission.revisionNumber, `Submission ${n} revision`);
            // A linked file is read by the fingerprint the project holds for it; a file gone from the project falls back to the
            // fingerprint stored when it was linked, and either problem is said.
            const entryId = submission.supportingEntryId.trim();
            const file = entryId === "" ? null : records.supportingDocuments.find((candidate) => candidate.entryId === entryId) ?? null;
            if (entryId !== "" && !file) fileIssues.push({ kind: "submission-file-missing", submittalId: ids[index], revisionNumber, entryId });
            if (file && !file.fileMatches) fileIssues.push({ kind: "submission-file-changed", submittalId: ids[index], revisionNumber, title: file.title, ...fileProblem(file) });
            if (file) submissionFiles.push({ submittalId: ids[index], revisionNumber, entryId, title: file.title, fileName: file.fileName, sha256: file.sha256 });
            const hash = file ? file.sha256 : submission.fileSha256.trim();
            if (!/^[a-f0-9]{64}$/.test(hash)) throw Error(`Submission ${n} file fingerprint: enter the 64-character lowercase hex SHA-256 of the file.`);
            return {
              revisionNumber,
              submittedOn: dateFrom(submission.submittedOn, `Submission ${n} submitted date`),
              fileSha256: hash,
              reviews: reviewRows.filter((review) => review.submittalId.trim() === ids[index] && Number(review.revisionNumber.trim()) === revisionNumber).map((review) => {
                const r = reviewRows.indexOf(review) + 1;
                return { reviewer: requiredText(review.reviewer, `Review ${r} reviewer`), reviewedOn: dateFrom(review.reviewedOn, `Review ${r} date`), outcome: review.outcome };
              }),
            };
          }),
        };
      }),
    });
    return { ...submittalChecked, issues: [...submittalChecked.issues, ...fileIssues], files: submissionFiles };
  };
  const itpRows = parsed.itpSteps.filter((entry) => !rowIsBlank([entry.stepId, entry.description, entry.completedAt, entry.completedBy, entry.releasedBy, entry.releasedAt, entry.releaseRecordEntryId]));
  const inspectionTestPlan = (): ConstructionItpResult | null => {
    const releaseIssues: ConstructionItpBindingIssue[] = [];
    const releaseRecords: ConstructionReleaseRecord[] = [];
    if (itpRows.length === 0 && parsed.itpPlanId.trim() === "" && parsed.itpReleasers.trim() === "") return null;
    if (itpRows.length === 0) throw Error("Inspection test plan: enter at least one step.");
    const releasers = parsed.itpReleasers.split(",").map((name) => name.trim()).filter((name) => name !== "");
    if (releasers.length === 0) throw Error("Inspection test plan people who may release a hold: enter at least one name, separated by commas.");
    const itpChecked = checkInspectionTestPlan({
      planId: requiredText(parsed.itpPlanId, "Inspection test plan id"),
      authorisedReleasers: releasers,
      steps: itpRows.map((entry, index) => {
        const label = `Step ${index + 1}`;
        const completed = entry.completedAt.trim() !== "";
        if (!completed && entry.completedBy.trim() !== "") throw Error(`${label} completion time: enter the date and time with its time zone, like 2026-10-20T09:30:00+10:00.`);
        const recordId = entry.releaseRecordEntryId.trim();
        let released = entry.releasedBy.trim() !== "" || entry.releasedAt.trim() !== "";
        if ((released || recordId !== "") && entry.kind !== "hold") throw Error(`${label}: only a hold point can be released. Set the type to hold, or clear the release.`);
        // A release resting on an inspection record counts only while that record is confirmed current in the project's
        // supporting documents and its file is unchanged; otherwise it is passed on as no release, so later work is held.
        if (recordId !== "") {
          const stepId = requiredText(entry.stepId, `${label} id`);
          const found = records.supportingDocuments.find((candidate) => candidate.entryId === recordId) ?? null;
          const status: ConstructionReleaseRecord["status"] = !found ? "missing" : !found.fileMatches ? "file-changed" : found.reviewState !== "confirmed-current" ? "not-confirmed" : "confirmed";
          releaseRecords.push({ stepId, entryId: recordId, title: found?.title ?? null, fileName: found?.fileName ?? null, sha256: found?.sha256 ?? null, status });
          if (status === "missing") releaseIssues.push({ kind: "release-record-missing", stepId, entryId: recordId });
          if (status === "file-changed") releaseIssues.push({ kind: "release-record-file-changed", stepId, title: found!.title, ...fileProblem(found!) });
          if (status === "not-confirmed") releaseIssues.push({ kind: "release-record-not-confirmed", stepId, title: found!.title });
          if (status !== "confirmed") released = false;
        }
        return {
          stepId: requiredText(entry.stepId, `${label} id`),
          description: requiredText(entry.description, `${label} description`),
          kind: entry.kind,
          ...(!completed ? {} : { completedAt: timestampFrom(entry.completedAt, `${label} completion time`), completedBy: requiredText(entry.completedBy, `${label} completed by`) }),
          ...(!released ? {} : { release: { releasedBy: requiredText(entry.releasedBy, `${label} released by`), releasedAt: timestampFrom(entry.releasedAt, `${label} release time`) } }),
        };
      }),
    });
    return { ...itpChecked, issues: [...releaseIssues, ...itpChecked.issues], releaseRecords };
  };
  const asBuiltSourceRows = parsed.asBuiltSources.filter((entry) => !rowIsBlank([entry.drawingId, entry.revision, entry.objectIds]));
  const asBuiltRedlineRows = parsed.asBuiltRedlines.filter((entry) => !rowIsBlank([entry.redlineId, entry.drawingId, entry.revision, entry.targetObjectId, entry.fromX, entry.fromY, entry.toX, entry.toY, entry.capturedBy, entry.capturedAt, entry.note, entry.sourceDocumentId, entry.targetEntityKey, entry.markupEntityKey]));
  const asBuiltMarkup = (): ConstructionAsBuiltResult | null => {
    if (asBuiltSourceRows.length === 0 && asBuiltRedlineRows.length === 0) return null;
    const anyLinked = asBuiltRedlineRows.some((entry) => entry.sourceDocumentId.trim() !== "");
    if (asBuiltSourceRows.length === 0 && !anyLinked) throw Error("As-built markup: enter at least one drawing before listing redlines.");
    const drawingIds = asBuiltSourceRows.map((entry, index) => requiredText(entry.drawingId, `As-built drawing ${index + 1} id`));
    drawingIds.forEach((id, index) => { if (drawingIds.indexOf(id) !== index) throw Error(`As-built drawing ${index + 1}: ${id} is listed more than once.`); });
    // The register decides the current issue of every drawing it holds, and that issue's recorded objects are the drawing's
    // objects; a typed drawing with the same label is not used. A drawing with no confirmed current issue is never guessed.
    const registerLabels = new Set(records.drawings.map((drawing) => drawing.label));
    const registerSources = records.drawings.filter((drawing) => drawing.currentDocumentId !== null).map((drawing) => ({
      drawingId: drawing.label,
      revision: drawing.currentRevisionLabel!,
      objectIds: (drawing.revisions.find((revision) => revision.documentId === drawing.currentDocumentId)?.objects ?? []).map((object) => object.key),
    }));
    const typedSources = asBuiltSourceRows.map((entry, index) => ({
      drawingId: drawingIds[index],
      revision: requiredText(entry.revision, `As-built drawing ${index + 1} revision`),
      objectIds: entry.objectIds.split(",").map((id) => id.trim()).filter((id) => id !== ""),
    })).filter((source) => !registerLabels.has(source.drawingId));
    const bindingIssues: ConstructionRedlineBindingIssue[] = [];
    const links: ConstructionRedlineLink[] = [];
    const skipped = new Set<number>();
    const redlines = asBuiltRedlineRows.map((entry, index) => {
        const label = `Redline ${index + 1}`;
        const documentId = entry.sourceDocumentId.trim();
        if (documentId !== "") {
          const redlineId = requiredText(entry.redlineId, `${label} id`);
          const targetKey = entry.targetEntityKey.trim();
          const markKey = entry.markupEntityKey.trim();
          if (entry.change !== "add" && targetKey === "") throw Error(`${label}: a move or remove redline must name the object it changes.`);
          if (entry.change === "add" && targetKey !== "") throw Error(`${label}: an add redline creates a new object and cannot name an existing one.`);
          if (entry.change !== "remove" && markKey === "") throw Error(`${label} position: an ${entry.change} redline needs a mark drawn on the plan for its position.`);
          if (entry.change === "remove" && markKey !== "") throw Error(`${label}: a remove redline carries no position. Clear the mark.`);
          const found = findProjectRevision(records, documentId);
          if (!found) { bindingIssues.push({ kind: "redline-revision-missing", redlineId, documentId }); skipped.add(index); return null; }
          const target = targetKey === "" ? null : found.revision.objects.find((object) => object.key === targetKey) ?? null;
          const mark = markKey === "" ? null : found.revision.objects.find((object) => object.key === markKey) ?? null;
          if (targetKey !== "" && (!target || (entry.change === "move" && !target.first))) { bindingIssues.push({ kind: "redline-object-missing", redlineId, targetEntityKey: targetKey }); skipped.add(index); return null; }
          if (markKey !== "" && (!mark || !mark.first)) { bindingIssues.push({ kind: "redline-mark-missing", redlineId, markupEntityKey: markKey }); skipped.add(index); return null; }
          const revisionLabel = projectRevisionLabel(found.revision);
          const to = mark?.first ?? null;
          const from = entry.change === "move" ? target?.first ?? null : null;
          links.push({
            redlineId, documentId, drawingLabel: found.drawing.label, revisionLabel, revisionStatus: found.revision.status, fileName: found.revision.fileName,
            change: entry.change, target: target ? { key: target.key, label: target.label } : null, markup: mark ? { key: mark.key, label: mark.label } : null, from, to,
          });
          const note = entry.note.trim();
          return {
            redlineId,
            source: { drawingId: found.drawing.label, revision: revisionLabel },
            change: entry.change,
            ...(targetKey === "" ? {} : { targetObjectId: targetKey }),
            ...(from === null ? {} : { from }),
            ...(to === null ? {} : { to }),
            capturedBy: requiredText(entry.capturedBy, `${label} captured by`),
            capturedAt: timestampFrom(entry.capturedAt, `${label} capture time`),
            ...(note === "" ? {} : { note }),
          };
        }
        const target = entry.targetObjectId.trim();
        const hasFrom = entry.fromX.trim() !== "" || entry.fromY.trim() !== "";
        const hasTo = entry.toX.trim() !== "" || entry.toY.trim() !== "";
        if (entry.change !== "add" && target === "") throw Error(`${label}: a move or remove redline must name the object it changes.`);
        if (entry.change === "add" && target !== "") throw Error(`${label}: an add redline creates a new object and cannot name an existing one.`);
        if (entry.change === "add" && !hasTo) throw Error(`${label} position: an add redline needs a position (the to x and y).`);
        if (entry.change === "move" && (!hasFrom || !hasTo)) throw Error(`${label}: a move redline needs both a from and a to position.`);
        if (entry.change === "remove" && (hasFrom || hasTo)) throw Error(`${label}: a remove redline carries no positions. Clear them.`);
        const note = entry.note.trim();
        return {
          redlineId: requiredText(entry.redlineId, `${label} id`),
          source: { drawingId: requiredText(entry.drawingId, `${label} drawing`), revision: requiredText(entry.revision, `${label} drawing revision`) },
          change: entry.change,
          ...(target === "" ? {} : { targetObjectId: target }),
          ...(!hasFrom ? {} : { from: { x: pointCoordinateFrom(entry.fromX, `${label} from x`), y: pointCoordinateFrom(entry.fromY, `${label} from y`) } }),
          ...(!hasTo ? {} : { to: { x: pointCoordinateFrom(entry.toX, `${label} to x`), y: pointCoordinateFrom(entry.toY, `${label} to y`) } }),
          capturedBy: requiredText(entry.capturedBy, `${label} captured by`),
          capturedAt: timestampFrom(entry.capturedAt, `${label} capture time`),
          ...(note === "" ? {} : { note }),
        };
      });
    const sources = [...registerSources, ...typedSources];
    const unconfirmedDrawingIds = records.drawings.filter((drawing) => drawing.currentDocumentId === null).map((drawing) => drawing.label);
    const toCheck = redlines.filter((entry, index): entry is NonNullable<typeof entry> => entry !== null && !skipped.has(index));
    // With no drawing to check against at all (every linked redline unresolved and nothing typed), each remaining redline is
    // an unknown drawing; the check itself needs at least one drawing.
    const checked: ReturnType<typeof checkAsBuiltMarkup> = sources.length === 0 && unconfirmedDrawingIds.length === 0
      ? { status: "draft-unverified", label: AS_BUILT_LABEL, ruleset: "construction-as-built-markup-v1", redlineCount: toCheck.length, linkedRedlineCount: 0,
          issues: toCheck.map((entry) => ({ kind: "unknown-drawing" as const, redlineId: entry.redlineId, drawingId: entry.source.drawingId })) }
      : checkAsBuiltMarkup({ sources, unconfirmedDrawingIds, redlines: toCheck });
    // A redline whose link could not be resolved is counted, though it is not checked.
    // An object recorded on a drawing issue is named by its label in the findings, never by its internal key.
    const objectLabels = new Map(records.drawings.flatMap((drawing) => drawing.revisions.flatMap((revision) => revision.objects.map((object) => [object.key, object.label] as const))));
    const named = checked.issues.map((issue) => issue.kind === "conflicting-redlines" && objectLabels.has(issue.targetObjectId) ? { ...issue, targetLabel: objectLabels.get(issue.targetObjectId)! } : issue);
    return { ...checked, redlineCount: checked.redlineCount + skipped.size, issues: [...bindingIssues, ...named], links };
  };
  const orderRows = parsed.deliveryOrders.filter((entry) => !rowIsBlank([entry.orderId, entry.orderedOn]));
  const orderLineRows = parsed.deliveryOrderLines.filter((entry) => !rowIsBlank([entry.orderId, entry.itemCode, entry.unit, entry.orderedQty]));
  const docketRows = parsed.deliveryDockets.filter((entry) => !rowIsBlank([entry.docketNumber, entry.orderId, entry.deliveredOn, entry.receivedBy]));
  const docketLineRows = parsed.deliveryDocketLines.filter((entry) => !rowIsBlank([entry.docketNumber, entry.itemCode, entry.unit, entry.deliveredQty, entry.rejectedQty, entry.rejectionReason]));
  const returnRows = parsed.deliveryReturns.filter((entry) => !rowIsBlank([entry.returnNumber, entry.orderId, entry.returnedOn]));
  const returnLineRows = parsed.deliveryReturnLines.filter((entry) => !rowIsBlank([entry.returnNumber, entry.itemCode, entry.unit, entry.returnedQty, entry.reason]));
  // kind always has a value, so it does not make an invoice row count as started.
  const invoiceRows = parsed.deliveryInvoices.filter((entry) => !rowIsBlank([entry.invoiceNumber, entry.orderId, entry.invoicedOn]));
  const invoiceLineRows = parsed.deliveryInvoiceLines.filter((entry) => !rowIsBlank([entry.invoiceNumber, entry.itemCode, entry.unit, entry.qty]));
  /** Header-and-lines documents (returns, invoices): unique numbers, every line names a listed header, every header has lines. */
  const documentsWithLines = <H, L>(headers: readonly H[], lines: readonly L[], numberOf: (row: H | L) => string, headerLabel: string, lineLabel: string, field: string) => {
    const numbers = headers.map((entry, index) => requiredText(numberOf(entry), `${headerLabel} ${index + 1} number`));
    numbers.forEach((id, index) => { if (numbers.indexOf(id) !== index) throw Error(`${headerLabel} ${index + 1}: ${id} is listed more than once.`); });
    lines.forEach((entry, index) => {
      const id = numberOf(entry).trim();
      if (id === "") throw Error(`${lineLabel} ${index + 1} ${field}: enter the identifier.`);
      if (!numbers.includes(id)) throw Error(`${lineLabel} ${index + 1} ${field}: ${id} is not in the list of ${field}s.`);
    });
    return numbers.map((id, index) => {
      const own = lines.filter((line) => numberOf(line).trim() === id);
      if (own.length === 0) throw Error(`${headerLabel} ${index + 1}: add at least one ${lineLabel.toLowerCase()} for ${id}.`);
      return { id, header: headers[index], lines: own.map((line) => ({ line, n: lines.indexOf(line) + 1 })) };
    });
  };
  const deliveryReceiving = (): ReturnType<typeof checkDeliveryReceiving> | null => {
    if (orderRows.length === 0 && orderLineRows.length === 0 && docketRows.length === 0 && docketLineRows.length === 0 && returnRows.length === 0 && returnLineRows.length === 0 && invoiceRows.length === 0 && invoiceLineRows.length === 0) return null;
    if (orderRows.length === 0) throw Error("Delivery receiving: enter at least one order before listing lines or dockets.");
    const orderIds = orderRows.map((entry, index) => requiredText(entry.orderId, `Order ${index + 1} id`));
    orderIds.forEach((id, index) => { if (orderIds.indexOf(id) !== index) throw Error(`Order ${index + 1}: ${id} is listed more than once.`); });
    orderLineRows.forEach((entry, index) => {
      const id = entry.orderId.trim();
      if (id === "") throw Error(`Order line ${index + 1} order: enter the identifier.`);
      if (!orderIds.includes(id)) throw Error(`Order line ${index + 1} order: ${id} is not in the list of orders.`);
    });
    const docketNumbers = docketRows.map((entry, index) => requiredText(entry.docketNumber, `Docket ${index + 1} number`));
    docketNumbers.forEach((id, index) => { if (docketNumbers.indexOf(id) !== index) throw Error(`Docket ${index + 1}: ${id} is listed more than once.`); });
    docketLineRows.forEach((entry, index) => {
      const id = entry.docketNumber.trim();
      if (id === "") throw Error(`Docket line ${index + 1} docket: enter the identifier.`);
      if (!docketNumbers.includes(id)) throw Error(`Docket line ${index + 1} docket: ${id} is not in the list of dockets.`);
    });
    return checkDeliveryReceiving({
      orders: orderRows.map((entry, index) => {
        const lines = orderLineRows.filter((line) => line.orderId.trim() === orderIds[index]);
        if (lines.length === 0) throw Error(`Order ${index + 1}: add at least one order line for ${orderIds[index]}.`);
        return {
          orderId: orderIds[index],
          orderedOn: dateFrom(entry.orderedOn, `Order ${index + 1} ordered date`),
          lines: lines.map((line) => {
            const n = orderLineRows.indexOf(line) + 1;
            return { itemCode: requiredText(line.itemCode, `Order line ${n} item`), unit: requiredText(line.unit, `Order line ${n} unit`), orderedQty: quantityFrom(line.orderedQty, `Order line ${n} ordered quantity`, false) };
          }),
        };
      }),
      dockets: docketRows.map((entry, index) => {
        const lines = docketLineRows.filter((line) => line.docketNumber.trim() === docketNumbers[index]);
        if (lines.length === 0) throw Error(`Docket ${index + 1}: add at least one docket line for ${docketNumbers[index]}.`);
        return {
          docketNumber: docketNumbers[index],
          orderId: requiredText(entry.orderId, `Docket ${index + 1} order`),
          deliveredOn: dateFrom(entry.deliveredOn, `Docket ${index + 1} delivered date`),
          receivedBy: requiredText(entry.receivedBy, `Docket ${index + 1} received by`),
          lines: lines.map((line) => {
            const n = docketLineRows.indexOf(line) + 1;
            const deliveredQty = quantityFrom(line.deliveredQty, `Docket line ${n} delivered quantity`, true);
            const rejectedQty = quantityFrom(line.rejectedQty, `Docket line ${n} rejected quantity`, true);
            if (Math.round(rejectedQty * 1000) > Math.round(deliveredQty * 1000)) throw Error(`Docket line ${n} rejected quantity: more than the ${deliveredQty} delivered.`);
            const rejectionReason = line.rejectionReason.trim();
            return { itemCode: requiredText(line.itemCode, `Docket line ${n} item`), unit: requiredText(line.unit, `Docket line ${n} unit`), deliveredQty, rejectedQty, ...(rejectionReason === "" ? {} : { rejectionReason }) };
          }),
        };
      }),
      returns: documentsWithLines(returnRows, returnLineRows, (row) => row.returnNumber, "Return", "Return line", "return").map(({ id, header, lines }, index) => ({
        returnNumber: id,
        orderId: requiredText(header.orderId, `Return ${index + 1} order`),
        returnedOn: dateFrom(header.returnedOn, `Return ${index + 1} returned date`),
        lines: lines.map(({ line, n }) => ({
          itemCode: requiredText(line.itemCode, `Return line ${n} item`),
          unit: requiredText(line.unit, `Return line ${n} unit`),
          returnedQty: quantityFrom(line.returnedQty, `Return line ${n} returned quantity`, false),
          reason: requiredText(line.reason, `Return line ${n} reason`),
        })),
      })),
      invoices: documentsWithLines(invoiceRows, invoiceLineRows, (row) => row.invoiceNumber, "Invoice", "Invoice line", "invoice").map(({ id, header, lines }, index) => ({
        invoiceNumber: id,
        orderId: requiredText(header.orderId, `Invoice ${index + 1} order`),
        invoicedOn: dateFrom(header.invoicedOn, `Invoice ${index + 1} date`),
        kind: header.kind,
        lines: lines.map(({ line, n }) => ({
          itemCode: requiredText(line.itemCode, `Invoice line ${n} item`),
          unit: requiredText(line.unit, `Invoice line ${n} unit`),
          qty: quantityFrom(line.qty, `Invoice line ${n} quantity`, false),
        })),
      })),
    });
  };
  const timesheetEntryRows = parsed.timesheetEntries.filter((entry) => !rowIsBlank([entry.entryId, entry.worker, entry.workDate, entry.costCode, entry.hours, entry.approvedBy, entry.approvedOn]));
  const timesheetOutputRows = parsed.timesheetOutputs.filter((entry) => !rowIsBlank([entry.costCode, entry.unit, entry.installedQty, entry.takeoffItemId]));
  const crewTimesheets = (): ConstructionTimesheetResult | null => {
    if (timesheetEntryRows.length === 0 && timesheetOutputRows.length === 0) return null;
    if (timesheetEntryRows.length === 0) throw Error("Crew timesheets: enter at least one timesheet entry.");
    const bindingIssues: ConstructionTimesheetBindingIssue[] = [];
    const installedFrom = new Map<string, ConstructionTimesheetInstalledFrom>();
    const summary = summariseTimesheets({
      entries: timesheetEntryRows.map((entry, index) => {
        const label = `Timesheet entry ${index + 1}`;
        const approvedBy = entry.approvedBy.trim();
        const approvedOn = entry.approvedOn.trim() === "" ? undefined : dateFrom(entry.approvedOn, `${label} approved date`);
        return {
          entryId: requiredText(entry.entryId, `${label} id`),
          worker: requiredText(entry.worker, `${label} worker`),
          workDate: dateFrom(entry.workDate, `${label} date`),
          costCode: requiredText(entry.costCode, `${label} cost code`),
          hours: hoursFrom(entry.hours, `${label} hours`),
          ...(approvedBy === "" ? {} : { approvedBy }),
          ...(approvedOn === undefined ? {} : { approvedOn }),
        };
      }),
      outputs: timesheetOutputRows.map((entry, index) => {
        const label = `Output ${index + 1}`;
        const costCode = requiredText(entry.costCode, `${label} cost code`);
        const unit = requiredText(entry.unit, `${label} unit`);
        const takeoffItemId = entry.takeoffItemId.trim();
        if (takeoffItemId !== "") {
          // A linked cost code takes its installed quantity from the project's takeoff only: what is typed is not used.
          const found = records.takeoff?.items.find((candidate) => candidate.itemId === takeoffItemId);
          if (!records.takeoff || !found) { bindingIssues.push({ kind: "output-takeoff-item-missing", costCode, takeoffItemId }); return { costCode, unit }; }
          if (found.unit !== unit) { bindingIssues.push({ kind: "output-unit-differs-from-takeoff", costCode, unit, takeoffUnit: found.unit, takeoffName: found.name }); return { costCode, unit }; }
          if (records.takeoff.unavailableReason) { bindingIssues.push({ kind: "output-measured-evidence-unavailable", costCode, reason: records.takeoff.unavailableReason }); return { costCode, unit }; }
          const measuredMilli = Math.round(found.measuredQty * 1000);
          if (found.notCounted > 0) bindingIssues.push({ kind: "output-measurements-not-counted", costCode, takeoffName: found.name, count: found.notCounted });
          if (measuredMilli <= 0) { bindingIssues.push({ kind: "output-nothing-measured", costCode, takeoffName: found.name }); return { costCode, unit }; }
          installedFrom.set(costCode, { takeoffItemId, takeoffName: found.name, documentName: records.takeoff.documentName, countedMeasurements: found.countedMeasurements });
          return { costCode, unit, installedQty: measuredMilli / 1000 };
        }
        const installed = entry.installedQty.trim() === "" ? undefined : quantityFrom(entry.installedQty, `${label} installed quantity`, false);
        return { costCode, unit, ...(installed === undefined ? {} : { installedQty: installed }) };
      }),
    });
    return {
      ...summary,
      issues: [...summary.issues, ...bindingIssues],
      byCostCode: summary.byCostCode.map((row) => ({ ...row, installedFrom: installedFrom.get(row.costCode) ?? null })),
    };
  };
  const permitRows = parsed.safetyPermits.filter((entry) => !rowIsBlank([entry.permitId, entry.permitType, entry.holder, entry.validFrom, entry.validTo, entry.conditions, entry.acknowledgedConditions, entry.issuedBy, entry.permitEntryId]));
  const workRows = parsed.safetyWork.filter((entry) => !rowIsBlank([entry.workId, entry.description, entry.workDate, entry.requiredPermitTypes]));
  const observationRows = parsed.safetyObservations.filter((entry) => !rowIsBlank([entry.observationId, entry.raisedOn, entry.raisedBy, entry.description, entry.correctiveActionDueOn, entry.closedOn, entry.closedBy, entry.evidenceSha256, entry.evidencePhotoId]));
  const semicolonList = (value: string) => value.split(";").map((part) => part.trim()).filter((part) => part !== "");
  const siteSafety = (): ConstructionSafetyResult | null => {
    const safetyIssues: ConstructionSafetyBindingIssue[] = [];
    const permitDocuments: ConstructionPermitDocument[] = [];
    const observationPhotos: ConstructionSafetyResult["observationPhotos"] = [];
    if (permitRows.length === 0 && workRows.length === 0 && observationRows.length === 0 && parsed.safetyAsOf.trim() === "") return null;
    if (permitRows.length === 0 && workRows.length === 0 && observationRows.length === 0) throw Error("Site safety: enter at least one permit, piece of work or observation.");
    const permits = permitRows.map((entry, index) => {
        const label = `Permit ${index + 1}`;
        const validFrom = dateFrom(entry.validFrom, `${label} valid from`);
        const validTo = dateFrom(entry.validTo, `${label} valid to`);
        if (validTo < validFrom) throw Error(`${label} valid to: a permit cannot end before it starts.`);
        return {
          permitId: requiredText(entry.permitId, `${label} id`),
          permitType: requiredText(entry.permitType, `${label} type`),
          holder: requiredText(entry.holder, `${label} holder`),
          validFrom,
          validTo,
          conditions: semicolonList(entry.conditions),
          acknowledgedConditions: semicolonList(entry.acknowledgedConditions),
          issuedBy: requiredText(entry.issuedBy, `${label} issued by`),
        };
      });
    // A permit resting on its document covers work only while that document is confirmed current and its file unchanged.
    const coveringPermits = permits.filter((permit, index) => {
      const entryId = permitRows[index].permitEntryId.trim();
      if (entryId === "") return true;
      const found = records.supportingDocuments.find((candidate) => candidate.entryId === entryId) ?? null;
      const status: ConstructionPermitDocument["status"] = !found ? "missing" : !found.fileMatches ? "file-changed" : found.reviewState !== "confirmed-current" ? "not-confirmed" : "confirmed";
      permitDocuments.push({ permitId: permit.permitId, entryId, title: found?.title ?? null, fileName: found?.fileName ?? null, sha256: found?.sha256 ?? null, status });
      if (status === "missing") safetyIssues.push({ kind: "permit-document-missing", permitId: permit.permitId, entryId });
      if (status === "file-changed") safetyIssues.push({ kind: "permit-document-file-changed", permitId: permit.permitId, title: found!.title, ...fileProblem(found!) });
      if (status === "not-confirmed") safetyIssues.push({ kind: "permit-document-not-confirmed", permitId: permit.permitId, title: found!.title });
      return status === "confirmed";
    });
    const safetyInput = {
      asOf: dateFrom(parsed.safetyAsOf, "Site safety as-of date"),
      permits: coveringPermits,
      work: workRows.map((entry, index) => {
        const label = `Work ${index + 1}`;
        return {
          workId: requiredText(entry.workId, `${label} id`),
          description: requiredText(entry.description, `${label} description`),
          workDate: dateFrom(entry.workDate, `${label} date`),
          requiredPermitTypes: semicolonList(entry.requiredPermitTypes),
        };
      }),
      observations: observationRows.map((entry, index) => {
        const label = `Observation ${index + 1}`;
        const photoId = entry.evidencePhotoId.trim();
        // Review finding 6 and the chief's point 2: a chosen photo removed from the project, or one whose verified bytes this device
        // does not hold, cannot close the observation. The fingerprint stored when it was chosen proves nothing on its own.
        const linked = linkedPhoto(records, photoId);
        if (linked.state === "gone") safetyIssues.push({ kind: "observation-photo-missing", observationId: requiredText(entry.observationId, `${label} id`), photoId });
        if (linked.state === "unverified") safetyIssues.push({ kind: "observation-photo-unverified", observationId: requiredText(entry.observationId, `${label} id`), photoId, bytes: linked.bytes });
        const notHeld = linked.state === "gone" || linked.state === "unverified";
        const stored = linked.state === "held" ? linked.photo : null;
        // A stored photo gives the closing evidence its fingerprint; with no photo chosen, the fingerprint typed is used.
        const evidenceSha256 = stored?.sha256 ?? entry.evidenceSha256.trim();
        if (stored && stored.sha256) observationPhotos.push({ observationId: requiredText(entry.observationId, `${label} id`), photoId, name: stored.name, sha256: stored.sha256 });
        const closing = entry.closedOn.trim() !== "" || entry.closedBy.trim() !== "" || evidenceSha256 !== "";
        const due = optionalDateFrom(entry.correctiveActionDueOn, `${label} corrective action due date`);
        if (closing && !/^[a-f0-9]{64}$/.test(evidenceSha256)) throw Error(`${label} closing evidence: enter the 64-character lowercase hex SHA-256 of the evidence file. An observation closes only with evidence.`);
        return {
          observationId: requiredText(entry.observationId, `${label} id`),
          raisedOn: dateFrom(entry.raisedOn, `${label} raised date`),
          raisedBy: requiredText(entry.raisedBy, `${label} raised by`),
          severity: entry.severity,
          description: requiredText(entry.description, `${label} description`),
          ...(due === undefined ? {} : { correctiveActionDueOn: due }),
          ...(!closing || notHeld ? {} : { closure: { closedOn: dateFrom(entry.closedOn, `${label} closed date`), closedBy: requiredText(entry.closedBy, `${label} closed by`), evidenceSha256 } }),
        };
      }),
    };
    const safetyChecked = checkSiteSafety(safetyInput);
    // F-11: every permit entered (covering work or not) and every observation still open is named, not only counted.
    const visibleIssues = safetyVisibilityIssues({ asOf: safetyInput.asOf, permits, observations: safetyInput.observations });
    // Every permit entered is counted; one that covers no work (its document not confirmed) is still a permit on record.
    return { ...safetyChecked, permitCount: safetyChecked.permitCount + (permits.length - coveringPermits.length), issues: [...safetyIssues, ...safetyChecked.issues, ...visibleIssues], permitDocuments, observationPhotos };
  };
  const claimItemRows = parsed.claimItems.filter((entry) => !rowIsBlank([entry.itemCode, entry.unit, entry.contractQty, entry.rate, entry.takeoffItemId]));
  const claimRows = parsed.claims.filter((entry) => !rowIsBlank([entry.claimNumber, entry.periodEnd]));
  const claimLineRows = parsed.claimLines.filter((entry) => !rowIsBlank([entry.claimNumber, entry.itemCode, entry.cumulativeQty]));
  const progressClaims = (): ConstructionClaimsResult | null => {
    if (claimItemRows.length === 0 && claimRows.length === 0 && claimLineRows.length === 0) return null;
    if (claimItemRows.length === 0) throw Error("Progress claims: enter at least one contract item before listing claims.");
    if (claimRows.length === 0) throw Error("Progress claims: enter at least one claim.");
    const itemCodes = claimItemRows.map((entry, index) => requiredText(entry.itemCode, `Contract item ${index + 1} code`));
    itemCodes.forEach((code, index) => { if (itemCodes.indexOf(code) !== index) throw Error(`Contract item ${index + 1}: ${code} is listed more than once.`); });
    const claimNumbers = claimRows.map((entry, index) => revisionFrom(entry.claimNumber, `Claim ${index + 1} number`));
    claimNumbers.forEach((number, index) => { if (number === 0) throw Error(`Claim ${index + 1} number: enter a number greater than zero.`); if (claimNumbers.indexOf(number) !== index) throw Error(`Claim ${index + 1}: claim ${number} is listed more than once.`); });
    claimLineRows.forEach((entry, index) => {
      const number = revisionFrom(entry.claimNumber, `Claim line ${index + 1} claim`);
      if (!claimNumbers.includes(number)) throw Error(`Claim line ${index + 1} claim: ${number} is not in the list of claims.`);
    });
    const summary = summariseProgressClaims({
      items: claimItemRows.map((entry, index) => ({
        itemCode: itemCodes[index],
        unit: requiredText(entry.unit, `Contract item ${index + 1} unit`),
        contractQty: quantityFrom(entry.contractQty, `Contract item ${index + 1} contract quantity`, false),
        rateMinor: rateMinorFrom(entry.rate, `Contract item ${index + 1} rate`),
      })),
      claims: claimRows.map((entry, index) => ({
        claimNumber: claimNumbers[index],
        periodEnd: dateFrom(entry.periodEnd, `Claim ${index + 1} period end`),
        lines: claimLineRows.filter((line) => Number(line.claimNumber.trim()) === claimNumbers[index]).map((line) => {
          const n = claimLineRows.indexOf(line) + 1;
          return { itemCode: requiredText(line.itemCode, `Claim line ${n} item`), cumulativeQty: quantityFrom(line.cumulativeQty, `Claim line ${n} cumulative quantity`, true) };
        }),
      })),
    });
    // Reconcile linked items with the project's measured takeoff. The latest claim (highest number) is cumulative to
    // date, so it is the one compared with what is measured now. Quantities are compared in exact thousandths.
    const bindingIssues: ConstructionClaimBindingIssue[] = [];
    const measured: ConstructionClaimMeasured[] = [];
    const latest = summary.claims.reduce<(typeof summary.claims)[number] | null>((best, claim) => best === null || claim.claimNumber > best.claimNumber ? claim : best, null);
    const thousandths = (value: number) => Math.round(value * 1000);
    claimItemRows.forEach((entry, index) => {
      const takeoffItemId = entry.takeoffItemId.trim();
      if (takeoffItemId === "") return;
      const itemCode = itemCodes[index];
      const unit = entry.unit.trim();
      const found = records.takeoff?.items.find((candidate) => candidate.itemId === takeoffItemId);
      if (!records.takeoff || !found) { bindingIssues.push({ kind: "takeoff-item-missing", itemCode, takeoffItemId }); return; }
      if (found.unit !== unit) { bindingIssues.push({ kind: "unit-differs-from-takeoff", itemCode, unit, takeoffUnit: found.unit, takeoffName: found.name }); return; }
      if (records.takeoff.unavailableReason) { bindingIssues.push({ kind: "measured-evidence-unavailable", itemCode, reason: records.takeoff.unavailableReason }); return; }
      const row = latest?.rows.find((candidate) => candidate.itemCode === itemCode);
      if (!latest || !row) return;
      const measuredMilli = thousandths(found.measuredQty);
      const claimedMilli = thousandths(row.cumulativeQty);
      measured.push({
        itemCode, takeoffItemId, takeoffName: found.name, unit, measuredQty: measuredMilli / 1000,
        countedMeasurements: found.countedMeasurements, notCounted: found.notCounted, claimNumber: latest.claimNumber,
        claimedQty: claimedMilli / 1000, documentName: records.takeoff.documentName,
      });
      if (claimedMilli > measuredMilli) {
        bindingIssues.push({ kind: "claimed-more-than-measured", claimNumber: latest.claimNumber, itemCode, claimedQty: claimedMilli / 1000, measuredQty: measuredMilli / 1000, unit, takeoffName: found.name });
      }
      if (found.notCounted > 0) bindingIssues.push({ kind: "measurements-not-counted", itemCode, takeoffName: found.name, count: found.notCounted });
    });
    return { ...summary, issues: [...summary.issues, ...bindingIssues], measured };
  };
  const twItemRows = parsed.twItems.filter((entry) => !rowIsBlank([entry.itemId, entry.description, entry.designedBy, entry.checkedBy, entry.approvedBy, entry.approvedOn, entry.inUseFrom, entry.calcPackageEntryId]));
  const twCraneRows = parsed.twCranes.filter((entry) => !rowIsBlank([entry.craneId]));
  const twChartRows = parsed.twChart.filter((entry) => !rowIsBlank([entry.craneId, entry.radiusM, entry.capacityKg]));
  const twLiftRows = parsed.twLifts.filter((entry) => !rowIsBlank([entry.liftId, entry.craneId, entry.radiusM, entry.loadKg, entry.riggingKg, entry.hookBlockKg]));
  const temporaryWorksAndLifts = (): ConstructionTemporaryWorksResult | null => {
    if (twItemRows.length === 0 && twCraneRows.length === 0 && twChartRows.length === 0 && twLiftRows.length === 0) return null;
    const craneIds = twCraneRows.map((entry, index) => requiredText(entry.craneId, `Crane ${index + 1} id`));
    craneIds.forEach((id, index) => { if (craneIds.indexOf(id) !== index) throw Error(`Crane ${index + 1}: ${id} is listed more than once.`); });
    twChartRows.forEach((entry, index) => {
      const id = entry.craneId.trim();
      if (id === "") throw Error(`Chart point ${index + 1} crane: enter the identifier.`);
      if (!craneIds.includes(id)) throw Error(`Chart point ${index + 1} crane: ${id} is not in the list of cranes.`);
    });
    const checked = checkTemporaryWorksAndLifts({
      temporaryWorks: twItemRows.map((entry, index) => {
        const label = `Temporary works item ${index + 1}`;
        const checkedBy = entry.checkedBy.trim();
        const approvedBy = entry.approvedBy.trim();
        const approvedOn = optionalDateFrom(entry.approvedOn, `${label} approval date`);
        return {
          itemId: requiredText(entry.itemId, `${label} id`),
          description: requiredText(entry.description, `${label} description`),
          designedBy: requiredText(entry.designedBy, `${label} designed by`),
          ...(checkedBy === "" ? {} : { checkedBy }),
          ...(approvedBy === "" ? {} : { approvedBy }),
          ...(approvedOn === undefined ? {} : { approvedOn }),
          inUseFrom: dateFrom(entry.inUseFrom, `${label} first use date`),
        };
      }),
      cranes: twCraneRows.map((entry, index) => {
        const points = twChartRows.filter((point) => point.craneId.trim() === craneIds[index]);
        if (points.length === 0) throw Error(`Crane ${index + 1}: add at least one load chart point for ${craneIds[index]}.`);
        return {
          craneId: craneIds[index],
          chart: points.map((point) => {
            const n = twChartRows.indexOf(point) + 1;
            return { radiusM: quantityFrom(point.radiusM, `Chart point ${n} radius`, false), capacityKg: quantityFrom(point.capacityKg, `Chart point ${n} capacity`, false) };
          }),
        };
      }),
      lifts: twLiftRows.map((entry, index) => {
        const label = `Lift ${index + 1}`;
        return {
          liftId: requiredText(entry.liftId, `${label} id`),
          craneId: requiredText(entry.craneId, `${label} crane`),
          radiusM: quantityFrom(entry.radiusM, `${label} radius`, false),
          loadKg: quantityFrom(entry.loadKg, `${label} load`, false),
          riggingKg: quantityFrom(entry.riggingKg, `${label} rigging mass`, true),
          hookBlockKg: quantityFrom(entry.hookBlockKg, `${label} hook block mass`, true),
        };
      }),
    });
    // Each item's calculation package, read from the project's supporting documents. A package counts as checked only
    // when the operator has confirmed it current and the file in the project still has the fingerprint it was registered with.
    const packageIssues: ConstructionCalcPackageIssue[] = [];
    const packages = twItemRows.map((entry, index): ConstructionCalcPackageRow => {
      const itemId = requiredText(entry.itemId, `Temporary works item ${index + 1} id`);
      const entryId = entry.calcPackageEntryId.trim();
      const none = { entryId: null, title: null, type: null, reviewState: null, fileName: null, sha256: null };
      if (entryId === "") { packageIssues.push({ kind: "no-calculation-package", itemId }); return { itemId, ...none, status: "not-linked" }; }
      const found = records.supportingDocuments.find((candidate) => candidate.entryId === entryId);
      if (!found) { packageIssues.push({ kind: "calculation-package-missing", itemId, entryId }); return { itemId, ...none, entryId, status: "missing" }; }
      const row = { itemId, entryId, title: found.title, type: found.type, reviewState: found.reviewState, fileName: found.fileName, sha256: found.sha256 };
      if (!found.fileMatches) { packageIssues.push({ kind: "calculation-package-file-changed", itemId, title: found.title, ...fileProblem(found) }); return { ...row, status: "file-changed" }; }
      if (found.reviewState === "superseded") { packageIssues.push({ kind: "calculation-package-superseded", itemId, title: found.title }); return { ...row, status: "superseded" }; }
      if (found.reviewState !== "confirmed-current") { packageIssues.push({ kind: "calculation-package-not-reviewed", itemId, title: found.title }); return { ...row, status: "not-reviewed" }; }
      return { ...row, status: "checked" };
    });
    return { ...checked, packages, packageIssues };
  };
  const offlineRequiredRows = parsed.offlineRequired.filter((entry) => !rowIsBlank([entry.itemId, entry.revision]));
  const offlineBundledRows = parsed.offlineBundled.filter((entry) => !rowIsBlank([entry.itemId, entry.revision, entry.sha256, entry.sizeBytes]));
  const offlineExpectedRows = parsed.offlineExpected.filter((entry) => !rowIsBlank([entry.itemId, entry.sha256]));
  const offlinePackage = (): ConstructionOfflineResult | null => {
    if (parsed.offlineFromProject) {
      const items = offlineProjectItems(records);
      const offlineIssues: ConstructionOfflineBindingIssue[] = records.drawings
        .filter((drawing) => !items.some((item) => item.kind === "drawing" && item.itemId === drawing.label))
        .map((drawing) => ({ kind: "offline-drawing-unconfirmed" as const, itemId: drawing.label }));
      if (items.length === 0) throw Error("Offline package: this project has no current drawing or confirmed document to take offline yet.");
      const checkedAt = parsed.offlineDeviceCheckedAt.trim();
      const copies = new Map(parsed.offlineDeviceCopies.map((copy) => [copy.documentId, copy]));
      const held = checkedAt === "" ? [] : items.filter((item) => copies.has(item.documentId));
      const checked = checkOfflinePackage({
        required: items.map((item) => ({ itemId: item.itemId, kind: item.kind, revision: item.revision })),
        bundled: held.map((item) => {
          const copy = copies.get(item.documentId)!;
          return { itemId: item.itemId, revision: item.revision, sha256: fingerprintFrom(copy.sha256, `Device copy of ${item.itemId} fingerprint`), sizeBytes: Number(copy.sizeBytes) || 0 };
        }),
        expectedHashes: items.map((item) => ({ itemId: item.itemId, sha256: item.sha256 })),
      });
      // A file the check did not find on this device is said as such; before any check, one sentence says so instead.
      const engineIssues = checkedAt === ""
        ? []
        : checked.issues.map((issue) => {
          if (issue.kind !== "missing-from-package") return issue;
          const item = items.find((candidate) => candidate.itemId === issue.itemId)!;
          return { kind: "offline-not-on-device" as const, itemId: item.itemId, itemKind: item.kind, revision: item.revision };
        });
      if (checkedAt === "") offlineIssues.unshift({ kind: "offline-device-not-checked" });
      const issues = [...offlineIssues, ...engineIssues];
      return {
        ...checked,
        complete: issues.length === 0,
        issues,
        deviceCheck: checkedAt === "" ? null : { checkedAt, items: items.map((item) => ({ itemId: item.itemId, kind: item.kind, revision: item.revision, fileName: item.fileName, onDevice: copies.has(item.documentId) })) },
      };
    }
    if (offlineRequiredRows.length === 0 && offlineBundledRows.length === 0 && offlineExpectedRows.length === 0) return null;
    if (offlineRequiredRows.length === 0) throw Error("Offline package: enter at least one required item.");
    const typedPackage = checkOfflinePackage({
      required: offlineRequiredRows.map((entry, index) => ({
        itemId: requiredText(entry.itemId, `Required item ${index + 1} id`),
        kind: entry.kind,
        revision: requiredText(entry.revision, `Required item ${index + 1} revision`),
      })),
      bundled: offlineBundledRows.map((entry, index) => {
        const label = `Bundled item ${index + 1}`;
        const size = entry.sizeBytes.trim();
        if (size === "") throw Error(`${label} size: enter the size in bytes.`);
        if (!/^\d{1,15}$/.test(size)) throw Error(`${label} size: enter a whole number of bytes.`);
        return { itemId: requiredText(entry.itemId, `${label} id`), revision: requiredText(entry.revision, `${label} revision`), sha256: fingerprintFrom(entry.sha256, `${label} fingerprint`), sizeBytes: Number(size) };
      }),
      expectedHashes: offlineExpectedRows.map((entry, index) => ({
        itemId: requiredText(entry.itemId, `Expected fingerprint ${index + 1} item`),
        sha256: fingerprintFrom(entry.sha256, `Expected fingerprint ${index + 1}`),
      })),
    });
    return { ...typedPackage, deviceCheck: null };
  };
  const syncServerRows = parsed.syncServer.filter((entry) => !rowIsBlank([entry.recordId, entry.version, entry.sha256]));
  const syncPushRows = parsed.syncPushes.filter((entry) => !rowIsBlank([entry.device, entry.recordId, entry.baseVersion, entry.sha256, entry.editedAt]));
  const syncConflicts = (): ReturnType<typeof checkSyncConflicts> | null => {
    if (syncServerRows.length === 0 && syncPushRows.length === 0) return null;
    if (syncPushRows.length === 0) throw Error("Synchronisation: enter at least one push from a device.");
    return checkSyncConflicts({
      server: syncServerRows.map((entry, index) => ({
        recordId: requiredText(entry.recordId, `Server record ${index + 1} id`),
        version: revisionFrom(entry.version, `Server record ${index + 1} version`),
        contentSha256: fingerprintFrom(entry.sha256, `Server record ${index + 1} fingerprint`),
      })),
      pushes: syncPushRows.map((entry, index) => {
        const label = `Push ${index + 1}`;
        return {
          device: requiredText(entry.device, `${label} device`),
          recordId: requiredText(entry.recordId, `${label} record`),
          baseVersion: revisionFrom(entry.baseVersion, `${label} base version`),
          contentSha256: fingerprintFrom(entry.sha256, `${label} fingerprint`),
          editedAt: timestampFrom(entry.editedAt, `${label} edit time`),
        };
      }),
    });
  };
  // F-14: what the field copies left on this device: each section changed differently on both devices waits for a person.
  const fieldCopies = (): ConstructionFieldCopiesResult | null => {
    if (parsed.fieldExchanges.length === 0 && parsed.fieldKept.length === 0 && parsed.fieldCopyOf === null) return null;
    const awaiting = parsed.fieldKept.filter((entry) => entry.state === "awaiting-review")
      .map((entry) => ({ keptId: entry.keptId, sectionId: entry.sectionId, sectionLabel: fieldSectionLabel(entry.sectionId), from: entry.from, keptAt: entry.keptAt }));
    return {
      fieldCopyOf: parsed.fieldCopyOf,
      lastExchange: parsed.fieldExchanges.at(-1) ?? null,
      awaiting,
      keptCount: parsed.fieldKept.length,
      issues: awaiting.map((entry) => ({ kind: "field-conflict-awaiting" as const, sectionLabel: entry.sectionLabel, from: entry.from })),
    };
  };
  const dsrReportRows = parsed.dsrReports.filter((entry) => !rowIsBlank([entry.reportId, entry.siteId, entry.reportDate, entry.authorName, entry.authorRole, entry.createdAt, entry.weatherConditions, entry.weatherHoursLost]));
  const dsrLabourRows = parsed.dsrLabour.filter((entry) => !rowIsBlank([entry.reportId, entry.trade, entry.workers, entry.hoursEach]));
  const dsrPlantRows = parsed.dsrPlant.filter((entry) => !rowIsBlank([entry.reportId, entry.item, entry.hours]));
  const dsrWorkRows = parsed.dsrWork.filter((entry) => !rowIsBlank([entry.reportId, entry.description, entry.locationRef]));
  const dsrAttachmentRows = parsed.dsrAttachments.filter((entry) => !rowIsBlank([entry.reportId, entry.attachmentId, entry.fileName, entry.sha256, entry.authorName, entry.capturedAt, entry.photoId]));
  const dailySiteReports = (): ConstructionDsrResult | null => {
    const dsrPhotoIssues: ConstructionDsrResult["issues"] = [];
    const dsrPhotos: ConstructionDsrResult["photos"] = [];
    if (dsrReportRows.length === 0 && dsrLabourRows.length === 0 && dsrPlantRows.length === 0 && dsrWorkRows.length === 0 && dsrAttachmentRows.length === 0) return null;
    if (dsrReportRows.length === 0) throw Error("Daily site reports: enter at least one report before listing labour, plant, work or attachments.");
    const reportIds = dsrReportRows.map((entry, index) => requiredText(entry.reportId, `Report ${index + 1} id`));
    reportIds.forEach((id, index) => { if (reportIds.indexOf(id) !== index) throw Error(`Report ${index + 1}: ${id} is listed more than once.`); });
    const belongs = (rows: ReadonlyArray<{ reportId: string }>, what: string) => rows.forEach((entry, index) => {
      const id = entry.reportId.trim();
      if (id === "") throw Error(`${what} ${index + 1} report: enter the identifier.`);
      if (!reportIds.includes(id)) throw Error(`${what} ${index + 1} report: ${id} is not in the list of reports.`);
    });
    belongs(dsrLabourRows, "Labour line");
    belongs(dsrPlantRows, "Plant line");
    belongs(dsrWorkRows, "Work record");
    belongs(dsrAttachmentRows, "Attachment");
    const dsrChecked = checkDailySiteReports({
      reports: dsrReportRows.map((entry, index) => {
        const label = `Report ${index + 1}`;
        const conditions = entry.weatherConditions.trim();
        const lost = entry.weatherHoursLost.trim();
        if (conditions === "" && lost !== "") throw Error(`${label} weather: enter the conditions to go with the hours lost, or clear the hours lost.`);
        let hoursLost: number | undefined;
        if (lost !== "") {
          if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(lost)) throw Error(`${label} weather hours lost: enter an explicit decimal value.`);
          hoursLost = Number(lost);
          if (hoursLost > 24) throw Error(`${label} weather hours lost: more than the 24 hours in a day.`);
          if (Math.abs(hoursLost * 100 - Math.round(hoursLost * 100)) > 1e-6) throw Error(`${label} weather hours lost: enter at most 2 decimal places.`);
        }
        return {
          reportId: reportIds[index],
          siteId: requiredText(entry.siteId, `${label} site`),
          reportDate: dateFrom(entry.reportDate, `${label} date`),
          author: { name: requiredText(entry.authorName, `${label} author`), role: requiredText(entry.authorRole, `${label} author role`) },
          createdAt: timestampFrom(entry.createdAt, `${label} created time`),
          labour: dsrLabourRows.filter((line) => line.reportId.trim() === reportIds[index]).map((line) => {
            const n = dsrLabourRows.indexOf(line) + 1;
            const workers = revisionFrom(line.workers, `Labour line ${n} workers`);
            if (workers === 0) throw Error(`Labour line ${n} workers: enter a number greater than zero.`);
            return { trade: requiredText(line.trade, `Labour line ${n} trade`), workers, hoursEach: hoursFrom(line.hoursEach, `Labour line ${n} hours each`) };
          }),
          plant: dsrPlantRows.filter((line) => line.reportId.trim() === reportIds[index]).map((line) => {
            const n = dsrPlantRows.indexOf(line) + 1;
            return { item: requiredText(line.item, `Plant line ${n} item`), hours: hoursFrom(line.hours, `Plant line ${n} hours`) };
          }),
          ...(conditions === "" ? {} : { weather: { conditions, ...(hoursLost === undefined ? {} : { hoursLost }) } }),
          workRecords: dsrWorkRows.filter((line) => line.reportId.trim() === reportIds[index]).map((line) => {
            const n = dsrWorkRows.indexOf(line) + 1;
            const location = line.locationRef.trim();
            return { description: requiredText(line.description, `Work record ${n} description`), ...(location === "" ? {} : { locationRef: location }) };
          }),
          attachments: dsrAttachmentRows.filter((line) => line.reportId.trim() === reportIds[index]).flatMap((line) => {
            const n = dsrAttachmentRows.indexOf(line) + 1;
            const attachmentId = requiredText(line.attachmentId, `Attachment ${n} id`);
            const photoId = line.photoId.trim();
            // Chief point 1 (after review finding 6): a linked photo removed from the project, or one whose verified bytes this
            // device does not hold, is not counted as an attachment; neither its stored nor its listed details are used.
            const linked = linkedPhoto(records, photoId);
            if (linked.state === "gone") {
              dsrPhotoIssues.push({ kind: "attachment-photo-missing", reportId: reportIds[index], photoId, name: attachmentId });
              return [];
            }
            if (linked.state === "unverified") {
              dsrPhotoIssues.push({ kind: "attachment-photo-unverified", reportId: reportIds[index], photoId, name: attachmentId, bytes: linked.bytes });
              return [];
            }
            if (linked.state === "held") {
              const stored = linked.photo;
              // A typed capture time keeps its own time zone; otherwise the time recorded with the photo is used as recorded.
              const capturedAt = timestampFrom(line.capturedAt.trim() !== "" ? line.capturedAt : stored.capturedAt ?? "", `Attachment ${n} capture time`);
              const sha256 = stored.sha256 ?? fingerprintFrom(line.sha256, `Attachment ${n} fingerprint`);
              dsrPhotos.push({ reportId: reportIds[index], photoId, name: stored.name, sha256, capturedAt });
              return [{ attachmentId, fileName: stored.name, sha256, authorName: requiredText(line.authorName, `Attachment ${n} author`), capturedAt }];
            }
            return [{
              attachmentId,
              fileName: requiredText(line.fileName, `Attachment ${n} file name`),
              sha256: fingerprintFrom(line.sha256, `Attachment ${n} fingerprint`),
              authorName: requiredText(line.authorName, `Attachment ${n} author`),
              capturedAt: timestampFrom(line.capturedAt, `Attachment ${n} capture time`),
            }];
          }),
        };
      }),
    });
    return { ...dsrChecked, issues: [...dsrChecked.issues, ...dsrPhotoIssues], photos: dsrPhotos };
  };
  const punchTaskRows = parsed.punchTasks.filter((entry) => !rowIsBlank([entry.taskId, entry.title, entry.area, entry.planX, entry.planY, entry.assignee, entry.dueDate, entry.closedBy, entry.closedAt, entry.sourceDocumentId, entry.markupEntityKey]));
  const punchEvidenceRows = parsed.punchEvidence.filter((entry) => !rowIsBlank([entry.taskId, entry.attachmentId, entry.sha256, entry.authorName, entry.capturedAt, entry.photoId]));
  const punchList = (): ConstructionPunchResult | null => {
    const punchIssues: ConstructionPunchBindingIssue[] = [];
    const punchLocations: ConstructionPunchLocation[] = [];
    const punchPhotos: ConstructionPunchResult["photos"] = [];
    if (punchTaskRows.length === 0 && punchEvidenceRows.length === 0 && parsed.punchAsOf.trim() === "") return null;
    if (punchTaskRows.length === 0) throw Error("Punch list: enter at least one task.");
    const taskIds = punchTaskRows.map((entry, index) => requiredText(entry.taskId, `Task ${index + 1} id`));
    taskIds.forEach((id, index) => { if (taskIds.indexOf(id) !== index) throw Error(`Task ${index + 1}: ${id} is listed more than once.`); });
    punchEvidenceRows.forEach((entry, index) => {
      const id = entry.taskId.trim();
      if (id === "") throw Error(`Evidence ${index + 1} task: enter the identifier.`);
      if (!taskIds.includes(id)) throw Error(`Evidence ${index + 1} task: ${id} is not in the list of tasks.`);
    });
    const punchChecked = checkPunchList({
      asOf: dateFrom(parsed.punchAsOf, "Punch list as-of date"),
      tasks: punchTaskRows.map((entry, index) => {
        const label = `Task ${index + 1}`;
        const closing = entry.closedBy.trim() !== "" || entry.closedAt.trim() !== "";
        const evidence = punchEvidenceRows.filter((item) => item.taskId.trim() === taskIds[index]);
        if (entry.status === "closed" && !closing) throw Error(`${label}: a closed task needs who closed it and when.`);
        if (entry.status === "closed" && evidence.length === 0) throw Error(`${label}: a closed task needs at least one piece of evidence. Add it, or set the status back to open.`);
        if (entry.status !== "closed" && (closing || evidence.length > 0)) throw Error(`${label}: only a closed task may carry a closure or evidence. Set the status to closed, or clear them.`);
        const hasX = entry.planX.trim() !== "";
        const hasY = entry.planY.trim() !== "";
        if (hasX !== hasY) throw Error(`${label} plan point: enter both x and y, or neither.`);
        // A located task takes its plan point from a mark drawn on a drawing issue in the project's register.
        let markedPoint: { x: number; y: number } | null = null;
        const locatedOn = entry.sourceDocumentId.trim();
        if (locatedOn !== "") {
          const markKey = entry.markupEntityKey.trim();
          const found = findProjectRevision(records, locatedOn);
          const mark = found?.revision.objects.find((object) => object.key === markKey) ?? null;
          if (!found) punchIssues.push({ kind: "punch-revision-missing", taskId: taskIds[index], documentId: locatedOn });
          else if (!mark || !mark.first) punchIssues.push({ kind: "punch-mark-missing", taskId: taskIds[index], markupEntityKey: markKey });
          else {
            markedPoint = mark.first;
            const revisionLabel = projectRevisionLabel(found.revision);
            punchLocations.push({ taskId: taskIds[index], documentId: locatedOn, drawingLabel: found.drawing.label, revisionLabel, revisionStatus: found.revision.status, fileName: found.revision.fileName, mark: { key: mark.key, label: mark.label }, point: mark.first });
            if (found.revision.status !== "current") punchIssues.push({ kind: "punch-location-superseded", taskId: taskIds[index], drawingLabel: found.drawing.label, revisionLabel });
          }
        }
        const assignee = entry.assignee.trim();
        const dueDate = optionalDateFrom(entry.dueDate, `${label} due date`);
        const title = requiredText(entry.title, `${label} title`);
        const location = {
          area: requiredText(entry.area, `${label} area`),
          ...(markedPoint !== null ? { planPoint: markedPoint } : !hasX ? {} : { planPoint: { x: pointCoordinateFrom(entry.planX, `${label} plan x`), y: pointCoordinateFrom(entry.planY, `${label} plan y`) } }),
        };
        let closure: { closedBy: string; closedAt: string; evidence: Array<{ attachmentId: string; sha256: string; authorName: string; capturedAt: string }> } | null = null;
        if (entry.status === "closed") {
          const closedBy = requiredText(entry.closedBy, `${label} closed by`);
          const closedAt = timestampFrom(entry.closedAt, `${label} closing time`);
          const counted = evidence.flatMap((item) => {
            const n = punchEvidenceRows.indexOf(item) + 1;
            const attachmentId = requiredText(item.attachmentId, `Evidence ${n} id`);
            const photoId = item.photoId.trim();
            // Chief point 1 (after review finding 6): a linked photo removed from the project, or one whose verified bytes this
            // device does not hold, is not counted as evidence; neither its stored nor its listed fingerprint is used.
            const linked = linkedPhoto(records, photoId);
            if (linked.state === "gone") {
              punchIssues.push({ kind: "evidence-photo-missing", taskId: taskIds[index], photoId, name: attachmentId });
              return [];
            }
            if (linked.state === "unverified") {
              punchIssues.push({ kind: "evidence-photo-unverified", taskId: taskIds[index], photoId, name: attachmentId, bytes: linked.bytes });
              return [];
            }
            const stored = linked.state === "held" ? linked.photo : null;
            const capturedAt = timestampFrom(item.capturedAt.trim() !== "" || !stored ? item.capturedAt : stored.capturedAt ?? "", `Evidence ${n} capture time`);
            const sha256 = stored?.sha256 ?? fingerprintFrom(item.sha256, `Evidence ${n} fingerprint`);
            if (stored) punchPhotos.push({ taskId: taskIds[index], photoId, name: stored.name, sha256, capturedAt });
            return [{ attachmentId, sha256, authorName: requiredText(item.authorName, `Evidence ${n} author`), capturedAt }];
          });
          // A task marked closed with no evidence that counts is not closed: it is counted as open and said.
          if (counted.length === 0) punchIssues.push({ kind: "closed-task-without-counted-evidence", taskId: taskIds[index] });
          else closure = { closedBy, closedAt, evidence: counted };
        }
        return {
          taskId: taskIds[index],
          title,
          location,
          ...(assignee === "" ? {} : { assignee }),
          ...(dueDate === undefined ? {} : { dueDate }),
          status: entry.status === "closed" && closure === null ? "open" as const : entry.status,
          ...(closure === null ? {} : { closure }),
        };
      }),
    });
    return { ...punchChecked, issues: [...punchChecked.issues, ...punchIssues], locations: punchLocations, photos: punchPhotos };
  };
  return { rfiRegister: rfiRegister(), submittalRegister: submittalRegister(), inspectionTestPlan: inspectionTestPlan(), asBuiltMarkup: asBuiltMarkup(), deliveryReceiving: deliveryReceiving(), crewTimesheets: crewTimesheets(), siteSafety: siteSafety(), progressClaims: progressClaims(), temporaryWorksAndLifts: temporaryWorksAndLifts(), offlinePackage: offlinePackage(), syncConflicts: syncConflicts(), fieldCopies: fieldCopies(), dailySiteReports: dailySiteReports(), punchList: punchList() };
}

/** The same calculation for a screen: never throws, and turns a schema refusal into one plain sentence. */
export function evaluateConstructionForm(form: ConstructionForm, records: IndustryProjectRecords = EMPTY_PROJECT_RECORDS): { result: ConstructionFormResult | null; error: string } {
  try {
    return { result: calculateConstructionForm(form, records), error: "" };
  } catch (failure) {
    if (failure instanceof ZodError) {
      const first = failure.issues[0];
      return { result: null, error: first ? `${first.path.join(" ") || "Input"}: ${first.message}` : "The worksheet could not be calculated." };
    }
    return { result: null, error: failure instanceof Error ? failure.message : "The worksheet could not be calculated." };
  }
}
