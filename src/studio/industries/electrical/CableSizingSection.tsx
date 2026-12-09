import { useId, useMemo } from "react";
import { CsvImportBox } from "./CsvImportBox.tsx";
import {
  calculateCableSizingSelection,
  MAX_CABLE_TABLE_CHARS,
  parseCableSizingTableCsv,
  type CableSizingCandidate,
  type CableSizingFormState,
} from "./cableSizing.ts";

type CableOperand = CableSizingFormState["designCurrentA"];

function formatFigure(value: number): string {
  return value.toLocaleString("en-AU", { maximumFractionDigits: 6, useGrouping: false });
}

function SourcedOperand({ id, label, operand, disabled, onChange }: {
  id: string;
  label: string;
  operand: CableOperand;
  disabled: boolean;
  onChange: (next: CableOperand) => void;
}) {
  return <div className="industry-fields electrical-cable-operand">
    <label htmlFor={id + "-value"}>{label}<input id={id + "-value"} inputMode="decimal" maxLength={80} value={operand.value}
      disabled={disabled} onChange={(event) => onChange({ ...operand, value: event.target.value })} /></label>
    <label htmlFor={id + "-source"}>{label} source text<input id={id + "-source"} maxLength={1000} value={operand.sourceReference}
      disabled={disabled} onChange={(event) => onChange({ ...operand, sourceReference: event.target.value })} /></label>
  </div>;
}

function Evidence({ label, value, source }: { label: string; value: string; source: string }) {
  return <div><dt>{label}</dt><dd>{value}<small>{source}</small></dd></div>;
}

function CandidateCard({ title, candidate }: { title: string; candidate: CableSizingCandidate }) {
  return <section className="electrical-cable-candidate" data-cable-sizing-candidate>
    <h4>{title}</h4>
    <dl className="electrical-cable-figures">
      <Evidence label="Cable size" value={formatFigure(candidate.row.sizeMm2) + " mm2"} source="Supplied table" />
      <Evidence label="Installation method" value={candidate.row.installationMethod} source="Supplied table" />
      <Evidence label="Capacity in supplied table" value={formatFigure(candidate.row.capacityA) + " A"} source="Supplied table" />
      <Evidence label="Derated capacity" value={formatFigure(candidate.deratedCapacityA) + " A"} source="Table capacity x supplied derating factor" />
      <Evidence label="Current margin" value={formatFigure(candidate.currentMarginA) + " A"} source="Derated capacity - supplied design current" />
      <Evidence label="Voltage-drop coefficient" value={formatFigure(candidate.row.mvPerAmpM) + " mV/A/m"} source={candidate.row.source} />
      <Evidence label="Table edition" value={candidate.row.edition} source={candidate.row.source} />
      <Evidence label="Calculated voltage drop" value={formatFigure(candidate.dropV) + " V"} source="Coefficient x supplied current x supplied route length / 1000" />
      <Evidence label="Calculated voltage drop" value={formatFigure(candidate.dropPercent) + "%"} source="Drop V / supplied supply voltage x 100" />
      <Evidence label="Voltage-drop margin" value={formatFigure(candidate.dropMarginPercentPoints) + " percentage points"} source="Supplied maximum drop - calculated drop" />
      <Evidence label="Current comparison" value={candidate.passesCurrent ? "Passes supplied comparison" : "Does not pass supplied comparison"} source="Derated capacity compared with supplied current" />
      <Evidence label="Voltage-drop comparison" value={candidate.passesVoltageDrop ? "Passes supplied comparison" : "Does not pass supplied comparison"} source="Calculated percentage compared with supplied limit" />
    </dl>
  </section>;
}

