import { useId, useState } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel";
import { STRUCTURAL_SCOPE_RULE } from "./structuralPolicy.ts";
import { StructuralDraftResult } from "./StructuralDraftResult.tsx";
import { StructuralCalculationRecord, StructuralCheckBox } from "./StructuralCalculationRecord.tsx";
import { StructuralModalStudyPanel } from "./StructuralModalStudyPanel.tsx";
import { FrameAnalysisPanel } from "./FrameAnalysisPanel.tsx";
import { createEmptyModalStudyForm } from "./modalStudy.ts";
import { SteelMemberCheckPanel } from "./SteelMemberCheckPanel.tsx";
import { createEmptySteelMemberCheckForm } from "./steelMemberCheck.ts";
import { ConcreteMemberCheckPanel } from "./ConcreteMemberCheckPanel.tsx";
import { createEmptyConcreteMemberDraft } from "./concreteMemberCheck.ts";
import { MaterialMethodCheckPanel } from "./MaterialMethodCheckPanel.tsx";
import { createEmptyMaterialMethodCheckForm } from "./materialMethodCheck.ts";
import { StructuralConnectionDemandPanel } from "./StructuralConnectionDemandPanel.tsx";
import { createEmptyConnectionDemandForm } from "./connectionDemandForm.ts";
import { FoundationInteractionPanel } from "./FoundationInteractionPanel.tsx";
import { createEmptyFoundationInteractionDraft } from "./foundationInteraction.ts";
import { RetainingStagesPanel } from "./RetainingStagesPanel.tsx";
import { createEmptyRetainingStagesForm } from "./retainingStages.ts";
import { StructuralSectionRevisionPanel } from "./StructuralSectionRevisionPanel.tsx";
import { createEmptySectionRevisionLibrary } from "./sectionRevisionLibrary.ts";
import { LoadContributionsPanel } from "./LoadContributionsPanel.tsx";
import { createEmptyLoadContributionForm } from "./loadContributions.ts";
import { StructuralBarDrawingHost } from "./StructuralBarDrawingHost.tsx";
import { createEmptyBarDrawingComparisonDraft } from "./barDrawingComparison.ts";
import "./structuralStudies.css";
import {
  createEmptyStructuralBar,
  createEmptyStructuralBarLibraryEntry,
  createEmptyStructuralCombination,
  createEmptyStructuralCombinationFactor,
  createEmptyStructuralLoadCase,
  createEmptyStructuralMember,
  createEmptyStructuralModelMember,
  createEmptyStructuralModelNode,
  createEmptyStructuralSection,
  evaluateStructuralForm,
  type StructuralForm,
} from "./structuralForm.ts";

type OperandForm = { value: string; sourceReference: string };

