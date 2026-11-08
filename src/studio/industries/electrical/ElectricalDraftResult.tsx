import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";
import { electricalIssueSentence } from "./electricalIssueText.ts";
import { phaseUnknownSentence } from "./circuitBoardJoin.ts";
import { sameDayResultSentence, TEST_HANDOVER_JUDGING_NOTE } from "./testHandover.ts";
import { formatTelecomLossNumber } from "./telecomSchedule.ts";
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
export function ElectricalDraftResult({ result, otherSectionsArePrevious = false }: { result: ElectricalFormResult; otherSectionsArePrevious?: boolean }) {
  const diagram = result.singleLineDiagram;
  const phaseTotal = (phase: "L1" | "L2" | "L3") => {
    const total = result.loadSchedule?.phaseConnectedKw[phase];
    return total === null || total === undefined ? "Unknown" : Number(total.toFixed(3));
  };
  const volts = (value: number) => Number(value.toFixed(4)).toString();
  return <section className="industry-result electrical-result" aria-live="polite" aria-label="Electrical draft result" data-electrical-result="true">
    <p><strong>{ELECTRICAL_ESTIMATE_LABEL}</strong></p>
    <p className="industry-note">Draft arithmetic over the values you supplied. Not a cable selection, a protection design, or a compliance statement.</p>
    <p className="industry-note">{ELECTRICAL_SCOPE_RULE}</p>
    {otherSectionsArePrevious && <p className="industry-note" role="status" data-electrical-previous-sections>Other sections still show the last full calculation. Press Calculate electrical draft to refresh them.</p>}

    {result.voltageDrop && <div data-electrical-section="voltage-drop">
      <h3>Voltage drop</h3>
      <div className="industry-table-wrap electrical-result-table-wrap" data-electrical-result-table role="region" aria-label="Voltage drop results by circuit" tabIndex={0}>
        <p className="industry-note">Scroll sideways to read every voltage-drop column. Circuit-run drop and each stated upstream submain are shown separately; a total and supply-voltage percentage appear only when the supply path and its submain figures are stated.</p>
        <table>
        <caption>Run and upstream submain drop for each circuit</caption>
        <thead><tr><th>Circuit</th><th>Circuit-run drop (V)</th><th>Upstream submain parts (V)</th><th>Total drop (V)</th><th>Total (% of stated supply voltage)</th><th>Your limit (%)</th><th>Within your limit</th></tr></thead>
        <tbody>{result.voltageDrop.runs.map((run) => <tr key={run.circuitId}>
          <td>{run.circuitId}</td>
          <td>{volts(run.dropV)}</td>
          <td>{run.supplyPath?.status === "not-stated"
            ? "No supply stated"
            : run.supplyPath?.status === "stated" && run.supplyPath.submains.length === 0
              ? "0 V (no submain segments listed)"
              : run.supplyPath?.status === "stated"
                ? run.supplyPath.submains.map((submain) => `${submain.boardId}: ${submain.dropV ? volts(submain.dropV.value) + " V" : "not supplied"}${submain.dropV ? " (" + submain.dropV.sourceReference + ")" : ""}`).join(" + ")
                : "Not stated"}</td>
          <td>{run.totalDropV === null ? "Not calculated" : run.supplyPath?.status === "stated" && run.supplyPath.submains.length > 0
            ? `${volts(run.dropV)} V + ${run.supplyPath.submains.map((submain) => submain.dropV ? volts(submain.dropV.value) + " V" : "not supplied").join(" + ")} = ${volts(run.totalDropV)} V`
            : `${volts(run.totalDropV)} V`}</td>
          <td>{run.totalDropPercent === null ? "Not calculated" : volts(run.totalDropPercent) + "%"}</td>
          <td>{run.inputs.maxDropPercent.value}</td>
          <td>{run.totalWithinSuppliedLimit === null ? "Not judged for full path" : run.totalWithinSuppliedLimit ? "Yes" : "No"}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="industry-note">Within your limit is not compliance with a wiring standard. Not included: {result.voltageDrop.exclusions.join(", ")}.</p>
    </div>}

    {result.loadSchedule && <div data-electrical-section="load-schedule">
      <h3>Load schedule</h3>
      <p className="industry-note">Connected load rolls child boards into their listed parent. The all-boards total counts each scheduled circuit once. Demand uses the circuit factors you entered and, at a parent board, each fed board's separately typed feed factor and source. Missing factors leave the affected demand Unknown, not zero. Phase totals roll up the same tree; a 3-phase circuit is split evenly across L1, L2 and L3 for this estimate. No standard factor is supplied and these figures do not prove actual phase loading or compliance.</p>
      {issueList(result.loadSchedule.issues)}
      <div className="electrical-schedule-cards" data-electrical-phase-load role="region" aria-label="Connected load by phase and balance threshold">
        {result.loadSchedule.boards.map((board) => <article className="electrical-schedule-card" key={board.boardId}>
          <h4>Board {board.boardId}</h4>
          <dl>
            <div><dt>Feed</dt><dd>{board.feedType === "supply" ? "Fed from stated supply" : board.feedType === "board" ? `Fed from ${board.feedFromBoardId}` : "No supply stated"}</dd></div>
            <div><dt>Circuits on this board</dt><dd>{board.circuitIds.join(", ") || "None listed"}</dd></div>
            <div><dt>Circuits including fed boards</dt><dd>{board.rolledUpCircuitIds.join(", ") || "None listed"}</dd></div>
            <div><dt>Direct connected load</dt><dd>{Number(board.directConnectedKw.toFixed(3))} kW</dd></div>
            <div><dt>Connected load including fed boards</dt><dd>{Number(board.connectedKw.toFixed(3))} kW</dd></div>
            <div><dt>Demand</dt><dd>{board.demandKw === null ? "Unknown" : Number(board.demandKw.toFixed(3)) + " kW"}</dd></div>
            <div><dt>Fed-board diversity factor</dt><dd>{board.feedDiversityFactor === null ? "Not supplied" : `${board.feedDiversityFactor} (${board.feedDiversitySourceReference})`}</dd></div>
            <div><dt>Incoming submain drop</dt><dd>{board.incomingSubmainDropV === null ? "Not supplied" : `${volts(board.incomingSubmainDropV)} V (${board.incomingSubmainDropSourceReference})`}</dd></div>
            <div><dt>L1 connected</dt><dd>{board.phaseConnectedKw.L1 === null ? "Unknown" : Number(board.phaseConnectedKw.L1.toFixed(3)) + " kW"}</dd></div>
            <div><dt>L2 connected</dt><dd>{board.phaseConnectedKw.L2 === null ? "Unknown" : Number(board.phaseConnectedKw.L2.toFixed(3)) + " kW"}</dd></div>
            <div><dt>L3 connected</dt><dd>{board.phaseConnectedKw.L3 === null ? "Unknown" : Number(board.phaseConnectedKw.L3.toFixed(3)) + " kW"}</dd></div>
            <div><dt>Largest imbalance</dt><dd>{board.phaseBalance.largestImbalancePercent === null ? "Unknown" : Number(board.phaseBalance.largestImbalancePercent.toFixed(1)) + "%" + (board.phaseBalance.heaviestPhase && board.phaseBalance.lightestPhase ? " (" + board.phaseBalance.heaviestPhase + " to " + board.phaseBalance.lightestPhase + ")" : " (balanced)")}</dd></div>
            <div><dt>Your threshold</dt><dd>{board.phaseBalance.thresholdPercent === null ? "Not supplied" : board.phaseBalance.thresholdPercent + "%"}</dd></div>
            <div><dt>Threshold source</dt><dd>{board.phaseBalance.thresholdSourceReference ?? "Not supplied"}</dd></div>
            <div><dt>Within threshold</dt><dd>{board.phaseBalance.withinThreshold === null ? "Not judged" : board.phaseBalance.withinThreshold ? "Yes" : "No"}</dd></div>
          </dl>
        </article>)}
        <article className="electrical-schedule-card electrical-schedule-total">
          <h4>All boards total</h4>
          <dl>
            <div><dt>Connected load</dt><dd>{Number(result.loadSchedule.connectedKw.toFixed(3))} kW</dd></div>
            <div><dt>Demand</dt><dd>{result.loadSchedule.demandKw === null ? "Unknown" : Number(result.loadSchedule.demandKw.toFixed(3)) + " kW"}</dd></div>
            <div><dt>L1 connected</dt><dd>{phaseTotal("L1")} kW</dd></div>
            <div><dt>L2 connected</dt><dd>{phaseTotal("L2")} kW</dd></div>
            <div><dt>L3 connected</dt><dd>{phaseTotal("L3")} kW</dd></div>
          </dl>
        </article>
      </div>
    </div>}
    {result.boardSchedule && <div data-electrical-section="board-schedule">
      <h3>Board ways and spares</h3>
      <div className="electrical-schedule-cards" data-electrical-board-ways role="region" aria-label="Board ways and spare ways">
        {result.boardSchedule.boards.map((board) => <article className="electrical-schedule-card" key={board.boardId}>
          <h4>Board {board.boardId}</h4>
          <dl>
            <div><dt>Total ways</dt><dd>{board.totalWays}</dd></div>
            <div><dt>Used</dt><dd>{board.usedWays}</dd></div>
            <div><dt>Spare</dt><dd>{board.spareWays}</dd></div>
            <div><dt>Spare way numbers</dt><dd>{board.spareWayNumbers.length === 0 ? "None" : board.spareWayNumbers.join(", ")}</dd></div>
          </dl>
        </article>)}
      </div>
      <h4>Recorded phase and equipment by way</h4>
      <p className="industry-note">Each card shows its recorded way, phase, equipment details and row source as entered.</p>
      <div className="electrical-schedule-cards" data-electrical-way-equipment role="region" aria-label="Electrical way phase and equipment schedule">
        {result.boardSchedule.assignments.map((assignment, index) => <article className="electrical-schedule-card" key={assignment.boardId + "-" + assignment.wayNumber + "-" + assignment.circuitId + "-" + index}>
          <h4>{assignment.boardId} way {assignment.wayNumber} - {assignment.circuitId}</h4>
          <dl>
            <div><dt>Phase</dt><dd>{assignment.phase}</dd></div>
            <div><dt>Device</dt><dd>{assignment.deviceId || "Not supplied"}</dd></div>
            <div><dt>Rating (A)</dt><dd>{assignment.equipmentRatingA?.value ?? "Not supplied"}</dd></div>
            <div><dt>Rating source</dt><dd>{assignment.equipmentRatingA?.sourceReference ?? "Not supplied"}</dd></div>
            <div><dt>Revision</dt><dd>{assignment.equipmentRevision || "Not supplied"}</dd></div>
            <div><dt>Row source</dt><dd>{assignment.sourceReference || "Typed entry"}</dd></div>
          </dl>
        </article>)}
      </div>
      {issueList(result.boardSchedule.issues)}
    </div>}
    {result.lighting && <div data-electrical-section="lighting">
      <h3>Lighting</h3>
      {result.lighting.fixtureTable ? <p className="industry-note" data-electrical-lighting-fixture-table>Supplied fixture table {result.lighting.fixtureTable.tableId}, revision {result.lighting.fixtureTable.revision} ({result.lighting.fixtureTable.fixtureTypeCount} fixture types; source: {result.lighting.fixtureTable.sourceReference}). Any measured average and tolerance below were supplied by the user; this calculation does not take or calibrate a measurement.</p> : <p className="industry-note" data-electrical-lighting-fixture-table>No supplied fixture table revision is attached to this result; fixture data were entered manually.</p>}
      {result.lighting.fixtureTypes.length > 0 && <div className="electrical-schedule-cards" data-electrical-lighting-fixture-types role="region" aria-label="Supplied lighting fixture types and source references" tabIndex={0}>
        <p className="industry-note">Supplied fixture types and source references</p>
        {result.lighting.fixtureTypes.map((fixture, index) => <article className="electrical-schedule-card" key={fixture.fixtureTypeId + "-" + index}>
          <h4>{fixture.fixtureTypeId}</h4>
          <dl>
            <div><dt>Light output</dt><dd>{fixture.luminousFluxLm} lumens</dd></div>
            <div><dt>Source</dt><dd>{fixture.sourceReference}</dd></div>
          </dl>
        </article>)}
      </div>}
      <div className="electrical-schedule-cards" data-electrical-lighting-room-results role="region" aria-label="Lighting room averages and supplied reference comparisons" tabIndex={0}>
        <p className="industry-note">Average lux for each room against your target and any supplied reference</p>
        {result.lighting.rooms.map((room) => {
          const reference = room.referenceComparison;
          const difference = reference === null || reference.differenceLux === null
            ? "Unknown"
            : Number(reference.differenceLux.toFixed(1)) + " lux";
          const comparison = reference === null
            ? "Not supplied"
            : reference.withinTolerance === null
              ? "Cannot compare: the calculated average is unknown."
              : (reference.withinTolerance ? "Within" : "Outside") + " supplied tolerance; difference " + difference + ".";
          return <article className="electrical-schedule-card" data-electrical-lighting-room-row key={room.roomId}>
            <h4>{room.roomId}</h4>
            <dl>
              <div><dt>Calculated average</dt><dd>{room.averageLux === null ? "Unknown" : Number(room.averageLux.toFixed(1)) + " lux"}</dd></div>
              <div><dt>Your target</dt><dd>{room.targetLux} lux</dd></div>
              <div><dt>Meets your target</dt><dd>{room.meetsTarget === null ? "Unknown" : room.meetsTarget ? "Yes" : "No"}</dd></div>
              <div><dt>Supplied measured average</dt><dd>{reference ? reference.measuredAverageLux + " lux — " + reference.measuredSourceReference : "Not supplied"}</dd></div>
              <div><dt>Supplied tolerance</dt><dd>{reference ? reference.toleranceLux + " lux — " + reference.toleranceSourceReference : "Not supplied"}</dd></div>
              <div><dt>Reference comparison</dt><dd>{comparison}</dd></div>
            </dl>
          </article>;
        })}
      </div>
      <p className="industry-note">{result.lighting.formula.charAt(0).toUpperCase() + result.lighting.formula.slice(1)}. The comparison uses the supplied tolerance inclusively. This is an average over the room, not a layout: it says nothing about evenness or glare. Not included: {result.lighting.exclusions.join(", ")}.</p>
      {issueList(result.lighting.issues)}
    </div>}

    {result.protection && <div data-electrical-section="protection">
      <h3>Protection</h3>
      <p className="industry-note">{result.protection.consistent ? "Every device you listed sits between its circuit design current and cable capacity, has a breaking capacity at least equal to the fault level you entered, and is rated below its upstream device." : "The supplied figures or version references need attention:"}</p>
      {result.protection.faultAssumptionSet ? <p className="industry-note" data-electrical-protection-fault-assumption-revision>Fault assumption set {result.protection.faultAssumptionSet.setId}, revision {result.protection.faultAssumptionSet.revision} ({result.protection.faultAssumptionSet.circuitCount} circuit{result.protection.faultAssumptionSet.circuitCount === 1 ? "" : "s"}; {result.protection.faultAssumptionSet.sourceReference}). Fault-level operands remain supplied values.</p> : <p className="industry-note" data-electrical-protection-fault-assumption-revision>No revisioned fault assumption set is attached; the fault-level comparison is not bound to a set revision.</p>}
      {result.protection.curveTable ? <p className="industry-note" data-electrical-protection-curve-revision>Recorded curve table {result.protection.curveTable.tableId}, revision {result.protection.curveTable.revision} ({result.protection.curveTable.deviceCount} devices, {result.protection.curveTable.pointCount} sourced points; {result.protection.curveTable.sourceReference}). The curves are recorded only; their coordination is not calculated.</p> : <p className="industry-note" data-electrical-protection-curve-revision>No supplied curve table revision is attached to this result.</p>}
      {issueList(result.protection.issues)}
      <p className="industry-note">This compares your figures with each other. It is not a coordination study and does not show that the devices discriminate or protect the cable. Not included: {result.protection.exclusions.join(", ")}.</p>
    </div>}

    {result.earthing && <div data-electrical-section="earthing">
      <h3>Earthing and bonding</h3>
      <p className="industry-note">{result.earthing.consistent ? "Every supplied conductor size, electrode resistance and bond list agrees with the limits entered; each criteria link points to a document you report as reviewed." : "Review these supplied figures or criteria links:"}</p>
      {issueList(result.earthing.issues)}
      {result.earthing.criteriaDocuments.length > 0 && <div data-electrical-earthing-criteria-documents>
        <h4>Design criteria documents ({result.earthing.criteriaDocuments.length})</h4>
        <ul>{result.earthing.criteriaDocuments.map((document, index) => <li key={`${document.documentId}-${index}`}>
          {document.documentId}, revision {document.revision}: {document.title} (source: {document.sourceReference}); review status {document.reviewStatus === "reviewed" ? "reported reviewed" : "not reviewed"}{document.reviewerReference ? `; reviewer reference ${document.reviewerReference}` : ""}{document.reviewedOn ? `; date ${document.reviewedOn}` : ""}.
        </li>)}</ul>
      </div>}
      {result.earthing.criteriaLinks.length > 0 && <div data-electrical-earthing-criteria-links>
        <h4>Criteria links ({result.earthing.criteriaLinks.length})</h4>
        <ul>{result.earthing.criteriaLinks.map((link, index) => <li key={`${link.targetKind}-${link.targetId}-${index}`}>
          {link.targetKind === "conductor" ? `Conductor minimum for circuit ${link.targetId}${link.relatedId ? ` (${link.relatedId})` : ""}` : link.targetKind === "electrode" ? `Limit for electrode ${link.targetId}` : `Test point ${link.targetId}${link.relatedId ? ` on conductor ${link.relatedId}` : ""}`}: {link.documentId ? `${link.documentId}, revision ${link.revision || "not stated"}${link.title ? `, ${link.title}` : ""}${link.sourceReference ? ` (source: ${link.sourceReference})` : ""}; review status ${link.reviewStatus === "reviewed" ? "reported reviewed" : "not reviewed"}` : "no criteria document linked"}.
        </li>)}</ul>
      </div>}
      {result.earthing.testPoints.length > 0 && <div data-electrical-earthing-test-points>
        <h4>Recorded test-point criteria ({result.earthing.testPointCount})</h4>
        <ul>{result.earthing.testPoints.map((point, index) => <li key={`${point.testPointId}-${index}`}>
          {point.testPointId} at {point.location}: linked conductor {point.conductorId}; expected {point.expectedValue.value} {point.unit} (source: {point.expectedValue.sourceReference}).
        </li>)}</ul>
      </div>}
      <p className="industry-note">Review status and source references are user-entered. X-Ray does not read the linked documents or verify reviewer identity, document contents or the review. Test-point entries are supplied criteria only; no measured result is recorded or judged. It selects no conductor and designs no earthing or lightning protection. Not included: {result.earthing.exclusions.join(", ")}.</p>
    </div>}

    {result.testHandover && <div data-electrical-section="test-handover">
      <h3>Test records and handover</h3>
      <p><strong>{result.testHandover.handoverComplete ? "Handover complete" : "Handover not complete"}</strong>: {result.testHandover.passedCount} of {result.testHandover.requiredCount} required tests are recorded, inside your limit, in your unit and with an in-date instrument.</p>
      {issueList(result.testHandover.issues)}
      {result.testHandover.resultSources.length > 0 && <div data-test-result-sources>
        <p className="industry-note">Imported results and where each came from:</p>
        <ul>{result.testHandover.resultSources.map((source) => <li key={source.resultId}>{source.resultId}: {source.sourceReference}</li>)}</ul>
      </div>}
      {result.testHandover.sameDayResults.length > 0 && <div data-test-same-day-results>
        <p className="industry-note">Results dated the same day:</p>
        <ul>{result.testHandover.sameDayResults.map((entry) => <li key={entry.circuitId + "|" + entry.testType}>{sameDayResultSentence(entry)}</li>)}</ul>
      </div>}
      <p className="industry-note">{TEST_HANDOVER_JUDGING_NOTE} This holds no limits and no test methods of its own and is not a certificate. Not included: {result.testHandover.exclusions.join(", ")}.</p>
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
        <thead><tr><th>Route</th><th>Source</th><th>Segments (m)</th><th>Allowance (m)</th><th>Route length (m)</th><th>Circuits</th></tr></thead>
        <tbody>{result.containment.routes.map((route) => <tr key={route.routeId}>
          <td>{route.routeId}</td>
          <td>{route.planSource ? `${route.planSource.sourceName}  |  sheet ${route.planSource.sheet + 1}  |  ${route.planSource.label}` : "Manual typed or imported segments"}</td>
          <td>{Number(route.segmentsM.toFixed(3))}</td><td>{Number(route.allowanceM.toFixed(3))}</td><td>{Number(route.lengthM.toFixed(3))}</td><td>{route.circuitIds.join(", ")}</td>
        </tr>)}</tbody>
      </table></div>
      <div className="industry-table-wrap"><table>
        <caption>Cable length for each circuit</caption>
        <thead><tr><th>Circuit</th><th>Routes</th><th>Cable length (m)</th><th>Order length (m)</th></tr></thead>
        <tbody>{result.containment.circuits.map((circuit) => <tr key={circuit.circuitId}>
          <td>{circuit.circuitId}</td><td>{circuit.routeIds.join(", ")}</td><td>{Number(circuit.routeLengthM.toFixed(3))}</td><td>{circuit.orderLengthM}</td>
        </tr>)}</tbody>
      </table></div>
      {result.containment.routes.some((route) => route.fill) && <div className="industry-table-wrap" data-electrical-containment-fill><table>
        <caption>Fill against your supplied cable table and route figures</caption>
        <thead><tr><th>Route</th><th>Cable area (mm2)</th><th>Usable area (mm2)</th><th>Fill (%)</th><th>Your maximum (%)</th><th>Within your maximum</th><th>Table source</th></tr></thead>
        <tbody>{result.containment.routes.filter((route) => route.fill).map((route) => <tr key={route.routeId}>
          <td>{route.routeId}</td><td>{Number(route.fill!.cableAreaMm2.toFixed(3))}</td><td>{route.fill!.usableAreaMm2}</td><td>{Number(route.fill!.fillPercent.toFixed(2))}</td><td>{route.fill!.maximumFillPercent}</td><td>{route.fill!.withinMaximum ? "Yes" : "No"}</td><td>{route.fill!.tableId}  |  {route.fill!.tableRevision}  |  {route.fill!.tableSourceReference}</td>
        </tr>)}</tbody>
      </table></div>}
      {result.containment.routes.some((route) => route.clearanceFindings.length > 0) ? <div className="industry-table-wrap" data-electrical-containment-clearances><table>
        <caption>Clearances against the values you entered</caption>
        <thead><tr><th>Route</th><th>Item</th><th>Measured (mm)</th><th>Required (mm)</th><th>Finding</th><th>Sources</th></tr></thead>
        <tbody>{result.containment.routes.flatMap((route) => route.clearanceFindings.map((finding) => <tr key={`${route.routeId}-${finding.clearanceId}`}>
          <td>{route.routeId}</td><td>{finding.label}</td><td>{finding.measuredMm}</td><td>{finding.requiredMm}</td><td>{finding.status === "below-required" ? "Below your stated requirement" : "Meets your stated requirement"}</td><td>{finding.measuredSourceReference}; {finding.requiredSourceReference}</td>
        </tr>))}</tbody>
      </table></div> : <p className="industry-note" data-electrical-no-clearances>No clearance observations were supplied, so none were compared.</p>}
      <p className="industry-note">A circuit on several routes travels them in series, so its length is the sum. Order length rounds up to a whole metre. Fill and clearances compare only the source figures you entered. This does not determine a cable type or apply a standard limit. Not included: {result.containment.exclusions.join(", ")}.</p>
    </div>}

    {result.controlsIo && <div data-electrical-section="controls-io">
      <h3>Controls and I/O tag schedule</h3>
      <p className="industry-note">{result.controlsIo.entries.length} supplied row{result.controlsIo.entries.length === 1 ? "" : "s"}. {result.controlsIo.consistent ? "No duplicate or incomplete mappings were found in the entered rows." : "Review the findings against the supplied records."} Status: draft, unverified.</p>
      {issueList(result.controlsIo.issues)}
      <div className="industry-table-wrap electrical-result-table-wrap" data-electrical-controls-io-result role="region" aria-label="Controls and I/O tag mappings" tabIndex={0}>
        <table>
          <caption>Supplied tag, device, terminal and channel mappings</caption>
          <thead><tr><th>Tag</th><th>Device</th><th>Terminal</th><th>Channel</th><th>Source</th></tr></thead>
          <tbody>{result.controlsIo.entries.map((entry, index) => <tr key={`${entry.sourceReference}-${index}`}>
            <td>{entry.tag || "Unmapped"}</td><td>{entry.device || "Not supplied"}</td><td>{entry.terminal || "Not supplied"}</td><td>{entry.channel || "Not supplied"}</td><td>{entry.sourceReference || "Not supplied"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="industry-note">This compares only the identifiers you entered. It does not open, validate, compile or test a PLC project, and does not establish that equipment exists or is wired this way.</p>
    </div>}

    {result.instrumentationLoop && <div data-electrical-section="instrumentation-loops">
      <h3>Instrumentation tags, loops and document references</h3>
      <p className="industry-note">{result.instrumentationLoop.tags.length} tag{result.instrumentationLoop.tags.length === 1 ? "" : "s"}, {result.instrumentationLoop.loops.length} loop{result.instrumentationLoop.loops.length === 1 ? "" : "s"} and {result.instrumentationLoop.documentReferences.length} document line{result.instrumentationLoop.documentReferences.length === 1 ? "" : "s"}. {result.instrumentationLoop.comparisonAvailable ? result.instrumentationLoop.consistent ? "No duplicate or unresolved links were found in the supplied rows." : "Review the findings against the supplied records." : "More than one linked list is needed for a comparison."} Status: draft, unverified.</p>
      {issueList(result.instrumentationLoop.issues)}
      <p className="industry-scroll-hint" id="electrical-instrumentation-table-hint">Wide tables scroll horizontally when they do not fit. Focus a table and scroll sideways to inspect every column.</p>
      <div className="industry-table-wrap electrical-result-table-wrap" data-electrical-instrumentation-tags-result role="region" aria-label="Supplied instrumentation tags" aria-describedby="electrical-instrumentation-table-hint" tabIndex={0}>
        <table><caption>Supplied instrument tags</caption><thead><tr><th>Tag id</th><th>Device</th><th>Area</th><th>Source</th></tr></thead>
          <tbody>{result.instrumentationLoop.tags.map((tag, index) => <tr key={`${tag.sourceReference}-${index}`}><td>{tag.tagId || "Not supplied"}</td><td>{tag.device || "Not supplied"}</td><td>{tag.area || "Not supplied"}</td><td>{tag.sourceReference || "Not supplied"}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="industry-table-wrap electrical-result-table-wrap" data-electrical-instrumentation-loops-result role="region" aria-label="Supplied instrumentation loops" aria-describedby="electrical-instrumentation-table-hint" tabIndex={0}>
        <table><caption>Supplied loop endpoints</caption><thead><tr><th>Loop id</th><th>From tag</th><th>To tag</th><th>Description</th><th>Source</th></tr></thead>
          <tbody>{result.instrumentationLoop.loops.map((loop, index) => <tr key={`${loop.sourceReference}-${index}`}><td>{loop.loopId || "Not supplied"}</td><td>{loop.fromTag || "Not supplied"}</td><td>{loop.toTag || "Not supplied"}</td><td>{loop.description || "Not supplied"}</td><td>{loop.sourceReference || "Not supplied"}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="industry-table-wrap electrical-result-table-wrap" data-electrical-instrumentation-documents-result role="region" aria-label="Supplied instrumentation document lines" aria-describedby="electrical-instrumentation-table-hint" tabIndex={0}>
        <table><caption>Typed document lines that mention a tag</caption><thead><tr><th>Tag id</th><th>Document</th><th>Revision</th><th>Line</th><th>Document text as supplied</th><th>Source</th></tr></thead>
          <tbody>{result.instrumentationLoop.documentReferences.map((reference, index) => <tr key={`${reference.sourceReference}-${index}`}><td>{reference.tagId || "Not supplied"}</td><td>{reference.documentId || "Not supplied"}</td><td>{reference.revision || "Not supplied"}</td><td>{reference.lineNumber || "Not supplied"}</td><td>{reference.lineText || "Not supplied"}</td><td>{reference.sourceReference || "Not supplied"}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="industry-note">These are records you typed or imported. The worksheet does not read or change drawing files and does not establish instrument design, wiring or standards compliance.</p>
    </div>}

    {result.telecom && <div data-electrical-section="telecom">
      <h3>Telecommunications and fibre</h3>
      <p className="industry-note">{result.telecom.ports.length} port{result.telecom.ports.length === 1 ? "" : "s"}, {result.telecom.fibres.length} fibre{result.telecom.fibres.length === 1 ? "" : "s"} and {result.telecom.splices.length} splice{result.telecom.splices.length === 1 ? "" : "s"}. {result.telecom.consistent ? "No incomplete or duplicate records and no unresolved references were found." : "Review the findings against the supplied records."} Status: draft, unverified.</p>
      {issueList(result.telecom.issues)}
      <div className="industry-table-wrap electrical-result-table-wrap" data-electrical-telecom-ports-result role="region" aria-label="Telecommunications ports" tabIndex={0}>
        <table>
          <caption>Supplied port records</caption>
          <thead><tr><th>Port id</th><th>Device id</th><th>Source</th></tr></thead>
          <tbody>{result.telecom.ports.map((entry, index) => <tr key={`${entry.sourceReference}-${index}`}>
            <td>{entry.portId || "Not supplied"}</td><td>{entry.deviceId || "Not supplied"}</td><td>{entry.sourceReference || "Not supplied"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="industry-table-wrap electrical-result-table-wrap" data-electrical-telecom-fibres-result role="region" aria-label="Fibre records and loss budgets" tabIndex={0}>
        <table>
          <caption>Fibre records and supplied loss budgets</caption>
          <thead><tr><th>Fibre id</th><th>From port</th><th>To port</th><th>Length (km)</th><th>Loss budget from supplied figures</th><th>Sources</th></tr></thead>
          <tbody>{result.telecom.fibres.map((entry, index) => {
            const budget = result.telecom?.lossBudgets.find((row) => row.fibreId === entry.fibreId);
            const sources = budget
              ? [entry.sourceReference, budget.lengthSourceReference, budget.lossDbPerKmSourceReference, budget.lossDbPerSpliceSourceReference, ...budget.spliceSourceReferences].filter(Boolean).join("; ")
              : [entry.sourceReference, entry.lengthKm.sourceReference].filter(Boolean).join("; ");
            return <tr key={`${entry.sourceReference}-${index}`}>
              <td>{entry.fibreId || "Not supplied"}</td><td>{entry.fromPortId || "Not supplied"}</td><td>{entry.toPortId || "Not supplied"}</td>
              <td>{entry.lengthKm.value || "Not supplied"} ({entry.lengthKm.sourceReference || "no source"})</td>
              <td>{budget
              ? `${formatTelecomLossNumber(budget.lengthKm)} km x ${formatTelecomLossNumber(budget.lossDbPerKm)} dB/km + ${budget.spliceCount} listed splice${budget.spliceCount === 1 ? "" : "s"} x ${formatTelecomLossNumber(budget.lossDbPerSplice)} dB/splice = ${formatTelecomLossNumber(budget.totalLossDb)} dB`
                : "Not calculated; resolve the findings and supply sourced inputs."}</td>
              <td>{sources || "Not supplied"}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <div className="industry-table-wrap electrical-result-table-wrap" data-electrical-telecom-splices-result role="region" aria-label="Telecommunications splices" tabIndex={0}>
        <table>
          <caption>Supplied splice records</caption>
          <thead><tr><th>Splice id</th><th>Fibre id</th><th>Source</th></tr></thead>
          <tbody>{result.telecom.splices.map((entry, index) => <tr key={`${entry.sourceReference}-${index}`}>
            <td>{entry.spliceId || "Not supplied"}</td><td>{entry.fibreId || "Not supplied"}</td><td>{entry.sourceReference || "Not supplied"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="industry-note">The displayed arithmetic is length in km times your dB/km input plus the listed splice count times your dB/splice input. Every figure and record keeps its source. This does not validate the route, installed fibre, optical performance or any standard.</p>
    </div>}

    {result.security && <div data-electrical-section="security-coverage">
      <h3>Security, CCTV and access records</h3>
      <p className="industry-note">{result.security.entries.length} supplied device record{result.security.entries.length === 1 ? "" : "s"}. {result.security.consistent ? "No blank fields or duplicate device ids were found in the rows entered." : "Review the findings against the supplied records."} Status: draft, unverified.</p>
      {issueList(result.security.issues)}
      <div className="electrical-schedule-cards" data-electrical-security-coverage-result role="region" aria-label="Supplied security device records">
        {result.security.entries.map((entry, index) => <article className="electrical-schedule-card" key={`${entry.sourceReference}-${index}`}>
          <h4>{entry.deviceId || "Device id not supplied"}</h4>
          <dl>
            <div><dt>Device type</dt><dd>{entry.deviceType || "Not supplied"}</dd></div>
            <div><dt>Area</dt><dd>{entry.area || "Not supplied"}</dd></div>
            <div><dt>Coverage description as supplied</dt><dd>{entry.coverageDescription || "Not supplied"}</dd></div>
            <div><dt>Source</dt><dd>{entry.sourceReference || "Not supplied"}</dd></div>
          </dl>
        </article>)}
      </div>
      <p className="industry-note" data-electrical-restricted-credential-record>A restricted credential record exists elsewhere: {result.security.restrictedCredentialRecordExistsElsewhere ? "Yes" : "No"}. No credential values or details are stored in this worksheet.</p>
      <p className="industry-note">This list records only the descriptions and identifiers you supplied. It does not assess views, access control, security effectiveness or compliance.</p>
    </div>}

    {result.circuitBoardJoin && <div data-electrical-section="circuit-board-join">
      <h3>Circuits against board ways</h3>
      <p>{result.circuitBoardJoin.consistent
        ? result.circuitBoardJoin.phaseReconciled === null
          ? "The load schedule and the board schedule name the same circuits on the same boards, but phase agreement could not be checked because one or more circuit or way phases are not stated."
          : "The load schedule and the board schedule name the same circuits on the same boards, and the stated circuit and way phases agree."
        : result.circuitBoardJoin.phaseReconciled === null
          ? "The load schedule and board schedule have differences. Phase agreement could not be checked for every assignment because phase details are not stated."
          : "The load schedule and the board schedule do not agree."}</p>
      {result.circuitBoardJoin.issues.length > 0 || result.circuitBoardJoin.phaseUnknowns.length === 0 ? issueList(result.circuitBoardJoin.issues) : null}
      {result.circuitBoardJoin.phaseUnknowns.length > 0 && <ul data-electrical-phase-unknown>
        {result.circuitBoardJoin.phaseUnknowns.map((unknown, index) => <li key={unknown.circuitId + "-" + unknown.boardId + "-" + unknown.wayNumber + "-" + index}>
          {phaseUnknownSentence(unknown)}
        </li>)}
      </ul>}
      <p className="industry-note">This compares the circuits you listed with the ways you gave them. Way numbers and clashes are checked in the board section.</p>
    </div>}

    {diagram && <div data-electrical-section="single-line-diagram">
      <h3>Single-line diagram</h3>
      <p className="industry-note">Generated from the entered circuit registry, board ways and load schedule. Source nodes show each circuit source reference. This is a draft view of supplied records; it does not read or verify a drawing.</p>
      {diagram.status === "ready" ? <>
        <p className="industry-note" data-electrical-diagram-fit-note>The complete diagram is fitted to this panel width.</p>
        <button type="button" onClick={() => downloadElectricalDiagram(diagram.svg)}>Export diagram SVG</button>
        <div className="industry-svg-scroll" data-electrical-single-line role="region" aria-label="Generated electrical single-line diagram" tabIndex={0} dangerouslySetInnerHTML={{ __html: diagram.svg }} />
      </> : <p className="industry-note" role="status">{diagram.message}</p>}
    </div>}

    {result.circuitIdentity && <div data-electrical-section="circuit-identity">
      <h3>Circuit identity across drawings and schedules</h3>
      {result.circuitIdentity.comparisonAvailable ? <>
        <p>{result.circuitIdentity.circuitCount} circuits in the list. {result.circuitIdentity.consistent ? "No disagreement was found in the supplied drawing and schedule records." : "The supplied drawing, schedule and circuit-list records do not all agree."}</p>
      </> : <p>No drawings or schedules are listed, so there is nothing to compare the circuits with.</p>}
      {result.circuitIdentity.aliasMappings.length > 0 && <div data-electrical-alias-results>
        <p className="industry-scroll-hint" id="electrical-alias-scroll-hint">If a column is cut off, focus this table and press the left or right arrow key, or scroll sideways, to read every mapping and its source.</p>
        <div className="industry-table-wrap electrical-result-table-wrap" role="region" aria-label="Supplied circuit alias mappings" aria-describedby="electrical-alias-scroll-hint" tabIndex={0}>
          <table><caption>Supplied circuit id aliases</caption><thead><tr><th>Document</th><th>Alias id</th><th>Listed circuit id</th><th>Alias source</th></tr></thead>
            <tbody>{result.circuitIdentity.aliasMappings.map((alias, index) => <tr key={`${alias.documentId}-${alias.aliasId}-${index}`}><td>{alias.documentId}</td><td>{alias.aliasId}</td><td>{alias.circuitId}</td><td>{alias.sourceReference}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="industry-note">These document-specific mappings are user supplied. The drawing and schedule mentions stay as entered.</p>
      </div>}
      {issueList(result.circuitIdentity.issues)}
      <p className="industry-note">Listed circuit ids and aliases are matched exactly as typed; C1 and c1 are different ids unless you enter a document-specific alias. This compares supplied records only and cannot say a circuit is correct.</p>
    </div>}

    {!result.voltageDrop && !result.loadSchedule && !result.boardSchedule && !result.controlsIo && !result.instrumentationLoop && !result.telecom && !result.security && !result.lighting && !result.protection && !result.earthing && !result.testHandover && !result.energySystem && !result.containment && !result.circuitBoardJoin && !result.circuitIdentity && !result.singleLineDiagram && <p className="industry-note">Nothing entered yet. Fill in a row above and press Calculate electrical draft.</p>}
  </section>;
}
