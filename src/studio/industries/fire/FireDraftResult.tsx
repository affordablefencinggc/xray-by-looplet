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

    {!result.fireServices && <p className="industry-note">Nothing entered yet. Fill in a row above and press Calculate fire draft.</p>}
  </section>;
}