export function CableSizingSection({ value, disabled, onChange, jurisdiction = "AU" }: {
  value: CableSizingFormState;
  disabled: boolean;
  onChange: (next: CableSizingFormState) => void;
  jurisdiction?: "AU" | "NZ";
}) {
  const prefix = useId();
  const table = useMemo(
    () => value.csvText.trim() === "" ? null : parseCableSizingTableCsv(value.csvText, value.fileName),
    [value.csvText, value.fileName],
  );
  const calculation = useMemo(
    () => value.calculationRequested && table?.ok ? calculateCableSizingSelection(table.rows, value) : null,
    [value.calculationRequested, table, value],
  );
  const update = (patch: Partial<CableSizingFormState>) => onChange({ ...value, ...patch, calculationRequested: false });
  const updateOperand = (field: "designCurrentA" | "routeLengthM" | "supplyVoltageV" | "maxDropPercent" | "deratingFactor", next: CableOperand) => {
    update({ [field]: next });
  };
  const methods = table?.ok ? table.methods : [];
  const selectedMethodIsInTable = methods.some((method) => method.toLocaleLowerCase("en-AU") === value.installationMethod.trim().toLocaleLowerCase("en-AU"));

  return <fieldset className="electrical-cable-sizing" disabled={disabled} data-electrical-cable-sizing="true">
    <legend>Cable sizing from your table</legend>
    <p className="industry-note">This calculation uses the cable values, source, edition, and assumptions you supply. It does not check those values against another source.</p>
    <p className="industry-note">{jurisdiction === "NZ" ? "New Zealand cable table basis: import ampacity and mV/A/m rows from AS/NZS 3008.1.2:2017 (New Zealand) ambient/soil conditions and Electricity (Safety) Regulations 2010 (New Zealand); this check does not verify table selection." : "Australia cable table basis: import ampacity and mV/A/m rows from AS/NZS 3008.1.1:2017 (Australia) ambient/soil conditions and AS/NZS 3000:2018 (Australia/New Zealand); this check does not verify table selection."}</p>
    <CsvImportBox marker="cable-sizing-import" legend="Import a cable table from CSV" pasteLabel="Cable table CSV (paste)" uploadLabel="Or upload a cable table CSV file" buttonLabel="Import or replace cable table" maxChars={MAX_CABLE_TABLE_CHARS} existingSources={[]}
      note="Required columns: size_mm2, installation_method, capacity_a, mv_per_a_m, source, edition. Every row must have positive numeric values and source and edition text. A valid import replaces the current table; a rejected import leaves it unchanged."
      run={(text, fileName) => {
        const parsed = parseCableSizingTableCsv(text, fileName);
        if (!parsed.ok) return { ok: false, lines: parsed.problems };
        const installationMethod = parsed.methods.some((method) => method.toLocaleLowerCase("en-AU") === value.installationMethod.trim().toLocaleLowerCase("en-AU"))
          ? value.installationMethod
          : "";
        onChange({ ...value, csvText: text, fileName: parsed.fileName, installationMethod, calculationRequested: false });
        return { ok: true, lines: ["Imported " + parsed.rows.length + " cable rows from " + parsed.fileName + ". A later valid import replaces this table."] };
      }} />
    {table?.ok && <div className="industry-result" data-cable-sizing-table>
      <p>Loaded {table.rows.length} table rows from {value.fileName || "pasted CSV"}.</p>
      <p>Installation methods in the table: {table.methods.join(", ")}.</p>
      <button type="button" disabled={disabled} onClick={() => update({ csvText: "", fileName: "", installationMethod: "" })}>Clear imported table</button>
    </div>}
    {table && !table.ok && <div className="industry-error" role="alert" data-cable-sizing-saved-table-error>
      <p>The saved table cannot be read. No table rows are used.</p>
      <ul>{table.problems.map((problem, index) => <li key={index}>{problem}</li>)}</ul>
    </div>}

    <div className="industry-fields electrical-cable-sizing-fields">
      <label htmlFor={prefix + "-method"}>Installation method from your table
        <select id={prefix + "-method"} value={value.installationMethod} disabled={disabled || !table?.ok}
          onChange={(event) => update({ installationMethod: event.target.value })}>
          <option value="">Choose a method</option>
          {value.installationMethod !== "" && !selectedMethodIsInTable && <option value={value.installationMethod}>{value.installationMethod} (not in this table)</option>}
          {methods.map((method) => <option key={method} value={method}>{method}</option>)}
        </select>
      </label>
      <SourcedOperand id={prefix + "-current"} label="Design current (A)" operand={value.designCurrentA} disabled={disabled}
        onChange={(next) => updateOperand("designCurrentA", next)} />
      <SourcedOperand id={prefix + "-length"} label="Route length (m)" operand={value.routeLengthM} disabled={disabled}
        onChange={(next) => updateOperand("routeLengthM", next)} />
      <SourcedOperand id={prefix + "-voltage"} label="Supply voltage (V)" operand={value.supplyVoltageV} disabled={disabled}
        onChange={(next) => updateOperand("supplyVoltageV", next)} />
      <label htmlFor={prefix + "-phases"}>Number of phases
        <select id={prefix + "-phases"} value={value.phaseCount} disabled={disabled}
          onChange={(event) => update({ phaseCount: event.target.value as CableSizingFormState["phaseCount"] })}>
          <option value="">Choose a phase count</option><option value="1">1 phase</option><option value="3">3 phases</option>
        </select>
      </label>
      <label htmlFor={prefix + "-phase-source"}>Number of phases source text<input id={prefix + "-phase-source"} maxLength={1000}
        value={value.phaseCountSourceReference} disabled={disabled} onChange={(event) => update({ phaseCountSourceReference: event.target.value })} /></label>
      <SourcedOperand id={prefix + "-max-drop"} label="Allowed voltage drop (%)" operand={value.maxDropPercent} disabled={disabled}
        onChange={(next) => updateOperand("maxDropPercent", next)} />
      <SourcedOperand id={prefix + "-derating"} label="Installation derating factor" operand={value.deratingFactor} disabled={disabled}
        onChange={(next) => updateOperand("deratingFactor", next)} />
    </div>
    <p className="industry-note">The supplied phase count is recorded. The calculation uses the table coefficient as supplied, with no additional phase multiplier.</p>
    <div className="industry-actions">
      <button type="button" disabled={disabled || !table?.ok} onClick={() => onChange({ ...value, calculationRequested: true })}>Calculate cable sizing from supplied table</button>
    </div>

    {calculation && <div className="electrical-cable-sizing-result" role="status" data-electrical-cable-sizing-result>
      {calculation.status === "incomplete" && <p>Calculation not ready. Enter: {calculation.missing.join(", ")}.</p>}
      {calculation.status === "invalid" && <ul>{calculation.problems.map((problem, index) => <li key={index}>{problem}</li>)}</ul>}
      {calculation.status === "selected" && <>
        <p className="industry-result">{calculation.wording}.</p>
        <p>{calculation.phaseNote}</p>
        <p>Formula: {calculation.formula}.</p>
        <dl className="electrical-cable-figures">
          <Evidence label="Design current" value={value.designCurrentA.value + " A"} source={value.designCurrentA.sourceReference} />
          <Evidence label="Route length" value={value.routeLengthM.value + " m"} source={value.routeLengthM.sourceReference} />
          <Evidence label="Supply voltage" value={value.supplyVoltageV.value + " V"} source={value.supplyVoltageV.sourceReference} />
          <Evidence label="Number of phases" value={value.phaseCount} source={value.phaseCountSourceReference} />
          <Evidence label="Allowed voltage drop" value={value.maxDropPercent.value + "%"} source={value.maxDropPercent.sourceReference} />
          <Evidence label="Installation derating factor" value={value.deratingFactor.value} source={value.deratingFactor.sourceReference} />
        </dl>
        <CandidateCard title="Selected table row" candidate={calculation.selected} />
      </>}
      {calculation.status === "no-match" && <>
        <p className="industry-error">{calculation.sentence}</p>
        <p>{calculation.reason}</p>
        {calculation.candidates.length > 0 && <dl className="electrical-cable-figures">
          <Evidence label="Design current" value={value.designCurrentA.value + " A"} source={value.designCurrentA.sourceReference} />
          <Evidence label="Route length" value={value.routeLengthM.value + " m"} source={value.routeLengthM.sourceReference} />
          <Evidence label="Supply voltage" value={value.supplyVoltageV.value + " V"} source={value.supplyVoltageV.sourceReference} />
          <Evidence label="Allowed voltage drop" value={value.maxDropPercent.value + "%"} source={value.maxDropPercent.sourceReference} />
          <Evidence label="Installation derating factor" value={value.deratingFactor.value} source={value.deratingFactor.sourceReference} />
        </dl>}
        {calculation.nearestCurrent
          ? <CandidateCard title="Nearest row on the current comparison" candidate={calculation.nearestCurrent} />
          : <p>No row is available for this installation method on the current comparison.</p>}
        {calculation.nearestDrop
          ? <CandidateCard title="Nearest row on the voltage-drop comparison" candidate={calculation.nearestDrop} />
          : <p>No row is available for this installation method on the voltage-drop comparison.</p>}
      </>}
    </div>}
  </fieldset>;
}