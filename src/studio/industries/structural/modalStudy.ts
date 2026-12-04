import { z } from "zod";
import { explicitNumber, readCsvTable, rowCells } from "../electrical/csvTable.ts";
import { checkModalAssetScope, MODAL_SOLVER_ID } from "./structuralSolverScope.ts";

const numericDraft = z.string().max(80);
const referenceDraft = z.string().max(1000);
const floorSchema = z.object({
  massKg: numericDraft, massSource: referenceDraft,
  stiffnessKnPerM: numericDraft, stiffnessSource: referenceDraft,
}).strict();
export const MODAL_SPECTRUM_MAX_CHARS = 32_000;
export const modalStudyFormSchema = z.object({
  assetType: referenceDraft, floors: z.array(floorSchema).min(1).max(2),
  dampingPercent: numericDraft, dampingSource: referenceDraft,
  hazardAssumptions: referenceDraft, hazardSource: referenceDraft,
  spectrumCsv: z.string().max(MODAL_SPECTRUM_MAX_CHARS), spectrumSource: referenceDraft,
  spectrumEdition: referenceDraft, spectrumDampingPercent: numericDraft,
  calculated: z.boolean(),
}).strict();
export type ModalStudyForm = z.infer<typeof modalStudyFormSchema>;
export const createEmptyModalFloor = (): ModalStudyForm["floors"][number] => ({
  massKg: "", massSource: "", stiffnessKnPerM: "", stiffnessSource: "",
});
export const createEmptyModalStudyForm = (): ModalStudyForm => ({
  assetType: "", floors: [createEmptyModalFloor()], dampingPercent: "", dampingSource: "",
  hazardAssumptions: "", hazardSource: "", spectrumCsv: "", spectrumSource: "", spectrumEdition: "",
  spectrumDampingPercent: "", calculated: false,
});

type Floor = { massKg: number; stiffnessKnPerM: number; massSource: string; stiffnessSource: string };
type SpectrumPoint = { periodS: number; acceleration: number };
type Spectrum = { source: string; edition: string; dampingPercent: number; points: SpectrumPoint[] };
type Mode = {
  omegaRadPerS: number; frequencyHz: number; periodS: number; dampedFrequencyHz: number;
  shape: number[]; spectralAcceleration: number | null; spectrumCoverage: "not-supplied" | "outside-table" | "in-range";
};
const draftStatus = { solverId: MODAL_SOLVER_ID, status: "draft-unverified", verifiedQuoteEligible: false } as const;
export type ModalStudyResult = typeof draftStatus & (
  | { ok: true; assetType: "shear-building"; floors: Floor[]; dampingPercent: number; dampingSource: string;
      hazardAssumptions: string; hazardSource: string; spectrum: Spectrum | null; modes: Mode[] }
  | { ok: false; error: string }
);

function required(text: string, label: string): string {
  if (!text.trim()) throw Error(`Enter the ${label}.`);
  return text.trim();
}
function decimal(raw: string, label: string, allowZero: boolean): number {
  const text = raw.trim(), value = Number(text);
  if (!explicitNumber.test(text) || !Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER || (!allowZero && value === 0)) {
    throw Error(`${label} needs a ${allowZero ? "nonnegative" : "positive"} decimal within the supported numeric range.`);
  }
  return value;
}
function damping(raw: string): number {
  const percent = decimal(raw, "Damping (% of critical)", true);
  if (percent >= 100) throw Error("This underdamped modal calculation requires damping below 100% of critical.");
  return percent;
}

function suppliedSpectrum(form: ModalStudyForm, dampingPercent: number): Spectrum | null {
  if (![form.spectrumCsv, form.spectrumSource, form.spectrumEdition, form.spectrumDampingPercent].some(text => text.trim())) return null;
  required(form.spectrumCsv, "spectrum CSV table");
  const source = required(form.spectrumSource, "spectrum source"), edition = required(form.spectrumEdition, "spectrum edition");
  if (damping(form.spectrumDampingPercent) !== dampingPercent) throw Error("The supplied spectrum damping must equal the study damping.");
  const table = readCsvTable(form.spectrumCsv, {
    required: ["period_s", "acceleration_m_s2"], optional: [], maxChars: MODAL_SPECTRUM_MAX_CHARS,
    existingCount: 0, maxItems: 256, noun: "spectrum point",
  });
  if (!table.ok) throw Error(table.problems.join(" "));
  if (table.rows.length < 2) throw Error("Supply at least two spectrum points.");
  const points: SpectrumPoint[] = [];
  for (const row of table.rows) {
    const cells = rowCells(row, table.names, details => { throw Error(`Line ${row.line}: ${details}`); });
    if (!cells) throw Error(`Line ${row.line} could not be read.`);
    const periodS = decimal(cells.period_s, `Line ${row.line} period (s)`, true);
    const acceleration = decimal(cells.acceleration_m_s2, `Line ${row.line} acceleration (m/s²)`, true);
    if (points.length && periodS <= points[points.length - 1].periodS) throw Error(`Line ${row.line}: spectrum periods must be strictly increasing.`);
    points.push({ periodS, acceleration });
  }
  return { source, edition, dampingPercent, points };
}

