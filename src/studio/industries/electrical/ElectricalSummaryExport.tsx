import { createPortal } from "react-dom";
import { logExport } from "../../exportLogBrowser.ts";
import {
  electricalWayEquipmentText,
  electricalSummaryCsv,
  electricalSummaryHtml,
  electricalSummaryJson,
  type ElectricalSummary,
} from "./electricalSummary.ts";

const number = (value: number | null, digits = 3) => value === null ? "Unknown" : Number(value.toFixed(digits)).toString();

function ElectricalSummarySheet({ summary }: { summary: ElectricalSummary }) {
  return <article className="electrical-summary-sheet" data-electrical-summary="true">
    <header className="electrical-summary-head">
      <div><p className="industry-eyebrow">Electrical summary | Draft, not verified</p><h2>Electrical summary</h2><p>{summary.jobName}</p></div>
      <p>Export date: {summary.date}<br />Worksheet revision: {summary.draftRevision}</p>
    </header>

    <div className="electrical-summary-overview">
      <section className="electrical-summary-section" aria-label="Board totals and phases">
        <h3>Boards and phase totals</h3>
        <p>All boards: {number(summary.total.connectedKw)} kW connected; {number(summary.total.demandKw)} kW demand.</p>
        <p>All boards L1 / L2 / L3: {number(summary.phaseTotals.L1)} / {number(summary.phaseTotals.L2)} / {number(summary.phaseTotals.L3)} kW.</p>
        {summary.boards.length ? <div className="electrical-summary-board-list">{summary.boards.map((board) => <section key={board.boardId} className="electrical-summary-card">
          <h4>{board.boardId}</h4>
          <dl>
            <div><dt>Feed</dt><dd>{board.feedType === "supply" ? "Stated supply" : board.feedType === "board" ? `From ${board.feedFromBoardId ?? "not stated"}` : "No supply stated"}</dd></div>
            <div><dt>Ways</dt><dd>{board.totalWays === null ? "Not stated" : `${board.usedWays ?? 0} used / ${board.totalWays}; ${board.spareWays ?? "Unknown"} spare`}</dd></div>
            <div><dt>Direct connected load</dt><dd>{number(board.directConnectedKw)} kW</dd></div>
            <div><dt>Connected load including feeds</dt><dd>{number(board.connectedKw)} kW</dd></div>
            <div><dt>Demand</dt><dd>{number(board.demandKw)} kW</dd></div>
            <div><dt>Direct L1 / L2 / L3</dt><dd>{number(board.directPhaseConnectedKw.L1)} / {number(board.directPhaseConnectedKw.L2)} / {number(board.directPhaseConnectedKw.L3)} kW</dd></div>
            <div><dt>L1 / L2 / L3 including feeds</dt><dd>{number(board.phaseConnectedKw.L1)} / {number(board.phaseConnectedKw.L2)} / {number(board.phaseConnectedKw.L3)} kW</dd></div>
            <div><dt>Circuits, including feeds</dt><dd>{board.circuitIds.join(", ") || "None listed"}</dd></div>
          </dl>
        </section>)}</div> : <p className="industry-note">No board rows calculated.</p>}
      </section>

      <section className="electrical-summary-section" aria-label="Circuit and load summary">
        <h3>Circuits and loads</h3>
        {summary.circuits.length ? <div className="electrical-summary-circuit-list">{summary.circuits.map((circuit) => <section key={circuit.circuitId} className="electrical-summary-card">
          <h4>{circuit.circuitId}</h4>
          {circuit.descriptions.length > 0 && <p>{circuit.descriptions.join(", ")}</p>}
          <dl>
            <div><dt>Board</dt><dd>{circuit.boardIds.join(", ") || "Not stated"}</dd></div>
            <div><dt>Phase</dt><dd>{circuit.phases.join(", ") || "Not stated"}</dd></div>
            <div><dt>Load</dt><dd>{summary.loads.filter((load) => load.circuitId === circuit.circuitId).map((load) => `${number(load.connectedKw)} kW on ${load.boardId} (${load.phase})`).join("; ") || "No load row"}</dd></div>
            <div><dt>Ways, devices and equipment revisions</dt><dd>{circuit.wayNumbers.map(electricalWayEquipmentText).join("; ") || "No way or equipment revision listed"}</dd></div>
            <div><dt>Source records</dt><dd>{circuit.sourceReferences.join("; ") || "No circuit source reference"}</dd></div>
          </dl>
        </section>)}</div> : <p className="industry-note">No circuit rows calculated.</p>}
        {summary.loads.length > 0 && <p className="industry-note">Each load row and its source: {summary.loads.map((load) => `${load.circuitId}: ${number(load.connectedKw)} kW (${load.sourceReference})`).join("; ")}</p>}
      </section>
    </div>

    <section className="electrical-summary-section" aria-label="Voltage-drop runs and sources">
      <h3>Voltage-drop runs and sources</h3>
      {summary.voltageDropRuns.length ? <div className="electrical-summary-run-list">{summary.voltageDropRuns.map((run) => <section key={run.circuitId} className="electrical-summary-card">
        <h4>{run.circuitId}</h4>
        <dl>
          <div><dt>Inputs</dt><dd>{run.nominalVoltageV} V; {run.loadCurrentA} A; {run.routeLengthM} m; {run.cableMvPerAmpM} mV/A.m</dd></div>
          <div><dt>Drop</dt><dd>{number(run.dropV, 4)} V ({number(run.dropPercent, 4)}%); total {number(run.totalDropV, 4)} V ({number(run.totalDropPercent, 4)}%)</dd></div>
          <div><dt>Limit typed</dt><dd>{run.maxDropPercent}% | Within supplied limit: {run.withinSuppliedLimit === null ? "Not judged for full path" : run.withinSuppliedLimit ? "Yes" : "No"}</dd></div>
          <div><dt>Input sources</dt><dd>Voltage: {run.sourceReferences.nominalVoltage}; current: {run.sourceReferences.loadCurrent}; route: {run.sourceReferences.routeLength}; cable: {run.sourceReferences.cableCoefficient}; limit: {run.sourceReferences.allowedDrop}</dd></div>
          <div><dt>Upstream submains</dt><dd>{run.upstreamSubmains.length ? run.upstreamSubmains.map((part) => `${part.boardId}: ${part.dropV === null ? "not supplied" : `${number(part.dropV, 4)} V`} (${part.sourceReference ?? "no source stated"})`).join(" + ") : "No submain segments listed"}</dd></div>
        </dl>
      </section>)}</div> : <p className="industry-note">No voltage-drop runs calculated.</p>}
    </section>

    <section className="electrical-summary-section electrical-summary-diagram" aria-label="Electrical diagram">
      <h3>Electrical diagram</h3>
      {summary.diagram.status === "ready" && summary.diagram.svg
        ? <div className="electrical-summary-svg" dangerouslySetInnerHTML={{ __html: summary.diagram.svg }} />
        : <p className="industry-note">{summary.diagram.message}</p>}
    </section>
    <footer className="electrical-summary-limits">{summary.limitsStatement}</footer>
  </article>;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ElectricalSummaryExport({ summary, projectId, disabled }: { summary: ElectricalSummary; projectId: string; disabled: boolean }) {
  const download = (kind: "electrical-summary-html" | "electrical-summary-csv" | "electrical-summary-json", filename: string, content: string, mime: string) => {
    downloadFile(filename, content, mime);
    logExport(kind, projectId, filename, summary.draftRevision, content);
  };
  const print = () => {
    document.body.dataset.electricalSummaryPrinting = "true";
    try { window.print(); }
    finally { delete document.body.dataset.electricalSummaryPrinting; }
  };
  const printableMarkup = typeof document !== "undefined" ? createPortal(
    <div className="electrical-summary-print-host" aria-hidden="true"><ElectricalSummarySheet summary={summary} /></div>,
    document.body,
  ) : null;
  return <>
    <section className="electrical-summary-export" data-electrical-summary-export aria-label="Electrical summary export">
      <div className="electrical-summary-export-heading"><div><p className="industry-eyebrow">Hand over the worksheet figures</p><h3>Electrical summary</h3><p>{summary.jobName} | {summary.date} | saved worksheet revision {summary.draftRevision}</p></div><span>Draft, not verified</span></div>
      <p className="industry-note">The print page is formatted for one A4 landscape sheet. The CSV and JSON use the same boards, circuits, ways, equipment revisions, loads, phases, voltage-drop values, sources, diagram and limits statement.</p>
      <div className="industry-actions electrical-summary-actions">
        <button type="button" disabled={disabled} onClick={print}>Print electrical summary</button>
        <button type="button" disabled={disabled} onClick={() => download("electrical-summary-html", "electrical-summary.html", electricalSummaryHtml(summary), "text/html;charset=utf-8")}>Download print page (HTML)</button>
        <button type="button" disabled={disabled} onClick={() => download("electrical-summary-csv", "electrical-summary.csv", electricalSummaryCsv(summary), "text/csv;charset=utf-8")}>Download summary CSV</button>
        <button type="button" disabled={disabled} onClick={() => download("electrical-summary-json", "electrical-summary.json", electricalSummaryJson(summary), "application/json;charset=utf-8")}>Download summary JSON</button>
      </div>
      <ElectricalSummarySheet summary={summary} />
    </section>
    {printableMarkup}
  </>;
}
