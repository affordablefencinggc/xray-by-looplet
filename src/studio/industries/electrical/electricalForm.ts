import { z, ZodError } from "zod";
import { calculateVoltageDropDraft } from "./voltageDrop.ts";
import { calculateLoadScheduleDraft } from "./loadSchedule.ts";
import { checkBoardSchedule } from "./boardSchedule.ts";

const text = z.string().max(1000);
const numericText = z.string().max(80);

/** A draft operand as the user types it: the number and where it came from. Both are strings, so
 * an empty field is visibly empty and never becomes a zero. */
const operandForm = z.object({ value: numericText, sourceReference: text }).strict();

const voltageRunForm = z.object({
  circuitId: text,
  nominalVoltageV: operandForm,
  loadCurrentA: operandForm,
  routeLengthM: operandForm,
  cableMvPerAmpM: operandForm,
  maxDropPercent: operandForm,
}).strict();

const loadForm = z.object({
  circuitId: text,
  boardId: text,
  connectedKw: operandForm,
  /** Optional: an empty value means "not supplied", which makes demand unknown, never zero. */
  diversityFactor: operandForm.optional(),
}).strict();

const boardForm = z.object({ boardId: text, totalWays: numericText, sourceReference: text }).strict();
const assignmentForm = z.object({ boardId: text, circuitId: text, wayNumber: numericText }).strict();

export const electricalFormSchema = z.object({
  voltageRuns: z.array(voltageRunForm).max(200),
  loads: z.array(loadForm).max(500),
  boards: z.array(boardForm).max(100),
  assignments: z.array(assignmentForm).max(2000),
  calculated: z.boolean(),
}).strict();

export type ElectricalForm = z.infer<typeof electricalFormSchema>;
export type ElectricalVoltageRunForm = ElectricalForm["voltageRuns"][number];
export type ElectricalLoadForm = ElectricalForm["loads"][number];
export type ElectricalBoardForm = ElectricalForm["boards"][number];
export type ElectricalAssignmentForm = ElectricalForm["assignments"][number];
type OperandForm = z.infer<typeof operandForm>;

const emptyOperand = (): OperandForm => ({ value: "", sourceReference: "" });
export const createEmptyElectricalVoltageRun = (): ElectricalVoltageRunForm => ({
  circuitId: "", nominalVoltageV: emptyOperand(), loadCurrentA: emptyOperand(), routeLengthM: emptyOperand(),
  cableMvPerAmpM: emptyOperand(), maxDropPercent: emptyOperand(),
});
export const createEmptyElectricalLoad = (): ElectricalLoadForm => ({ circuitId: "", boardId: "", connectedKw: emptyOperand(), diversityFactor: emptyOperand() });
export const createEmptyElectricalBoard = (): ElectricalBoardForm => ({ boardId: "", totalWays: "", sourceReference: "" });
export const createEmptyElectricalAssignment = (): ElectricalAssignmentForm => ({ boardId: "", circuitId: "", wayNumber: "" });
export const createEmptyElectricalForm = (): ElectricalForm => ({
  voltageRuns: [createEmptyElectricalVoltageRun()],
  loads: [],
  boards: [],
  assignments: [],
  calculated: false,
});

/** A supplied operand: an explicit positive decimal with a source reference. A number with no origin
 * is refused rather than calculated. */
