export const STEEL_MODULUS_GPA = 200;
export const STEEL_BENDING_AXIS_LABEL = "Ix (strong axis)";
export const STEEL_SECTION_STANDARD = "AS/NZS 3679.1:2016 (Australia / New Zealand)";
export const STEEL_SECTION_DISCLAIMER =
  "Reference aid only — does not verify structural compliance or statutory approval.";

export type StructuralSectionId =
  | "200UB29.8"
  | "250UB37.3"
  | "310UB40.4"
  | "310UC96.8"
  | "360UB50.7"
  | "410UB59.7"
  | "460UB74.6";

export interface StructuralSectionSpec {
  readonly id: StructuralSectionId;
  readonly designation: StructuralSectionId;
  readonly standard: string;
  readonly axis: string;
  /** Second moment of area about the strong axis Ix, in mm^4. */
  readonly ixMm4: number;
  readonly massKgPerM: number;
  readonly youngsModulusGpa: number;
  /** Flexural rigidity EI = E * Ix in kN·m^2 for E = 200 GPa. */
  readonly eiKnM2: number;
}

export const DEFAULT_STRUCTURAL_SECTION_ID: StructuralSectionId = "310UB40.4";

/**
 * Computes flexural rigidity EI (kN·m^2) from young's modulus E (GPa) and strong-axis second moment of area Ix (mm^4).
 * Conversion: 1 GPa = 10^6 kN/m^2, 1 mm^4 = 10^-12 m^4 => EI (kN·m^2) = E_GPa * Ix_mm4 * 10^-6.
 */
export function computeFlexuralRigidityKnM2(
  ixMm4: number,
  youngsModulusGpa: number = STEEL_MODULUS_GPA,
): number {
  if (!Number.isFinite(ixMm4) || ixMm4 <= 0 || !Number.isFinite(youngsModulusGpa) || youngsModulusGpa <= 0) {
    return NaN;
  }
  return Math.round(youngsModulusGpa * ixMm4 * 1e-6 * 1000) / 1000;
}

/**
 * Published AS/NZS 3679.1:2016 (Australia / New Zealand) hot-rolled steel UB/UC strong-axis Ix section properties.
 * Reference aid only — does not verify structural compliance or statutory approval.
 */
export const AS_NZS_3679_1_SECTIONS: ReadonlyArray<StructuralSectionSpec> = [
  {
    id: "200UB29.8",
    designation: "200UB29.8",
    standard: STEEL_SECTION_STANDARD,
    axis: STEEL_BENDING_AXIS_LABEL,
    ixMm4: 29.1e6,
    massKgPerM: 29.8,
    youngsModulusGpa: STEEL_MODULUS_GPA,
    eiKnM2: computeFlexuralRigidityKnM2(29.1e6, STEEL_MODULUS_GPA),
  },
  {
    id: "250UB37.3",
    designation: "250UB37.3",
    standard: STEEL_SECTION_STANDARD,
    axis: STEEL_BENDING_AXIS_LABEL,
    ixMm4: 55.6e6,
    massKgPerM: 37.3,
    youngsModulusGpa: STEEL_MODULUS_GPA,
    eiKnM2: computeFlexuralRigidityKnM2(55.6e6, STEEL_MODULUS_GPA),
  },
  {
    id: "310UB40.4",
    designation: "310UB40.4",
    standard: STEEL_SECTION_STANDARD,
    axis: STEEL_BENDING_AXIS_LABEL,
    ixMm4: 86.4e6,
    massKgPerM: 40.4,
    youngsModulusGpa: STEEL_MODULUS_GPA,
    eiKnM2: computeFlexuralRigidityKnM2(86.4e6, STEEL_MODULUS_GPA),
  },
  {
    id: "310UC96.8",
    designation: "310UC96.8",
    standard: STEEL_SECTION_STANDARD,
    axis: STEEL_BENDING_AXIS_LABEL,
    ixMm4: 222e6,
    massKgPerM: 96.8,
    youngsModulusGpa: STEEL_MODULUS_GPA,
    eiKnM2: computeFlexuralRigidityKnM2(222e6, STEEL_MODULUS_GPA),
  },
  {
    id: "360UB50.7",
    designation: "360UB50.7",
    standard: STEEL_SECTION_STANDARD,
    axis: STEEL_BENDING_AXIS_LABEL,
    ixMm4: 142e6,
    massKgPerM: 50.7,
    youngsModulusGpa: STEEL_MODULUS_GPA,
    eiKnM2: computeFlexuralRigidityKnM2(142e6, STEEL_MODULUS_GPA),
  },
  {
    id: "410UB59.7",
    designation: "410UB59.7",
    standard: STEEL_SECTION_STANDARD,
    axis: STEEL_BENDING_AXIS_LABEL,
    ixMm4: 216e6,
    massKgPerM: 59.7,
    youngsModulusGpa: STEEL_MODULUS_GPA,
    eiKnM2: computeFlexuralRigidityKnM2(216e6, STEEL_MODULUS_GPA),
  },
  {
    id: "460UB74.6",
    designation: "460UB74.6",
    standard: STEEL_SECTION_STANDARD,
    axis: STEEL_BENDING_AXIS_LABEL,
    ixMm4: 335e6,
    massKgPerM: 74.6,
    youngsModulusGpa: STEEL_MODULUS_GPA,
    eiKnM2: computeFlexuralRigidityKnM2(335e6, STEEL_MODULUS_GPA),
  },
];

