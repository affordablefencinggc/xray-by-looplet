export interface FrameAnalysisInput {
  readonly memberId: string;
  readonly lateralLoadKn: number;
  readonly axialLoadKn: number;
  readonly heightM: number;
  readonly flexuralRigidityKnM2: number;
  readonly sourceReference: string;
}

export interface FrameAnalysisResult {
  readonly ok: true;
  readonly memberId: string;
  readonly sourceReference: string;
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
  const { lateralLoadKn: H, axialLoadKn: P, heightM: L, flexuralRigidityKnM2: EI } = input;
  if (![H, P, L, EI].every(Number.isFinite)) {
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