function spectralAccelerationAt(points: SpectrumPoint[], periodS: number): number | null {
  if (periodS < points[0].periodS || periodS > points[points.length - 1].periodS) return null;
  const upper = points.findIndex(point => point.periodS >= periodS);
  const right = points[upper];
  if (right.periodS === periodS) return right.acceleration;
  const left = points[upper - 1], weight = (periodS - left.periodS) / (right.periodS - left.periodS);
  return (1 - weight) * left.acceleration + weight * right.acceleration;
}

/** Fixed-base shear springs and horizontal point masses. Solve K phi = lambda M phi. */
function eigenpairs(floors: Floor[]): { lambda: number; shape: number[] }[] {
  const m1 = floors[0].massKg, k1 = floors[0].stiffnessKnPerM * 1000;
  if (floors.length === 1) return [{ lambda: k1 / m1, shape: [1] }];
  const m2 = floors[1].massKg, k2 = floors[1].stiffnessKnPerM * 1000;
  // A = M^(-1/2) K M^(-1/2) has diagonals a,d and off-diagonal -b.
  const a = (k1 + k2) / m1, d = k2 / m2, b = k2 / (Math.sqrt(m1) * Math.sqrt(m2));
  const halfDifference = (a - d) / 2, spread = Math.hypot(halfDifference, b);
  const high = (a + d) / 2 + spread;
  const low = (k1 / m1) * (d / high); // determinant / high avoids cancellation in the low root.
  if (!(high > low)) throw Error("The two modes cannot be separated at the supported numeric precision.");
  const highVector = halfDifference >= 0 ? [spread + halfDifference, -b] : [-b, spread - halfDifference];
  const lowVector = [-highVector[1], highVector[0]];
  function shape(vector: number[]) {
    const first = vector[0] / Math.sqrt(m1), second = vector[1] / Math.sqrt(m2);
    const scale = Math.sign(first) * Math.max(Math.abs(first), Math.abs(second));
    return [first / scale, second / scale];
  }
  return [{ lambda: low, shape: shape(lowVector) }, { lambda: high, shape: shape(highVector) }];
}

export function evaluateModalStudy(input: unknown): ModalStudyResult {
  const asset = input && typeof input === "object" && "assetType" in input ? input.assetType : undefined;
  const scope = checkModalAssetScope(asset);
  if (!scope.supported) return { ...draftStatus, ok: false, error: scope.reason };
  const parsed = modalStudyFormSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ...draftStatus, ok: false, error: `${issue.path.join(".") || "Study"}: ${issue.message}` };
  }
  try {
    const form = parsed.data;
    const floors = form.floors.map((floor, index) => ({
      massKg: decimal(floor.massKg, `Floor ${index + 1} mass (kg)`, false),
      stiffnessKnPerM: decimal(floor.stiffnessKnPerM, `Storey ${index + 1} stiffness (kN/m)`, false),
      massSource: required(floor.massSource, `floor ${index + 1} mass source`),
      stiffnessSource: required(floor.stiffnessSource, `storey ${index + 1} stiffness source`),
    }));
    const dampingPercent = damping(form.dampingPercent), dampingSource = required(form.dampingSource, "damping source");
    const hazardAssumptions = required(form.hazardAssumptions, "hazard assumptions"), hazardSource = required(form.hazardSource, "hazard source");
    const spectrum = suppliedSpectrum(form, dampingPercent), ratio = dampingPercent / 100;
    const modes: Mode[] = eigenpairs(floors).map(({ lambda, shape }) => {
      const omegaRadPerS = Math.sqrt(lambda), frequencyHz = omegaRadPerS / (2 * Math.PI), periodS = 1 / frequencyHz;
      if (!Number.isFinite(frequencyHz) || !(periodS > 0) || !Number.isFinite(periodS) || !shape.every(Number.isFinite)) {
        throw Error("The modal properties exceed the supported numeric range.");
      }
      const spectralAcceleration = spectrum ? spectralAccelerationAt(spectrum.points, periodS) : null;
      return { omegaRadPerS, frequencyHz, periodS, shape, dampedFrequencyHz: frequencyHz * Math.sqrt((1 - ratio) * (1 + ratio)),
        spectralAcceleration, spectrumCoverage: !spectrum ? "not-supplied" : spectralAcceleration === null ? "outside-table" : "in-range" };
    });
    return { ...draftStatus, ok: true, assetType: scope.assetType, floors, dampingPercent, dampingSource, hazardAssumptions, hazardSource, spectrum, modes };
  } catch (error) {
    return { ...draftStatus, ok: false, error: error instanceof Error ? error.message : "The modal study could not be calculated." };
  }
}
