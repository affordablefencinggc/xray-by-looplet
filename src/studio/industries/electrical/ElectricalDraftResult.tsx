import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";
import { electricalIssueSentence } from "./electricalIssueText.ts";
import type { ElectricalFormResult } from "./electricalForm.ts";

type Issue = { kind: string } & Record<string, unknown>;

function downloadElectricalDiagram(svg: string) {
  if (typeof document === "undefined") return;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "electrical-single-line.svg";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function issueList(issues: readonly Issue[]) {
  if (issues.length === 0) return <p className="industry-note">No issues reported by this check.</p>;
  return <ul>{issues.map((issue, index) => <li key={index}>{electricalIssueSentence(issue)}</li>)}</ul>;
}

/** The draft result. Every figure is arithmetic over the user's own inputs, and a value that could not be
 * worked out is shown as "Unknown", never as zero. */
export function ElectricalDraftResult({ result }: { result: ElectricalFormResult }) {
  const diagram = result.singleLineDiagram;
  const phaseTotal = (phase: "L1" | "L2" | "L3") => {
    const boards = result.loadSchedule?.boards ?? [];
    if (boards.some((board) => board.phaseConnectedKw[phase] === null)) return "Unknown";
    return Number(boards.reduce((sum, board) => sum + (board.phaseConnectedKw[phase] ?? 0), 0).toFixed(3));
  };
  return <section className="industry-result electrical-result" aria-live="polite" aria-label="Electrical draft result" data-electrical-result="true">
    <p><strong>{ELECTRICAL_ESTIMATE_LABEL}</strong></p>
    <p className="industry-note">Draft arithmetic over the values you supplied. Not a cable selection, a protection design, or a compliance statement.</p>
    <p className="industry-note">{ELECTRICAL_SCOPE_RULE}</p>

    {result.voltageDrop && <div data-electrical-section="voltage-drop">
      <h3>Voltage drop</h3>
      <div className="industry-table-wrap"><table>
        <caption>Drop for each circuit against the limit you entered</caption>
        <thead><tr><th>Circuit</th><th>Drop (V)</th><th>Drop (%)</th><th>Your limit (%)</th><th>Within your limit</th></tr></thead>
        <tbody>{result.voltageDrop.runs.map((run) => <tr key={run.circuitId}>
          <td>{run.circuitId}</td><td>{Number(run.dropV.toFixed(3))}</td><td>{Number(run.dropPercent.toFixed(3))}</td>
          <td>{run.inputs.maxDropPercent.value}</td><td>{run.withinSuppliedLimit ? "Yes" : "No"}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="industry-note">Within your limit is not compliance with a wiring standard. Not included: {result.voltageDrop.exclusions.join(", ")}.</p>
    </div>}

    {result.loadSchedule && <div data-electrical-section="load-schedule">
      <h3>Load schedule</h3>
      <div className="industry-table-wrap" data-electrical-phase-load role="region" aria-label="Connected load by phase and balance threshold" tabIndex={0}>
        <p className="industry-note">Scroll sideways to read each phase and balance column. The phase totals are connected load, not diversity-adjusted demand. Unknown phase data stays Unknown, and a missing threshold is not judged.</p>
        <table>
        <caption>Connected load, demand and user-sourced phase balance by board</caption>
        <thead><tr><th>Board</th><th>Circuits</th><th>Connected (kW)</th><th>Demand (kW)</th><th>L1 (kW)</th><th>L2 (kW)</th><th>L3 (kW)</th><th>Largest imbalance</th><th>Your threshold</th><th>Threshold source</th><th>Within threshold</th></tr></thead>
        <tbody>{result.loadSchedule.boards.map((board) => <tr key={board.boardId}>
          <td>{board.boardId}</td><td>{board.circuitIds.join(", ")}</td><td>{Number(board.connectedKw.toFixed(3))}</td>
          <td>{board.demandKw === null ? "Unknown" : Number(board.demandKw.toFixed(3))}</td>
          <td>{board.phaseConnectedKw.L1 === null ? "Unknown" : Number(board.phaseConnectedKw.L1.toFixed(3))}</td>
          <td>{board.phaseConnectedKw.L2 === null ? "Unknown" : Number(board.phaseConnectedKw.L2.toFixed(3))}</td>
          <td>{board.phaseConnectedKw.L3 === null ? "Unknown" : Number(board.phaseConnectedKw.L3.toFixed(3))}</td>
          <td>{board.phaseBalance.largestImbalancePercent === null ? "Unknown" : `${Number(board.phaseBalance.largestImbalancePercent.toFixed(1))}%${board.phaseBalance.heaviestPhase && board.phaseBalance.lightestPhase ? ` (${board.phaseBalance.heaviestPhase} to ${board.phaseBalance.lightestPhase})` : " (balanced)"}`}</td>
          <td>{board.phaseBalance.thresholdPercent === null ? "Not supplied" : `${board.phaseBalance.thresholdPercent}%`}</td>
          <td>{board.phaseBalance.thresholdSourceReference ?? "Not supplied"}</td>
          <td>{board.phaseBalance.withinThreshold === null ? "Not judged" : board.phaseBalance.withinThreshold ? "Yes" : "No"}</td>
        </tr>)}</tbody>
        <tfoot><tr><th>Total</th><th></th><th>{Number(result.loadSchedule.connectedKw.toFixed(3))}</th><th>{result.loadSchedule.demandKw === null ? "Unknown" : Number(result.loadSchedule.demandKw.toFixed(3))}</th><td>{phaseTotal("L1")}</td><td>{phaseTotal("L2")}</td><td>{phaseTotal("L3")}</td><td colSpan={4}></td></tr></tfoot>
      </table></div>
      <p className="industry-note">Demand is shown only where every circuit on the board has a diversity factor you entered. Otherwise it is Unknown, not zero. A 3-phase circuit is split evenly across L1, L2 and L3 for this estimate; this does not prove actual phase loading or compliance with a wiring standard.</p>
      {issueList(result.loadSchedule.issues)}
    </div>}

    {result.boardSchedule && <div data-electrical-section="board-schedule">
      <h3>Board ways and spares</h3>
      <div className="industry-table-wrap" data-electrical-board-ways role="region" aria-label="Board ways and spare ways" tabIndex={0}>
        <p className="industry-note">Scroll sideways to read each board's way count and spare numbers.</p>
        <table>
        <caption>Ways used and spare for each board</caption>
        <thead><tr><th>Board</th><th>Total ways</th><th>Used</th><th>Spare</th><th>Spare way numbers</th></tr></thead>
        <tbody>{result.boardSchedule.boards.map((board) => <tr key={board.boardId}>
          <td>{board.boardId}</td><td>{board.totalWays}</td><td>{board.usedWays}</td><td>{board.spareWays}</td>
          <td>{board.spareWayNumbers.length === 0 ? "None" : board.spareWayNumbers.join(", ")}</td>
        </tr>)}</tbody>
        </table>
      </div>
      <div className="industry-table-wrap" data-electrical-way-equipment role="region" aria-label="Electrical way phase and equipment schedule" tabIndex={0}>
        <p className="industry-note">Scroll sideways to read every column in this schedule.</p>
        <table>
        <caption>Recorded phase and equipment by way; details appear as entered</caption>
        <thead><tr><th>Board</th><th>Way</th><th>Circuit</th><th>Phase</th><th>Device</th><th>Rating (A)</th><th>Rating source</th><th>Revision</th><th>Row source</th></tr></thead>
        <tbody>{result.boardSchedule.assignments.map((assignment, index) => <tr key={assignment.boardId + "-" + assignment.wayNumber + "-" + assignment.circuitId + "-" + index}>
          <td>{assignment.boardId}</td><td>{assignment.wayNumber}</td><td>{assignment.circuitId}</td><td>{assignment.phase}</td>
          <td>{assignment.deviceId || "Not supplied"}</td><td>{assignment.equipmentRatingA?.value ?? "Not supplied"}</td>
          <td>{assignment.equipmentRatingA?.sourceReference ?? "Not supplied"}</td><td>{assignment.equipmentRevision || "Not supplied"}</td><td>{assignment.sourceReference || "Typed entry"}</td>
        </tr>)}</tbody>
        </table>
      </div>
      {issueList(result.boardSchedule.issues)}
    </div>}

    {result.lighting && <div data-electrical-section="lighting">
      <h3>Lighting</h3>
      <div className="industry-table-wrap"><table>
        <caption>Average lux for each room against the target you entered</caption>
        <thead><tr><th>Room</th><th>Average (lux)</th><th>Your target (lux)</th><th>Meets your target</th></tr></thead>
        <tbody>{result.lighting.rooms.map((room) => <tr key={room.roomId}>
          <td>{room.roomId}</td><td>{room.averageLux === null ? "Unknown" : Number(room.averageLux.toFixed(1))}</td>
          <td>{room.targetLux}</td><td>{room.meetsTarget === null ? "Unknown" : room.meetsTarget ? "Yes" : "No"}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="industry-note">{result.lighting.formula.charAt(0).toUpperCase() + result.lighting.formula.slice(1)}. An average over the room, not a layout: it says nothing about evenness or glare. Not included: {result.lighting.exclusions.join(", ")}.</p>
      {issueList(result.lighting.issues)}
    </div>}

    {result.protection && <div data-electrical-section="protection">
      <h3>Protection</h3>
      <p className="industry-note">{result.protection.consistent ? "Every device you listed sits between its circuit design current and cable capacity, has a breaking capacity at least equal to the fault level you entered, and is rated below its upstream device." : "These figures do not agree with the limits you entered:"}</p>
      {issueList(result.protection.issues)}
      <p className="industry-note">This compares your figures with each other. It is not a coordination study and does not show that the devices discriminate or protect the cable. Not included: {result.protection.exclusions.join(", ")}.</p>
    </div>}

    {result.earthing && <div data-electrical-section="earthing">
      <h3>Earthing and bonding</h3>
      <p className="industry-note">{result.earthing.consistent ? "Every conductor size, electrode resistance and bond you listed agrees with the limits and lists you entered." : "These figures do not agree with the limits and lists you entered:"}</p>
      {issueList(result.earthing.issues)}
      <p className="industry-note">This compares your figures with the limits you entered. It selects no conductor and designs no earthing or lightning protection. Not included: {result.earthing.exclusions.join(", ")}.</p>
    </div>}

    {result.testHandover && <div data-electrical-section="test-handover">
      <h3>Test records and handover</h3>
      <p><strong>{result.testHandover.handoverComplete ? "Handover complete" : "Handover not complete"}</strong>: {result.testHandover.passedCount} of {result.testHandover.requiredCount} required tests are recorded, inside your limit, in your unit and with an in-date instrument.</p>
      {issueList(result.testHandover.issues)}
      {result.testHandover.resultSources.length > 0 && <div data-test-result-sources>
        <p className="industry-note">Imported results and where each came from:</p>
        <ul>{result.testHandover.resultSources.map((source) => <li key={source.resultId}>{source.resultId}: {source.sourceReference}</li>)}</ul>
      </div>}
      <p className="industry-note">Where a test has several results the latest test date is the one judged. This holds no limits and no test methods of its own and is not a certificate. Not included: {result.testHandover.exclusions.join(", ")}.</p>
    </div>}

    {result.energySystem && <div data-electrical-section="energy-system">
      <h3>Solar, battery and EV charging</h3>
      {result.energySystem.inverters.length > 0 && <div className="industry-table-wrap"><table>
        <caption>Array power for each inverter</caption>
        <thead><tr><th>Inverter</th><th>Array (kW)</th><th>DC to AC ratio</th></tr></thead>
        <tbody>{result.energySystem.inverters.map((inverter) => <tr key={inverter.inverterId}>
          <td>{inverter.inverterId}</td><td>{inverter.arrayKw === null ? "Unknown" : inverter.arrayKw}</td><td>{inverter.dcToAcRatio === null ? "Unknown" : Number(inverter.dcToAcRatio.toFixed(3))}</td>
        </tr>)}</tbody>
      </table></div>}
      {result.energySystem.batteries.length > 0 && <p className="industry-note">Usable battery energy: {result.energySystem.batteries.map((battery) => `${battery.batteryId} ${Number(battery.usableKwh.toFixed(3))} kWh`).join(", ")}.</p>}
      {result.energySystem.chargerRatedKw !== null && <p className="industry-note">Chargers: {result.energySystem.chargerRatedKw} kW rated in total. Load at your simultaneity: {result.energySystem.chargerLoadKw === null ? "Unknown, because no simultaneity was entered" : `${Number(result.energySystem.chargerLoadKw.toFixed(3))} kW`}.</p>}
      {issueList(result.energySystem.issues)}
      <p className="industry-note">The DC to AC ratio is shown, not judged. This compares your figures with each other. It is not a design or a yield estimate. Not included: {result.energySystem.exclusions.join(", ")}.</p>
    </div>}

    {result.containment && <div data-electrical-section="containment">
      <h3>Containment routes and cable lengths</h3>
      <div className="industry-table-wrap"><table>
        <caption>Length of each containment route</caption>
        <thead><tr><th>Route</th><th>Segments (m)</th><th>Allowance (m)</th><th>Route length (m)</th><th>Circuits</th></tr></thead>
        <tbody>{result.containment.routes.map((route) => <tr key={route.routeId}>
          <td>{route.routeId}</td><td>{Number(route.segmentsM.toFixed(3))}</td><td>{Number(route.allowanceM.toFixed(3))}</td><td>{Number(route.lengthM.toFixed(3))}</td><td>{route.circuitIds.join(", ")}</td>
        </tr>)}</tbody>
      </table></div>
      <div className="industry-table-wrap"><table>
        <caption>Cable length for each circuit</caption>
        <thead><tr><th>Circuit</th><th>Routes</th><th>Cable length (m)</th><th>Order length (m)</th></tr></thead>
        <tbody>{result.containment.circuits.map((circuit) => <tr key={circuit.circuitId}>
          <td>{circuit.circuitId}</td><td>{circuit.routeIds.join(", ")}</td><td>{Number(circuit.routeLengthM.toFixed(3))}</td><td>{circuit.orderLengthM}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="industry-note">A circuit on several routes travels them in series, so its length is the sum. Order length rounds up to a whole metre. An allowance is only what you entered: a route with none has zero allowance. Not included: {result.containment.exclusions.join(", ")}.</p>
    </div>}

    {result.circuitBoardJoin && <div data-electrical-section="circuit-board-join">
      <h3>Circuits against board ways</h3>
      <p>{result.circuitBoardJoin.consistent ? "The load schedule and the board schedule name the same circuits on the same boards." : "The load schedule and the board schedule do not agree."}</p>
      {issueList(result.circuitBoardJoin.issues)}
      <p className="industry-note">This compares the circuits you listed with the ways you gave them. Way numbers and clashes are checked in the board section.</p>
    </div>}

    {diagram && <div data-electrical-section="single-line-diagram">
      <h3>Single-line diagram</h3>
      <p className="industry-note">Generated from the entered circuit registry, board ways and load schedule. Source nodes show each circuit source reference. This is a draft view of supplied records; it does not read or verify a drawing.</p>
      {diagram.status === "ready" ? <>
        <button type="button" onClick={() => downloadElectricalDiagram(diagram.svg)}>Export diagram SVG</button>
        <div className="industry-svg-scroll" data-electrical-single-line role="region" aria-label="Generated electrical single-line diagram" tabIndex={0} dangerouslySetInnerHTML={{ __html: diagram.svg }} />
      </> : <p className="industry-note" role="status">{diagram.message}</p>}
    </div>}

    {result.circuitIdentity && <div data-electrical-section="circuit-identity">
      <h3>Circuit identity across drawings and schedules</h3>
      <p>{result.circuitIdentity.circuitCount} circuits in the list. {result.circuitIdentity.consistent ? "Every drawing and schedule agrees with the list." : "The drawings, schedules and circuit list do not all agree."}</p>
      {issueList(result.circuitIdentity.issues)}
      <p className="industry-note">Circuit names are matched exactly as typed, so C1 and c1 are different circuits and are reported, not merged. This finds disagreement between your records; it cannot say a circuit is correct.</p>
    </div>}

    {!result.voltageDrop && !result.loadSchedule && !result.boardSchedule && !result.lighting && !result.protection && !result.earthing && !result.testHandover && !result.energySystem && !result.containment && !result.circuitBoardJoin && !result.circuitIdentity && !result.singleLineDiagram && <p className="industry-note">Nothing entered yet. Fill in a row above and press Calculate electrical draft.</p>}
  </section>;
}
