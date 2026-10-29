import { z, ZodError } from "zod";
import { checkFireServicesDraft } from "./sprinklerSchedule.ts";
import { checkFireDemandDraft, fireFingerprint } from "./fireDemand.ts";

const text = z.string().max(1000);
const numericText = z.string().max(80);

/** A draft operand as the user types it: the number and where it came from. Both are strings, so an empty
 * field is visibly empty and never becomes a zero. */
const operandForm = z.object({ value: numericText, sourceReference: text }).strict();

const zoneForm = z.object({
  zoneId: text,
  area: operandForm,
  /** Optional: an empty value means "not recorded", which leaves the pipe length unknown, never zero. */
  pipeLength: operandForm,
}).strict();
const headForm = z.object({ headId: text, zoneId: text, coverage: operandForm }).strict();
const hydrantForm = z.object({ hydrantId: text, zoneId: text }).strict();

// H-09: the design basis, the demand operands and a review. All optional, so a draft saved before
// they existed still opens and calculates.
const basisForm = z.object({ standard: text, edition: text, jurisdiction: text }).strict();
const demandForm = z.object({ density: operandForm, areaOfOperation: operandForm, hoseAllowance: operandForm, availableFlow: operandForm }).strict();
const reviewForm = z.object({ reviewer: text, reviewedAt: text, fingerprint: text }).strict();

export const fireFormSchema = z.object({
  zones: z.array(zoneForm).max(1000),
  heads: z.array(headForm).max(50000),
  hydrants: z.array(hydrantForm).max(10000),
  basis: basisForm.optional(),
  demand: demandForm.optional(),
  review: reviewForm.nullable().optional(),
  calculated: z.boolean(),
}).strict();

export type FireForm = z.infer<typeof fireFormSchema>;
type OperandForm = z.infer<typeof operandForm>;

const emptyOperand = (): OperandForm => ({ value: "", sourceReference: "" });
export const createEmptyFireZone = (): FireForm["zones"][number] => ({ zoneId: "", area: emptyOperand(), pipeLength: emptyOperand() });
export const createEmptyFireHead = (): FireForm["heads"][number] => ({ headId: "", zoneId: "", coverage: emptyOperand() });
export const createEmptyFireHydrant = (): FireForm["hydrants"][number] => ({ hydrantId: "", zoneId: "" });
export const createEmptyFireBasis = (): NonNullable<FireForm["basis"]> => ({ standard: "", edition: "", jurisdiction: "" });
export const createEmptyFireDemand = (): NonNullable<FireForm["demand"]> => ({ density: emptyOperand(), areaOfOperation: emptyOperand(), hoseAllowance: emptyOperand(), availableFlow: emptyOperand() });
export const createEmptyFireForm = (): FireForm => ({ zones: [createEmptyFireZone()], heads: [], hydrants: [], basis: createEmptyFireBasis(), demand: createEmptyFireDemand(), review: null, calculated: false });

/** A supplied operand limited to a number of decimals, so a longer value is refused in words and never
 * silently rounded. It must be an explicit positive decimal with a source reference. */
function operandFrom(form: OperandForm, label: string, decimals: number): { value: number; sourceReference: string } {
  const raw = form.value.trim();
  if (raw === "") throw Error(`${label}: enter the value.`);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error(`${label}: enter an explicit decimal value.`);
  const value = Number(raw);
  if (!Number.isFinite(value) || value > 1_000_000) throw Error(`${label}: value is outside the supported numeric range.`);
  if (!(value > 0)) throw Error(`${label}: enter a value greater than zero.`);
  const factor = 10 ** decimals;
  if (Math.abs(value * factor - Math.round(value * factor)) > 1e-6) throw Error(`${label}: enter at most ${decimals} decimal places.`);
  const sourceReference = form.sourceReference.trim();
  if (sourceReference === "") throw Error(`${label}: enter the source reference for this value.`);
  return { value, sourceReference };
}

