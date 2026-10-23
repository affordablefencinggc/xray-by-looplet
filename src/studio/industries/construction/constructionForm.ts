import { z, ZodError } from "zod";
import { checkRfiRegister } from "./rfiRegister.ts";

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

export const constructionFormSchema = z.object({
  asOf: text,
  currentRevisions: z.array(drawingForm).max(2000),
  rfis: z.array(rfiForm).max(5000),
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
export const createEmptyConstructionForm = (): ConstructionForm => ({
  asOf: "",
  currentRevisions: [],
  rfis: [],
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

/** A row the user has not started yet is skipped. status has a value of its own, so it does not count. */
function rowIsBlank(fields: readonly string[]): boolean {
  return fields.every((field) => field.trim() === "");
}

export type ConstructionFormResult = {
  rfiRegister: ReturnType<typeof checkRfiRegister> | null;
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
  return { rfiRegister: rfiRegister() };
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
