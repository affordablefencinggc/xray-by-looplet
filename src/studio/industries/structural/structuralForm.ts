import { z, ZodError } from "zod";
import { calculateMemberScheduleDraft } from "./memberSchedule.ts";

const text = z.string().max(1000);
const numericText = z.string().max(80);

/** A draft operand as the user types it: the number and where it came from. Both are strings, so an
 * empty field is visibly empty and never becomes a zero. */
const operandForm = z.object({ value: numericText, sourceReference: text }).strict();

const sectionForm = z.object({
  sectionId: text,
  description: text,
  /** Optional: an empty value means "not supplied", which leaves the mass unknown, never zero. */
  massKgPerM: operandForm.optional(),
}).strict();
const memberForm = z.object({ memberId: text, sectionId: text, length: operandForm }).strict();

export const structuralFormSchema = z.object({
  sections: z.array(sectionForm).max(200),
  members: z.array(memberForm).max(2000),
  calculated: z.boolean(),
}).strict();

export type StructuralForm = z.infer<typeof structuralFormSchema>;
export type StructuralSectionForm = StructuralForm["sections"][number];
export type StructuralMemberForm = StructuralForm["members"][number];
type OperandForm = z.infer<typeof operandForm>;

const emptyOperand = (): OperandForm => ({ value: "", sourceReference: "" });
export const createEmptyStructuralSection = (): StructuralSectionForm => ({ sectionId: "", description: "", massKgPerM: emptyOperand() });
export const createEmptyStructuralMember = (): StructuralMemberForm => ({ memberId: "", sectionId: "", length: emptyOperand() });
export const createEmptyStructuralForm = (): StructuralForm => ({
  sections: [createEmptyStructuralSection()],
  members: [],
  calculated: false,
});

/** A supplied operand limited to a number of decimals, so a longer value is refused in words and never
 * silently rounded. It must be an explicit positive decimal with a source reference. */
function operandFrom(form: OperandForm, label: string, decimals: number): { value: number; sourceReference: string } {
  const raw = form.value.trim();
  if (raw === "") throw Error(`${label}: enter the value.`);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error(`${label}: enter an explicit decimal value.`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw Error(`${label}: value is outside the supported numeric range.`);
  if (!(value > 0)) throw Error(`${label}: enter a value greater than zero.`);
  const factor = 10 ** decimals;
  if (Math.abs(value * factor - Math.round(value * factor)) > 1e-6) throw Error(`${label}: enter at most ${decimals} decimal places.`);
  const sourceReference = form.sourceReference.trim();
  if (sourceReference === "") throw Error(`${label}: enter the source reference for this value.`);
  return { value, sourceReference };
}

/** Optional: empty value and empty reference mean "not supplied". A reference with no value is refused. */
function optionalOperandFrom(form: OperandForm | undefined, label: string, decimals: number): { value: number; sourceReference: string } | undefined {
  if (form === undefined) return undefined;
  if (form.value.trim() === "") {
    if (form.sourceReference.trim() !== "") throw Error(`${label}: enter the value for this reference, or clear the reference.`);
    return undefined;
  }
  return operandFrom(form, label, decimals);
}

function requiredText(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the identifier.`);
  return trimmed;
}

/** A row the user has not started yet is skipped. A row with anything in it is validated strictly. */
function rowIsBlank(fields: ReadonlyArray<string | { value: string } | undefined>): boolean {
  return fields.every((field) => {
    if (field === undefined) return true;
    if (typeof field === "string") return field.trim() === "";
    return field.value.trim() === "";
  });
}

export type StructuralFormResult = {
  memberSchedule: ReturnType<typeof calculateMemberScheduleDraft> | null;
};

/** Run every calculation the user has entered inputs for. A worksheet with nothing entered reports
 * nothing rather than a zero. Throws an Error with a plain message for the first row that is wrong. */
export function calculateStructuralForm(form: unknown): StructuralFormResult {
  const parsed = structuralFormSchema.parse(form);
  const sections = parsed.sections.filter((entry) => !rowIsBlank([entry.sectionId, entry.description, entry.massKgPerM]));
  const members = parsed.members.filter((entry) => !rowIsBlank([entry.memberId, entry.sectionId, entry.length]));
  const memberSchedule = (): ReturnType<typeof calculateMemberScheduleDraft> | null => {
    if (sections.length === 0 && members.length === 0) return null;
    if (sections.length === 0) throw Error("Member schedule: enter at least one section before listing members.");
    if (members.length === 0) throw Error("Member schedule: enter at least one member.");
    return calculateMemberScheduleDraft({
      sections: sections.map((entry, index) => {
        const mass = optionalOperandFrom(entry.massKgPerM, `Section ${index + 1} mass per metre`, 3);
        return {
          sectionId: requiredText(entry.sectionId, `Section ${index + 1} id`),
          description: requiredText(entry.description, `Section ${index + 1} description`),
          ...(mass === undefined ? {} : { massKgPerM: mass }),
        };
      }),
      members: members.map((entry, index) => ({
        memberId: requiredText(entry.memberId, `Member ${index + 1} id`),
        sectionId: requiredText(entry.sectionId, `Member ${index + 1} section`),
        length: operandFrom(entry.length, `Member ${index + 1} length`, 3),
      })),
    });
  };
  return { memberSchedule: memberSchedule() };
}

/** The same calculation for a screen: never throws, and turns a schema refusal into one plain sentence. */
export function evaluateStructuralForm(form: StructuralForm): { result: StructuralFormResult | null; error: string } {
  try {
    return { result: calculateStructuralForm(form), error: "" };
  } catch (failure) {
    if (failure instanceof ZodError) {
      const first = failure.issues[0];
      return { result: null, error: first ? `${first.path.join(" ") || "Input"}: ${first.message}` : "The worksheet could not be calculated." };
    }
    return { result: null, error: failure instanceof Error ? failure.message : "The worksheet could not be calculated." };
  }
}
