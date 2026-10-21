import { PLUMBING_ESTIMATE_LABEL } from "./plumbingPolicy.ts";
import type { PlumbingFormResult } from "./plumbingForm.ts";
import "./plumbingDrafts.css";

type DraftIssue = { kind: string } & Record<string, unknown>;

/** An issue is reported by its kind and the fields it carries, so a new engine issue kind shows
 * up here without this component needing to know every engine's issue shape. */
function issueText(issue: DraftIssue): string {
  const { kind, ...rest } = issue;
  const details = Object.entries(rest).map(([key, value]) => `${key}: ${String(value)}`).join(", ");
  return details ? `${kind} (${details})` : kind;
}

function issueList(issues: readonly DraftIssue[]) {
  if (issues.length === 0) return <p className="industry-note">No issues reported by this check.</p>;
  return <ul>{issues.map((issue, index) => <li key={index}>{issueText(issue)}</li>)}</ul>;
}

/** The draft result. Every figure is the arithmetic over the user's own inputs, and an unknown
 * value is shown as "Unknown" rather than as a zero. */
export function PlumbingDraftResult({ result }: { result: PlumbingFormResult }) {
  return <section className="industry-result plumbing-result" aria-live="polite" aria-label="Plumbing draft result">
    <p><strong>{PLUMBING_ESTIMATE_LABEL}</strong></p>
    <p className="industry-note">Draft arithmetic over the values you supplied. Not a verified takeoff, a sizing, or a compliance statement.</p>

    {result.pipeSchedule && <div>
      <h3>Pipe schedule</h3>
      <div className="industry-table-wrap"><table>
        <caption>Lengths by material and nominal diameter</caption>
        <thead><tr><th>Material</th><th>Diameter (mm)</th><th>Total length (m)</th><th>Order length (m)</th><th>Fittings</th><th>Insulation (m)</th></tr></thead>
        <tbody>{result.pipeSchedule.groups.map((group, index) => <tr key={index}>
          <td>{group.material}</td><td>{group.nominalDiameterMm}</td><td>{group.totalLengthM}</td><td>{group.orderLengthM}</td>
          <td>{group.fittings === null ? "Unknown" : group.fittings}</td><td>{group.insulationLengthM === null ? "Unknown" : group.insulationLengthM}</td>
        </tr>)}</tbody>
        <tfoot><tr><th>Total</th><th></th><th>{result.pipeSchedule.totals.totalLengthM}</th><th>{result.pipeSchedule.totals.orderLengthM}</th>
          <th>{result.pipeSchedule.totals.fittings === null ? "Unknown" : result.pipeSchedule.totals.fittings}</th>
          <th>{result.pipeSchedule.totals.insulationLengthM === null ? "Unknown" : result.pipeSchedule.totals.insulationLengthM}</th></tr></tfoot>
      </table></div>
      {issueList(result.pipeSchedule.issues)}
    </div>}

    {result.fixtureDemand && <div>
      <h3>Fixture demand</h3>
      <div className="industry-table-wrap"><table>
        <caption>Demand per branch</caption>
        <thead><tr><th>Branch</th><th>Loading units</th><th>Demand</th><th>Risers</th></tr></thead>
        <tbody>{result.fixtureDemand.branches.map((branch, index) => <tr key={index}>
          <td>{branch.branchId}</td><td>{branch.totalLoadingUnits}</td>
          <td>{branch.demandUnits === null ? "Unknown" : branch.demandUnits}</td>
          <td>{branch.riserIds.join(", ")}</td>
        </tr>)}</tbody>
      </table></div>
      <div className="industry-table-wrap"><table>
        <caption>Demand per riser</caption>
        <thead><tr><th>Riser</th><th>Loading units</th><th>Demand</th></tr></thead>
        <tbody>{result.fixtureDemand.risers.map((riser, index) => <tr key={index}>
          <td>{riser.riserId}</td><td>{riser.totalLoadingUnits}</td>
          <td>{riser.demandUnits === null ? "Unknown" : riser.demandUnits}</td>
        </tr>)}</tbody>
      </table></div>
      {issueList(result.fixtureDemand.issues)}
    </div>}

    {result.pipeFlowCheck && <div>
      <h3>Velocity and pressure loss</h3>
      <div className="industry-table-wrap"><table>
        <caption>Per run against the limits you supplied</caption>
        <thead><tr><th>Run</th><th>Velocity (m/s)</th><th>Within velocity limit</th><th>Total loss (kPa)</th><th>Within loss limit</th></tr></thead>
        <tbody>{result.pipeFlowCheck.runs.map((run, index) => <tr key={index}>
          <td>{run.runId}</td><td>{run.velocityMs}</td>
          <td>{run.withinVelocityLimit ? "Yes" : "No"}</td>
          <td>{run.totalLossKpa === null ? "Unknown" : run.totalLossKpa}</td>
          <td>{run.withinLossLimit === null ? "Unknown" : run.withinLossLimit ? "Yes" : "No"}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="industry-note">Overall: {result.pipeFlowCheck.withinLimits === null ? "Unknown" : result.pipeFlowCheck.withinLimits ? "Within the supplied limits" : "Outside the supplied limits"}.</p>
      {issueList(result.pipeFlowCheck.issues)}
    </div>}

    {result.drainageFalls && <div>
      <h3>Drainage falls</h3>
      <div className="industry-table-wrap"><table>
        <caption>Fall, gradient and junction level per run</caption>
        <thead><tr><th>Run</th><th>Fall (m)</th><th>Gradient</th><th>Within minimum</th><th>Junction drop (m)</th></tr></thead>
        <tbody>{result.drainageFalls.runs.map((run, index) => <tr key={index}>
          <td>{run.runId}</td><td>{run.fallM}</td>
          <td>{run.gradientText ?? "Unknown"}</td>
          <td>{run.withinMinimumGradient ? "Yes" : "No"}</td>
          <td>{run.junctionDropM === null ? "Not connected" : run.junctionDropM}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="industry-note">Overall: {result.drainageFalls.withinLimits ? "Within the supplied limits" : "Outside the supplied limits"}.</p>
      {issueList(result.drainageFalls.issues)}
    </div>}

    {result.roofCatchment && <div>
      <h3>Roof catchment flow</h3>
      <div className="industry-table-wrap"><table>
        <caption>Design flow per catchment</caption>
        <thead><tr><th>Catchment</th><th>Area (m2)</th><th>Outlet</th><th>Flow (m3/s)</th></tr></thead>
        <tbody>{result.roofCatchment.catchments.map((catchment, index) => <tr key={index}>
          <td>{catchment.catchmentId}</td><td>{catchment.areaM2}</td>
          <td>{catchment.outletId ?? "Unassigned"}</td><td>{catchment.flowM3PerS}</td>
        </tr>)}</tbody>
        <tfoot><tr><th>Total</th><th></th><th></th><th>{result.roofCatchment.totalFlowM3PerS}</th></tr></tfoot>
      </table></div>
      <div className="industry-table-wrap"><table>
        <caption>Flow per outlet</caption>
        <thead><tr><th>Outlet</th><th>Catchments</th><th>Flow (m3/s)</th></tr></thead>
        <tbody>{result.roofCatchment.outlets.map((outlet, index) => <tr key={index}>
          <td>{outlet.outletId}</td><td>{outlet.catchmentIds.join(", ")}</td><td>{outlet.flowM3PerS}</td>
        </tr>)}</tbody>
      </table></div>
      {issueList(result.roofCatchment.issues)}
    </div>}

    {result.gasSupply && <div>
      <h3>Gas service</h3>
      <p className="industry-note">Service gas type: {result.gasSupply.service.gasType}. Supply pressure {result.gasSupply.service.supplyPressureKpa} kPa. Density {result.gasSupply.service.gasDensityKgM3} kg/m3. Calorific value {result.gasSupply.service.referenceCalorificValueMjKg} MJ/kg at {result.gasSupply.service.referenceTemperatureC} C.</p>
      <div className="industry-table-wrap"><table>
        <caption>Demand, velocity and pressure per gas branch</caption>
        <thead><tr><th>Branch</th><th>Appliances</th><th>Rated input (kW)</th><th>Flow (m3/h)</th><th>Velocity (m/s)</th><th>Within velocity limit</th><th>Pressure at end (kPa)</th></tr></thead>
        <tbody>{result.gasSupply.branches.map((branch, index) => <tr key={index}>
          <td>{branch.branchId}</td><td>{branch.applianceIds.join(", ") || "None"}</td><td>{branch.totalRatedInputKw}</td>
          <td>{branch.volumeFlowM3PerHour}</td><td>{branch.velocityMs}</td>
          <td>{branch.withinVelocityLimit ? "Yes" : "No"}</td>
          <td>{branch.pressureAtBranchEndKpa === null ? "Unknown" : branch.pressureAtBranchEndKpa}</td>
        </tr>)}</tbody>
      </table></div>
      <div className="industry-table-wrap"><table>
        <caption>Pressure at each gas appliance</caption>
        <thead><tr><th>Appliance</th><th>Branch</th><th>Gas type</th><th>Matches service</th><th>Pressure (kPa)</th><th>Within minimum</th></tr></thead>
        <tbody>{result.gasSupply.appliances.map((appliance, index) => <tr key={index}>
          <td>{appliance.applianceId}</td><td>{appliance.branchId}</td><td>{appliance.gasType}</td>
          <td>{appliance.gasTypeMatchesService ? "Yes" : "No"}</td>
          <td>{appliance.pressureAtApplianceKpa === null ? "Unknown" : appliance.pressureAtApplianceKpa}</td>
          <td>{appliance.withinAppliancePressureLimit === null ? "Unknown" : appliance.withinAppliancePressureLimit ? "Yes" : "No"}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="industry-note">Total rated input {result.gasSupply.totals.totalRatedInputKw} kW. Service capacity: {result.gasSupply.totals.withinServiceCapacity === null ? "Unknown" : result.gasSupply.totals.withinServiceCapacity ? "Within" : "Exceeded"}.</p>
      {issueList(result.gasSupply.issues)}
    </div>}
  </section>;
}
