import { useId } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel";
import { ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";
import { ElectricalDraftResult } from "./ElectricalDraftResult.tsx";
import {
  createEmptyElectricalAssignment,
  createEmptyElectricalBoard,
  createEmptyElectricalLoad,
  createEmptyElectricalVoltageRun,
  evaluateElectricalForm,
  type ElectricalForm,
} from "./electricalForm.ts";

type OperandForm = { value: string; sourceReference: string };

export function ElectricalDraftPanel({ value, onChange, disabled }: IndustryDraftPanelProps<ElectricalForm>) {
  const prefix = useId();
  // Any edit clears the calculated flag, so a result never stays on screen after its inputs change.
  const change = (next: ElectricalForm) => { onChange({ ...next, calculated: false }); };
  const evaluation = value.calculated ? evaluateElectricalForm(value) : null;

  const operandFields = (id: string, label: string, operand: OperandForm, set: (next: OperandForm) => void) => (
    <div className="industry-fields" key={id}>
      <label htmlFor={`${prefix}-${id}-value`}>{label}<input id={`${prefix}-${id}-value`} inputMode="decimal" value={operand.value} onChange={event => set({ ...operand, value: event.target.value })} /></label>
      <label htmlFor={`${prefix}-${id}-ref`}>{label} source reference<input id={`${prefix}-${id}-ref`} value={operand.sourceReference} onChange={event => set({ ...operand, sourceReference: event.target.value })} /></label>
    </div>
  );
  const textField = (id: string, label: string, current: string, set: (next: string) => void, mode?: "numeric") => (
    <label htmlFor={`${prefix}-${id}`} key={id}>{label}<input id={`${prefix}-${id}`} inputMode={mode} value={current} onChange={event => set(event.target.value)} /></label>
  );

  return <form className="industry-form" data-electrical-worksheet="true" onSubmit={event => {
    event.preventDefault();
    if (disabled) return;
    onChange({ ...value, calculated: true });
  }}>
    <p className="industry-note">Electrical draft. Enter each value with the reference it came from. Nothing here selects a cable, sizes protection or certifies a design.</p>
    <p className="industry-note">{ELECTRICAL_SCOPE_RULE}</p>
    <p className="industry-note">This worksheet is not tied to a drawing yet: the values are the ones you type.</p>

    <fieldset disabled={disabled}>
      <legend>Voltage drop</legend>
      <p className="industry-note">Give the cable figure from its data sheet and the drop you allow. The result says whether the drop is inside the limit you entered. It does not say the cable is suitable.</p>
      {value.voltageRuns.map((run, index) => <fieldset key={index}>
        <legend>Run {index + 1}</legend>
        {textField(`vd-${index}-circuit`, "Circuit", run.circuitId, next => change({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, circuitId: next } : entry) }))}
        {operandFields(`vd-${index}-voltage`, "Nominal voltage (V)", run.nominalVoltageV, next => change({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, nominalVoltageV: next } : entry) }))}
        {operandFields(`vd-${index}-current`, "Load current (A)", run.loadCurrentA, next => change({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, loadCurrentA: next } : entry) }))}
        {operandFields(`vd-${index}-length`, "Route length (m)", run.routeLengthM, next => change({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, routeLengthM: next } : entry) }))}
        {operandFields(`vd-${index}-mv`, "Cable drop (mV per amp per metre)", run.cableMvPerAmpM, next => change({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, cableMvPerAmpM: next } : entry) }))}
        {operandFields(`vd-${index}-max`, "Allowed drop (% of nominal)", run.maxDropPercent, next => change({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, maxDropPercent: next } : entry) }))}
        <button type="button" onClick={() => change({ ...value, voltageRuns: value.voltageRuns.filter((_, i) => i !== index) })}>Remove run {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.voltageRuns.length >= 200} onClick={() => change({ ...value, voltageRuns: [...value.voltageRuns, createEmptyElectricalVoltageRun()] })}>Add voltage drop run</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Load schedule</legend>
      <p className="industry-note">Demand is worked out only where every circuit on a board has a diversity factor you entered. Leave the factor blank if you do not have one: demand then shows as Unknown, not zero.</p>
      {value.loads.map((load, index) => {
        const diversity = load.diversityFactor ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Circuit load {index + 1}</legend>
          <div className="industry-fields">
            {textField(`load-${index}-circuit`, "Circuit", load.circuitId, next => change({ ...value, loads: value.loads.map((entry, i) => i === index ? { ...entry, circuitId: next } : entry) }))}
            {textField(`load-${index}-board`, "Board", load.boardId, next => change({ ...value, loads: value.loads.map((entry, i) => i === index ? { ...entry, boardId: next } : entry) }))}
          </div>
          {operandFields(`load-${index}-kw`, "Connected load (kW)", load.connectedKw, next => change({ ...value, loads: value.loads.map((entry, i) => i === index ? { ...entry, connectedKw: next } : entry) }))}
          {operandFields(`load-${index}-diversity`, "Diversity factor (0 to 1, optional)", diversity, next => change({ ...value, loads: value.loads.map((entry, i) => i === index ? { ...entry, diversityFactor: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, loads: value.loads.filter((_, i) => i !== index) })}>Remove circuit load {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.loads.length >= 500} onClick={() => change({ ...value, loads: [...value.loads, createEmptyElectricalLoad()] })}>Add circuit load</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Board ways and spares</legend>
      <p className="industry-note">List each board with its number of ways, then which circuit is on which way. The result shows the spare ways. It does not say how many spares are required.</p>
      {value.boards.map((board, index) => <fieldset key={index}>
        <legend>Board {index + 1}</legend>
        <div className="industry-fields">
          {textField(`board-${index}-id`, "Board", board.boardId, next => change({ ...value, boards: value.boards.map((entry, i) => i === index ? { ...entry, boardId: next } : entry) }))}
          {textField(`board-${index}-ways`, "Total ways", board.totalWays, next => change({ ...value, boards: value.boards.map((entry, i) => i === index ? { ...entry, totalWays: next } : entry) }), "numeric")}
        </div>
        {textField(`board-${index}-ref`, "Source reference for the number of ways", board.sourceReference, next => change({ ...value, boards: value.boards.map((entry, i) => i === index ? { ...entry, sourceReference: next } : entry) }))}
        <button type="button" onClick={() => change({ ...value, boards: value.boards.filter((_, i) => i !== index) })}>Remove board {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.boards.length >= 100} onClick={() => change({ ...value, boards: [...value.boards, createEmptyElectricalBoard()] })}>Add board</button></div>
      {value.assignments.map((entry, index) => <fieldset key={index}>
        <legend>Circuit way {index + 1}</legend>
        <div className="industry-fields">
          {textField(`way-${index}-board`, "Board", entry.boardId, next => change({ ...value, assignments: value.assignments.map((row, i) => i === index ? { ...row, boardId: next } : row) }))}
          {textField(`way-${index}-circuit`, "Circuit", entry.circuitId, next => change({ ...value, assignments: value.assignments.map((row, i) => i === index ? { ...row, circuitId: next } : row) }))}
          {textField(`way-${index}-number`, "Way number", entry.wayNumber, next => change({ ...value, assignments: value.assignments.map((row, i) => i === index ? { ...row, wayNumber: next } : row) }), "numeric")}
        </div>
        <button type="button" onClick={() => change({ ...value, assignments: value.assignments.filter((_, i) => i !== index) })}>Remove circuit way {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.assignments.length >= 2000} onClick={() => change({ ...value, assignments: [...value.assignments, createEmptyElectricalAssignment()] })}>Add circuit way</button></div>
    </fieldset>

    <div className="industry-actions"><button type="submit" disabled={disabled}>Calculate electrical draft</button></div>
    {evaluation && evaluation.error && <p className="industry-error" role="alert" data-electrical-error="true">{evaluation.error}</p>}
    {evaluation && evaluation.result && <ElectricalDraftResult result={evaluation.result} />}
  </form>;
}