export function StructuralDraftPanel({ value, onChange, disabled, projectId, projectRecords, projectSources }: IndustryDraftPanelProps<StructuralForm>) {
  const prefix = useId();
  const [study, setStudy] = useState("schedules");
  const [jurisdiction, setJurisdiction] = useState<"AU" | "NZ">("AU");
  // Any edit clears the calculated flag, so a result never stays on screen after its inputs change.
  const change = (next: StructuralForm) => { onChange({ ...next, calculated: false }); };
  const evaluation = value.calculated ? evaluateStructuralForm(value) : null;

  const operandFields = (id: string, label: string, operand: OperandForm, set: (next: OperandForm) => void) => (
    <div className="industry-fields" key={id}>
      <label htmlFor={`${prefix}-${id}-value`}>{label}<input id={`${prefix}-${id}-value`} inputMode="decimal" value={operand.value} onChange={event => set({ ...operand, value: event.target.value })} /></label>
      <label htmlFor={`${prefix}-${id}-ref`}>{label} source reference<input id={`${prefix}-${id}-ref`} value={operand.sourceReference} onChange={event => set({ ...operand, sourceReference: event.target.value })} /></label>
    </div>
  );
  const textField = (id: string, label: string, current: string, set: (next: string) => void) => (
    <label htmlFor={`${prefix}-${id}`} key={id}>{label}<input id={`${prefix}-${id}`} value={current} onChange={event => set(event.target.value)} /></label>
  );

  return <div className="industry-form" data-structural-study={study}>
    <label className="industry-picker">Structural worksheet
      <select aria-label="Structural worksheet" value={study} onChange={event => setStudy(event.target.value)}>
        <option value="schedules">Schedules and model connectivity</option>
        <option value="section-revisions">Section revision library</option>
        <option value="load-contributions">Applied loads and model mass</option>
        <option value="bar-drawing">Bar schedule and issued drawing</option>
        <option value="modal">Dynamic modal study</option>
        <option value="frame-analysis">Linear and second-order frame analysis</option>
        <option value="steel">Steel and cold-formed member checks</option>
        <option value="concrete">Reinforced and prestressed concrete</option>
        <option value="materials">Timber, masonry and composite methods</option>
        <option value="connections">Connections, base plates and anchors</option>
        <option value="foundation">Foundations and soil interaction</option>
        <option value="retaining">Retaining and excavation stages</option>
      </select>
    </label>
    <section className="industry-result" aria-label="Structural standards and authority reference" data-jurisdiction-reference={jurisdiction}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
        <strong>Standards &amp; local authority reference (draft aid only)</strong>
        <div role="group" aria-label="Structural jurisdiction reference" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <button type="button" aria-pressed={jurisdiction === "AU"} onClick={() => setJurisdiction("AU")} style={{ background: jurisdiction === "AU" ? "var(--color-navy, #26221c)" : "var(--color-header, #f3ece0)", color: jurisdiction === "AU" ? "var(--color-on-navy, #faf8f3)" : "var(--color-ink, #1c1812)" }}>Australia (NCC / AS)</button>
          <button type="button" aria-pressed={jurisdiction === "NZ"} onClick={() => setJurisdiction("NZ")} style={{ background: jurisdiction === "NZ" ? "var(--color-navy, #26221c)" : "var(--color-header, #f3ece0)", color: jurisdiction === "NZ" ? "var(--color-on-navy, #faf8f3)" : "var(--color-ink, #1c1812)" }}>New Zealand (NZBC / NZS)</button>
        </div>
      </div>
      {jurisdiction === "AU" ? (
        <p className="industry-note">Australia reference basis: NCC 2022 Volume One/Two Part B1 (Australia), AS 4100:2020 (Australia), AS 3600:2018 (Australia), AS 1170.4:2024 (Australia) / :2007 transition, and AS/NZS 1170.0:2002 / .1:2002 / .2:2021 (Australia/New Zealand). Local authority pathway: RPEQ / NER / Registered Building Certifier and State Building Regulator sign-off; this tool does not certify a structure.</p>
      ) : (
        <p className="industry-note">New Zealand reference basis: NZBC Clause B1 (New Zealand, 2022/current), NZS 3404.1:1997 (New Zealand), NZS 3101.1:2006 (New Zealand), NZS 1170.5:2004 (New Zealand), and NZS AS 1720.1:2022 (New Zealand). Local authority pathway: CPEng Producer Statements (PS1, PS2, PS4) and Territorial Authority Building Consent Authority (BCA, New Zealand); this tool does not certify a structure.</p>
      )}
    </section>
    {study === "section-revisions" && <StructuralSectionRevisionPanel
      value={value.sectionRevisionLibrary ?? createEmptySectionRevisionLibrary()} sections={value.sections}
      onChange={(sectionRevisionLibrary, sections) => sections
        ? change({ ...value, sectionRevisionLibrary, sections })
        : onChange({ ...value, sectionRevisionLibrary })}
      projectId={projectId} disabled={disabled} />}
    {study === "load-contributions" && <LoadContributionsPanel value={value.loadContributions ?? createEmptyLoadContributionForm()}
      onChange={loadContributions => onChange({ ...value, loadContributions })} structuralForm={value} projectId={projectId ?? ""} disabled={disabled} />}
    {study === "bar-drawing" && <StructuralBarDrawingHost value={value.barDrawingComparison ?? createEmptyBarDrawingComparisonDraft()}
      onChange={barDrawingComparison => onChange({ ...value, barDrawingComparison })} structuralForm={value}
      projectId={projectId} projectRecords={projectRecords} projectSources={projectSources} disabled={disabled} />}
    {study === "modal" && <StructuralModalStudyPanel value={value.modalStudy ?? createEmptyModalStudyForm()}
      onChange={modalStudy => onChange({ ...value, modalStudy })} disabled={disabled} />}
    {study === "frame-analysis" && <FrameAnalysisPanel disabled={disabled} />}
    {study === "steel" && <SteelMemberCheckPanel value={value.steelMemberCheck ?? createEmptySteelMemberCheckForm()}
      onChange={steelMemberCheck => onChange({ ...value, steelMemberCheck })} disabled={disabled} />}
    {study === "concrete" && <ConcreteMemberCheckPanel value={value.concreteMember ?? createEmptyConcreteMemberDraft()}
      onChange={concreteMember => onChange({ ...value, concreteMember })} disabled={disabled} />}
    {study === "materials" && <MaterialMethodCheckPanel value={value.materialMethodCheck ?? createEmptyMaterialMethodCheckForm()}
      onChange={materialMethodCheck => onChange({ ...value, materialMethodCheck })} disabled={disabled} />}
    {study === "connections" && <StructuralConnectionDemandPanel value={value.connectionDemand ?? createEmptyConnectionDemandForm()}
      onChange={connectionDemand => onChange({ ...value, connectionDemand })} structuralForm={value} projectId={projectId} disabled={disabled} />}
    {study === "foundation" && <FoundationInteractionPanel value={value.foundationInteraction ?? createEmptyFoundationInteractionDraft()}
      onChange={foundationInteraction => onChange({ ...value, foundationInteraction })} structuralForm={value} projectId={projectId} disabled={disabled} />}
    {study === "retaining" && <RetainingStagesPanel value={value.retainingStages ?? createEmptyRetainingStagesForm()}
      onChange={retainingStages => onChange({ ...value, retainingStages })} disabled={disabled} />}
    {study === "schedules" && <form className="industry-form" data-structural-worksheet="true" onSubmit={event => {
    event.preventDefault();
    if (disabled) return;
    onChange({ ...value, calculated: true });
  }}>
    <p className="industry-note">Structural draft. Enter each value with the reference it came from. Nothing here checks a member, applies a load factor or certifies a design.</p>
    <p className="industry-note">{STRUCTURAL_SCOPE_RULE}</p>
    <p className="industry-note">This worksheet is not tied to a drawing or a model yet: the values are the ones you type.</p>

    <fieldset disabled={disabled}>
      <legend>Member schedule</legend>
      <p className="industry-note">List each section with its mass per metre from the supplier table, then each member with its section and length. Lengths and masses add exactly in millimetres and grams. Leave a mass blank if you do not have it: the mass then shows as Unknown, not zero.</p>
      {value.sections.map((entry, index) => {
        const mass = entry.massKgPerM ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Section {index + 1}</legend>
          <div className="industry-fields">
            {textField(`sec-${index}-id`, "Section", entry.sectionId, next => change({ ...value, sections: value.sections.map((row, i) => i === index ? { ...row, sectionId: next } : row) }))}
            {textField(`sec-${index}-desc`, "Description", entry.description, next => change({ ...value, sections: value.sections.map((row, i) => i === index ? { ...row, description: next } : row) }))}
          </div>
          {operandFields(`sec-${index}-mass`, "Mass per metre (kg/m, optional)", mass, next => change({ ...value, sections: value.sections.map((row, i) => i === index ? { ...row, massKgPerM: next } : row) }))}
          <button type="button" onClick={() => change({ ...value, sections: value.sections.filter((_, i) => i !== index) })}>Remove section {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.sections.length >= 200} onClick={() => change({ ...value, sections: [...value.sections, createEmptyStructuralSection()] })}>Add section</button></div>
      {value.members.map((entry, index) => <fieldset key={index}>
        <legend>Member {index + 1}</legend>
        <div className="industry-fields">
          {textField(`mem-${index}-id`, "Member", entry.memberId, next => change({ ...value, members: value.members.map((row, i) => i === index ? { ...row, memberId: next } : row) }))}
          {textField(`mem-${index}-sec`, "Section used", entry.sectionId, next => change({ ...value, members: value.members.map((row, i) => i === index ? { ...row, sectionId: next } : row) }))}
        </div>
        {operandFields(`mem-${index}-len`, "Length (m)", entry.length, next => change({ ...value, members: value.members.map((row, i) => i === index ? { ...row, length: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, members: value.members.filter((_, i) => i !== index) })}>Remove member {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.members.length >= 2000} onClick={() => change({ ...value, members: [...value.members, createEmptyStructuralMember()] })}>Add member</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Bar schedule</legend>
      <p className="industry-note">List each bar size with its mass per metre from the supplier table, then each bar mark with its diameter, count and cut length. Leave a size out and its mass shows as Unknown, not zero.</p>
      {value.barLibrary.map((entry, index) => <fieldset key={index}>
        <legend>Bar size {index + 1}</legend>
        {textField(`lib-${index}-dia`, "Bar size diameter (mm)", entry.diameterMm, next => change({ ...value, barLibrary: value.barLibrary.map((row, i) => i === index ? { ...row, diameterMm: next } : row) }))}
        {operandFields(`lib-${index}-mass`, "Bar size mass per metre (kg/m)", entry.massKgPerM, next => change({ ...value, barLibrary: value.barLibrary.map((row, i) => i === index ? { ...row, massKgPerM: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, barLibrary: value.barLibrary.filter((_, i) => i !== index) })}>Remove bar size {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.barLibrary.length >= 100} onClick={() => change({ ...value, barLibrary: [...value.barLibrary, createEmptyStructuralBarLibraryEntry()] })}>Add bar size</button></div>
      {value.bars.map((entry, index) => <fieldset key={index}>
        <legend>Bar {index + 1}</legend>
        <div className="industry-fields">
          {textField(`bar-${index}-mark`, "Bar mark", entry.mark, next => change({ ...value, bars: value.bars.map((row, i) => i === index ? { ...row, mark: next } : row) }))}
          {textField(`bar-${index}-dia`, "Bar diameter (mm)", entry.diameterMm, next => change({ ...value, bars: value.bars.map((row, i) => i === index ? { ...row, diameterMm: next } : row) }))}
          {textField(`bar-${index}-count`, "Bar count", entry.count, next => change({ ...value, bars: value.bars.map((row, i) => i === index ? { ...row, count: next } : row) }))}
        </div>
        {operandFields(`bar-${index}-len`, "Cut length (m)", entry.cutLength, next => change({ ...value, bars: value.bars.map((row, i) => i === index ? { ...row, cutLength: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, bars: value.bars.filter((_, i) => i !== index) })}>Remove bar {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.bars.length >= 5000} onClick={() => change({ ...value, bars: [...value.bars, createEmptyStructuralBar()] })}>Add bar</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Load combinations</legend>
      <p className="industry-note">List each load case, then each combination, then the factor on each case in each combination. Give a case either a magnitude (negative for an opposing action such as uplift) or a mass with a gravity. This applies only the factors you type: it holds no load factor, gravity or standard.</p>
      {value.loadCases.map((entry, index) => {
        const setCase = (patch: Partial<typeof entry>) => change({ ...value, loadCases: value.loadCases.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Load case {index + 1}</legend>
          <div className="industry-fields">
            {textField(`case-${index}-id`, "Load case", entry.caseId, next => setCase({ caseId: next }))}
            {textField(`case-${index}-desc`, "Load case description", entry.description, next => setCase({ description: next }))}
            {textField(`case-${index}-unit`, "Load case unit", entry.unit, next => setCase({ unit: next }))}
          </div>
          <div className="industry-fields">
            {textField(`case-${index}-mag`, "Load case magnitude", entry.magnitude, next => setCase({ magnitude: next }))}
            {textField(`case-${index}-mass`, "Load case mass (kg)", entry.massKg, next => setCase({ massKg: next }))}
            {textField(`case-${index}-grav`, "Load case gravity (m/s2)", entry.gravityMPerS2, next => setCase({ gravityMPerS2: next }))}
          </div>
          {textField(`case-${index}-ref`, "Load case source reference", entry.sourceReference, next => setCase({ sourceReference: next }))}
          <button type="button" onClick={() => change({ ...value, loadCases: value.loadCases.filter((_, i) => i !== index) })}>Remove load case {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.loadCases.length >= 200} onClick={() => change({ ...value, loadCases: [...value.loadCases, createEmptyStructuralLoadCase()] })}>Add load case</button></div>
      {value.combinations.map((entry, index) => <fieldset key={index}>
        <legend>Combination {index + 1}</legend>
        <div className="industry-fields">
          {textField(`combo-${index}-id`, "Combination", entry.combinationId, next => change({ ...value, combinations: value.combinations.map((row, i) => i === index ? { ...row, combinationId: next } : row) }))}
          {textField(`combo-${index}-desc`, "Combination description", entry.description, next => change({ ...value, combinations: value.combinations.map((row, i) => i === index ? { ...row, description: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, combinations: value.combinations.filter((_, i) => i !== index) })}>Remove combination {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.combinations.length >= 200} onClick={() => change({ ...value, combinations: [...value.combinations, createEmptyStructuralCombination()] })}>Add combination</button></div>
      {value.combinationFactors.map((entry, index) => <fieldset key={index}>
        <legend>Factor {index + 1}</legend>
        <div className="industry-fields">
          {textField(`fac-${index}-combo`, "Factor combination", entry.combinationId, next => change({ ...value, combinationFactors: value.combinationFactors.map((row, i) => i === index ? { ...row, combinationId: next } : row) }))}
          {textField(`fac-${index}-case`, "Factor load case", entry.caseId, next => change({ ...value, combinationFactors: value.combinationFactors.map((row, i) => i === index ? { ...row, caseId: next } : row) }))}
        </div>
        {operandFields(`fac-${index}-val`, "Factor value", entry.factor, next => change({ ...value, combinationFactors: value.combinationFactors.map((row, i) => i === index ? { ...row, factor: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, combinationFactors: value.combinationFactors.filter((_, i) => i !== index) })}>Remove factor {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.combinationFactors.length >= 2000} onClick={() => change({ ...value, combinationFactors: [...value.combinationFactors, createEmptyStructuralCombinationFactor()] })}>Add factor</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Model connectivity</legend>
      <p className="industry-note">List each node with its position, then each member with the two nodes it joins. Positions are checked exactly as typed, in one unit of your choice. This checks the model is joined up; it assigns no section, support or load.</p>
      {value.modelNodes.map((entry, index) => {
        const setNode = (patch: Partial<typeof entry>) => change({ ...value, modelNodes: value.modelNodes.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Node {index + 1}</legend>
          <div className="industry-fields">
            {textField(`node-${index}-id`, "Node", entry.nodeId, next => setNode({ nodeId: next }))}
            {textField(`node-${index}-x`, "Node x", entry.x, next => setNode({ x: next }))}
            {textField(`node-${index}-y`, "Node y", entry.y, next => setNode({ y: next }))}
            {textField(`node-${index}-z`, "Node z", entry.z, next => setNode({ z: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, modelNodes: value.modelNodes.filter((_, i) => i !== index) })}>Remove node {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.modelNodes.length >= 5000} onClick={() => change({ ...value, modelNodes: [...value.modelNodes, createEmptyStructuralModelNode()] })}>Add node</button></div>
      {value.modelMembers.map((entry, index) => {
        const setMember = (patch: Partial<typeof entry>) => change({ ...value, modelMembers: value.modelMembers.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Model member {index + 1}</legend>
          <div className="industry-fields">
            {textField(`mm-${index}-id`, "Model member", entry.memberId, next => setMember({ memberId: next }))}
            {textField(`mm-${index}-start`, "Model member start node", entry.startNodeId, next => setMember({ startNodeId: next }))}
            {textField(`mm-${index}-end`, "Model member end node", entry.endNodeId, next => setMember({ endNodeId: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, modelMembers: value.modelMembers.filter((_, i) => i !== index) })}>Remove model member {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.modelMembers.length >= 10000} onClick={() => change({ ...value, modelMembers: [...value.modelMembers, createEmptyStructuralModelMember()] })}>Add model member</button></div>
    </fieldset>

    <div className="industry-actions"><button type="submit" disabled={disabled}>Calculate structural draft</button></div>
    {evaluation && evaluation.error && <p className="industry-error" role="alert" data-structural-error="true">{evaluation.error}</p>}
    {evaluation && evaluation.result && <StructuralDraftResult result={evaluation.result} />}
    {evaluation && evaluation.result && Object.values(evaluation.result).some(part => part !== null) && <StructuralCalculationRecord form={value} result={evaluation.result} />}
    <StructuralCheckBox value={value} onChange={onChange} disabled={disabled} />
  </form>}
  </div>;
}