export function getStructuralSection(id: StructuralSectionId): StructuralSectionSpec {
  const found = AS_NZS_3679_1_SECTIONS.find((s) => s.id === id);
  if (!found) {
    throw new Error(`Unknown AS/NZS 3679.1:2016 (Australia / New Zealand) section: ${String(id)}`);
  }
  return found;
}

export interface FrameAnalysisInput {
  readonly memberId: string;
  readonly lateralLoadKn: number;
  readonly axialLoadKn: number;
  readonly heightM: number;
  readonly flexuralRigidityKnM2?: number;
  readonly sectionId?: StructuralSectionId | "custom";
  readonly ixMm4?: number;
  readonly youngsModulusGpa?: number;
  readonly sourceReference: string;
}

export interface FrameAnalysisResult {
  readonly ok: true;
  readonly memberId: string;
  readonly sourceReference: string;
  readonly sectionId: StructuralSectionId | "custom";
  readonly bendingAxis: string;
  readonly youngsModulusGpa: number;
  readonly ixMm4: number | null;
  readonly flexuralRigidityKnM2: number;
  readonly baseShearKn: number;
  readonly firstOrderMomentKnM: number;
  readonly firstOrderDisplacementMm: number;
  readonly eulerCriticalLoadKn: number;
  readonly stabilityRatio: number;
  readonly amplificationFactor: number;
  readonly secondOrderDisplacementMm: number;
  readonly secondOrderMomentKnM: number;
}

export interface FrameAnalysisError {
  readonly ok: false;
  readonly error: string;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const round6 = (n: number) => Math.round(n * 1_000_000) / 1_000_000;

/**
 * S-04: Closed-form 1st-order and 2nd-order (P-Delta) cantilever frame analysis.
 * Uses strong-axis Ix (EI = E * Ix) when a published AS/NZS 3679.1:2016 (Australia / New Zealand)
 * section or Ix is supplied, or an explicit Custom EI value.
 * Matches exact textbook Euler-Bernoulli beam-column equations:
 *   delta_1 = (H * L^3) / (3 * EI)
 *   M_1     = H * L
 *   P_cr    = (pi^2 * EI) / (4 * L^2)
 *   B_2     = 1 / (1 - P / P_cr)
 *   delta_2 = B_2 * delta_1
 *   M_2     = M_1 + P * delta_2
 */
export function solveCantileverFrameAnalysis(input: FrameAnalysisInput): FrameAnalysisResult | FrameAnalysisError {
  if (!input.memberId.trim()) return { ok: false, error: "Member ID is required." };
  if (!input.sourceReference.trim()) return { ok: false, error: "Source reference is required." };

  const selectedSection =
    input.sectionId && input.sectionId !== "custom"
      ? AS_NZS_3679_1_SECTIONS.find((s) => s.id === input.sectionId) ?? null
      : null;
  if (input.sectionId && input.sectionId !== "custom" && !selectedSection) {
    return { ok: false, error: `Unknown steel section: ${input.sectionId}.` };
  }

  const E = input.youngsModulusGpa ?? selectedSection?.youngsModulusGpa ?? STEEL_MODULUS_GPA;
  const ixMm4 = input.ixMm4 ?? selectedSection?.ixMm4 ?? null;
  const EI =
    input.flexuralRigidityKnM2 ??
    (selectedSection
      ? computeFlexuralRigidityKnM2(selectedSection.ixMm4, E)
      : ixMm4 !== null
        ? computeFlexuralRigidityKnM2(ixMm4, E)
        : NaN);

  const { lateralLoadKn: H, axialLoadKn: P, heightM: L } = input;
  if (![H, P, L, EI, E].every(Number.isFinite)) {
    return { ok: false, error: "All numeric inputs must be finite numbers." };
  }
  if (L <= 0 || EI <= 0) return { ok: false, error: "Height (L) and flexural rigidity (EI) must be positive." };
  if (P < 0) return { ok: false, error: "Axial compression load (P) must be non-negative." };

  const delta1M = (H * L ** 3) / (3 * EI);
  const M1 = H * L;
  const Pcr = (Math.PI ** 2 * EI) / (4 * L ** 2);
  const stabilityRatio = P / Pcr;
  if (stabilityRatio >= 1) {
    return {
      ok: false,
      error: `Axial load (${P} kN) meets or exceeds elastic buckling load P_cr (${round3(Pcr)} kN); second-order analysis is unstable.`,
    };
  }
  const B2 = 1 / (1 - stabilityRatio);
  const delta2M = B2 * delta1M;
  const M2 = M1 + P * delta2M;

  return {
    ok: true,
    memberId: input.memberId.trim(),
    sourceReference: input.sourceReference.trim(),
    sectionId: selectedSection ? selectedSection.id : input.sectionId ?? "custom",
    bendingAxis: STEEL_BENDING_AXIS_LABEL,
    youngsModulusGpa: E,
    ixMm4,
    flexuralRigidityKnM2: round3(EI),
    baseShearKn: round3(H),
    firstOrderMomentKnM: round3(M1),
    firstOrderDisplacementMm: round3(delta1M * 1000),
    eulerCriticalLoadKn: round3(Pcr),
    stabilityRatio: round6(stabilityRatio),
    amplificationFactor: round6(B2),
    secondOrderDisplacementMm: round3(delta2M * 1000),
    secondOrderMomentKnM: round3(M2),
  };
}
