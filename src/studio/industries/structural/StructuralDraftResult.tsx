import { STRUCTURAL_ESTIMATE_LABEL, STRUCTURAL_SCOPE_RULE } from "./structuralPolicy.ts";
import { structuralIssueSentence } from "./structuralIssueText.ts";
import type { StructuralFormResult } from "./structuralForm.ts";

type Issue = { kind: string } & Record<string, unknown>;

function issueList(issues: readonly Issue[]) {
  if (issues.length === 0) return <p className="industry-note">No issues reported by this check.</p>;
  return <ul>{issues.map((issue, index) => <li key={index}>{structuralIssueSentence(issue)}</li>)}</ul>;
}

/** The draft result. Every figure is arithmetic over the user's own inputs, and a value that could not be
 * worked out is shown as "Unknown", never as zero. */
export function StructuralDraftResult({ result }: { result: StructuralFormResult }) {
  return <section className="industry-result structural-result" aria-live="polite" aria-label="Structural draft result" data-structural-result="true">
    <p><strong>{STRUCTURAL_ESTIMATE_LABEL}</strong></p>
    <p className="industry-note">Draft arithmetic over the values you supplied. Not a member check, a design, or a compliance statement.</p>
    <p className="industry-note">{STRUCTURAL_SCOPE_RULE}</p>

    {result.memberSchedule && <div data-structural-section="member-schedule">
      <h3>Member schedule</h3>
      <div className="industry-table-wrap"><table>
        <caption>Members, length and mass for each section</caption>
        <thead><tr><th>Section</th><th>Members</th><th>Total length (m)</th><th>Order length (m)</th><th>Mass (kg)</th></tr></thead>
        <tbody>{result.memberSchedule.bySection.map((row) => <tr key={row.sectionId}>
          <td>{row.sectionId}</td><td>{row.memberCount}</td><td>{row.totalLengthM}</td><td>{row.orderLengthM}</td>
          <td>{row.massKg === null ? "Unknown" : Number(row.massKg.toFixed(3))}</td>
        </tr>)}</tbody>
        <tfoot><tr><th>Total mass</th><th></th><th></th><th></th><th>{result.memberSchedule.totalMassKg === null ? "Unknown" : Number(result.memberSchedule.totalMassKg.toFixed(3))}</th></tr></tfoot>
      </table></div>
      <p className="industry-note">Order length rounds up to a whole metre for each section. Mass is shown only where you gave a mass per metre for that section: otherwise it is Unknown, not zero. Not included: {result.memberSchedule.exclusions.join(", ")}.</p>
      {issueList(result.memberSchedule.issues)}
    </div>}

    {result.barSchedule && <div data-structural-section="bar-schedule">
      <h3>Bar schedule</h3>
      <div className="industry-table-wrap"><table>
        <caption>Reinforcement bars by diameter</caption>
        <thead><tr><th>Diameter (mm)</th><th>Bars</th><th>Total length (m)</th><th>Order length (m)</th><th>Mass (kg)</th></tr></thead>
        <tbody>{result.barSchedule.byDiameter.map((row) => <tr key={row.diameterMm}>
          <td>{row.diameterMm}</td><td>{row.barCount}</td><td>{row.totalLengthM}</td><td>{row.orderLengthM}</td>
          <td>{row.massKg === null ? "Unknown" : Number(row.massKg.toFixed(3))}</td>
        </tr>)}</tbody>
        <tfoot><tr><th>Total mass</th><th></th><th></th><th></th><th>{result.barSchedule.totalMassKg === null ? "Unknown" : Number(result.barSchedule.totalMassKg.toFixed(3))}</th></tr></tfoot>
      </table></div>
      <p className="industry-note">Order length rounds up to a whole metre for each diameter. Mass is shown only where the bar size has a mass per metre: otherwise it is Unknown, not zero. Not included: {result.barSchedule.exclusions.join(", ")}.</p>
      {issueList(result.barSchedule.issues)}
    </div>}

    {result.loadCombinations && <div data-structural-section="load-combinations">
      <h3>Load combinations</h3>
      <div className="industry-table-wrap"><table>
        <caption>Each combination as the sum of factor times load</caption>
        <thead><tr><th>Combination</th><th>Total</th><th>Unit</th></tr></thead>
        <tbody>{result.loadCombinations.combinations.map((row) => <tr key={row.combinationId}>
          <td>{row.combinationId}</td><td>{row.value === null ? "Unknown" : row.value}</td><td>{row.unit ?? "Unknown"}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="industry-note">Only the factors you supplied are applied. A combination with a problem shows Unknown, not a total. Not included: {result.loadCombinations.exclusions.join(", ")}.</p>
      {issueList(result.loadCombinations.issues)}
    </div>}

    {result.modelConnectivity && <div data-structural-section="model-connectivity">
      <h3>Model connectivity</h3>
      <p>{result.modelConnectivity.nodeCount} nodes, {result.modelConnectivity.memberCount} members, {result.modelConnectivity.componentCount} connected {result.modelConnectivity.componentCount === 1 ? "part" : "parts"}. Total member length: {result.modelConnectivity.totalMemberLength === null ? "Unknown" : Number(result.modelConnectivity.totalMemberLength.toFixed(3))}</p>
      <div className="industry-table-wrap"><table>
        <caption>Length of each member between its two nodes</caption>
        <thead><tr><th>Member</th><th>Length</th></tr></thead>
        <tbody>{result.modelConnectivity.members.map((row) => <tr key={row.memberId}><td>{row.memberId}</td><td>{Number(row.lengthM.toFixed(3))}</td></tr>)}</tbody>
      </table></div>
      <p className="industry-note">A graph and geometry check in the units you typed. Positions are compared exactly as typed; nothing is snapped or merged. Not included: {result.modelConnectivity.exclusions.join(", ")}.</p>
      {issueList(result.modelConnectivity.issues)}
    </div>}

    {!result.memberSchedule && !result.barSchedule && !result.loadCombinations && !result.modelConnectivity && <p className="industry-note">Nothing entered yet. Fill in a row above and press Calculate structural draft.</p>}
  </section>;
}
