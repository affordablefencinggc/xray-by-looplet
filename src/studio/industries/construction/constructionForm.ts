import { z, ZodError } from "zod";
import { checkRfiRegister } from "./rfiRegister.ts";
import { checkInspectionTestPlan } from "./inspectionTestPlan.ts";
import { checkSubmittalRegister } from "./submittalRegister.ts";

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
}).strict();

const submittalForm = z.object({ submittalId: text, title: text, reviewRoute: text, reviewDueOn: text }).strict();
const submissionForm = z.object({ submittalId: text, revisionNumber: text, submittedOn: text, fileSha256: text }).strict();
const reviewForm = z.object({
  submittalId: text, revisionNumber: text, reviewer: text, reviewedOn: text,
  outcome: z.enum(["approved", "approved-as-noted", "revise-and-resubmit", "rejected"]),
}).strict();

const itpStepForm = z.object({
  stepId: text, description: text, kind: z.enum(["hold", "witness", "surveillance"]),
  completedAt: text, completedBy: text, releasedBy: text, releasedAt: text,
}).strict();

export const constructionFormSchema = z.object({
  asOf: text,
  currentRevisions: z.array(drawingForm).max(2000),
  rfis: z.array(rfiForm).max(5000),
  // The submittal fields default to empty so a draft saved before they existed still opens.
  submittalAsOf: text.default(""),
  submittals: z.array(submittalForm).max(2000).default([]),
  submissions: z.array(submissionForm).max(10000).default([]),
  reviews: z.array(reviewForm).max(50000).default([]),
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
  status: "open", answeredBy: "", answeredOn: "", responseText: "", closedOn: "",
});
export const createEmptyConstructionSubmittal = (): ConstructionForm["submittals"][number] => ({ submittalId: "", title: "", reviewRoute: "", reviewDueOn: "" });
export const createEmptyConstructionSubmission = (): ConstructionForm["submissions"][number] => ({ submittalId: "", revisionNumber: "", submittedOn: "", fileSha256: "" });
export const createEmptyConstructionReview = (): ConstructionForm["reviews"][number] => ({ submittalId: "", revisionNumber: "", reviewer: "", reviewedOn: "", outcome: "approved" });
export const createEmptyConstructionItpStep = (): ConstructionForm["itpSteps"][number] => ({ stepId: "", description: "", kind: "surveillance", completedAt: "", completedBy: "", releasedBy: "", releasedAt: "" });
export const createEmptyConstructionForm = (): ConstructionForm => ({
  asOf: "",
  currentRevisions: [],
  rfis: [],
  submittalAsOf: "",
  submittals: [],
  submissions: [],
  reviews: [],
  itpPlanId: "",
  itpReleasers: "",
  itpSteps: [],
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

export type ConstructionFormResult = {
  rfiRegister: ReturnType<typeof checkRfiRegister> | null;
  submittalRegister: ReturnType<typeof checkSubmittalRegister> | null;
  inspectionTestPlan: ReturnType<typeof checkInspectionTestPlan> | null;
};

/** Run every check the user has entered inputs for. A worksheet with nothing entered reports nothing rather
 * than a zero. Throws an Error with a plain message for the first row that is wrong. */
export function calculateConstructionForm(form: unknown): ConstructionFormResult {
  const parsed = constructionFormSchema.parse(form);
  const drawings = parsed.currentRevisions.filter((entry) => !rowIsBlank([entry.drawingId, entry.revision]));
  const rfis = parsed.rfis.filter((entry) => !rowIsBlank([entry.rfiId, entry.subject, entry.raisedBy, entry.raisedOn, entry.drawingId, entry.drawingRevision, entry.dueOn, entry.answeredBy, entry.answeredOn, entry.responseText, entry.closedOn]));

  const rfiRegister = (): ReturnType<typeof checkRfiRegister> | null => {
    if (drawings.length === 0 && rfis.length === 0 && parsed.asOf.trim() === "") return null;
    if (rfis.length === 0) throw Error("RFI register: enter at least one RFI.");
    return checkRfiRegister({
      asOf: dateFrom(parsed.asOf, "RFI register as-of date"),
      currentRevisions: drawings.map((entry, index) => ({
        drawingId: requiredText(entry.drawingId, `Current drawing ${index + 1} id`),
        revision: requiredText(entry.revision, `Current drawing ${index + 1} revision`),
      })),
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
          drawing: { drawingId: requiredText(entry.drawingId, `${label} drawing`), revision: requiredText(entry.drawingRevision, `${label} drawing revision`) },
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
  };
  const submittalRows = parsed.submittals.filter((entry) => !rowIsBlank([entry.submittalId, entry.title, entry.reviewRoute, entry.reviewDueOn]));
  const submissionRows = parsed.submissions.filter((entry) => !rowIsBlank([entry.submittalId, entry.revisionNumber, entry.submittedOn, entry.fileSha256]));
  const reviewRows = parsed.reviews.filter((entry) => !rowIsBlank([entry.submittalId, entry.revisionNumber, entry.reviewer, entry.reviewedOn]));
  const submittalRegister = (): ReturnType<typeof checkSubmittalRegister> | null => {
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
    return checkSubmittalRegister({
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
            const hash = submission.fileSha256.trim();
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
  };
  const itpRows = parsed.itpSteps.filter((entry) => !rowIsBlank([entry.stepId, entry.description, entry.completedAt, entry.completedBy, entry.releasedBy, entry.releasedAt]));
  const inspectionTestPlan = (): ReturnType<typeof checkInspectionTestPlan> | null => {
    if (itpRows.length === 0 && parsed.itpPlanId.trim() === "" && parsed.itpReleasers.trim() === "") return null;
    if (itpRows.length === 0) throw Error("Inspection test plan: enter at least one step.");
    const releasers = parsed.itpReleasers.split(",").map((name) => name.trim()).filter((name) => name !== "");
    if (releasers.length === 0) throw Error("Inspection test plan people who may release a hold: enter at least one name, separated by commas.");
    return checkInspectionTestPlan({
      planId: requiredText(parsed.itpPlanId, "Inspection test plan id"),
      authorisedReleasers: releasers,
      steps: itpRows.map((entry, index) => {
        const label = `Step ${index + 1}`;
        const completed = entry.completedAt.trim() !== "";
        if (!completed && entry.completedBy.trim() !== "") throw Error(`${label} completion time: enter the date and time with its time zone, like 2026-10-20T09:30:00+10:00.`);
        const released = entry.releasedBy.trim() !== "" || entry.releasedAt.trim() !== "";
        if (released && entry.kind !== "hold") throw Error(`${label}: only a hold point can be released. Set the type to hold, or clear the release.`);
        return {
          stepId: requiredText(entry.stepId, `${label} id`),
          description: requiredText(entry.description, `${label} description`),
          kind: entry.kind,
          ...(!completed ? {} : { completedAt: timestampFrom(entry.completedAt, `${label} completion time`), completedBy: requiredText(entry.completedBy, `${label} completed by`) }),
          ...(!released ? {} : { release: { releasedBy: requiredText(entry.releasedBy, `${label} released by`), releasedAt: timestampFrom(entry.releasedAt, `${label} release time`) } }),
        };
      }),
    });
  };
  return { rfiRegister: rfiRegister(), submittalRegister: submittalRegister(), inspectionTestPlan: inspectionTestPlan() };
}

/** The same calculation for a screen: never throws, and turns a schema refusal into one plain sentence. */
export function evaluateConstructionForm(form: ConstructionForm): { result: ConstructionFormResult | null; error: string } {
  try {
    return { result: calculateConstructionForm(form), error: "" };
  } catch (failure) {
    if (failure instanceof ZodError) {
      const first = failure.issues[0];
      return { result: null, error: first ? `${first.path.join(" ") || "Input"}: ${first.message}` : "The worksheet could not be calculated." };
    }
    return { result: null, error: failure instanceof Error ? failure.message : "The worksheet could not be calculated." };
  }
}
