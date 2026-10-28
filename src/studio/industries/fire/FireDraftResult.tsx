import "./fireDrafts.css";
import { FIRE_ESTIMATE_LABEL, FIRE_SCOPE_RULE } from "./firePolicy.ts";
import { fireIssueSentence } from "./fireIssueText.ts";
import type { FireFormResult } from "./fireForm.ts";

type Issue = { kind: string } & Record<string, unknown>;

function issueList(issues: readonly Issue[]) {
  if (issues.length === 0) return <p className="industry-note">No issues reported by this check.</p>;
  return <ul>{issues.map((issue, index) => <li key={index}>{fireIssueSentence(issue)}</li>)}</ul>;
}

/** The draft result. Every figure is arithmetic over the user's own inputs, and a value that could not be
 * worked out is shown as "Unknown", never as zero. */
export function FireDraftResult({ result }: { result: FireFormResult }) {
  return <section className="industry-result fire-result" aria-live="polite" aria-label="Fire services draft result" data-fire-result="true">
    <p><strong>{FIRE_ESTIMATE_LABEL}</strong></p>
    <p className="industry-note">Draft arithmetic over the values you supplied. Not a design, a hydraulic check, or a compliance statement.</p>
    <p className="industry-note">{FIRE_SCOPE_RULE}</p>

    {result.fireServices && <div data-fire-section="sprinkler-hydrant">
      <h3>Sprinkler and hydrant schedule</h3>
      <div className="industry-table-wrap" tabIndex={0} role="region" aria-label="Zones table"><table>
        <caption>Coverage, hydrants and pipe for each zone</caption>
        <thead><tr><th>Zone</th><th>Area (m2)</th><th>Heads</th><th>Covered (m2)</th><th>Covered</th><th>Hydrants</th><th>Pipe (m)</th><th>Pipe to order (m)</th></tr></thead>
        <tbody>{result.fireServices.zones.map((row, index) => <tr key={`${row.zoneId}-${index}`}>
          <td className="fire-nowrap">{row.zoneId}</td><td>{row.areaM2}</td><td>{row.headCount}</td>
          <td>{row.coveredM2 === null ? "No heads" : row.coveredM2}</td><td>{row.covered ? "Yes" : "No"}</td><td>{row.hydrantCount}</td>
          <td>{row.pipeLengthM === null ? "Unknown" : row.pipeLengthM}</td><td>{row.pipeOrderLengthM === null ? "Unknown" : row.pipeOrderLengthM}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="industry-note">A zone is covered when the coverage you state for its heads adds up to at least its area. A zone with no heads is never treated as covered. Pipe length shows Unknown when you did not record it, and the order length rounds up to a whole metre. Not included: {result.fireServices.exclusions.join(", ")}.</p>
      {issueList(result.fireServices.issues)}
    </div>}

    {result.demand && <div data-fire-section="demand">
      <h3>Demand, basis and review</h3>
      <p className="industry-note" data-fire-basis="true">{result.demand.basis ? `Worked to ${result.demand.basis.standard}, ${result.demand.basis.edition}, ${result.demand.basis.jurisdiction} (as you state it).` : "Design basis: not stated."}</p>
      <div className="industry-table-wrap" tabIndex={0} role="region" aria-label="Demand table"><table>
        <caption>Demand from your design density and area of operation</caption>
        <thead><tr><th>Figure</th><th>Value</th><th>Source</th></tr></thead>
        <tbody>
          <tr><th>Sprinkler demand</th><td>{result.demand.sprinklerDemandLpm === null ? "Not entered" : `${result.demand.sprinklerDemandLpm} L/min (${result.demand.sprinklerDemandLs} L/s)`}</td><td>{result.demand.sources ? `${result.demand.sources.density}; ${result.demand.sources.area}` : ""}</td></tr>
          <tr><th>Hose allowance</th><td>{result.demand.hoseAllowanceLs === null ? "Not stated" : `${result.demand.hoseAllowanceLs} L/s`}</td><td>{result.demand.sources?.hose ?? ""}</td></tr>
          <tr><th>Total demand</th><td>{result.demand.totalDemandLs === null ? "Not entered" : `${result.demand.totalDemandLs} L/s`}</td><td></td></tr>
          <tr><th>Available flow</th><td>{result.demand.availableFlowLs === null ? "Not stated" : `${result.demand.availableFlowLs} L/s`}</td><td>{result.demand.sources?.supply ?? ""}</td></tr>
          <tr><th>Supply against demand</th><td>{{ covers: "Covers the demand", short: "Short of the demand", "not-stated": "Not stated" }[result.demand.supply]}</td><td></td></tr>
        </tbody>
      </table></div>
      <p className="industry-note" data-fire-review="true">{{ reviewed: `Reviewed by ${result.demand.review.reviewer} on ${result.demand.review.reviewedAt}, against the figures and basis above.`, "review-out-of-date": `Review out of date: ${result.demand.review.reviewer} on ${result.demand.review.reviewedAt} reviewed different figures or a different basis.`, "not-reviewed": "Not reviewed." }[result.demand.review.status]}</p>
      <p className="industry-note">{result.demand.formula}. Not included: {result.demand.exclusions.join(", ")}.</p>
      {issueList(result.demand.issues)}
    </div>}

    {!result.fireServices && !result.demand && <p className="industry-note">Nothing entered yet. Fill in a row above and press Calculate fire draft.</p>}
  </section>;
}