/** Optional: empty value and empty reference mean "not recorded". A reference with no value is refused. */
function optionalOperandFrom(form: OperandForm, label: string, decimals: number): { value: number; sourceReference: string } | undefined {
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
function rowIsBlank(fields: ReadonlyArray<string | { value: string; sourceReference: string }>): boolean {
  return fields.every((field) => (typeof field === "string" ? field.trim() === "" : field.value.trim() === "" && field.sourceReference.trim() === ""));
}

export type FireFormResult = { fireServices: ReturnType<typeof checkFireServicesDraft> | null; demand: ReturnType<typeof checkFireDemandDraft> | null };

/** The checked inputs: rows the user has not started are skipped, anything started is validated
 * strictly, and the first wrong row throws an Error with a plain message. */
function checkedInputs(form: unknown) {
  const parsed = fireFormSchema.parse(form);
  const zones = parsed.zones.filter((entry) => !rowIsBlank([entry.zoneId, entry.area, entry.pipeLength]));
  const heads = parsed.heads.filter((entry) => !rowIsBlank([entry.headId, entry.zoneId, entry.coverage]));
  const hydrants = parsed.hydrants.filter((entry) => !rowIsBlank([entry.hydrantId, entry.zoneId]));
  const basisForm = parsed.basis ?? createEmptyFireBasis();
  const demandForm = parsed.demand ?? createEmptyFireDemand();
  const basisStarted = !rowIsBlank([basisForm.standard, basisForm.edition, basisForm.jurisdiction]);
  const demandStarted = !rowIsBlank([demandForm.density, demandForm.areaOfOperation, demandForm.hoseAllowance, demandForm.availableFlow]);
  if (zones.length === 0 && heads.length === 0 && hydrants.length === 0 && !basisStarted && !demandStarted) return null;
  if (zones.length === 0 && (heads.length > 0 || hydrants.length > 0)) throw Error("Fire services: enter at least one zone before listing heads or hydrants.");
  const schedule = zones.length === 0 ? null : {
    zones: zones.map((entry, index) => {
      const pipe = optionalOperandFrom(entry.pipeLength, `Zone ${index + 1} pipe length`, 3);
      return {
        zoneId: requiredText(entry.zoneId, `Zone ${index + 1} id`),
        areaM2: operandFrom(entry.area, `Zone ${index + 1} area`, 2),
        ...(pipe === undefined ? {} : { pipeLengthM: pipe }),
      };
    }),
    heads: heads.map((entry, index) => ({
      headId: requiredText(entry.headId, `Head ${index + 1} id`),
      zoneId: requiredText(entry.zoneId, `Head ${index + 1} zone`),
      coverageM2: operandFrom(entry.coverage, `Head ${index + 1} coverage`, 2),
    })),
    hydrants: hydrants.map((entry, index) => ({
      hydrantId: requiredText(entry.hydrantId, `Hydrant ${index + 1} id`),
      zoneId: requiredText(entry.zoneId, `Hydrant ${index + 1} zone`),
    })),
  };
  // A basis counts only when all three parts are stated; a partial basis is not a basis.
  const basis = [basisForm.standard, basisForm.edition, basisForm.jurisdiction].every((part) => part.trim() !== "")
    ? { standard: basisForm.standard.trim(), edition: basisForm.edition.trim(), jurisdiction: basisForm.jurisdiction.trim() } : null;
  let demand = null;
  if (demandStarted) {
    const hose = optionalOperandFrom(demandForm.hoseAllowance, "Hose allowance", 2);
    const supply = optionalOperandFrom(demandForm.availableFlow, "Available flow", 2);
    demand = {
      designDensityMmPerMin: operandFrom(demandForm.density, "Design density", 2),
      areaOfOperationM2: operandFrom(demandForm.areaOfOperation, "Area of operation", 2),
      ...(hose === undefined ? {} : { hoseAllowanceLs: hose }),
      ...(supply === undefined ? {} : { availableFlowLs: supply }),
    };
  }
  return { schedule, basis, demand, fingerprint: fireFingerprint({ schedule, basis, demand }) };
}

/** Run the checks the user has entered inputs for. A worksheet with nothing entered reports nothing
 * rather than a zero. Throws an Error with a plain message for the first row that is wrong. */
export function calculateFireForm(form: unknown): FireFormResult {
  const checked = checkedInputs(form);
  if (checked === null) return { fireServices: null, demand: null };
  // A review is of figures: with no schedule and no demand there is nothing it can have reviewed, so a
  // stored one (an earlier build let a basis alone be reviewed) is not reported as reviewed.
  const review = hasFigures(checked) ? fireFormSchema.parse(form).review ?? null : null;
  return {
    fireServices: checked.schedule === null ? null : checkFireServicesDraft(checked.schedule),
    demand: checkFireDemandDraft({ basis: checked.basis, demand: checked.demand, fingerprint: checked.fingerprint, review }),
  };
}

/** The fingerprint a review of these inputs would carry. Throws when the inputs cannot be checked. */
export function fireReviewFingerprint(form: unknown): string {
  const checked = checkedInputs(form);
  if (checked === null || !hasFigures(checked)) throw Error("Enter the figures before recording a review.");
  return checked.fingerprint;
}

/** Figures are a coverage schedule or a demand; a design basis on its own is not something to review. */
function hasFigures(checked: NonNullable<ReturnType<typeof checkedInputs>>): boolean {
  return checked.schedule !== null || checked.demand !== null;
}

/** Records that the named person reviewed exactly these inputs on this basis. The name is typed, not
 * a signed-in identity. Any later change to an input or to the basis puts the review out of date. */
export function recordFireReview(form: FireForm, reviewer: string, reviewedAt: string): FireForm {
  const checked = checkedInputs(form);
  if (checked === null || !hasFigures(checked)) throw Error("Enter the figures before recording a review.");
  if (checked.basis === null) throw Error("State the standard, edition and jurisdiction before recording a review.");
  if (reviewer.trim() === "") throw Error("Enter the reviewer's name before recording a review.");
  if (reviewedAt.trim() === "") throw Error("Enter the review date before recording a review.");
  return { ...form, review: { reviewer: reviewer.trim(), reviewedAt: reviewedAt.trim(), fingerprint: checked.fingerprint } };
}

/** The same calculation for a screen: never throws, and turns a schema refusal into one plain sentence. */
export function evaluateFireForm(form: FireForm): { result: FireFormResult | null; error: string } {
  try {
    return { result: calculateFireForm(form), error: "" };
  } catch (failure) {
    if (failure instanceof ZodError) {
      const first = failure.issues[0];
      return { result: null, error: first ? `${first.path.join(" ") || "Input"}: ${first.message}` : "The worksheet could not be calculated." };
    }
    return { result: null, error: failure instanceof Error ? failure.message : "The worksheet could not be calculated." };
  }
}
