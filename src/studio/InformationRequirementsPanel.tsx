import { useEffect, useState } from "react";
import "./informationRequirements.css";
import type { ArchitectProject } from "./architect/model";
import { evaluate, readSelection, RULE_SETS, ruleSetLabel, writeSelection, type RuleSet } from "./architect/informationRequirements";
import {
  isAuStateOrNz,
  NCC_JURISDICTION_OPTIONS,
  normalizeReferenceDateIso,
  readProjectNccSelection,
  resolveNccEdition,
  writeProjectNccSelection,
  type AuStateOrNz,
} from "./engineering/nccByState";

const key = (r: RuleSet) => r.id + "@" + r.version;

/**
 * Q-05, in Checks > Review issues beside the design model check: choose the information-requirement rule set this project must meet, and see
 * every required property the saved design lacks, named by element, property and rule. The choice is kept per project.
 */
export function InformationRequirementsPanel({
  projectId,
  design,
  onFindingsCount,
}: {
  projectId: string;
  design: ArchitectProject;
  /** #257: the unified checks overview counts the findings this panel shows. */
  onFindingsCount?: (count: number) => void;
}) {
  // Rendered only in the browser (the model check reads the saved design in an effect), but a server render reads no selection rather than failing.
  const read = () => (typeof localStorage === "undefined" ? null : readSelection(localStorage, projectId));
  const [selected, setSelected] = useState<RuleSet | null>(read);
  const [unsaved, setUnsaved] = useState(false);
  const [jurisdiction, setJurisdiction] = useState<AuStateOrNz>(() => readProjectNccSelection(projectId).jurisdiction);
  const [referenceDateIso, setReferenceDateIso] = useState<string>(() => readProjectNccSelection(projectId).referenceDateIso);
  useEffect(() => {
    setSelected(read());
    setUnsaved(false);
    const saved = readProjectNccSelection(projectId);
    setJurisdiction(saved.jurisdiction);
    setReferenceDateIso(saved.referenceDateIso);
  }, [projectId]);
  const ncc = resolveNccEdition(jurisdiction, referenceDateIso);
  const choose = (value: string) => {
    const next = RULE_SETS.find((r) => key(r) === value) ?? null;
    setUnsaved(!writeSelection(localStorage, projectId, next));
    setSelected(next);
  };
  const result = selected ? evaluate(design, selected) : null;
  const elementsWithFindings = result ? new Set(result.findings.map((f) => f.category + ":" + f.elementId)).size : 0;
  const findingsCount = result ? result.findings.length : 0;
  useEffect(() => {
    onFindingsCount?.(findingsCount);
  }, [findingsCount, onFindingsCount]);
  return (
    <section className="information-requirements" aria-label="Information requirements">
      <h3>Information requirements</h3>
      <label>
        Rule set
        <select aria-label="Information requirement rule set" value={selected ? key(selected) : ""} onChange={(e) => choose(e.target.value)}>
          <option value="">None selected</option>
          {RULE_SETS.map((r) => <option key={key(r)} value={key(r)}>{ruleSetLabel(r)}</option>)}
        </select>
      </label>
      <label style={{ marginTop: "0.5rem" }}>
        State / jurisdiction
        <select
          aria-label="Information requirements jurisdiction reference"
          value={jurisdiction}
          onChange={(e) => {
            if (isAuStateOrNz(e.target.value)) {
              const next = e.target.value;
              setJurisdiction(next);
              writeProjectNccSelection(projectId, { jurisdiction: next, referenceDateIso });
            }
          }}
        >
          {NCC_JURISDICTION_OPTIONS.map((opt) => (
            <option key={opt.code} value={opt.code}>{opt.label}</option>
          ))}
        </select>
      </label>
      <label style={{ marginTop: "0.5rem" }}>
        Project / approval date
        <input
          type="date"
          aria-label="Information requirements code reference date"
          value={referenceDateIso}
          onChange={(e) => {
            const nextDate = normalizeReferenceDateIso(e.target.value);
            setReferenceDateIso(nextDate);
            writeProjectNccSelection(projectId, { jurisdiction, referenceDateIso: nextDate });
          }}
        />
      </label>
      <p className="information-requirements-source" data-ir-jurisdiction-aid={jurisdiction} data-ir-ncc-edition={ncc.codeLabel}>
        {ncc.referenceAidSummary}{" "}
        {jurisdiction === "NZ"
          ? "BIM & accessibility reference in New Zealand: NZS 4121:2001 (New Zealand) & NZS 4223 (New Zealand)."
          : `BIM & accessibility reference in ${ncc.jurisdictionName}: AS 1428.1:2021 (Australia) & AS ISO 19650.1/.2:2019 (Australia).`}{" "}
        {ncc.sourceNote}
      </p>
      {unsaved && <p role="alert">This browser did not save the choice, so it applies only until the page is reloaded.</p>}
      {!selected && <p>Choose the rule set this project must meet to check that the saved design carries every property it requires.</p>}
      {selected && result && <>
        <p className="information-requirements-source">{selected.purpose} Source: {selected.source}, edition {selected.edition}.</p>
        <p role="status" data-ir-result={result.passed ? "pass" : "fail"}>
          {result.passed
            ? `Passes ${ruleSetLabel(selected)}: all ${result.checkedProperties} required properties are present in ${result.checkedElements} element${result.checkedElements === 1 ? "" : "s"}.`
            : `Fails ${ruleSetLabel(selected)}: ${result.findings.length} required propert${result.findings.length === 1 ? "y is" : "ies are"} missing in ${elementsWithFindings} element${elementsWithFindings === 1 ? "" : "s"}.`}
        </p>
        {result.findings.length > 0 && <ul>{result.findings.map((f) => <li key={f.requirement + f.elementId} data-ir-finding={f.requirement} data-ir-element={f.elementId}>{f.message}</li>)}</ul>}
        <details>
          <summary>What {ruleSetLabel(selected)} requires ({selected.requirements.length})</summary>
          <ul>{selected.requirements.map((q) => <li key={q.id}>{q.id}: the {q.label} of every {q.category === "wall-layer" ? "solid wall layer" : q.category}</li>)}</ul>
        </details>
      </>}
    </section>
  );
}
