import { useEffect, useMemo, useState } from "react";
import { decideVariation, proposeVariation, reconcileCosts, recordCost, recordForecast, verifyReconciliation } from "./costControl.ts";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";
import { checkMoney } from "../formChecks.ts";
import { FormProblems } from "../FormProblems.tsx";

/** E-14: variations and cost-to-complete against a sealed issued quote. The quote itself is never edited. */
export function CostControlSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const sealed = (library.issuedQuotes ?? []).filter(q => q.seal);
  const [quoteId, setQuoteId] = useState(""), [currency, setCurrency] = useState("");
  // A refusal is shown under the button that was pressed (where = "variation", "cost" or "decision:<id>"), never at the foot of the section.
  const [problem, setProblem] = useState<{ where: string; messages: string[] } | null>(null);
  const [error, setError] = useState<{ where: string; text: string } | null>(null);
  const [label, setLabel] = useState(""), [amount, setAmount] = useState(""), [reason, setReason] = useState(""), [source, setSource] = useState("");
  const [costLabel, setCostLabel] = useState(""), [costAmount, setCostAmount] = useState(""), [costDate, setCostDate] = useState(""), [costSource, setCostSource] = useState("");
  const [decidedBy, setDecidedBy] = useState(""), [decisionSource, setDecisionSource] = useState("");
  const [etc, setEtc] = useState(""), [asOf, setAsOf] = useState(""), [basis, setBasis] = useState(""), [forecastBy, setForecastBy] = useState("");
  useEffect(() => { setProblem(null); setError(null); }, [label, amount, reason, source, costLabel, costAmount, costDate, costSource, decidedBy, decisionSource, etc, asOf, basis, forecastBy, quoteId, currency]);
  const selected = sealed.find(q => q.issue.id === quoteId) ?? sealed.at(-1);
  const currencies = [...new Set(selected?.seal?.composed.groups.map(g => g.currency) ?? [])];
  const activeCurrency = currency && currencies.includes(currency) ? currency : currencies.length === 1 ? currencies[0] : "";
  const result = useMemo(() => {
    if (!selected) return { r: null, message: "" };
    try { return { r: reconcileCosts(library, selected.issue.id, activeCurrency || undefined), message: "" }; } catch (e) { return { r: null, message: priceBookError(e) }; }
  }, [library, selected, activeCurrency]);
  if (!sealed.length) return null;
  const run = (where: string, next: () => PriceBookLibrary, message: string, after?: () => void) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(null); after?.(); } }); } catch (e) { setError({ where, text: priceBookError(e) }); }
  };
  const problemsFor = (where: string) => problem?.where === where ? problem.messages : error?.where === where ? [error.text] : [];
  const r = result.r;
  return <div className="price-review" aria-label="Variations and cost to complete">
    <h3>Variations and cost to complete</h3>
    <p className="price-help">Measured against a sealed issued quote. Its frozen total is the original budget and the quote is never edited: a variation, its decision and each cost are new records that cite the quote's hash. Cost to complete = original budget + approved variations - cost to date. Proposed and rejected variations are shown and not counted. Every entry needs its source.</p>
    <div className="price-actions">
      <label>Quote to track<select aria-label="Quote to track" value={selected?.issue.id ?? ""} onChange={e => { setQuoteId(e.target.value); setCurrency(""); }}>{sealed.map(q => <option key={q.issue.id} value={q.issue.id}>{q.reference} | {q.seal!.revisionLabel}</option>)}</select></label>
      {currencies.length > 1 && <label>Currency<select aria-label="Cost control currency" value={activeCurrency} onChange={e => setCurrency(e.target.value)}><option value="">Choose</option>{currencies.map(c => <option key={c} value={c}>{c}</option>)}</select></label>}
    </div>
    {result.message && <p role="status">{result.message}</p>}
    {r && <>
      <dl className="price-facts" data-reconciliation={r.quoteId}>
        <div><dt>Original budget (sealed)</dt><dd data-original-budget>{r.currency} {r.original}{r.originalParts.length > 1 ? ` (${r.originalParts.map(p => `${p.total} ${p.taxLabel}`).join(" + ")})` : ""}</dd></div>
        <div><dt>Approved variations</dt><dd>{r.approvedVariationsTotal}</dd></div>
        <div><dt>Approved total</dt><dd><strong>{r.approvedTotal}</strong></dd></div>
        <div><dt>Cost to date</dt><dd>{r.costToDate}</dd></div>
        <div><dt>Cost to complete</dt><dd><strong>{r.costToComplete}</strong></dd></div>
        <div><dt>Proposed (not counted)</dt><dd>{r.proposedTotal}</dd></div>
        <div><dt>Rejected (not counted)</dt><dd>{r.rejectedTotal}</dd></div>
        <div><dt>Forecast final cost</dt><dd data-forecast-final>{r.forecast ? <strong>{r.forecast.forecastFinal}</strong> : "No forecast yet"}</dd></div>
        <div><dt>Forecast variance</dt><dd data-forecast-variance>{r.forecast ? `${r.forecast.variance} (${r.forecast.overApproved ? "over" : "within"} the approved total)` : "-"}</dd></div>
      </dl>
      {r.forecast && <p className="price-help" data-forecast-basis>Forecast as of {r.forecast.asOf} by {r.forecast.forecastBy}: cost to date then {r.forecast.costToDateAtForecast} + estimate to complete {r.forecast.estimateToComplete} = {r.forecast.forecastFinal}. Basis: {r.forecast.basis}</p>}
      {r.forecast?.overApproved && <p role="alert">The forecast final cost is above the approved total by {r.forecast.variance.replace("-", "")}.</p>}
      {!!r.forecast?.costsSinceForecast && <p role="status" data-forecast-stale>{r.forecast.costsSinceForecast} cost{r.forecast.costsSinceForecast === 1 ? " has" : "s have"} been recorded since this forecast and {r.forecast.costsSinceForecast === 1 ? "is" : "are"} not in it. Record a new forecast to include {r.forecast.costsSinceForecast === 1 ? "it" : "them"}.</p>}
      {r.forecasts.length > 1 && <details><summary>Earlier forecasts ({r.forecasts.length - 1})</summary>
        {r.forecasts.slice(0, -1).reverse().map(f => <p key={f.id} className="price-help">{f.asOf} by {f.forecastBy}: {f.costToDateAtForecast} + {f.estimateToComplete} = {f.forecastFinal} (variance {f.variance}). Basis: {f.basis}</p>)}</details>}
      <p className="price-help">Quote hash <code>{r.quoteSha256}</code>{verifyReconciliation(r) ? "" : " | DOES NOT RECONCILE"}</p>
      {r.overrun && <p role="alert">Cost to date is above the approved total: the cost to complete is negative.</p>}
      {r.variations.map(v => <article key={v.id} className="price-book-card" data-variation-status={v.status}>
        <h3>{v.label}: {v.amount} ({v.status})</h3>
        <p className="price-help">{v.reason} | source: {v.source}{v.decidedBy ? ` | decided by ${v.decidedBy} (${v.decisionSource})` : ""}</p>
        {v.status === "proposed" && <div className="price-actions">
          <label>Decided by<input aria-label={`Decided by for ${v.label}`} value={decidedBy} onChange={e => setDecidedBy(e.target.value)} /></label>
          <label>Decision source<input aria-label={`Decision source for ${v.label}`} value={decisionSource} onChange={e => setDecisionSource(e.target.value)} /></label>
          {(["approved", "rejected"] as const).map(decision => <button key={decision} className="pill" disabled={disabled || !decidedBy || !decisionSource}
            onClick={() => run("decision:" + v.id, () => decideVariation(library, r.quoteId, v.id, { decision, decidedBy, source: decisionSource }), `${v.label} ${decision}.`, () => { setDecisionSource(""); })}>{decision === "approved" ? "Approve" : "Reject"} {v.label}</button>)}
        </div>}
        {v.status === "proposed" && <FormProblems problems={problemsFor("decision:" + v.id)} />}
      </article>)}
      {r.costs.map(c => <p key={c.id} data-cost={c.label}>{c.incurredOn} | {c.label}: {c.amount} | source: {c.source}</p>)}
    </>}
    <h3>Propose a variation</h3>
    <div className="price-actions">
      <label>Variation<input aria-label="Variation label" value={label} maxLength={200} onChange={e => setLabel(e.target.value)} /></label>
      <label>Amount (negative for a credit)<input aria-label="Variation amount" inputMode="decimal" value={amount} aria-invalid={problem?.where === "variation" || undefined} aria-describedby={problem?.where === "variation" ? "variation-problems" : undefined} onChange={e => setAmount(e.target.value)} /></label>
      <label>Reason<input aria-label="Variation reason" value={reason} onChange={e => setReason(e.target.value)} /></label>
      <label>Source<input aria-label="Variation source" value={source} onChange={e => setSource(e.target.value)} /></label>
      <button className="pill primary" disabled={disabled || !selected || !label || !amount || !reason || !source || (currencies.length > 1 && !activeCurrency)}
        onClick={() => { const found = checkMoney("Variation amount", amount, { signed: true }); if (found) { setProblem({ where: "variation", messages: [found] }); return; }
          run("variation", () => proposeVariation(library, selected!.issue.id, { label, amount: amount.trim(), reason, source, currency: activeCurrency || undefined }), `Variation ${label} proposed.`, () => { setLabel(""); setAmount(""); setReason(""); setSource(""); }); }}>Propose variation</button>
    </div>
    <FormProblems id="variation-problems" problems={problemsFor("variation")} />
    <h3>Record a cost to date</h3>
    <div className="price-actions">
      <label>Cost<input aria-label="Cost label" value={costLabel} maxLength={200} onChange={e => setCostLabel(e.target.value)} /></label>
      <label>Amount<input aria-label="Cost amount" inputMode="decimal" value={costAmount} aria-invalid={problem?.where === "cost" || undefined} aria-describedby={problem?.where === "cost" ? "cost-problems" : undefined} onChange={e => setCostAmount(e.target.value)} /></label>
      <label>Incurred on<input aria-label="Cost date" type="date" value={costDate} onChange={e => setCostDate(e.target.value)} /></label>
      <label>Source (invoice, timesheet)<input aria-label="Cost source" value={costSource} onChange={e => setCostSource(e.target.value)} /></label>
      <button className="pill primary" disabled={disabled || !selected || !costLabel || !costAmount || !costDate || !costSource || (currencies.length > 1 && !activeCurrency)}
        onClick={() => { const found = checkMoney("Cost amount", costAmount); if (found) { setProblem({ where: "cost", messages: [found] }); return; }
          run("cost", () => recordCost(library, selected!.issue.id, { label: costLabel, amount: costAmount.trim(), incurredOn: costDate, source: costSource, currency: activeCurrency || undefined }), `Cost ${costLabel} recorded.`, () => { setCostLabel(""); setCostAmount(""); setCostSource(""); }); }}>Record cost</button>
    </div>
    <FormProblems id="cost-problems" problems={problemsFor("cost")} />
    <h3>Forecast the final cost</h3>
    <p className="price-help">Type what is still to be spent. The forecast final cost is the cost to date now plus this estimate to complete, and its variance is the approved total less that forecast. Each forecast is kept; the latest counts.</p>
    <div className="price-actions">
      <label>Estimate to complete<input aria-label="Estimate to complete" inputMode="decimal" value={etc} aria-invalid={problem?.where === "forecast" || undefined} aria-describedby={problem?.where === "forecast" ? "forecast-problems" : undefined} onChange={e => setEtc(e.target.value)} /></label>
      <label>As of<input aria-label="Forecast as of" type="date" value={asOf} onChange={e => setAsOf(e.target.value)} /></label>
      <label>Basis (what it is based on)<input aria-label="Forecast basis" value={basis} maxLength={1000} onChange={e => setBasis(e.target.value)} /></label>
      <label>Forecast by<input aria-label="Forecast by" value={forecastBy} maxLength={200} onChange={e => setForecastBy(e.target.value)} /></label>
      <button className="pill primary" disabled={disabled || !selected || !etc || !asOf || !basis.trim() || !forecastBy.trim() || (currencies.length > 1 && !activeCurrency)}
        onClick={() => { const found = checkMoney("Estimate to complete", etc); if (found) { setProblem({ where: "forecast", messages: [found] }); return; }
          run("forecast", () => recordForecast(library, selected!.issue.id, { estimateToComplete: etc.trim(), asOf, basis, forecastBy, currency: activeCurrency || undefined }), `Forecast recorded: ${etc.trim()} to complete as of ${asOf}.`, () => { setEtc(""); setBasis(""); }); }}>Record forecast</button>
    </div>
    <FormProblems id="forecast-problems" problems={problemsFor("forecast")} />
  </div>;
}
