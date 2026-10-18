export type ReviewedPrintedScale = Readonly<{
  denominator: number;
  evidence: string;
}>;

export function reviewedPrintedScale(_sha256: string, _sheet: number): ReviewedPrintedScale | null {
  return null;
}

export function printedScaleMetresPerPoint(denominator: number) {
  if (!Number.isFinite(denominator) || denominator < 1 || denominator > 100000) {
    throw Error("Enter a printed scale between 1:1 and 1:100000.");
  }
  return (denominator * 0.0254) / 72;
}
