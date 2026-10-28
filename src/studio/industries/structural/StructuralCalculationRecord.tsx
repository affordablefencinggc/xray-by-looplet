import { useId, useState } from "react";
import type { StructuralForm, StructuralFormResult } from "./structuralForm.ts";
import { buildStructuralCalculationRecord, recordStructuralReview, structuralReportText } from "./structuralReport.ts";

/** S-14: the check box and the calculation record shown under a calculated result. */
export function StructuralCheckBox({ value, onChange, disabled }: { value: StructuralForm; onChange: (next: StructuralForm) => void; disabled: boolean }) {
  const prefix = useId();
  const [reviewer, setReviewer] = useState("");
  const [reviewedAt, setReviewedAt] = useState("");
  const [error, setError] = useState("");
  return <fieldset disabled={disabled}>
    <legend>Check record</legend>
    <p className="industry-note">Record who checked exactly these inputs. The name is typed, not a verified sign-in, and any later change to an input puts the check out of date.</p>
    <div className="industry-fields">
      <label htmlFor={`${prefix}-reviewer`}>Checked by (typed, not verified)<input id={`${prefix}-reviewer`} value={reviewer} onChange={e => setReviewer(e.target.value)} /></label>
      <label htmlFor={`${prefix}-date`}>Check date<input id={`${prefix}-date`} value={reviewedAt} onChange={e => setReviewedAt(e.target.value)} /></label>
    </div>
    <div className="industry-actions"><button type="button" onClick={() => {
      try { onChange({ ...recordStructuralReview(value, reviewer, reviewedAt), calculated: true }); setError(""); }
      catch (failure) { setError(failure instanceof Error ? failure.message : "The check could not be recorded."); }
    }}>Record check of these inputs</button></div>
    {value.review && <p className="industry-note" data-structural-check-record="true">Last check recorded: {value.review.reviewer} on {value.review.reviewedAt}.</p>}
    {error && <p className="industry-error" role="alert">{error}</p>}
  </fieldset>;
}

export function StructuralCalculationRecord({ form, result }: { form: StructuralForm; result: StructuralFormResult }) {
  const record = buildStructuralCalculationRecord(form, result);
  const download = () => {
    const url = URL.createObjectURL(new Blob([structuralReportText(record)], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "structural-calculation-record.txt"; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className="industry-result" aria-label="Structural calculation record" data-structural-record="true">
    <h3>Calculation record</h3>
    <p className="industry-note">Worksheet version {record.worksheetVersion}. Input fingerprint {record.fingerprint}.</p>
    <p className="industry-note" data-structural-check-status="true">{record.review.status === "reviewed" ? `Checked by ${record.review.reviewer} on ${record.review.reviewedAt}, against these exact inputs.`
      : record.review.status === "review-out-of-date" ? `Check out of date: ${record.review.reviewer} on ${record.review.reviewedAt} checked different inputs. Check again.` : "Not checked."}</p>
    {record.calculations.map(calc => <div key={calc.ruleset}>
      <h4>{calc.title} (ruleset {calc.ruleset})</h4>
      <p className="industry-note">Equations: {calc.equations.join("; ")}.</p>
      <p className="industry-note">Units: {calc.units.join("; ")}.</p>
      <p className="industry-note">{calc.inputs.length} inputs and {calc.results.length} results are listed in the report.</p>
    </div>)}
    <div className="industry-actions"><button type="button" onClick={download}>Download calculation report</button></div>
  </section>;
}