function operandFrom(form: OperandForm, label: string): { value: number; sourceReference: string } {
  const raw = form.value.trim();
  if (raw === "") throw Error(`${label}: enter the value.`);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error(`${label}: enter an explicit decimal value.`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw Error(`${label}: value is outside the supported numeric range.`);
  if (!(value > 0)) throw Error(`${label}: enter a value greater than zero.`);
  const sourceReference = form.sourceReference.trim();
  if (sourceReference === "") throw Error(`${label}: enter the source reference for this value.`);
  return { value, sourceReference };
}

/** An optional operand. Empty value and empty reference mean "not supplied". A reference with no
 * value is refused rather than quietly dropped. */
function optionalOperandFrom(form: OperandForm | undefined, label: string): { value: number; sourceReference: string } | undefined {
  if (form === undefined) return undefined;
  if (form.value.trim() === "") {
    if (form.sourceReference.trim() !== "") throw Error(`${label}: enter the value for this reference, or clear the reference.`);
    return undefined;
  }
  return operandFrom(form, label);
}

function requiredText(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the identifier.`);
  return trimmed;
}

function wholeNumber(value: string, label: string): number {
  const raw = value.trim();
  if (raw === "") throw Error(`${label}: enter a whole number.`);
  if (!/^\d+$/.test(raw)) throw Error(`${label}: enter a whole number, no decimals or signs.`);
  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number < 1) throw Error(`${label}: enter a whole number of 1 or more.`);
  return number;
}

/** A row the user has not started yet is skipped rather than reported as a mistake. A row with anything
 * in it is validated strictly, so a half-filled row is still an error. */
function rowIsBlank(fields: ReadonlyArray<string | { value: string } | undefined>): boolean {
  return fields.every((field) => {
    if (field === undefined) return true;
    if (typeof field === "string") return field.trim() === "";
    return field.value.trim() === "";
  });
}

export type ElectricalFormResult = {
  voltageDrop: ReturnType<typeof calculateVoltageDropDraft> | null;
  loadSchedule: ReturnType<typeof calculateLoadScheduleDraft> | null;
  boardSchedule: ReturnType<typeof checkBoardSchedule> | null;
};

/** Run every calculation the user has entered inputs for. A section with no entries is not calculated
 * at all, so an empty worksheet reports nothing rather than a zero. Throws an Error with a plain message
 * for the first row that is wrong. */
export function calculateElectricalForm(form: unknown): ElectricalFormResult {
  const parsed = electricalFormSchema.parse(form);
  const voltageRuns = parsed.voltageRuns.filter((run) => !rowIsBlank([run.circuitId, run.nominalVoltageV, run.loadCurrentA, run.routeLengthM, run.cableMvPerAmpM, run.maxDropPercent]));
  const loads = parsed.loads.filter((load) => !rowIsBlank([load.circuitId, load.boardId, load.connectedKw, load.diversityFactor]));
  const boards = parsed.boards.filter((board) => !rowIsBlank([board.boardId, board.totalWays, board.sourceReference]));
  const assignments = parsed.assignments.filter((entry) => !rowIsBlank([entry.boardId, entry.circuitId, entry.wayNumber]));
  return {
    voltageDrop: voltageRuns.length === 0 ? null : calculateVoltageDropDraft({
      runs: voltageRuns.map((run, index) => ({
        circuitId: requiredText(run.circuitId, `Voltage drop run ${index + 1} circuit`),
        nominalVoltageV: operandFrom(run.nominalVoltageV, `Voltage drop run ${index + 1} nominal voltage`),
        loadCurrentA: operandFrom(run.loadCurrentA, `Voltage drop run ${index + 1} load current`),
        routeLengthM: operandFrom(run.routeLengthM, `Voltage drop run ${index + 1} route length`),
        cableMvPerAmpM: operandFrom(run.cableMvPerAmpM, `Voltage drop run ${index + 1} cable mV/A.m`),
        maxDropPercent: operandFrom(run.maxDropPercent, `Voltage drop run ${index + 1} allowed drop`),
      })),
    }),
    loadSchedule: loads.length === 0 ? null : calculateLoadScheduleDraft({
      loads: loads.map((load, index) => {
        const diversity = optionalOperandFrom(load.diversityFactor, `Load ${index + 1} diversity factor`);
        return {
          circuitId: requiredText(load.circuitId, `Load ${index + 1} circuit`),
          boardId: requiredText(load.boardId, `Load ${index + 1} board`),
          connectedKw: operandFrom(load.connectedKw, `Load ${index + 1} connected load`),
          ...(diversity === undefined ? {} : { diversityFactor: diversity }),
        };
      }),
    }),
    boardSchedule: boards.length === 0 ? (assignments.length === 0 ? null : (() => { throw Error("Board schedule: enter at least one board before listing circuit ways."); })()) : checkBoardSchedule({
      boards: boards.map((board, index) => ({
        boardId: requiredText(board.boardId, `Board ${index + 1} id`),
        totalWays: wholeNumber(board.totalWays, `Board ${index + 1} total ways`),
        sourceReference: (() => {
          const reference = board.sourceReference.trim();
          if (reference === "") throw Error(`Board ${index + 1}: enter the source reference for the way count.`);
          return reference;
        })(),
      })),
      assignments: assignments.map((entry, index) => ({
        boardId: requiredText(entry.boardId, `Way ${index + 1} board`),
        circuitId: requiredText(entry.circuitId, `Way ${index + 1} circuit`),
        wayNumber: wholeNumber(entry.wayNumber, `Way ${index + 1} number`),
      })),
    }),
  };
}

/** The same calculation for a screen: never throws, and turns a schema refusal into one plain sentence. */
export function evaluateElectricalForm(form: ElectricalForm): { result: ElectricalFormResult | null; error: string } {
  try {
    return { result: calculateElectricalForm(form), error: "" };
  } catch (failure) {
    if (failure instanceof ZodError) {
      const first = failure.issues[0];
      return { result: null, error: first ? `${first.path.join(" ") || "Input"}: ${first.message}` : "The worksheet could not be calculated." };
    }
    return { result: null, error: failure instanceof Error ? failure.message : "The worksheet could not be calculated." };
  }
}
