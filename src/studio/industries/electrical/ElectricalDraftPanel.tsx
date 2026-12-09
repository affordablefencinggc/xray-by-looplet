import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { IndustryDraftPanelProps } from "../draftPanel";
import { ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";
import { electricalCircuitRenameError, renameElectricalCircuit } from "./electricalCircuitRename.ts";
import { ElectricalDraftResult } from "./ElectricalDraftResult.tsx";
import { ElectricalSummaryExport } from "./ElectricalSummaryExport.tsx";
import { buildElectricalSummary, localElectricalSummaryDate } from "./electricalSummary.ts";
import { TestResultImportBox } from "./TestResultImportBox.tsx";
import { LoadScheduleImportBox } from "./LoadScheduleImportBox.tsx";
import { CsvImportBox } from "./CsvImportBox.tsx";
import { CableSizingSection } from "./CableSizingSection.tsx";
import { MAX_MENTION_IMPORT_CHARS, MENTION_IMPORT_COLUMNS, parseMentionCsv } from "./mentionImport.ts";
import { CONTAINMENT_IMPORT_COLUMNS, MAX_CONTAINMENT_IMPORT_CHARS, OPTIONAL_CONTAINMENT_IMPORT_COLUMNS, parseContainmentCsv } from "./containmentImport.ts";
import { BOARD_IMPORT_COLUMNS, MAX_BOARD_IMPORT_CHARS, parseBoardCsv } from "./boardImport.ts";
import { CONTROLS_IO_IMPORT_COLUMNS, MAX_CONTROLS_IO_IMPORT_CHARS, parseControlsIoCsv } from "./controlsIoImport.ts";
import { MAX_TELECOM_IMPORT_CHARS, TELECOM_IMPORT_COLUMNS, TELECOM_IMPORT_OPTIONAL_COLUMNS, parseTelecomCsv } from "./telecomImport.ts";
import { MAX_SECURITY_COVERAGE_IMPORT_CHARS, SECURITY_COVERAGE_IMPORT_COLUMNS, parseSecurityCoverageCsv } from "./securityCoverageImport.ts";
import { INSTRUMENTATION_TAG_IMPORT_COLUMNS, MAX_INSTRUMENTATION_TAG_IMPORT_CHARS, parseInstrumentationTagCsv } from "./instrumentationLoopImport.ts";
import { LIGHTING_FIXTURE_IMPORT_COLUMNS, MAX_LIGHTING_FIXTURE_IMPORT_CHARS, parseLightingFixtureCsv } from "./lightingFixtureImport.ts";
import { previewInstrumentationTagRename, renameInstrumentationTag } from "./instrumentationLoopSchedule.ts";
import { estimateElectricalLoadCurrent } from "./loadSchedule.ts";
import { containmentPlanRouteBindingFromSource, containmentPlanRouteIssue } from "./containmentRoute.ts";
import {
  addElectricalCircuitEntry,
  addElectricalCircuitVoltageRun,
  buildElectricalCircuitEntryRows,
  countUnlabelledElectricalCircuitEntries,
  renameElectricalCircuitEntry,
  updateElectricalCircuitEntry,
  type ElectricalCircuitEntryDraft,
} from "./electricalCircuitEntry.ts";
import {
  createEmptyElectricalAssignment,
  createEmptyElectricalSecurityCoverageEntry,
  createEmptyElectricalContainmentRoute,
  createEmptyElectricalContainmentClearance,
  createEmptyElectricalContainmentCable,
  createEmptyElectricalIdentityCircuit,
  createEmptyElectricalIdentityDocument,
  createEmptyElectricalIdentityAlias,
  createEmptyElectricalIdentityReference,
  createEmptyElectricalControlsIoEntry,
  createEmptyElectricalTelecomPort,
  createEmptyElectricalTelecomFibre,
  createEmptyElectricalTelecomSplice,
  createEmptyElectricalInstrumentationTag,
  createEmptyElectricalInstrumentationLoop,
  createEmptyElectricalInstrumentationDocumentReference,
  createEmptyElectricalContainmentSegment,
  createEmptyElectricalBoard,
  createEmptyElectricalFixtureType,
  createEmptyElectricalLightingFixtureTable,
  createEmptyElectricalBond,
  createEmptyElectricalEarthingCriteriaDocument,
  createEmptyElectricalEarthingCircuit,
  createEmptyElectricalEarthingTestPoint,
  createEmptyElectricalElectrode,
  createEmptyElectricalBattery,
  createEmptyElectricalCharger,
  createEmptyElectricalInverter,
  createEmptyElectricalProtectionCircuit,
  createEmptyElectricalProtectionFaultAssumptionSet,
  createEmptyElectricalProtectionCurvePoint,
  createEmptyElectricalProtectionCurveTable,
  createEmptyElectricalProtectionDeviceCurve,
  createEmptyElectricalString,
  createEmptyElectricalTestInstrument,
  createEmptyElectricalTestRequirement,
  createEmptyElectricalTestResult,
  createEmptyElectricalProtectionDevice,
  createEmptyElectricalRoom,
  createEmptyElectricalLoad,
  createEmptyElectricalVoltageRun,
  evaluateElectricalForm,
  evaluateVoltageDropSection,
  protectionCurveTableIsStale,
  protectionFaultAssumptionSetIsStale,
  snapshotProtectionCurveTable,
  snapshotProtectionFaultAssumptionSet,
  type ElectricalForm,
  type ElectricalProtectionCurveTableForm,
  type ElectricalProtectionFaultAssumptionSetForm,
  type ElectricalFormResult,
} from "./electricalForm.ts";

type OperandForm = { value: string; sourceReference: string };
const CIRCUIT_PHASE_OPTIONS = ["not stated", "L1", "L2", "L3", "3-phase"] as const;
const WAY_PHASE_OPTIONS = ["not stated", "L1", "L2", "L3"] as const;

function emptyElectricalFormResult(): ElectricalFormResult {
  return {
    voltageDrop: null,
    loadSchedule: null,
    boardSchedule: null,
    controlsIo: null,
    telecom: null,
    instrumentationLoop: null,
    security: null,
    lighting: null,
    protection: null,
    earthing: null,
    testHandover: null,
    energySystem: null,
    containment: null,
    circuitBoardJoin: null,
    circuitIdentity: null,
    singleLineDiagram: null,
  };
}

function hasOtherElectricalResults(result: ElectricalFormResult | null): boolean {
  return Boolean(result && (
    result.loadSchedule || result.boardSchedule || result.controlsIo || result.telecom || result.instrumentationLoop || result.security || result.lighting || result.protection || result.earthing ||
    result.testHandover || result.energySystem || result.containment || result.circuitBoardJoin ||
    result.circuitIdentity || result.singleLineDiagram
  ));
}

function voltageRunHasInput(run: ElectricalForm["voltageRuns"][number]): boolean {
  return [
    run.circuitId,
    run.nominalVoltageV.value, run.nominalVoltageV.sourceReference,
    run.loadCurrentA.value, run.loadCurrentA.sourceReference,
    run.routeLengthM.value, run.routeLengthM.sourceReference,
    run.cableMvPerAmpM.value, run.cableMvPerAmpM.sourceReference,
    run.maxDropPercent.value, run.maxDropPercent.sourceReference,
    run.powerFactor?.value ?? "", run.powerFactor?.sourceReference ?? "",
  ].some((entry) => entry.trim() !== "");
}

function voltageRunSourceReference(run: ElectricalForm["voltageRuns"][number]): string {
  const references = [
    run.nominalVoltageV.sourceReference,
    run.loadCurrentA.sourceReference,
    run.routeLengthM.sourceReference,
    run.cableMvPerAmpM.sourceReference,
    run.maxDropPercent.sourceReference,
  ];
  return references.every((reference) => reference === references[0]) ? references[0] : "";
}

function withVoltageRunSourceReference(run: ElectricalForm["voltageRuns"][number], sourceReference: string) {
  return {
    ...run,
    nominalVoltageV: { ...run.nominalVoltageV, sourceReference },
    loadCurrentA: { ...run.loadCurrentA, sourceReference },
    routeLengthM: { ...run.routeLengthM, sourceReference },
    cableMvPerAmpM: { ...run.cableMvPerAmpM, sourceReference },
    maxDropPercent: { ...run.maxDropPercent, sourceReference },
  };
}

function scheduleCurrentSuggestion(
  run: ElectricalForm["voltageRuns"][number],
  loads: ElectricalForm["loads"],
): { estimate: ReturnType<typeof estimateElectricalLoadCurrent> | null; message: string; loadSourceReference: string } {
  const circuitId = run.circuitId.trim();
  if (circuitId === "") return { estimate: null, message: "Enter the circuit id to look up its scheduled load.", loadSourceReference: "" };
  const matches = loads.filter((load) => load.circuitId.trim() === circuitId && ![
    load.circuitId, load.boardId, load.connectedKw.value,
  ].every((value) => value.trim() === ""));
  if (matches.length === 0) return { estimate: null, message: `No load schedule row is listed for ${circuitId}.`, loadSourceReference: "" };
  if (matches.length > 1) return { estimate: null, message: `More than one load schedule row is listed for ${circuitId}; one starting current cannot be calculated.`, loadSourceReference: "" };
  const load = matches[0];
  const numeric = (operand: OperandForm, label: string) => {
    const raw = operand.value.trim();
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) || !(Number(raw) > 0) || !Number.isFinite(Number(raw))) throw Error(`Enter a positive ${label}.`);
    const sourceReference = operand.sourceReference.trim();
    if (sourceReference === "") throw Error(`Enter the source reference for ${label}.`);
    return { value: Number(raw), sourceReference };
  };
  try {
    const estimate = estimateElectricalLoadCurrent({
      connectedKw: numeric(load.connectedKw, "scheduled load"),
      nominalVoltageV: numeric(run.nominalVoltageV, "run voltage"),
      phase: load.phase,
      powerFactor: numeric(run.powerFactor, "power factor"),
    });
    return { estimate, message: "", loadSourceReference: load.connectedKw.sourceReference.trim() };
  } catch (failure) {
    return { estimate: null, message: failure instanceof Error ? failure.message : "The schedule current could not be calculated.", loadSourceReference: load.connectedKw.sourceReference.trim() };
  }
}

export function ElectricalDraftPanel({ value, onChange, disabled, projectId = "", projectName = "Untitled project", draftRevision = 0, draftPending = false, planRoutes }: IndustryDraftPanelProps<ElectricalForm>) {
  const prefix = useId();
  const [jurisdiction, setJurisdiction] = useState<"AU" | "NZ">("AU");
  const circuitRenameDraftRef = useRef<{ index: number; value: string } | null>(null);
  const [circuitRenameDraft, setCircuitRenameDraft] = useState<{ index: number; value: string } | null>(null);
  const [circuitRenameMessage, setCircuitRenameMessage] = useState<{ index: number; message: string } | null>(null);
  const [circuitEntryDraft, setCircuitEntryDraft] = useState<ElectricalCircuitEntryDraft | null>(null);
  const [circuitEntryError, setCircuitEntryError] = useState<string | null>(null);
  const [circuitEntryIdDraft, setCircuitEntryIdDraft] = useState<{ key: string; value: string } | null>(null);
  const circuitRenameErrorRef = useRef<HTMLParagraphElement | null>(null);
  const calculationNoticeRef = useRef<HTMLParagraphElement | null>(null);
  const voltageDropNoticeRef = useRef<HTMLParagraphElement | null>(null);
  const [calculationNotice, setCalculationNotice] = useState<string | null>(null);
  const [voltageDropNotice, setVoltageDropNotice] = useState<string | null>(null);
  const [containmentNotice, setContainmentNotice] = useState<string | null>(null);
  const [instrumentationRenameFrom, setInstrumentationRenameFrom] = useState("");
  const [instrumentationRenameTo, setInstrumentationRenameTo] = useState("");
  const [instrumentationRenameNotice, setInstrumentationRenameNotice] = useState<string | null>(null);
  const [selectedPlanRouteId, setSelectedPlanRouteId] = useState("");
  const [lastCompleteResult, setLastCompleteResult] = useState<ElectricalFormResult | null>(() => value.calculated ? evaluateElectricalForm(value, planRoutes).result : null);
  const [otherSectionsArePrevious, setOtherSectionsArePrevious] = useState(false);
  const evaluation = useMemo(() => value.calculated ? evaluateElectricalForm(value, planRoutes) : null, [value, planRoutes]);
  const stalePlanRoute = useMemo(() => value.containmentRoutes.find((route) => route.planBinding && containmentPlanRouteIssue(route.planBinding, planRoutes)), [value.containmentRoutes, planRoutes]);
  const circuitEntryRows = useMemo(() => buildElectricalCircuitEntryRows(value), [value]);
  const unlabelledCircuitEntryCount = useMemo(() => countUnlabelledElectricalCircuitEntries(value), [value]);
  const resultToShow = stalePlanRoute ? null : evaluation?.result ?? lastCompleteResult;
  const instrumentationScheduleInput = {
    tags: value.instrumentationTags,
    loops: value.instrumentationLoops,
    documentReferences: value.instrumentationDocumentReferences,
  };
  const instrumentationRenamePreview = instrumentationRenameFrom.trim() && instrumentationRenameTo.trim()
    ? previewInstrumentationTagRename(instrumentationScheduleInput, instrumentationRenameFrom, instrumentationRenameTo)
    : null;
  const protectionCurveStale = protectionCurveTableIsStale(value.protectionCurveTable, value.protectionCurveLastUsed);
  const protectionFaultAssumptionStale = protectionFaultAssumptionSetIsStale(value.protectionFaultAssumptionSet, value.protectionCircuits, value.protectionFaultAssumptionLastUsed);
  const summary = useMemo(() => {
    if (!value.calculated || !evaluation?.result || otherSectionsArePrevious) return null;
    const generatedAt = new Date().toISOString();
    return buildElectricalSummary({ jobName: projectName, date: localElectricalSummaryDate(), generatedAt, draftRevision, form: value, result: evaluation.result });
  }, [value, evaluation?.result, otherSectionsArePrevious, projectName, draftRevision]);
  useEffect(() => { if (circuitRenameMessage) circuitRenameErrorRef.current?.scrollIntoView({ block: "center", behavior: "auto" }); }, [circuitRenameMessage]);
  useEffect(() => {
    if (!calculationNotice) return;
    calculationNoticeRef.current?.scrollIntoView({ block: "center", behavior: "auto" });
    calculationNoticeRef.current?.focus({ preventScroll: true });
  }, [calculationNotice]);
  useEffect(() => {
    if (!voltageDropNotice) return;
    voltageDropNoticeRef.current?.scrollIntoView({ block: "center", behavior: "auto" });
    voltageDropNoticeRef.current?.focus({ preventScroll: true });
  }, [voltageDropNotice]);
  useEffect(() => {
    if (!evaluation?.result) return;
    setLastCompleteResult(evaluation.result);
    setOtherSectionsArePrevious(false);
  }, [evaluation?.result]);
  const updateCircuitRenameDraft = (draft: { index: number; value: string } | null) => {
    circuitRenameDraftRef.current = draft;
    setCircuitRenameDraft(draft);
  };
  const change = (next: ElectricalForm) => {
    setCalculationNotice(null);
    setVoltageDropNotice(null);
    setContainmentNotice(null);
    setCircuitEntryError(null);
    setLastCompleteResult(null);
    setOtherSectionsArePrevious(false);
    onChange({ ...next, calculated: false });
  };
  const changeVoltage = (next: ElectricalForm) => {
    const current = value.calculated ? evaluateElectricalForm(value, planRoutes).result : null;
    const snapshot = current ?? lastCompleteResult;
    setCalculationNotice(null);
    setVoltageDropNotice(null);
    setCircuitEntryError(null);
    setLastCompleteResult(snapshot && hasOtherElectricalResults(snapshot) ? { ...snapshot, voltageDrop: null } : null);
    setOtherSectionsArePrevious(hasOtherElectricalResults(snapshot));
    onChange({ ...next, calculated: false });
  };
  const resolveCircuitRename = (form: ElectricalForm, index: number, nextId: string) => {
    const previousId = form.identityCircuits[index]?.circuitId ?? "";
    const error = electricalCircuitRenameError(form, index, previousId, nextId);
    updateCircuitRenameDraft(null);
    setCalculationNotice(null);
    if (error) {
      setCircuitRenameMessage({ index, message: error });
      return form;
    }
    setCircuitRenameMessage(null);
    setLastCompleteResult(null);
    setOtherSectionsArePrevious(false);
    return renameElectricalCircuit(form, index, previousId, nextId);
  };
  const updateCircuitEntry = (circuitId: string, patch: Parameters<typeof updateElectricalCircuitEntry>[2]) => {
    const result = updateElectricalCircuitEntry(value, circuitId, patch);
    if (result.error) {
      setCircuitEntryError(result.error);
      return;
    }
    change(result.value);
  };
  const resolveCircuitEntryRename = (circuitId: string, nextId: string) => {
    setCircuitEntryIdDraft(null);
    const result = renameElectricalCircuitEntry(value, circuitId, nextId);
    if (result.error) {
      setCircuitEntryError(result.error);
      return;
    }
    change(result.value);
  };
  const saveCircuitEntryDraft = () => {
    if (!circuitEntryDraft) return;
    const result = addElectricalCircuitEntry(value, circuitEntryDraft);
    if (result.error) {
      setCircuitEntryError(result.error);
      return;
    }
    setCircuitEntryDraft(null);
    change(result.value);
  };
  const addCircuitEntryVoltageRun = (circuitId: string) => {
    const result = addElectricalCircuitVoltageRun(value, circuitId);
    if (result.error) {
      setCircuitEntryError(result.error);
      return;
    }
    change(result.value);
  };

  const addMeasuredPlanRoute = () => {
    const source = planRoutes?.routes.find((route) => route.entityId === selectedPlanRouteId);
    if (!source) { setContainmentNotice("Select a measured line from the active plan first."); return; }
    if (!source.available || source.unavailableReason) { setContainmentNotice(source.unavailableReason ?? "This plan route is not ready to measure."); return; }
    try {
      const planBinding = containmentPlanRouteBindingFromSource(source);
      const existingIds = new Set(value.containmentRoutes.map((route) => route.routeId.trim()));
      let suffix = value.containmentRoutes.length + 1;
      while (existingIds.has(`R-${suffix}`)) suffix += 1;
      const route = { ...createEmptyElectricalContainmentRoute(), routeId: `R-${suffix}`, planBinding };
      change({ ...value, containmentRoutes: [...value.containmentRoutes, route] });
      setContainmentNotice(null);
    } catch (cause) {
      setContainmentNotice(cause instanceof Error ? cause.message : "This plan route could not be linked.");
    }
  };
  const refreshMeasuredPlanRoute = (routeIndex: number) => {
    const binding = value.containmentRoutes[routeIndex]?.planBinding;
    const source = binding && planRoutes?.routes.find((route) => route.entityId === binding.entityId);
    if (!source) { setContainmentNotice("The measured line is no longer available on the active plan sheet."); return; }
    try {
      const planBinding = containmentPlanRouteBindingFromSource(source);
      change({ ...value, containmentRoutes: value.containmentRoutes.map((route, index) => index === routeIndex ? { ...route, planBinding } : route) });
      setContainmentNotice(null);
    } catch (cause) {
      setContainmentNotice(cause instanceof Error ? cause.message : "This plan route could not be refreshed.");
    }
  };

  const operandFields = (id: string, label: string, operand: OperandForm, set: (next: OperandForm) => void) => (
    <div className="industry-fields" key={id}>
      <label htmlFor={`${prefix}-${id}-value`}>{label}<input id={`${prefix}-${id}-value`} inputMode="decimal" value={operand.value} onChange={event => set({ ...operand, value: event.target.value })} /></label>
      <label htmlFor={`${prefix}-${id}-ref`}>{label} source reference<input id={`${prefix}-${id}-ref`} value={operand.sourceReference} onChange={event => set({ ...operand, sourceReference: event.target.value })} /></label>
    </div>
  );
  const textField = (id: string, label: string, current: string, set: (next: string) => void, mode?: "numeric") => (
    <label htmlFor={`${prefix}-${id}`} key={id}>{label}<input id={`${prefix}-${id}`} inputMode={mode} value={current} onChange={event => set(event.target.value)} /></label>
  );
  const selectField = <Option extends string,>(id: string, label: string, current: Option, options: readonly Option[], set: (next: Option) => void) => (
    <label htmlFor={`${prefix}-${id}`} key={id}>{label}<select id={`${prefix}-${id}`} value={current} onChange={event => set(event.target.value as Option)}>{options.map(option => <option key={option} value={option}>{option}</option>)}</select></label>
  );

  const calculateVoltageDrop = () => {
    const calculated = evaluateVoltageDropSection(value.voltageRuns, value.loads, value.boards);
    const current = value.calculated ? evaluateElectricalForm(value, planRoutes).result : null;
    const snapshot = current ?? lastCompleteResult;
    if (!calculated.result) {
      setLastCompleteResult(snapshot && hasOtherElectricalResults(snapshot) ? { ...snapshot, voltageDrop: null } : null);
      setOtherSectionsArePrevious(Boolean(hasOtherElectricalResults(snapshot) && (!current || otherSectionsArePrevious)));
      setVoltageDropNotice(calculated.error);
      return;
    }
    setLastCompleteResult({ ...(snapshot ?? emptyElectricalFormResult()), voltageDrop: calculated.result });
    setOtherSectionsArePrevious(Boolean(hasOtherElectricalResults(snapshot) && (!current || otherSectionsArePrevious)));
    setVoltageDropNotice(null);
    setCalculationNotice(null);
  };

  return <form className="industry-form" data-electrical-worksheet="true" onSubmit={event => {
    event.preventDefault();
    if (disabled) return;
    if (circuitRenameMessage) {
      setCalculationNotice(`Not calculated: ${circuitRenameMessage.message}`);
      return;
    }
    const pendingRename = circuitRenameDraftRef.current;
    if (pendingRename) {
      const previousId = value.identityCircuits[pendingRename.index]?.circuitId ?? "";
      if (electricalCircuitRenameError(value, pendingRename.index, previousId, pendingRename.value)) {
        resolveCircuitRename(value, pendingRename.index, pendingRename.value);
        return;
      }
    }
    const submitted = pendingRename ? resolveCircuitRename(value, pendingRename.index, pendingRename.value) : value;
    setCalculationNotice(null);
    const candidate = { ...submitted, calculated: true };
    const fullCalculation = evaluateElectricalForm(candidate, planRoutes);
    const next = {
      ...candidate,
      protectionCurveLastUsed: fullCalculation.result
        ? snapshotProtectionCurveTable(fullCalculation.result.protection?.curveTable ? submitted.protectionCurveTable : null)
        : submitted.protectionCurveLastUsed,
      protectionFaultAssumptionLastUsed: fullCalculation.result?.protection
        ? snapshotProtectionFaultAssumptionSet(submitted.protectionFaultAssumptionSet, submitted.protectionCircuits)
        : submitted.protectionFaultAssumptionLastUsed,
    };
    if (fullCalculation.result) {
      setLastCompleteResult(fullCalculation.result);
      setOtherSectionsArePrevious(false);
      setVoltageDropNotice(null);
    } else if (next.voltageRuns.some(voltageRunHasInput)) {
      const voltageCalculation = evaluateVoltageDropSection(next.voltageRuns, next.loads, next.boards);
      if (!voltageCalculation.result && voltageCalculation.error.startsWith("Enter ")) {
        setVoltageDropNotice(voltageCalculation.error);
        const snapshot = lastCompleteResult;
        setLastCompleteResult(snapshot && hasOtherElectricalResults(snapshot) ? { ...snapshot, voltageDrop: null } : null);
        setOtherSectionsArePrevious(hasOtherElectricalResults(snapshot));
      }
    }
    onChange(next);
  }}>
    <p className="industry-note">Electrical draft. Enter each value with the reference it came from. Nothing here selects a cable, sizes protection or certifies a design.</p>
    <p className="industry-note">{ELECTRICAL_SCOPE_RULE}</p>
    <p className="industry-note">This worksheet is not tied to a drawing yet: the values are the ones you type.</p>
    <section className="industry-result" aria-label="Electrical standards and authority reference" data-jurisdiction-reference={jurisdiction}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
        <strong>Standards &amp; local authority reference (draft aid only)</strong>
        <div role="group" aria-label="Electrical jurisdiction reference" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <button type="button" aria-pressed={jurisdiction === "AU"} onClick={() => setJurisdiction("AU")} style={{ background: jurisdiction === "AU" ? "var(--color-navy, #26221c)" : "var(--color-header, #f3ece0)", color: jurisdiction === "AU" ? "var(--color-on-navy, #faf8f3)" : "var(--color-ink, #1c1812)" }}>Australia (AS/NZS 3008.1.1 / NCC)</button>
          <button type="button" aria-pressed={jurisdiction === "NZ"} onClick={() => setJurisdiction("NZ")} style={{ background: jurisdiction === "NZ" ? "var(--color-navy, #26221c)" : "var(--color-header, #f3ece0)", color: jurisdiction === "NZ" ? "var(--color-on-navy, #faf8f3)" : "var(--color-ink, #1c1812)" }}>New Zealand (AS/NZS 3008.1.2 / NZBC)</button>
        </div>
      </div>
      {jurisdiction === "AU" ? (
        <p className="industry-note">Australia reference basis: AS/NZS 3000:2018 (Australia/New Zealand), AS/NZS 3008.1.1:2017 (Australia) cable ratings, and NCC 2022 Part J6/J9 (Australia). Local authority pathway: DNSP connection approval, State Electrical Regulator, and licensed electrician CoC/CCEW inspection records; nothing here certifies an installation.</p>
      ) : (
        <p className="industry-note">New Zealand reference basis: Electricity (Safety) Regulations 2010 (New Zealand), AS/NZS 3000:2018 (Australia/New Zealand), AS/NZS 3008.1.2:2017 (New Zealand) cable ratings, and NZBC Clauses G8/H1 (New Zealand, 2022/current). Local authority pathway: EWRB CoC/ESC/RoI safety records, WorkSafe NZ Energy Safety, and Lines Company approval; nothing here certifies an installation.</p>
      )}
    </section>

    <fieldset className="electrical-circuit-entry" disabled={disabled}>
      <legend>One row per circuit</legend>
      <p className="industry-note">Enter the circuit id, board, connected load and its source, way, and circuit phase once. This table updates the existing load and way records below. Add a voltage-drop run here when needed, then enter its figures and sources in the Voltage drop section.</p>
      <p className="industry-note" data-electrical-circuit-entry-scroll-note>Scroll sideways in this table to see every circuit column.</p>
      <p className="industry-note">If a saved draft has repeated or conflicting rows for one circuit, this table keeps them read-only and leaves every detailed record below unchanged.</p>
      {unlabelledCircuitEntryCount > 0 && <p className="industry-note" data-electrical-unlabelled-circuit-entry>
        {unlabelledCircuitEntryCount} saved circuit record{unlabelledCircuitEntryCount === 1 ? "" : "s"} without a circuit id remain in the detailed sections below.
      </p>}
      <div className="industry-table-wrap electrical-circuit-entry-wrap" data-electrical-circuit-entry-wrap tabIndex={0} role="region" aria-label="One row per circuit entry table">
        <table className="electrical-circuit-entry-table" data-electrical-circuit-entry-table aria-label="One row per circuit">
          <caption>One row per circuit</caption>
          <thead><tr>
            <th scope="col">Circuit id</th>
            <th scope="col">Board</th>
            <th scope="col">Connected load</th>
            <th scope="col">Way</th>
            <th scope="col">Circuit phase</th>
            <th scope="col">Voltage-drop run (optional)</th>
          </tr></thead>
          <tbody>
            {circuitEntryRows.length === 0 && !circuitEntryDraft && <tr><td colSpan={6}>No circuit rows yet. Add one here, or continue in the detailed sections below.</td></tr>}
            {circuitEntryRows.map((entry) => {
              const locked = Boolean(entry.editBlockReason);
              const idValue = circuitEntryIdDraft?.key === entry.key ? circuitEntryIdDraft.value : entry.circuitId;
              const firstRun = value.voltageRuns.findIndex((run) => run.circuitId.trim().toUpperCase() === entry.key);
              const dataField = (name: string) => ({ "data-circuit-entry-field": name });
              return <tr key={entry.key} data-electrical-circuit-entry-row data-circuit-key={entry.key}>
                <td>
                  {locked ? <span title={entry.circuitId}>{entry.circuitId}</span> : <label>Circuit id
                    <input {...dataField("id")} aria-label={"Circuit id " + entry.circuitId} title={entry.circuitId} value={idValue}
                      onFocus={() => setCircuitEntryIdDraft({ key: entry.key, value: entry.circuitId })}
                      onChange={(event) => setCircuitEntryIdDraft({ key: entry.key, value: event.target.value })}
                      onBlur={(event) => resolveCircuitEntryRename(entry.circuitId, event.currentTarget.value)}
                      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />
                  </label>}
                  {locked && <small data-circuit-entry-locked-reason>{entry.editBlockReason}</small>}
                </td>
                <td>{locked ? <span>{entry.boardValues.length ? entry.boardValues.join(", ") : "Not entered"}</span> : <label>Board
                  <input {...dataField("board")} aria-label={"Board " + entry.circuitId} maxLength={1000} value={entry.boardId}
                    onChange={(event) => updateCircuitEntry(entry.circuitId, { boardId: event.target.value })} />
                </label>}</td>
                <td>{locked ? <span>{entry.loadCount > 1 ? entry.loadCount + " load rows below" : entry.connectedKw.value || "Not entered"}</span> : <div className="electrical-circuit-entry-load-fields">
                  <label>Load kW
                    <input {...dataField("kw")} aria-label={"Load kW " + entry.circuitId} inputMode="decimal" maxLength={80} value={entry.connectedKw.value}
                      onChange={(event) => updateCircuitEntry(entry.circuitId, { connectedKw: { ...entry.connectedKw, value: event.target.value } })} />
                  </label>
                  <label>Load source reference
                    <input {...dataField("load-source")} aria-label={"Load source " + entry.circuitId} maxLength={1000} value={entry.loadSourceReference}
                      onChange={(event) => updateCircuitEntry(entry.circuitId, { connectedKw: { ...entry.connectedKw, sourceReference: event.target.value } })} />
                  </label>
                </div>}</td>
                <td>{locked ? <span>{entry.wayCount > 1 ? entry.wayCount + " way rows below" : entry.wayNumber || "Not entered"}</span> : <label>Way number
                  <input {...dataField("way")} aria-label={"Way number " + entry.circuitId} inputMode="numeric" maxLength={80} value={entry.wayNumber}
                    onChange={(event) => updateCircuitEntry(entry.circuitId, { wayNumber: event.target.value })} />
                </label>}</td>
                <td>{locked ? <span>{entry.loadCount > 1 ? "Multiple load phases below" : entry.phase}</span> : <label>Phase
                  <select {...dataField("phase")} aria-label={"Circuit phase " + entry.circuitId} value={entry.phase}
                    onChange={(event) => updateCircuitEntry(entry.circuitId, { phase: event.target.value as ElectricalForm["loads"][number]["phase"] })}>
                    {CIRCUIT_PHASE_OPTIONS.map((phase) => <option key={phase} value={phase}>{phase}</option>)}
                  </select>
                </label>}</td>
                <td>{entry.voltageRunCount > 0
                  ? <a href={"#" + prefix + "-vd-run-" + firstRun}>Run listed below{entry.voltageRunCount > 1 ? " (" + entry.voltageRunCount + ")" : ""}</a>
                  : <button type="button" data-circuit-entry-field="add-voltage-run" onClick={() => addCircuitEntryVoltageRun(entry.circuitId)}>Add voltage-drop run</button>}
                </td>
              </tr>;
            })}
            {circuitEntryDraft && <tr data-circuit-entry-draft>
              <td><label>Circuit id
                <input data-circuit-entry-draft-field="circuitId" aria-label="Circuit id new row" title={circuitEntryDraft.circuitId} value={circuitEntryDraft.circuitId}
                  onChange={(event) => setCircuitEntryDraft({ ...circuitEntryDraft, circuitId: event.target.value })} />
              </label></td>
              <td><label>Board
                <input data-circuit-entry-draft-field="boardId" aria-label="Board new row" maxLength={1000} value={circuitEntryDraft.boardId}
                  onChange={(event) => setCircuitEntryDraft({ ...circuitEntryDraft, boardId: event.target.value })} />
              </label></td>
              <td><div className="electrical-circuit-entry-load-fields">
                <label>Load kW
                  <input data-circuit-entry-draft-field="connectedKw" aria-label="Load kW new row" inputMode="decimal" maxLength={80} value={circuitEntryDraft.connectedKw}
                    onChange={(event) => setCircuitEntryDraft({ ...circuitEntryDraft, connectedKw: event.target.value })} />
                </label>
                <label>Load source reference
                  <input data-circuit-entry-draft-field="loadSourceReference" aria-label="Load source new row" maxLength={1000} value={circuitEntryDraft.loadSourceReference}
                    onChange={(event) => setCircuitEntryDraft({ ...circuitEntryDraft, loadSourceReference: event.target.value })} />
                </label>
              </div></td>
              <td><label>Way number
                <input data-circuit-entry-draft-field="wayNumber" aria-label="Way number new row" inputMode="numeric" maxLength={80} value={circuitEntryDraft.wayNumber}
                  onChange={(event) => setCircuitEntryDraft({ ...circuitEntryDraft, wayNumber: event.target.value })} />
              </label></td>
              <td><label>Phase
                <select data-circuit-entry-draft-field="phase" aria-label="Circuit phase new row" value={circuitEntryDraft.phase}
                  onChange={(event) => setCircuitEntryDraft({ ...circuitEntryDraft, phase: event.target.value as ElectricalCircuitEntryDraft["phase"] })}>
                  {CIRCUIT_PHASE_OPTIONS.map((phase) => <option key={phase} value={phase}>{phase}</option>)}
                </select>
              </label></td>
              <td><label className="electrical-circuit-entry-optional-run"><input type="checkbox" data-circuit-entry-draft-field="includeVoltageDrop" checked={circuitEntryDraft.includeVoltageDrop}
                onChange={(event) => setCircuitEntryDraft({ ...circuitEntryDraft, includeVoltageDrop: event.target.checked })} />Add a voltage-drop run</label>
                <div className="industry-actions">
                  <button type="button" onClick={saveCircuitEntryDraft}>Save circuit row</button>
                  <button type="button" onClick={() => { setCircuitEntryDraft(null); setCircuitEntryError(null); }}>Cancel</button>
                </div>
              </td>
            </tr>}
          </tbody>
        </table>
      </div>
      <div className="industry-actions"><button type="button" disabled={!!circuitEntryDraft || value.loads.length >= 500 || value.assignments.length >= 2000}
        onClick={() => { setCircuitEntryError(null); setCircuitEntryDraft({ circuitId: "", boardId: "", connectedKw: "", loadSourceReference: "", wayNumber: "", phase: "not stated", includeVoltageDrop: false }); }}>
        Add circuit row
      </button></div>
      {circuitEntryError && <p className="industry-error" role="alert" data-electrical-circuit-entry-error>{circuitEntryError}</p>}
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Voltage drop</legend>
      <p className="industry-note">Give the cable figure from its data sheet and the drop you allow. The result says whether the drop is inside the limit you entered. It does not say the cable is suitable.</p>
      {value.voltageRuns.map((run, index) => <fieldset key={index} id={prefix + "-vd-run-" + index}>
        <legend>Run {index + 1}</legend>
        <p className="industry-note">Use one source below to fill all five references, then edit an individual reference only when its source differs.</p>
        {textField("vd-" + index + "-shared-source", "Source for the figures on this run", voltageRunSourceReference(run), sourceReference => changeVoltage({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? withVoltageRunSourceReference(entry, sourceReference) : entry) }))}
        {textField("vd-" + index + "-circuit", "Circuit", run.circuitId, next => changeVoltage({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, circuitId: next } : entry) }))}
        {operandFields("vd-" + index + "-voltage", "Supply nominal voltage (V)", run.nominalVoltageV, next => changeVoltage({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, nominalVoltageV: next } : entry) }))}
        {operandFields("vd-" + index + "-current", "Load current (A)", run.loadCurrentA, next => changeVoltage({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, loadCurrentA: next } : entry) }))}
        {operandFields("vd-" + index + "-power-factor", "Power factor (typed, 0 to 1)", run.powerFactor, next => changeVoltage({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, powerFactor: next } : entry) }))}
        {(() => {
          const suggestion = scheduleCurrentSuggestion(run, value.loads);
          return suggestion.estimate ? <>
            <p className="industry-note" data-electrical-current-estimate>
              Calculated starting value: {Number(suggestion.estimate.currentA.toFixed(3))} A. {suggestion.estimate.formula}. Uses {suggestion.estimate.inputs.connectedKw.value} kW from {suggestion.loadSourceReference}, {suggestion.estimate.phase}, {suggestion.estimate.inputs.nominalVoltageV.value} V from {suggestion.estimate.inputs.nominalVoltageV.sourceReference}, and power factor {suggestion.estimate.inputs.powerFactor.value} from {suggestion.estimate.inputs.powerFactor.sourceReference}. This is calculated, not measured; the current field remains editable.
            </p>
            <button type="button" disabled={disabled} onClick={() => {
              const sourceReference = `Calculated from schedule ${suggestion.loadSourceReference}; voltage ${suggestion.estimate!.inputs.nominalVoltageV.sourceReference}; power factor ${suggestion.estimate!.inputs.powerFactor.sourceReference}`;
              changeVoltage({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index
                ? { ...entry, loadCurrentA: { value: Number(suggestion.estimate!.currentA.toFixed(3)).toString(), sourceReference } }
                : entry) });
            }}>Use calculated starting current</button>
          </> : <p className="industry-note" data-electrical-current-estimate>Calculated starting value unavailable: {suggestion.message}</p>;
        })()}
        {operandFields("vd-" + index + "-length", "Route length (m)", run.routeLengthM, next => changeVoltage({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, routeLengthM: next } : entry) }))}
        {operandFields("vd-" + index + "-mv", "Cable drop (mV per amp per metre)", run.cableMvPerAmpM, next => changeVoltage({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, cableMvPerAmpM: next } : entry) }))}
        {operandFields("vd-" + index + "-max", "Allowed drop (% of nominal)", run.maxDropPercent, next => changeVoltage({ ...value, voltageRuns: value.voltageRuns.map((entry, i) => i === index ? { ...entry, maxDropPercent: next } : entry) }))}
        <button type="button" onClick={() => changeVoltage({ ...value, voltageRuns: value.voltageRuns.filter((_, i) => i !== index) })}>Remove run {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.voltageRuns.length >= 200} onClick={() => changeVoltage({ ...value, voltageRuns: [...value.voltageRuns, createEmptyElectricalVoltageRun()] })}>Add voltage drop run</button></div>
      {voltageDropNotice && <p ref={voltageDropNoticeRef} tabIndex={-1} className="industry-error" role="alert" data-electrical-voltage-drop-error>Not calculated: {voltageDropNotice}</p>}
      <div className="industry-actions"><button type="button" disabled={disabled} onClick={calculateVoltageDrop}>Calculate voltage drop</button></div>
    </fieldset>

    <CableSizingSection value={value.cableSizing} disabled={disabled} jurisdiction={jurisdiction} onChange={(cableSizing) => onChange({ ...value, cableSizing })} />

    <fieldset disabled={disabled}>
      <legend>Load schedule</legend>
      <p className="industry-note">Demand is worked out only where every circuit on a board has a diversity factor you entered. Leave the factor blank if you do not have one: demand then shows as Unknown, not zero. Set each circuit phase from your schedule; an old imported file without phases stays not stated. A 3-phase load is divided evenly across L1, L2 and L3 for the connected-load estimate.</p>
      {value.loads.map((load, index) => {
        const diversity = load.diversityFactor ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Circuit load {index + 1}</legend>
          <div className="industry-fields">
            {textField(`load-${index}-circuit`, "Circuit", load.circuitId, next => change({ ...value, loads: value.loads.map((entry, i) => i === index ? { ...entry, circuitId: next } : entry) }))}
            {textField(`load-${index}-board`, "Board", load.boardId, next => change({ ...value, loads: value.loads.map((entry, i) => i === index ? { ...entry, boardId: next } : entry) }))}
            {selectField(`load-${index}-phase`, "Circuit phase", load.phase, CIRCUIT_PHASE_OPTIONS, phase => change({ ...value, loads: value.loads.map((entry, i) => i === index ? { ...entry, phase } : entry) }))}
          </div>
          {operandFields(`load-${index}-kw`, "Connected load (kW)", load.connectedKw, next => change({ ...value, loads: value.loads.map((entry, i) => i === index ? { ...entry, connectedKw: next } : entry) }))}
          {operandFields(`load-${index}-diversity`, "Diversity factor (0 to 1, optional)", diversity, next => change({ ...value, loads: value.loads.map((entry, i) => i === index ? { ...entry, diversityFactor: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, loads: value.loads.filter((_, i) => i !== index) })}>Remove circuit load {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.loads.length >= 500} onClick={() => change({ ...value, loads: [...value.loads, createEmptyElectricalLoad()] })}>Add circuit load</button></div>
      <LoadScheduleImportBox existingLoadSources={value.loads.map(row => row.connectedKw.sourceReference)} existingAssignmentCount={value.assignments.length} onImport={(loads, ways) => change({ ...value, loads: [...value.loads, ...loads.map(row => ({ ...createEmptyElectricalLoad(), ...row }))], assignments: [...value.assignments, ...ways.map(row => ({ ...createEmptyElectricalAssignment(), ...row }))] })} />
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Board ways and spares</legend>
      <p className="industry-note">List each board with its number of ways, then which circuit is on which way. The result shows the spare ways. It does not say how many spares are required.</p>
      {value.boards.map((board, index) => {
        const listedBoardIds = value.boards.map((entry, boardIndex) => boardIndex === index ? "" : entry.boardId.trim()).filter(Boolean);
        const currentFeedIsMissing = board.feedFromBoardId !== "" && !listedBoardIds.includes(board.feedFromBoardId);
        const feedBoardOptions = currentFeedIsMissing ? [...listedBoardIds, board.feedFromBoardId] : listedBoardIds;
        return <fieldset key={index}>
        <legend>Board {index + 1}</legend>
        <div className="industry-fields">
          {textField(`board-${index}-id`, "Board", board.boardId, next => change({ ...value, boards: value.boards.map((entry, i) => i === index ? { ...entry, boardId: next } : entry) }))}
          {textField(`board-${index}-ways`, "Total ways", board.totalWays, next => change({ ...value, boards: value.boards.map((entry, i) => i === index ? { ...entry, totalWays: next } : entry) }), "numeric")}
        </div>
        {textField(`board-${index}-ref`, "Source reference for the number of ways", board.sourceReference, next => change({ ...value, boards: value.boards.map((entry, i) => i === index ? { ...entry, sourceReference: next } : entry) }))}
        {operandFields(`board-${index}-phase-balance`, "Largest connected-phase imbalance limit (%, 0 to 100)", board.phaseBalanceThreshold, next => change({ ...value, boards: value.boards.map((entry, i) => i === index ? { ...entry, phaseBalanceThreshold: next } : entry) }))}
        <p className="industry-note">Optional. Enter your threshold and source. The worksheet compares (heaviest connected kW minus lightest) / heaviest x 100; it applies no standard threshold.</p>
        {selectField(`board-${index}-feed-type`, "Fed from", board.feedType, ["not stated", "supply", "board"] as const, feedType => change({
          ...value,
          boards: value.boards.map((entry, i) => i === index ? {
            ...entry,
            feedType,
            feedFromBoardId: feedType === "board" ? entry.feedFromBoardId : "",
            feedDiversityFactor: feedType === "board" ? entry.feedDiversityFactor : { value: "", sourceReference: "" },
            incomingSubmainDropV: feedType === "board" ? entry.incomingSubmainDropV : { value: "", sourceReference: "" },
          } : entry),
        }))}
        {board.feedType === "board" && <>
          <label htmlFor={`${prefix}-board-${index}-feed-board`}>Fed from board
            <select id={`${prefix}-board-${index}-feed-board`} value={board.feedFromBoardId} onChange={event => change({
              ...value,
              boards: value.boards.map((entry, i) => i === index ? { ...entry, feedFromBoardId: event.target.value } : entry),
            })}>
              <option value="">Choose a listed board</option>
              {feedBoardOptions.map((boardId) => <option value={boardId} key={boardId}>{boardId}</option>)}
            </select>
          </label>
          <p className="industry-note">This board's typed feed factor is applied to its rolled-up connected load at its parent board. The factor must come from your stated source; none is supplied by this worksheet.</p>
          {operandFields(`board-${index}-feed-diversity`, "Feed diversity factor (0 to 1, optional)", board.feedDiversityFactor, next => change({ ...value, boards: value.boards.map((entry, i) => i === index ? { ...entry, feedDiversityFactor: next } : entry) }))}
          {operandFields(`board-${index}-submain-drop`, "Incoming submain drop (V, optional)", board.incomingSubmainDropV, next => change({ ...value, boards: value.boards.map((entry, i) => i === index ? { ...entry, incomingSubmainDropV: next } : entry) }))}
          <p className="industry-note">Enter a zero or positive drop and its source when known. A blank drop is not treated as zero and prevents the full downstream total from being calculated.</p>
        </>}
        <button type="button" onClick={() => change({ ...value, boards: value.boards.filter((_, i) => i !== index) })}>Remove board {index + 1}</button>
      </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.boards.length >= 100} onClick={() => change({ ...value, boards: [...value.boards, createEmptyElectricalBoard()] })}>Add board</button></div>
      <CsvImportBox marker="board-import" legend="Import boards and their ways from a CSV" pasteLabel="Boards CSV (paste)" uploadLabel="Or upload a boards CSV file" buttonLabel="Import boards" maxChars={MAX_BOARD_IMPORT_CHARS} existingSources={value.boards.map(row => row.sourceReference)}
        note={`Columns: ${BOARD_IMPORT_COLUMNS.join(", ")}. One row is one board and its number of ways. A blank or non-whole count is refused, not read as zero. If any row is wrong nothing is imported. Each way count keeps its file and line as its source. This reads a table you supply: it applies no standard and no column alias.`}
        run={(text, fileName) => {
          const result = parseBoardCsv(text, { fileName, existingSources: value.boards.map(row => row.sourceReference) });
          if (!result.ok) return { ok: false, lines: result.problems };
          change({ ...value, boards: [...value.boards, ...result.boards.map(row => ({ ...createEmptyElectricalBoard(), ...row }))] });
          return { ok: true, lines: [result.sentence] };
        }} />
      {value.assignments.map((entry, index) => <fieldset key={index}>
        <legend>Circuit way {index + 1}</legend>
        <div className="industry-fields">
          {textField(`way-${index}-board`, "Board", entry.boardId, next => change({ ...value, assignments: value.assignments.map((row, i) => i === index ? { ...row, boardId: next } : row) }))}
          {textField(`way-${index}-circuit`, "Circuit", entry.circuitId, next => change({ ...value, assignments: value.assignments.map((row, i) => i === index ? { ...row, circuitId: next } : row) }))}
          {textField(`way-${index}-number`, "Way number", entry.wayNumber, next => change({ ...value, assignments: value.assignments.map((row, i) => i === index ? { ...row, wayNumber: next } : row) }), "numeric")}
          {selectField(`way-${index}-phase`, "Way phase", entry.phase, WAY_PHASE_OPTIONS, phase => change({ ...value, assignments: value.assignments.map((row, i) => i === index ? { ...row, phase } : row) }))}
          {textField(`way-${index}-device`, "Way equipment device", entry.deviceId, deviceId => change({ ...value, assignments: value.assignments.map((row, i) => i === index ? { ...row, deviceId } : row) }))}
          {textField(`way-${index}-revision`, "Equipment revision", entry.equipmentRevision, equipmentRevision => change({ ...value, assignments: value.assignments.map((row, i) => i === index ? { ...row, equipmentRevision } : row) }))}
        </div>
        {operandFields(`way-${index}-rating`, "Equipment rating (A, with source)", entry.equipmentRatingA ?? { value: "", sourceReference: "" }, equipmentRatingA => change({ ...value, assignments: value.assignments.map((row, i) => i === index ? { ...row, equipmentRatingA } : row) }))}
        <button type="button" onClick={() => change({ ...value, assignments: value.assignments.filter((_, i) => i !== index) })}>Remove circuit way {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.assignments.length >= 2000} onClick={() => change({ ...value, assignments: [...value.assignments, createEmptyElectricalAssignment()] })}>Add circuit way</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Lighting</legend>
      <p className="industry-note">Average light level by the lumen method: fixtures x light output x utilisation factor x maintenance factor, divided by the room area. Enter each fixture and its light output from the supplied data. Leave a factor blank if you do not have it: the result then shows Unknown, not a guess. This is an average over the room, not a layout. You can compare it with an average lux value and tolerance you supply; it does not take or calibrate a measurement.</p>
      {value.fixtureTable ? <fieldset>
        <legend>Supplied fixture table</legend>
        <p className="industry-note">Enter the id, revision and source from your fixture table. The CSV reader accepts only the named columns below and keeps each lumen value tied to its file and line. This does not check measured illuminance or approve the table.</p>
        {textField("lighting-fixture-table-id", "Table id", value.fixtureTable.tableId, tableId => change({ ...value, fixtureTable: { ...value.fixtureTable!, tableId } }))}
        {textField("lighting-fixture-table-revision", "Table revision", value.fixtureTable.revision, revision => change({ ...value, fixtureTable: { ...value.fixtureTable!, revision } }))}
        {textField("lighting-fixture-table-source", "Table source", value.fixtureTable.sourceReference, sourceReference => change({ ...value, fixtureTable: { ...value.fixtureTable!, sourceReference } }))}
        <CsvImportBox marker="lighting-fixture-import" legend="Import fixture types from your table" pasteLabel="Fixture table CSV (paste)" uploadLabel="Or upload a fixture table CSV" buttonLabel="Import fixture types" maxChars={MAX_LIGHTING_FIXTURE_IMPORT_CHARS} existingSources={value.fixtureTypes.map(type => type.luminousFluxLm.sourceReference)}
          note={`Required columns: ${LIGHTING_FIXTURE_IMPORT_COLUMNS.join(", ")}. Lumens must be positive whole numbers from 1 to 10,000,000. This replaces the current fixture type list only after every row passes; no catalogue values or column aliases are built in.`}
          run={(text, fileName) => {
            const result = parseLightingFixtureCsv(text, {
              fileName,
              tableId: value.fixtureTable!.tableId,
              revision: value.fixtureTable!.revision,
              sourceReference: value.fixtureTable!.sourceReference,
            });
            if (!result.ok) return { ok: false, lines: result.problems };
            change({
              ...value,
              fixtureTable: result.fixtureTable,
              fixtureTypes: result.fixtureTypes.map((type) => ({
                ...createEmptyElectricalFixtureType(),
                fixtureTypeId: type.fixtureTypeId,
                luminousFluxLm: type.luminousFluxLm,
              })),
            });
            return { ok: true, lines: [result.sentence] };
          }} />
        <button type="button" onClick={() => change({ ...value, fixtureTable: null })}>Remove supplied fixture table</button>
      </fieldset> : <div className="industry-actions"><button type="button" onClick={() => change({ ...value, fixtureTable: createEmptyElectricalLightingFixtureTable() })}>Add supplied fixture table</button></div>}
      {value.fixtureTypes.map((type, index) => <fieldset key={index}>
        <legend>Fixture type {index + 1}</legend>
        {textField(`ft-${index}-id`, "Fixture type", type.fixtureTypeId, next => change({ ...value, fixtureTypes: value.fixtureTypes.map((entry, i) => i === index ? { ...entry, fixtureTypeId: next } : entry) }))}
        {operandFields(`ft-${index}-lm`, "Light output (lumens)", type.luminousFluxLm, next => change({ ...value, fixtureTypes: value.fixtureTypes.map((entry, i) => i === index ? { ...entry, luminousFluxLm: next } : entry) }))}
        <button type="button" onClick={() => change({ ...value, fixtureTypes: value.fixtureTypes.filter((_, i) => i !== index) })}>Remove fixture type {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.fixtureTypes.length >= 100} onClick={() => change({ ...value, fixtureTypes: [...value.fixtureTypes, createEmptyElectricalFixtureType()] })}>Add fixture type</button></div>
      {value.rooms.map((room, index) => {
        const uf = room.utilisationFactor ?? { value: "", sourceReference: "" };
        const mf = room.maintenanceFactor ?? { value: "", sourceReference: "" };
        const measured = room.measuredAverageLux ?? { value: "", sourceReference: "" };
        const tolerance = room.referenceToleranceLux ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Room {index + 1}</legend>
          <div className="industry-fields">
            {textField(`room-${index}-id`, "Room", room.roomId, next => change({ ...value, rooms: value.rooms.map((entry, i) => i === index ? { ...entry, roomId: next } : entry) }))}
            {textField(`room-${index}-type`, "Fixture type used", room.fixtureTypeId, next => change({ ...value, rooms: value.rooms.map((entry, i) => i === index ? { ...entry, fixtureTypeId: next } : entry) }))}
            {textField(`room-${index}-count`, "Number of fixtures", room.fixtureCount, next => change({ ...value, rooms: value.rooms.map((entry, i) => i === index ? { ...entry, fixtureCount: next } : entry) }), "numeric")}
          </div>
          {operandFields(`room-${index}-area`, "Room area (m2)", room.areaM2, next => change({ ...value, rooms: value.rooms.map((entry, i) => i === index ? { ...entry, areaM2: next } : entry) }))}
          {operandFields(`room-${index}-target`, "Target (lux)", room.targetLux, next => change({ ...value, rooms: value.rooms.map((entry, i) => i === index ? { ...entry, targetLux: next } : entry) }))}
          {operandFields(`room-${index}-uf`, "Utilisation factor (0 to 1, optional)", uf, next => change({ ...value, rooms: value.rooms.map((entry, i) => i === index ? { ...entry, utilisationFactor: next } : entry) }))}
          {operandFields(`room-${index}-mf`, "Maintenance factor (0 to 1, optional)", mf, next => change({ ...value, rooms: value.rooms.map((entry, i) => i === index ? { ...entry, maintenanceFactor: next } : entry) }))}
          <p className="industry-note">Optional comparison with an average illuminance value you supply. Enter both values with sources; this does not take or calibrate a measurement.</p>
          {operandFields(`room-${index}-measured-average`, "Supplied measured average (lux)", measured, next => change({ ...value, rooms: value.rooms.map((entry, i) => i === index ? { ...entry, measuredAverageLux: next } : entry) }))}
          {operandFields(`room-${index}-reference-tolerance`, "Supplied reference tolerance (lux)", tolerance, next => change({ ...value, rooms: value.rooms.map((entry, i) => i === index ? { ...entry, referenceToleranceLux: next } : entry) }))}
          <button type="button" onClick={() => change({ ...value, rooms: value.rooms.filter((_, i) => i !== index) })}>Remove room {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.rooms.length >= 500} onClick={() => change({ ...value, rooms: [...value.rooms, createEmptyElectricalRoom()] })}>Add room</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Protection</legend>
      <p className="industry-note">Compares the figures you enter with each other: each device rated at or above the circuit design current and at or below the cable capacity, a breaking capacity at least equal to the fault level you state, and a downstream device rated below the one upstream of it. It does not read time-current curves or prove discrimination.</p>
      {value.protectionCircuits.map((entry, index) => <fieldset key={index}>
        <legend>Protected circuit {index + 1}</legend>
        {textField(`pc-${index}-id`, "Circuit", entry.circuitId, next => change({ ...value, protectionCircuits: value.protectionCircuits.map((row, i) => i === index ? { ...row, circuitId: next } : row) }))}
        {operandFields(`pc-${index}-design`, "Design current (A)", entry.designCurrentA, next => change({ ...value, protectionCircuits: value.protectionCircuits.map((row, i) => i === index ? { ...row, designCurrentA: next } : row) }))}
        {operandFields(`pc-${index}-cable`, "Cable capacity (A)", entry.cableCapacityA, next => change({ ...value, protectionCircuits: value.protectionCircuits.map((row, i) => i === index ? { ...row, cableCapacityA: next } : row) }))}
        {operandFields(`pc-${index}-fault`, "Fault level (kA)", entry.prospectiveFaultKa, next => change({ ...value, protectionCircuits: value.protectionCircuits.map((row, i) => i === index ? { ...row, prospectiveFaultKa: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, protectionCircuits: value.protectionCircuits.filter((_, i) => i !== index) })}>Remove protected circuit {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.protectionCircuits.length >= 500} onClick={() => change({ ...value, protectionCircuits: [...value.protectionCircuits, createEmptyElectricalProtectionCircuit()] })}>Add protected circuit</button></div>
      {value.protectionDevices.map((entry, index) => <fieldset key={index}>
        <legend>Device {index + 1}</legend>
        <div className="industry-fields">
          {textField(`pd-${index}-id`, "Device", entry.deviceId, next => change({ ...value, protectionDevices: value.protectionDevices.map((row, i) => i === index ? { ...row, deviceId: next } : row) }))}
          {textField(`pd-${index}-circuit`, "Protects circuit", entry.circuitId, next => change({ ...value, protectionDevices: value.protectionDevices.map((row, i) => i === index ? { ...row, circuitId: next } : row) }))}
          {textField(`pd-${index}-up`, "Upstream device (blank if none)", entry.upstreamDeviceId, next => change({ ...value, protectionDevices: value.protectionDevices.map((row, i) => i === index ? { ...row, upstreamDeviceId: next } : row) }))}
        </div>
        {operandFields(`pd-${index}-rating`, "Rating (A)", entry.ratingA, next => change({ ...value, protectionDevices: value.protectionDevices.map((row, i) => i === index ? { ...row, ratingA: next } : row) }))}
        {operandFields(`pd-${index}-break`, "Breaking capacity (kA)", entry.breakingCapacityKa, next => change({ ...value, protectionDevices: value.protectionDevices.map((row, i) => i === index ? { ...row, breakingCapacityKa: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, protectionDevices: value.protectionDevices.filter((_, i) => i !== index) })}>Remove device {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.protectionDevices.length >= 500} onClick={() => change({ ...value, protectionDevices: [...value.protectionDevices, createEmptyElectricalProtectionDevice()] })}>Add device</button></div>
      <p className="industry-note">The fault-level values above are supplied assumptions. Attach their set id, revision and source before treating a comparison as version-bound. Recalculation snapshots the set together with each circuit fault value and source; edits make the last result stale.</p>
      {value.protectionFaultAssumptionSet === null ? <div className="industry-actions">
        <button type="button" onClick={() => change({ ...value, protectionFaultAssumptionSet: createEmptyElectricalProtectionFaultAssumptionSet() })}>Add supplied fault assumption set</button>
      </div> : <ProtectionFaultAssumptionSetEditor value={value.protectionFaultAssumptionSet} onChange={protectionFaultAssumptionSet => change({ ...value, protectionFaultAssumptionSet })} />}
      <p className="industry-note">A supplied curve table is recorded by its id and revision and linked to device ids. Curve points and source references are retained as supplied; this check does not analyze curve shape, discrimination, back-up, or device selection.</p>
      {value.protectionCurveTable === null ? <div className="industry-actions">
        <button type="button" onClick={() => change({ ...value, protectionCurveTable: createEmptyElectricalProtectionCurveTable() })}>Add supplied curve table</button>
      </div> : <ProtectionCurveTableEditor value={value.protectionCurveTable} onChange={protectionCurveTable => change({ ...value, protectionCurveTable })} />}
    </fieldset>
    {protectionCurveStale && value.protectionCurveLastUsed && <p className="industry-error" role="status" data-electrical-protection-curve-stale>
      The protection curve data changed after the last calculation. Last used table {value.protectionCurveLastUsed.tableId}, revision {value.protectionCurveLastUsed.revision}; current table {value.protectionCurveTable?.tableId.trim() || "removed"}, revision {value.protectionCurveTable?.revision.trim() || "not stated"}. Recalculate to record the current table revision.
    </p>}
    {protectionFaultAssumptionStale && value.protectionFaultAssumptionLastUsed && <p className="industry-error" role="status" data-electrical-protection-fault-assumption-stale>
      The fault assumption set or a circuit fault value changed after the last calculation. Last used set {value.protectionFaultAssumptionLastUsed.setId}, revision {value.protectionFaultAssumptionLastUsed.revision}; current set {value.protectionFaultAssumptionSet?.setId.trim() || "removed"}, revision {value.protectionFaultAssumptionSet?.revision.trim() || "not stated"}. Recalculate to record the current supplied assumptions.
    </p>}

    <fieldset disabled={disabled}>
      <legend>Earthing and bonding</legend>
      <p className="industry-note">Compares supplied conductor sizes, electrode resistance and bond lists. Link each criterion to a document id, revision and source reference. Review status, reviewer reference and date are user-entered; X-Ray does not read the document or verify a qualified review. It selects no conductor and designs no earthing.</p>
      {value.earthingCriteriaDocuments.map((entry, index) => <fieldset key={`${entry.documentId}-${index}`}>
        <legend>Design criteria document {index + 1}</legend>
        <div className="industry-fields">
          {textField(`ecd-${index}-id`, "Document id", entry.documentId, next => change({ ...value, earthingCriteriaDocuments: value.earthingCriteriaDocuments.map((row, i) => i === index ? { ...row, documentId: next } : row) }))}
          {textField(`ecd-${index}-title`, "Document title", entry.title, next => change({ ...value, earthingCriteriaDocuments: value.earthingCriteriaDocuments.map((row, i) => i === index ? { ...row, title: next } : row) }))}
          {textField(`ecd-${index}-revision`, "Revision", entry.revision, next => change({ ...value, earthingCriteriaDocuments: value.earthingCriteriaDocuments.map((row, i) => i === index ? { ...row, revision: next } : row) }))}
          {textField(`ecd-${index}-source`, "Page, section or source reference", entry.sourceReference, next => change({ ...value, earthingCriteriaDocuments: value.earthingCriteriaDocuments.map((row, i) => i === index ? { ...row, sourceReference: next } : row) }))}
          <label htmlFor={`${prefix}-ecd-${index}-review-status`}>Reported review status<select id={`${prefix}-ecd-${index}-review-status`} aria-label="Reported review status" value={entry.reviewStatus} onChange={event => change({ ...value, earthingCriteriaDocuments: value.earthingCriteriaDocuments.map((row, i) => i === index ? { ...row, reviewStatus: event.target.value as typeof row.reviewStatus } : row) })}>
            <option value="not-reviewed">Not reviewed</option>
            <option value="reviewed">User reports reviewed</option>
          </select></label>
          {textField(`ecd-${index}-reviewer`, "Reviewer reference", entry.reviewerReference, next => change({ ...value, earthingCriteriaDocuments: value.earthingCriteriaDocuments.map((row, i) => i === index ? { ...row, reviewerReference: next } : row) }))}
          {textField(`ecd-${index}-review-date`, "Review date (YYYY-MM-DD)", entry.reviewedOn, next => change({ ...value, earthingCriteriaDocuments: value.earthingCriteriaDocuments.map((row, i) => i === index ? { ...row, reviewedOn: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, earthingCriteriaDocuments: value.earthingCriteriaDocuments.filter((_, i) => i !== index) })}>Remove criteria document {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.earthingCriteriaDocuments.length >= 500} onClick={() => change({ ...value, earthingCriteriaDocuments: [...value.earthingCriteriaDocuments, createEmptyElectricalEarthingCriteriaDocument()] })}>Add design criteria document</button></div>
      {value.earthingCircuits.map((entry, index) => {
        const conductor = entry.protectiveConductorMm2 ?? { value: "", sourceReference: "" };
        return <fieldset key={index}>
          <legend>Earthed circuit {index + 1}</legend>
          {textField(`ec-${index}-id`, "Circuit", entry.circuitId, next => change({ ...value, earthingCircuits: value.earthingCircuits.map((row, i) => i === index ? { ...row, circuitId: next } : row) }))}
          {textField(`ec-${index}-conductor`, "Conductor id", entry.conductorId, next => change({ ...value, earthingCircuits: value.earthingCircuits.map((row, i) => i === index ? { ...row, conductorId: next } : row) }))}
          <label htmlFor={`${prefix}-ec-${index}-criteria`}>Criteria document for conductor minimum<select id={`${prefix}-ec-${index}-criteria`} aria-label="Criteria document for conductor minimum" value={entry.criteriaDocumentId ?? ""} onChange={event => change({ ...value, earthingCircuits: value.earthingCircuits.map((row, i) => i === index ? { ...row, criteriaDocumentId: event.target.value } : row) })}>
            <option value="">Choose a criteria document</option>
            {value.earthingCriteriaDocuments.filter(document => document.documentId.trim()).map((document, documentIndex) => <option key={`${document.documentId}-${documentIndex}`} value={document.documentId}>{document.documentId} rev {document.revision.trim() || "not stated"} - {document.title.trim() || "untitled"}</option>)}
          </select></label>
          {operandFields(`ec-${index}-min`, "Required minimum (mm2)", entry.requiredMinimumMm2, next => change({ ...value, earthingCircuits: value.earthingCircuits.map((row, i) => i === index ? { ...row, requiredMinimumMm2: next } : row) }))}
          {operandFields(`ec-${index}-size`, "Protective conductor installed (mm2, optional)", conductor, next => change({ ...value, earthingCircuits: value.earthingCircuits.map((row, i) => i === index ? { ...row, protectiveConductorMm2: next } : row) }))}
          <button type="button" onClick={() => change({ ...value, earthingCircuits: value.earthingCircuits.filter((_, i) => i !== index) })}>Remove earthed circuit {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.earthingCircuits.length >= 500} onClick={() => change({ ...value, earthingCircuits: [...value.earthingCircuits, createEmptyElectricalEarthingCircuit()] })}>Add earthed circuit</button></div>
      <p className="industry-note">Link each test-point expected criterion to a design criteria document as well as a named conductor. A test point stores supplied criteria only; it records no measurement and does not judge a result.</p>
      {value.earthingTestPoints.map((entry, index) => <fieldset key={index}>
        <legend>Test point {index + 1}</legend>
        <div className="industry-fields">
          {textField(`ep-${index}-id`, "Test point id", entry.testPointId, next => change({ ...value, earthingTestPoints: value.earthingTestPoints.map((row, i) => i === index ? { ...row, testPointId: next } : row) }))}
          {textField(`ep-${index}-location`, "Location", entry.location, next => change({ ...value, earthingTestPoints: value.earthingTestPoints.map((row, i) => i === index ? { ...row, location: next } : row) }))}
          <label htmlFor={`${prefix}-ep-${index}-conductor`}>Linked conductor<select id={`${prefix}-ep-${index}-conductor`} aria-label="Linked conductor" value={entry.conductorId} onChange={event => change({ ...value, earthingTestPoints: value.earthingTestPoints.map((row, i) => i === index ? { ...row, conductorId: event.target.value } : row) })}>
            <option value="">Choose a conductor</option>
            {[...new Set(value.earthingCircuits.map(row => row.conductorId.trim()).filter(Boolean))].map(id => <option key={id} value={id}>{id}</option>)}
          </select></label>
          <label htmlFor={`${prefix}-ep-${index}-criteria`}>Criteria document for expected value<select id={`${prefix}-ep-${index}-criteria`} aria-label="Criteria document for expected value" value={entry.criteriaDocumentId ?? ""} onChange={event => change({ ...value, earthingTestPoints: value.earthingTestPoints.map((row, i) => i === index ? { ...row, criteriaDocumentId: event.target.value } : row) })}>
            <option value="">Choose a criteria document</option>
            {value.earthingCriteriaDocuments.filter(document => document.documentId.trim()).map((document, documentIndex) => <option key={`${document.documentId}-${documentIndex}`} value={document.documentId}>{document.documentId} rev {document.revision.trim() || "not stated"} - {document.title.trim() || "untitled"}</option>)}
          </select></label>
          {textField(`ep-${index}-unit`, "Expected value unit", entry.unit, next => change({ ...value, earthingTestPoints: value.earthingTestPoints.map((row, i) => i === index ? { ...row, unit: next } : row) }))}
        </div>
        {operandFields(`ep-${index}-expected`, "Expected value", entry.expectedValue, next => change({ ...value, earthingTestPoints: value.earthingTestPoints.map((row, i) => i === index ? { ...row, expectedValue: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, earthingTestPoints: value.earthingTestPoints.filter((_, i) => i !== index) })}>Remove test point {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.earthingTestPoints.length >= 1000} onClick={() => change({ ...value, earthingTestPoints: [...value.earthingTestPoints, createEmptyElectricalEarthingTestPoint()] })}>Add test point</button></div>
      {value.electrodes.map((entry, index) => <fieldset key={index}>
        <legend>Electrode {index + 1}</legend>
        {textField(`el-${index}-id`, "Electrode", entry.electrodeId, next => change({ ...value, electrodes: value.electrodes.map((row, i) => i === index ? { ...row, electrodeId: next } : row) }))}
        <label htmlFor={`${prefix}-el-${index}-criteria`}>Criteria document for limit<select id={`${prefix}-el-${index}-criteria`} aria-label="Criteria document for limit" value={entry.criteriaDocumentId ?? ""} onChange={event => change({ ...value, electrodes: value.electrodes.map((row, i) => i === index ? { ...row, criteriaDocumentId: event.target.value } : row) })}>
          <option value="">Choose a criteria document</option>
          {value.earthingCriteriaDocuments.filter(document => document.documentId.trim()).map((document, documentIndex) => <option key={`${document.documentId}-${documentIndex}`} value={document.documentId}>{document.documentId} rev {document.revision.trim() || "not stated"} - {document.title.trim() || "untitled"}</option>)}
        </select></label>
        {operandFields(`el-${index}-res`, "Resistance (ohm)", entry.resistanceOhm, next => change({ ...value, electrodes: value.electrodes.map((row, i) => i === index ? { ...row, resistanceOhm: next } : row) }))}
        {operandFields(`el-${index}-lim`, "Limit (ohm)", entry.limitOhm, next => change({ ...value, electrodes: value.electrodes.map((row, i) => i === index ? { ...row, limitOhm: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, electrodes: value.electrodes.filter((_, i) => i !== index) })}>Remove electrode {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.electrodes.length >= 100} onClick={() => change({ ...value, electrodes: [...value.electrodes, createEmptyElectricalElectrode()] })}>Add electrode</button></div>
      {value.requiredBonds.map((entry, index) => <div className="industry-fields" key={`rb-${index}`}>
        {textField(`rb-${index}`, `Required bond ${index + 1}`, entry.name, next => change({ ...value, requiredBonds: value.requiredBonds.map((row, i) => i === index ? { ...row, name: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, requiredBonds: value.requiredBonds.filter((_, i) => i !== index) })}>Remove required bond {index + 1}</button>
      </div>)}
      <div className="industry-actions"><button type="button" disabled={value.requiredBonds.length >= 200} onClick={() => change({ ...value, requiredBonds: [...value.requiredBonds, createEmptyElectricalBond()] })}>Add required bond</button></div>
      {value.recordedBonds.map((entry, index) => <div className="industry-fields" key={`cb-${index}`}>
        {textField(`cb-${index}`, `Recorded bond ${index + 1}`, entry.name, next => change({ ...value, recordedBonds: value.recordedBonds.map((row, i) => i === index ? { ...row, name: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, recordedBonds: value.recordedBonds.filter((_, i) => i !== index) })}>Remove recorded bond {index + 1}</button>
      </div>)}
      <div className="industry-actions"><button type="button" disabled={value.recordedBonds.length >= 200} onClick={() => change({ ...value, recordedBonds: [...value.recordedBonds, createEmptyElectricalBond()] })}>Add recorded bond</button></div>
    </fieldset>

    <fieldset disabled={disabled}>
      <legend>Test records and handover</legend>
      <p className="industry-note">List each test that is required on each circuit with the pass limit you set, then record the results with the instrument used. A result counts only if it is inside your limit, in the same unit (units are never converted) and measured with an instrument whose calibration was in date on the test day. Where a test has several results, the latest test date is judged. Dates are written YYYY-MM-DD.</p>
      {value.testRequirements.map((entry, index) => <fieldset key={index}>
        <legend>Required test {index + 1}</legend>
        <div className="industry-fields">
          {textField(`tr-${index}-circuit`, "Circuit", entry.circuitId, next => change({ ...value, testRequirements: value.testRequirements.map((row, i) => i === index ? { ...row, circuitId: next } : row) }))}
          {textField(`tr-${index}-type`, "Test", entry.testType, next => change({ ...value, testRequirements: value.testRequirements.map((row, i) => i === index ? { ...row, testType: next } : row) }))}
          <label htmlFor={`${prefix}-tr-${index}-direction`}>Result must be<select aria-label="Result must be" id={`${prefix}-tr-${index}-direction`} value={entry.direction} onChange={event => change({ ...value, testRequirements: value.testRequirements.map((row, i) => i === index ? { ...row, direction: event.target.value === "at-most" ? "at-most" : "at-least" } : row) })}><option value="at-least">At least the limit</option><option value="at-most">At most the limit</option></select></label>
          {textField(`tr-${index}-unit`, "Unit", entry.unit, next => change({ ...value, testRequirements: value.testRequirements.map((row, i) => i === index ? { ...row, unit: next } : row) }))}
        </div>
        {operandFields(`tr-${index}-limit`, "Limit", entry.limit, next => change({ ...value, testRequirements: value.testRequirements.map((row, i) => i === index ? { ...row, limit: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, testRequirements: value.testRequirements.filter((_, i) => i !== index) })}>Remove required test {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.testRequirements.length >= 1000} onClick={() => change({ ...value, testRequirements: [...value.testRequirements, createEmptyElectricalTestRequirement()] })}>Add required test</button></div>
      {value.testResults.map((entry, index) => <fieldset key={index}>
        <legend>Test result {index + 1}</legend>
        <div className="industry-fields">
          {textField(`rs-${index}-id`, "Result", entry.resultId, next => change({ ...value, testResults: value.testResults.map((row, i) => i === index ? { ...row, resultId: next } : row) }))}
          {textField(`rs-${index}-circuit`, "Result circuit", entry.circuitId, next => change({ ...value, testResults: value.testResults.map((row, i) => i === index ? { ...row, circuitId: next } : row) }))}
          {textField(`rs-${index}-type`, "Result test", entry.testType, next => change({ ...value, testResults: value.testResults.map((row, i) => i === index ? { ...row, testType: next } : row) }))}
          {textField(`rs-${index}-measured`, "Measured value", entry.measured, next => change({ ...value, testResults: value.testResults.map((row, i) => i === index ? { ...row, measured: next } : row) }), "numeric")}
          {textField(`rs-${index}-unit`, "Measured unit", entry.unit, next => change({ ...value, testResults: value.testResults.map((row, i) => i === index ? { ...row, unit: next } : row) }))}
          {textField(`rs-${index}-date`, "Test date (YYYY-MM-DD)", entry.testedOn, next => change({ ...value, testResults: value.testResults.map((row, i) => i === index ? { ...row, testedOn: next } : row) }))}
          {textField(`rs-${index}-by`, "Tested by", entry.testedBy, next => change({ ...value, testResults: value.testResults.map((row, i) => i === index ? { ...row, testedBy: next } : row) }))}
          {textField(`rs-${index}-instrument`, "Instrument used", entry.instrumentId, next => change({ ...value, testResults: value.testResults.map((row, i) => i === index ? { ...row, instrumentId: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, testResults: value.testResults.filter((_, i) => i !== index) })}>Remove test result {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.testResults.length >= 2000} onClick={() => change({ ...value, testResults: [...value.testResults, createEmptyElectricalTestResult()] })}>Add test result</button></div>
      <TestResultImportBox existingResultIds={value.testResults.map(row => row.resultId)} existingSources={value.testResults.map(row => row.sourceReference ?? "")} onImport={rows => change({ ...value, testResults: [...value.testResults, ...rows.map(row => ({ ...createEmptyElectricalTestResult(), ...row }))] })} />
      {value.testInstruments.map((entry, index) => <fieldset key={index}>
        <legend>Instrument {index + 1}</legend>
        <div className="industry-fields">
          {textField(`in-${index}-id`, "Instrument", entry.instrumentId, next => change({ ...value, testInstruments: value.testInstruments.map((row, i) => i === index ? { ...row, instrumentId: next } : row) }))}
          {textField(`in-${index}-due`, "Calibration due (YYYY-MM-DD)", entry.calibrationDueOn, next => change({ ...value, testInstruments: value.testInstruments.map((row, i) => i === index ? { ...row, calibrationDueOn: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, testInstruments: value.testInstruments.filter((_, i) => i !== index) })}>Remove instrument {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.testInstruments.length >= 100} onClick={() => change({ ...value, testInstruments: [...value.testInstruments, createEmptyElectricalTestInstrument()] })}>Add instrument</button></div>
    </fieldset>
    <fieldset disabled={disabled}>
      <legend>Solar, battery and EV charging</legend>
      <p className="industry-note">Compares the figures you enter with each other. A string voltage is the number of modules in series times the module voltage you give for the coldest temperature you expect. Charger load needs a simultaneity: without one it shows as Unknown, not the full rating. It is not a design and not a yield estimate.</p>
      {value.energyInverters.map((entry, index) => <fieldset key={index}>
        <legend>Inverter {index + 1}</legend>
        {textField(`inv-${index}-id`, "Inverter", entry.inverterId, next => change({ ...value, energyInverters: value.energyInverters.map((row, i) => i === index ? { ...row, inverterId: next } : row) }))}
        {operandFields(`inv-${index}-v`, "Maximum DC voltage (V)", entry.maxDcInputV, next => change({ ...value, energyInverters: value.energyInverters.map((row, i) => i === index ? { ...row, maxDcInputV: next } : row) }))}
        {operandFields(`inv-${index}-dc`, "Maximum DC power (kW)", entry.maxDcInputKw, next => change({ ...value, energyInverters: value.energyInverters.map((row, i) => i === index ? { ...row, maxDcInputKw: next } : row) }))}
        {operandFields(`inv-${index}-ac`, "AC rating (kW)", entry.acRatedKw, next => change({ ...value, energyInverters: value.energyInverters.map((row, i) => i === index ? { ...row, acRatedKw: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, energyInverters: value.energyInverters.filter((_, i) => i !== index) })}>Remove inverter {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.energyInverters.length >= 100} onClick={() => change({ ...value, energyInverters: [...value.energyInverters, createEmptyElectricalInverter()] })}>Add inverter</button></div>
      {value.energyStrings.map((entry, index) => <fieldset key={index}>
        <legend>String {index + 1}</legend>
        <div className="industry-fields">
          {textField(`str-${index}-id`, "String", entry.stringId, next => change({ ...value, energyStrings: value.energyStrings.map((row, i) => i === index ? { ...row, stringId: next } : row) }))}
          {textField(`str-${index}-inv`, "Connected to inverter", entry.inverterId, next => change({ ...value, energyStrings: value.energyStrings.map((row, i) => i === index ? { ...row, inverterId: next } : row) }))}
          {textField(`str-${index}-n`, "Modules in series", entry.modulesInSeries, next => change({ ...value, energyStrings: value.energyStrings.map((row, i) => i === index ? { ...row, modulesInSeries: next } : row) }), "numeric")}
        </div>
        {operandFields(`str-${index}-w`, "Module power (W)", entry.modulePowerW, next => change({ ...value, energyStrings: value.energyStrings.map((row, i) => i === index ? { ...row, modulePowerW: next } : row) }))}
        {operandFields(`str-${index}-voc`, "Module voltage at the coldest temperature (V)", entry.moduleVocAtColdestV, next => change({ ...value, energyStrings: value.energyStrings.map((row, i) => i === index ? { ...row, moduleVocAtColdestV: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, energyStrings: value.energyStrings.filter((_, i) => i !== index) })}>Remove string {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.energyStrings.length >= 500} onClick={() => change({ ...value, energyStrings: [...value.energyStrings, createEmptyElectricalString()] })}>Add string</button></div>
      {value.energyBatteries.map((entry, index) => <fieldset key={index}>
        <legend>Battery {index + 1}</legend>
        {textField(`bat-${index}-id`, "Battery", entry.batteryId, next => change({ ...value, energyBatteries: value.energyBatteries.map((row, i) => i === index ? { ...row, batteryId: next } : row) }))}
        {operandFields(`bat-${index}-cap`, "Nominal capacity (kWh)", entry.nominalCapacityKwh, next => change({ ...value, energyBatteries: value.energyBatteries.map((row, i) => i === index ? { ...row, nominalCapacityKwh: next } : row) }))}
        {operandFields(`bat-${index}-use`, "Usable fraction (0 to 1)", entry.usableFraction, next => change({ ...value, energyBatteries: value.energyBatteries.map((row, i) => i === index ? { ...row, usableFraction: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, energyBatteries: value.energyBatteries.filter((_, i) => i !== index) })}>Remove battery {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.energyBatteries.length >= 100} onClick={() => change({ ...value, energyBatteries: [...value.energyBatteries, createEmptyElectricalBattery()] })}>Add battery</button></div>
      {value.energyChargers.map((entry, index) => <fieldset key={index}>
        <legend>EV charger {index + 1}</legend>
        {textField(`chg-${index}-id`, "Charger", entry.chargerId, next => change({ ...value, energyChargers: value.energyChargers.map((row, i) => i === index ? { ...row, chargerId: next } : row) }))}
        {operandFields(`chg-${index}-kw`, "Charger rating (kW)", entry.ratedKw, next => change({ ...value, energyChargers: value.energyChargers.map((row, i) => i === index ? { ...row, ratedKw: next } : row) }))}
        <button type="button" onClick={() => change({ ...value, energyChargers: value.energyChargers.filter((_, i) => i !== index) })}>Remove EV charger {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.energyChargers.length >= 200} onClick={() => change({ ...value, energyChargers: [...value.energyChargers, createEmptyElectricalCharger()] })}>Add EV charger</button></div>
      {operandFields("chg-supply", "Supply available to the chargers (kW, optional)", value.chargerSupplyKw, next => change({ ...value, chargerSupplyKw: next }))}
      {operandFields("chg-simul", "Share of charger rating running at once (0 to 1, optional)", value.chargerSimultaneity, next => change({ ...value, chargerSimultaneity: next }))}
    </fieldset>

    <fieldset disabled={disabled} data-electrical-circuit-identity>
      <legend>Circuit identity</legend>
      <p className="industry-note">List your circuits once, with the board each belongs to. Then list each drawing and schedule with its revision, and the circuit ids it mentions with the board it shows them on. Add an alias only for the specific listed document that uses a different id for a listed circuit. Alias matches are entered by you, need a source reference and never change the original mention. Renaming a listed circuit updates stored alias targets and typed mentions; CSV-imported mentions keep their original file and line.</p>
      {value.identityCircuits.map((entry, index) => {
        const setCircuit = (patch: Partial<typeof entry>) => change({ ...value, identityCircuits: value.identityCircuits.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Listed circuit {index + 1}</legend>
          <div className="industry-fields">
            <div className="industry-field-with-feedback">
              <label htmlFor={`${prefix}-ic-${index}-id`}>Listed circuit<input id={`${prefix}-ic-${index}-id`} aria-invalid={circuitRenameMessage?.index === index || undefined} aria-describedby={circuitRenameMessage?.index === index ? `${prefix}-ic-${index}-error` : undefined} value={circuitRenameDraft?.index === index ? circuitRenameDraft.value : entry.circuitId} onFocus={() => { setCircuitRenameMessage(null); setCalculationNotice(null); updateCircuitRenameDraft({ index, value: entry.circuitId }); }} onChange={event => updateCircuitRenameDraft({ index, value: event.currentTarget.value })} onBlur={event => { const pending = circuitRenameDraftRef.current; if (!pending || pending.index !== index) return; const renamed = resolveCircuitRename(value, index, event.currentTarget.value); if (renamed !== value) change(renamed); }} /></label>
              {circuitRenameMessage?.index === index && <p id={`${prefix}-ic-${index}-error`} ref={circuitRenameErrorRef} tabIndex={-1} className="industry-error" role="alert" data-circuit-rename-error>{value.calculated && <span data-circuit-previous-result-status>The previous result is still shown; the rename was refused. </span>}{circuitRenameMessage.message}</p>}
            </div>
            {textField(`ic-${index}-board`, "Listed circuit board", entry.boardId, next => setCircuit({ boardId: next }))}
            {textField(`ic-${index}-desc`, "Listed circuit description", entry.description, next => setCircuit({ description: next }))}
            {textField(`ic-${index}-ref`, "Listed circuit source reference", entry.sourceReference, next => setCircuit({ sourceReference: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, identityCircuits: value.identityCircuits.filter((_, i) => i !== index) })}>Remove listed circuit {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.identityCircuits.length >= 1000} onClick={() => change({ ...value, identityCircuits: [...value.identityCircuits, createEmptyElectricalIdentityCircuit()] })}>Add listed circuit</button></div>
      {value.identityDocuments.map((entry, index) => {
        const setDocument = (patch: Partial<typeof entry>) => change({ ...value, identityDocuments: value.identityDocuments.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Drawing or schedule {index + 1}</legend>
          <div className="industry-fields">
            <label htmlFor={`${prefix}-id-${index}-kind`}>Document type<select aria-label="Document type" id={`${prefix}-id-${index}-kind`} value={entry.kind} onChange={event => setDocument({ kind: event.target.value === "schedule" ? "schedule" : "drawing" })}><option value="drawing">Drawing</option><option value="schedule">Schedule</option></select></label>
            {textField(`id-${index}-doc`, "Document", entry.documentId, next => setDocument({ documentId: next }))}
            {textField(`id-${index}-rev`, "Document revision", entry.revision, next => setDocument({ revision: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, identityDocuments: value.identityDocuments.filter((_, i) => i !== index) })}>Remove drawing or schedule {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.identityDocuments.length >= 500} onClick={() => change({ ...value, identityDocuments: [...value.identityDocuments, createEmptyElectricalIdentityDocument()] })}>Add drawing or schedule</button></div>
      <p className="industry-note">A circuit alias maps one id in one listed drawing or schedule to one listed circuit. Duplicate aliases for that document, unknown documents or circuits and aliases that reuse another circuit id are reported instead of guessed. The worksheet does not read drawing files or independently confirm an alias.</p>
      {value.identityAliases.map((entry, index) => {
        const setAlias = (patch: Partial<typeof entry>) => change({ ...value, identityAliases: value.identityAliases.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index} data-electrical-identity-alias-row>
          <legend>Circuit alias {index + 1}</legend>
          <div className="industry-fields">
            {textField(`ia-${index}-doc`, "Alias document id", entry.documentId, next => setAlias({ documentId: next }))}
            {textField(`ia-${index}-id`, "Alias circuit id", entry.aliasId, next => setAlias({ aliasId: next }))}
            {textField(`ia-${index}-circuit`, "Listed circuit id", entry.circuitId, next => setAlias({ circuitId: next }))}
            {textField(`ia-${index}-source`, "Alias source reference", entry.sourceReference, next => setAlias({ sourceReference: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, identityAliases: value.identityAliases.filter((_, i) => i !== index) })}>Remove circuit alias {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.identityAliases.length >= 2000} onClick={() => change({ ...value, identityAliases: [...value.identityAliases, createEmptyElectricalIdentityAlias()] })}>Add circuit alias</button></div>
      {value.identityReferences.map((entry, index) => {
        const setReference = (patch: Partial<typeof entry>) => change({ ...value, identityReferences: value.identityReferences.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index}>
          <legend>Mention {index + 1}</legend>
          <div className="industry-fields">
            {textField(`ir-${index}-doc`, "Mention document", entry.documentId, next => setReference({ documentId: next }))}
            {textField(`ir-${index}-circuit`, "Mention circuit", entry.circuitId, next => setReference({ circuitId: next }))}
            {textField(`ir-${index}-board`, "Mention board", entry.boardId, next => setReference({ boardId: next }))}
            {textField(`ir-${index}-source`, "Mention source reference", entry.sourceReference ?? "", next => setReference({ sourceReference: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, identityReferences: value.identityReferences.filter((_, i) => i !== index) })}>Remove mention {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.identityReferences.length >= 10000} onClick={() => change({ ...value, identityReferences: [...value.identityReferences, createEmptyElectricalIdentityReference()] })}>Add mention</button></div>
      <CsvImportBox marker="mention-import" legend="Import circuit mentions from a CSV" pasteLabel="Mentions CSV (paste)" uploadLabel="Or upload a mentions CSV file" buttonLabel="Import mentions" maxChars={MAX_MENTION_IMPORT_CHARS} existingSources={value.identityReferences.map(row => row.sourceReference ?? "")}
        note={`Columns: ${MENTION_IMPORT_COLUMNS.join(", ")}. One row is one mention: this drawing or schedule names this circuit on this board. A blank cell is refused, not guessed. If any row is wrong nothing is imported. Each mention keeps its file and line as its source. The circuits and the drawings and schedules above are still listed by you. This reads a table you supply: it applies no standard and no column alias.`}
        run={(text, fileName) => {
          const result = parseMentionCsv(text, { fileName, existingSources: value.identityReferences.map(row => row.sourceReference ?? "") });
          if (!result.ok) return { ok: false, lines: result.problems };
          change({ ...value, identityReferences: [...value.identityReferences, ...result.mentions.map(row => ({ ...createEmptyElectricalIdentityReference(), ...row, importedFromCsv: true }))] });
          return { ok: true, lines: [result.sentence] };
        }} />
    </fieldset>

    <fieldset disabled={disabled} data-electrical-controls-io>
      <legend>Controls and I/O tag schedule</legend>
      <p className="industry-note">List each supplied tag with the device, terminal and channel it maps to, and keep a source reference on every row. A complete channel with no tag is shown as unmapped. These exact identifiers are cross-checked for duplicate tags, duplicate device/channel assignments and duplicate device/terminal assignments; no aliases, PLC catalogue or protocol rules are applied. This is an unverified draft and does not check a PLC project or hardware.</p>
      {value.controlsIoEntries.map((entry, index) => <fieldset key={index} data-electrical-controls-io-row>
        <legend>Mapping {index + 1}</legend>
        <div className="industry-fields">
          {textField(`cio-${index}-tag`, "Tag", entry.tag, next => change({ ...value, controlsIoEntries: value.controlsIoEntries.map((row, i) => i === index ? { ...row, tag: next } : row) }))}
          {textField(`cio-${index}-device`, "Device", entry.device, next => change({ ...value, controlsIoEntries: value.controlsIoEntries.map((row, i) => i === index ? { ...row, device: next } : row) }))}
          {textField(`cio-${index}-terminal`, "Terminal", entry.terminal, next => change({ ...value, controlsIoEntries: value.controlsIoEntries.map((row, i) => i === index ? { ...row, terminal: next } : row) }))}
          {textField(`cio-${index}-channel`, "Channel", entry.channel, next => change({ ...value, controlsIoEntries: value.controlsIoEntries.map((row, i) => i === index ? { ...row, channel: next } : row) }))}
          {textField(`cio-${index}-source`, "Source reference", entry.sourceReference, next => change({ ...value, controlsIoEntries: value.controlsIoEntries.map((row, i) => i === index ? { ...row, sourceReference: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, controlsIoEntries: value.controlsIoEntries.filter((_, i) => i !== index) })}>Remove mapping {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.controlsIoEntries.length >= 500} onClick={() => change({ ...value, controlsIoEntries: [...value.controlsIoEntries, createEmptyElectricalControlsIoEntry()] })}>Add controls I/O mapping</button></div>
      <CsvImportBox marker="controls-io-import" legend="Import controls I/O rows from a CSV" pasteLabel="Controls I/O CSV (paste)" uploadLabel="Or upload a controls I/O CSV file" buttonLabel="Import controls I/O rows" maxChars={MAX_CONTROLS_IO_IMPORT_CHARS} existingSources={value.controlsIoEntries.map(row => row.sourceReference)}
        note={`Columns: ${CONTROLS_IO_IMPORT_COLUMNS.join(", ")}. The header must match exactly; one row is one mapping. Structural errors refuse the whole file, while incomplete rows remain visible for checking. Every imported row keeps its file and line as the source.`}
        run={(text, fileName) => {
          const imported = parseControlsIoCsv(text, { fileName, existingSources: value.controlsIoEntries.map(row => row.sourceReference) });
          if (!imported.ok) return { ok: false, lines: imported.problems };
          change({ ...value, controlsIoEntries: [...value.controlsIoEntries, ...imported.entries] });
          return { ok: true, lines: [imported.sentence] };
        }} />
    </fieldset>

    <fieldset disabled={disabled} data-electrical-instrumentation-loops>
      <legend>Instrumentation tags, loops and document lines</legend>
      <p className="industry-note">Record the tags, loop endpoints and document lines you supply. Checks compare exact identifiers and show missing or repeated links. Renaming a listed tag previews every typed document line that names it and updates only these typed lists after you apply the change. No drawing is read and no instrumentation standard is applied.</p>
      {value.instrumentationTags.map((entry, index) => {
        const setTag = (patch: Partial<typeof entry>) => change({ ...value, instrumentationTags: value.instrumentationTags.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index} data-electrical-instrumentation-tag-row>
          <legend>Instrument tag {index + 1}</legend>
          <div className="industry-fields">
            {textField(`instrumentation-tag-${index}-id`, "Tag id", entry.tagId, next => setTag({ tagId: next }))}
            {textField(`instrumentation-tag-${index}-device`, "Device", entry.device, next => setTag({ device: next }))}
            {textField(`instrumentation-tag-${index}-area`, "Area", entry.area, next => setTag({ area: next }))}
            {textField(`instrumentation-tag-${index}-source`, "Tag source reference", entry.sourceReference, next => setTag({ sourceReference: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, instrumentationTags: value.instrumentationTags.filter((_, i) => i !== index) })}>Remove instrument tag {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.instrumentationTags.length >= 500} onClick={() => change({ ...value, instrumentationTags: [...value.instrumentationTags, createEmptyElectricalInstrumentationTag()] })}>Add instrument tag</button></div>
      <CsvImportBox marker="instrumentation-tag-import" legend="Import instrument tags from a CSV" pasteLabel="Instrument tag CSV (paste)" uploadLabel="Or upload an instrument tag CSV file" buttonLabel="Import instrument tags" maxChars={MAX_INSTRUMENTATION_TAG_IMPORT_CHARS} existingSources={value.instrumentationTags.map(row => row.sourceReference)}
        note={`Columns: ${INSTRUMENTATION_TAG_IMPORT_COLUMNS.join(", ")}. Each row keeps the source file and physical line. Headers are fixed; extra columns or malformed rows refuse the whole import.`}
        run={(text, fileName) => {
          const imported = parseInstrumentationTagCsv(text, { fileName, existingSources: value.instrumentationTags.map(row => row.sourceReference) });
          if (!imported.ok) return { ok: false, lines: imported.problems };
          change({ ...value, instrumentationTags: [...value.instrumentationTags, ...imported.entries] });
          return { ok: true, lines: [imported.sentence] };
        }} />

      {value.instrumentationLoops.map((entry, index) => {
        const setLoop = (patch: Partial<typeof entry>) => change({ ...value, instrumentationLoops: value.instrumentationLoops.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index} data-electrical-instrumentation-loop-row>
          <legend>Instrumentation loop {index + 1}</legend>
          <div className="industry-fields">
            {textField(`instrumentation-loop-${index}-id`, "Loop id", entry.loopId, next => setLoop({ loopId: next }))}
            {textField(`instrumentation-loop-${index}-from`, "From tag", entry.fromTag, next => setLoop({ fromTag: next }))}
            {textField(`instrumentation-loop-${index}-to`, "To tag", entry.toTag, next => setLoop({ toTag: next }))}
            {textField(`instrumentation-loop-${index}-description`, "Description", entry.description, next => setLoop({ description: next }))}
            {textField(`instrumentation-loop-${index}-source`, "Loop source reference", entry.sourceReference, next => setLoop({ sourceReference: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, instrumentationLoops: value.instrumentationLoops.filter((_, i) => i !== index) })}>Remove instrumentation loop {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.instrumentationLoops.length >= 500} onClick={() => change({ ...value, instrumentationLoops: [...value.instrumentationLoops, createEmptyElectricalInstrumentationLoop()] })}>Add instrumentation loop</button></div>

      {value.instrumentationDocumentReferences.map((entry, index) => {
        const setReference = (patch: Partial<typeof entry>) => change({ ...value, instrumentationDocumentReferences: value.instrumentationDocumentReferences.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={index} data-electrical-instrumentation-document-row>
          <legend>Document line {index + 1}</legend>
          <div className="industry-fields">
            {textField(`instrumentation-document-${index}-tag`, "Tag id on line", entry.tagId, next => setReference({ tagId: next }))}
            {textField(`instrumentation-document-${index}-id`, "Document", entry.documentId, next => setReference({ documentId: next }))}
            {textField(`instrumentation-document-${index}-revision`, "Revision", entry.revision, next => setReference({ revision: next }))}
            {textField(`instrumentation-document-${index}-line`, "Line number", entry.lineNumber, next => setReference({ lineNumber: next }))}
            {textField(`instrumentation-document-${index}-text`, "Document line text", entry.lineText, next => setReference({ lineText: next }))}
            {textField(`instrumentation-document-${index}-source`, "Document source reference", entry.sourceReference, next => setReference({ sourceReference: next }))}
          </div>
          <button type="button" onClick={() => change({ ...value, instrumentationDocumentReferences: value.instrumentationDocumentReferences.filter((_, i) => i !== index) })}>Remove document line {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.instrumentationDocumentReferences.length >= 2000} onClick={() => change({ ...value, instrumentationDocumentReferences: [...value.instrumentationDocumentReferences, createEmptyElectricalInstrumentationDocumentReference()] })}>Add document line</button></div>

      <fieldset data-electrical-instrumentation-tag-rename>
        <legend>Rename an instrument tag in these records</legend>
        <div className="industry-fields">
          <label>Listed tag<select aria-label="Listed tag to rename" value={instrumentationRenameFrom} onChange={event => { setInstrumentationRenameFrom(event.target.value); setInstrumentationRenameNotice(null); }}>
            <option value="">Choose a listed tag</option>{value.instrumentationTags.filter(row => row.tagId.trim()).map((row, index) => <option key={`${row.tagId}-${index}`} value={row.tagId}>{row.tagId}</option>)}
          </select></label>
          {textField("instrumentation-tag-rename-next", "New tag id", instrumentationRenameTo, next => { setInstrumentationRenameTo(next); setInstrumentationRenameNotice(null); })}
        </div>
        {instrumentationRenamePreview?.ok && <div role="status" data-electrical-instrumentation-rename-preview>
          <p className="industry-note">{instrumentationRenamePreview.sentence}</p>
          <ul>{instrumentationRenamePreview.affectedLines.map((line, index) => <li key={`${line.documentId}-${line.revision}-${line.lineNumber}-${index}`}>
            {line.documentId}, revision {line.revision}, line {line.lineNumber}: “{line.before}” → “{line.after}” (source: {line.sourceReference || "not supplied"})
          </li>)}</ul>
        </div>}
        {instrumentationRenamePreview && !instrumentationRenamePreview.ok && <p className="industry-note" role="status">{instrumentationRenamePreview.error}</p>}
        {instrumentationRenameNotice && <p className="industry-error" role="alert">{instrumentationRenameNotice}</p>}
        <button type="button" disabled={!instrumentationRenamePreview?.ok || instrumentationRenameFrom.trim() === instrumentationRenameTo.trim()} onClick={() => {
          const renamed = renameInstrumentationTag(instrumentationScheduleInput, instrumentationRenameFrom, instrumentationRenameTo);
          if (!renamed.ok) { setInstrumentationRenameNotice(renamed.error); return; }
          change({ ...value, instrumentationTags: renamed.value.tags, instrumentationLoops: renamed.value.loops, instrumentationDocumentReferences: renamed.value.documentReferences });
          setInstrumentationRenameFrom(renamed.nextTag);
          setInstrumentationRenameNotice("Renamed " + renamed.previousTag + " to " + renamed.nextTag + " in the instrument list, linked loops and typed document lines.");
        }}>Apply tag rename to listed records</button>
      </fieldset>
    </fieldset>

    <fieldset disabled={disabled} data-electrical-telecom>
      <legend>Telecommunications and fibre</legend>
      <p className="industry-note">Record sourced ports, fibres and splices. For each fibre, the draft budget is its supplied length in km multiplied by your supplied dB/km figure, plus the number of listed splices multiplied by your supplied dB/splice figure. Enter a source for each figure. Unresolved records do not get a budget; no standard or typical loss value is applied.</p>
      {operandFields("telecom-loss-km", "Loss per km (dB/km)", value.telecomLossDbPerKm, next => change({ ...value, telecomLossDbPerKm: next }))}
      {operandFields("telecom-loss-splice", "Loss per splice (dB/splice)", value.telecomLossDbPerSplice, next => change({ ...value, telecomLossDbPerSplice: next }))}
      <h4>Ports</h4>
      {value.telecomPorts.map((entry, index) => <fieldset key={index} data-electrical-telecom-port-row>
        <legend>Port {index + 1}</legend>
        <div className="industry-fields">
          {textField(`telecom-port-${index}-id`, "Port id", entry.portId, next => change({ ...value, telecomPorts: value.telecomPorts.map((row, i) => i === index ? { ...row, portId: next } : row) }))}
          {textField(`telecom-port-${index}-device`, "Device id", entry.deviceId, next => change({ ...value, telecomPorts: value.telecomPorts.map((row, i) => i === index ? { ...row, deviceId: next } : row) }))}
          {textField(`telecom-port-${index}-source`, "Source reference", entry.sourceReference, next => change({ ...value, telecomPorts: value.telecomPorts.map((row, i) => i === index ? { ...row, sourceReference: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, telecomPorts: value.telecomPorts.filter((_, i) => i !== index) })}>Remove port {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.telecomPorts.length >= 500} onClick={() => change({ ...value, telecomPorts: [...value.telecomPorts, createEmptyElectricalTelecomPort()] })}>Add port</button></div>
      <h4>Fibres</h4>
      {value.telecomFibres.map((entry, index) => <fieldset key={index} data-electrical-telecom-fibre-row>
        <legend>Fibre {index + 1}</legend>
        <div className="industry-fields">
          {textField(`telecom-fibre-${index}-id`, "Fibre id", entry.fibreId, next => change({ ...value, telecomFibres: value.telecomFibres.map((row, i) => i === index ? { ...row, fibreId: next } : row) }))}
          {textField(`telecom-fibre-${index}-from`, "From port id", entry.fromPortId, next => change({ ...value, telecomFibres: value.telecomFibres.map((row, i) => i === index ? { ...row, fromPortId: next } : row) }))}
          {textField(`telecom-fibre-${index}-to`, "To port id", entry.toPortId, next => change({ ...value, telecomFibres: value.telecomFibres.map((row, i) => i === index ? { ...row, toPortId: next } : row) }))}
          {textField(`telecom-fibre-${index}-length`, "Length (km)", entry.lengthKm.value, next => change({ ...value, telecomFibres: value.telecomFibres.map((row, i) => i === index ? { ...row, lengthKm: { ...row.lengthKm, value: next } } : row) }), "numeric")}
          {textField(`telecom-fibre-${index}-length-source`, "Length source reference", entry.lengthKm.sourceReference, next => change({ ...value, telecomFibres: value.telecomFibres.map((row, i) => i === index ? { ...row, lengthKm: { ...row.lengthKm, sourceReference: next } } : row) }))}
          {textField(`telecom-fibre-${index}-source`, "Fibre record source reference", entry.sourceReference, next => change({ ...value, telecomFibres: value.telecomFibres.map((row, i) => i === index ? { ...row, sourceReference: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, telecomFibres: value.telecomFibres.filter((_, i) => i !== index) })}>Remove fibre {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.telecomFibres.length >= 500} onClick={() => change({ ...value, telecomFibres: [...value.telecomFibres, createEmptyElectricalTelecomFibre()] })}>Add fibre</button></div>
      <h4>Splices</h4>
      {value.telecomSplices.map((entry, index) => <fieldset key={index} data-electrical-telecom-splice-row>
        <legend>Splice {index + 1}</legend>
        <div className="industry-fields">
          {textField(`telecom-splice-${index}-id`, "Splice id", entry.spliceId, next => change({ ...value, telecomSplices: value.telecomSplices.map((row, i) => i === index ? { ...row, spliceId: next } : row) }))}
          {textField(`telecom-splice-${index}-fibre`, "Fibre id", entry.fibreId, next => change({ ...value, telecomSplices: value.telecomSplices.map((row, i) => i === index ? { ...row, fibreId: next } : row) }))}
          {textField(`telecom-splice-${index}-source`, "Source reference", entry.sourceReference, next => change({ ...value, telecomSplices: value.telecomSplices.map((row, i) => i === index ? { ...row, sourceReference: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, telecomSplices: value.telecomSplices.filter((_, i) => i !== index) })}>Remove splice {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.telecomSplices.length >= 1000} onClick={() => change({ ...value, telecomSplices: [...value.telecomSplices, createEmptyElectricalTelecomSplice()] })}>Add splice</button></div>
      <CsvImportBox marker="telecom-import" legend="Import ports, fibres and splices from a CSV" pasteLabel="Telecommunications CSV (paste)" uploadLabel="Or upload a telecommunications CSV file" buttonLabel="Import telecommunications rows" maxChars={MAX_TELECOM_IMPORT_CHARS} existingSources={[...value.telecomPorts, ...value.telecomFibres, ...value.telecomSplices].map(row => row.sourceReference)}
        note={`Required columns: ${TELECOM_IMPORT_COLUMNS.join(", ")}. Optional columns: ${TELECOM_IMPORT_OPTIONAL_COLUMNS.join(", ")}. recordType is port, fibre or splice; use only the columns for that type. Structural errors refuse the whole file. Each accepted record keeps its file and physical line as its source.`}
        run={(text, fileName) => {
          const imported = parseTelecomCsv(text, {
            fileName,
            existingSources: [...value.telecomPorts, ...value.telecomFibres, ...value.telecomSplices].map(row => row.sourceReference),
            existingCounts: { ports: value.telecomPorts.length, fibres: value.telecomFibres.length, splices: value.telecomSplices.length },
          });
          if (!imported.ok) return { ok: false, lines: imported.problems };
          change({
            ...value,
            telecomPorts: [...value.telecomPorts, ...imported.ports],
            telecomFibres: [...value.telecomFibres, ...imported.fibres],
            telecomSplices: [...value.telecomSplices, ...imported.splices],
          });
          return { ok: true, lines: [imported.sentence] };
        }} />
    </fieldset>

    <fieldset disabled={disabled} data-electrical-security-coverage>
      <legend>Security, CCTV and access records</legend>
      <p className="industry-note">List device identifiers, their recorded type and area, a coverage description as supplied, and its source. The draft checks only for blank fields and repeated device ids. It does not assess camera views, access control, security effectiveness or compliance. Do not enter passwords, PINs, tokens, keys or other credential values here.</p>
      {value.securityCoverageEntries.map((entry, index) => <fieldset key={index} data-electrical-security-coverage-row>
        <legend>Device record {index + 1}</legend>
        <div className="industry-fields">
          {textField(`security-${index}-id`, "Device id", entry.deviceId, next => change({ ...value, securityCoverageEntries: value.securityCoverageEntries.map((row, i) => i === index ? { ...row, deviceId: next } : row) }))}
          {textField(`security-${index}-type`, "Device type", entry.deviceType, next => change({ ...value, securityCoverageEntries: value.securityCoverageEntries.map((row, i) => i === index ? { ...row, deviceType: next } : row) }))}
          {textField(`security-${index}-area`, "Area", entry.area, next => change({ ...value, securityCoverageEntries: value.securityCoverageEntries.map((row, i) => i === index ? { ...row, area: next } : row) }))}
          {textField(`security-${index}-coverage`, "Coverage description as supplied", entry.coverageDescription, next => change({ ...value, securityCoverageEntries: value.securityCoverageEntries.map((row, i) => i === index ? { ...row, coverageDescription: next } : row) }))}
          {textField(`security-${index}-source`, "Source reference", entry.sourceReference, next => change({ ...value, securityCoverageEntries: value.securityCoverageEntries.map((row, i) => i === index ? { ...row, sourceReference: next } : row) }))}
        </div>
        <button type="button" onClick={() => change({ ...value, securityCoverageEntries: value.securityCoverageEntries.filter((_, i) => i !== index) })}>Remove device record {index + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={value.securityCoverageEntries.length >= 500} onClick={() => change({ ...value, securityCoverageEntries: [...value.securityCoverageEntries, createEmptyElectricalSecurityCoverageEntry()] })}>Add device record</button></div>
      <label><input type="checkbox" checked={value.restrictedCredentialRecordExistsElsewhere} onChange={event => change({ ...value, restrictedCredentialRecordExistsElsewhere: event.target.checked })} /> A restricted credential record exists elsewhere (existence only; no credential details are stored here)</label>
      <CsvImportBox marker="security-coverage-import" legend="Import supplied security device records from a CSV" pasteLabel="Security device CSV (paste)" uploadLabel="Or upload a security device CSV file" buttonLabel="Import device records" maxChars={MAX_SECURITY_COVERAGE_IMPORT_CHARS} existingSources={value.securityCoverageEntries.map(row => row.sourceReference)} clearOnRefusal
        note={`Columns: ${SECURITY_COVERAGE_IMPORT_COLUMNS.join(", ")}. One row is one supplied device record; source file and physical line are retained. The header is fixed and any extra column, including credential fields, refuses the whole import.`}
        run={(text, fileName) => {
          const imported = parseSecurityCoverageCsv(text, { fileName, existingSources: value.securityCoverageEntries.map(row => row.sourceReference) });
          if (!imported.ok) return { ok: false, lines: imported.problems };
          change({ ...value, securityCoverageEntries: [...value.securityCoverageEntries, ...imported.entries] });
          return { ok: true, lines: [imported.sentence] };
        }} />
    </fieldset>

    <fieldset disabled={disabled} data-electrical-containment-routes>
      <legend>Containment routes</legend>
      <p className="industry-note">Draw a measured line in the plan tools, then link that source-bound geometry here. Segment lengths are recalculated from its current points and locked sheet scale. Typed or imported legacy segments remain available and are labelled as manual.</p>
      {planRoutes?.unavailableReason && <p className="industry-note" role="status" data-electrical-plan-route-blocked>{planRoutes.unavailableReason}</p>}
      <div className="industry-fields">
        <label>Measured line on sheet {planRoutes ? planRoutes.sheet + 1 : "not linked"}
          <select aria-label="Measured plan route" value={selectedPlanRouteId} onChange={event => { setSelectedPlanRouteId(event.target.value); setContainmentNotice(null); }}>
            <option value="">Choose a measured line</option>
            {planRoutes?.routes.map(route => <option key={route.entityId} value={route.entityId} disabled={!route.available}>
              {route.label}{route.available && route.segmentLengthsM ? `  |  ${route.segmentLengthsM.reduce((sum, length) => sum + length, 0).toFixed(3)} m` : `  |  unavailable: ${route.unavailableReason ?? "not measured"}`}
            </option>)}
          </select>
        </label>
        <button type="button" disabled={!planRoutes?.routes.some(route => route.entityId === selectedPlanRouteId && route.available) || value.containmentRoutes.length >= 500} onClick={addMeasuredPlanRoute}>Add measured plan route</button>
      </div>
      {containmentNotice && <p className="industry-error" role="alert" data-electrical-containment-notice>{containmentNotice}</p>}
      {value.containmentRoutes.map((entry, index) => {
        const currentPlanRoute = entry.planBinding && planRoutes?.routes.find(route => route.entityId === entry.planBinding!.entityId);
        const planIssue = entry.planBinding ? containmentPlanRouteIssue(entry.planBinding, planRoutes) : null;
        const clearances = entry.clearances ?? [];
        const usableArea = entry.usableAreaMm2 ?? { value: "", sourceReference: "" };
        const maximumFill = entry.maximumFillPercent ?? { value: "", sourceReference: "" };
        const setRoute = (patch: Partial<ElectricalForm["containmentRoutes"][number]>) => change({ ...value, containmentRoutes: value.containmentRoutes.map((row, i) => i === index ? { ...row, ...patch } : row) });
        return <fieldset key={`${entry.routeId}-${index}`} data-containment-route-id={entry.routeId}>
          <legend>Route {index + 1}</legend>
          <div className="industry-fields">
            {textField(`cr-${index}-id`, "Route", entry.routeId, next => setRoute({ routeId: next }))}
            {textField(`cr-${index}-circuits`, "Route circuits (comma separated)", entry.circuitIds, next => setRoute({ circuitIds: next }))}
          </div>
          {entry.planBinding ? <>
            <p className="industry-note" data-containment-plan-source>{currentPlanRoute ? `${currentPlanRoute.sourceName}  |  sheet ${entry.planBinding.sheet + 1}  |  ${currentPlanRoute.label} (${entry.planBinding.entityId})` : `Source drawing ${entry.planBinding.documentId}  |  sheet ${entry.planBinding.sheet + 1}  |  run ${entry.planBinding.entityId}`}</p>
            {planIssue && <p className="industry-error" role="alert" data-containment-plan-stale>{planIssue}</p>}
            {!planIssue && currentPlanRoute?.segmentLengthsM && <ol className="industry-note" data-containment-plan-segments>{currentPlanRoute.segmentLengthsM.map((length, segmentIndex) => <li key={segmentIndex}>Segment {segmentIndex + 1}: {length.toFixed(3)} m from the current drawing geometry</li>)}</ol>}
            {planIssue && <button type="button" disabled={!currentPlanRoute?.available} onClick={() => refreshMeasuredPlanRoute(index)}>Refresh from current measured line</button>}
            <button type="button" onClick={() => setRoute({ planBinding: null })}>Unlink plan geometry</button>
          </> : <>
            <p className="industry-note">Manual route segments are typed or imported and do not follow plan geometry.</p>
            {value.containmentSegments.map((segment, segmentIndex) => segment.routeId.trim() === entry.routeId.trim() ? <div className="industry-fields" key={segmentIndex} data-containment-manual-segment>
              {textField(`cs-${segmentIndex}-id`, "Segment", segment.segmentId, next => change({ ...value, containmentSegments: value.containmentSegments.map((row, i) => i === segmentIndex ? { ...row, segmentId: next } : row) }))}
              {operandFields(`cs-${segmentIndex}-len`, "Segment length (m)", segment.lengthM, next => change({ ...value, containmentSegments: value.containmentSegments.map((row, i) => i === segmentIndex ? { ...row, lengthM: next } : row) }))}
              <button type="button" onClick={() => change({ ...value, containmentSegments: value.containmentSegments.filter((_, i) => i !== segmentIndex) })}>Remove segment {segmentIndex + 1}</button>
            </div> : null)}
            <button type="button" disabled={value.containmentSegments.length >= 5000} onClick={() => change({ ...value, containmentSegments: [...value.containmentSegments, { ...createEmptyElectricalContainmentSegment(), routeId: entry.routeId, segmentId: `S${value.containmentSegments.filter(row => row.routeId.trim() === entry.routeId.trim()).length + 1}` }] })}>Add manual segment</button>
          </>}
          {operandFields(`cr-${index}-allow`, "Route allowance (m, optional)", entry.allowanceM, next => setRoute({ allowanceM: next }))}
          <div className="industry-fields">
            {operandFields(`cr-${index}-area`, "Usable internal area (mm2)", usableArea, next => setRoute({ usableAreaMm2: next }))}
            {operandFields(`cr-${index}-fill`, "Maximum fill (%)", maximumFill, next => setRoute({ maximumFillPercent: next }))}
          </div>
          <p className="industry-note">Both the usable area and maximum fill are supplied inputs with their own references. The worksheet reports arithmetic against those figures only.</p>
          <h4>Typed clearance observations</h4>
          {clearances.map((clearance, clearanceIndex) => <fieldset key={`${clearance.clearanceId}-${clearanceIndex}`} data-containment-clearance>
            <legend>Clearance {clearanceIndex + 1}</legend>
            {textField(`clr-${index}-${clearanceIndex}-id`, "Clearance id", clearance.clearanceId, next => setRoute({ clearances: clearances.map((row, i) => i === clearanceIndex ? { ...row, clearanceId: next } : row) }))}
            {textField(`clr-${index}-${clearanceIndex}-label`, "What is being checked", clearance.label, next => setRoute({ clearances: clearances.map((row, i) => i === clearanceIndex ? { ...row, label: next } : row) }))}
            {operandFields(`clr-${index}-${clearanceIndex}-measured`, "Measured clearance (mm, 0 or more)", clearance.measuredMm, next => setRoute({ clearances: clearances.map((row, i) => i === clearanceIndex ? { ...row, measuredMm: next } : row) }))}
            {operandFields(`clr-${index}-${clearanceIndex}-required`, "Required clearance (mm, from your source)", clearance.requiredMm, next => setRoute({ clearances: clearances.map((row, i) => i === clearanceIndex ? { ...row, requiredMm: next } : row) }))}
            <button type="button" onClick={() => setRoute({ clearances: clearances.filter((_, i) => i !== clearanceIndex) })}>Remove clearance {clearanceIndex + 1}</button>
          </fieldset>)}
          <button type="button" disabled={clearances.length >= 500} onClick={() => setRoute({ clearances: [...clearances, { ...createEmptyElectricalContainmentClearance(), clearanceId: `CL-${clearances.length + 1}` }] })}>Add typed clearance</button>
          <button type="button" onClick={() => change({ ...value, containmentRoutes: value.containmentRoutes.filter((_, i) => i !== index), containmentSegments: value.containmentSegments.filter(segment => segment.routeId.trim() !== entry.routeId.trim()) })}>Remove route {index + 1}</button>
        </fieldset>;
      })}
      <div className="industry-actions"><button type="button" disabled={value.containmentRoutes.length >= 500} onClick={() => change({ ...value, containmentRoutes: [...value.containmentRoutes, createEmptyElectricalContainmentRoute()] })}>Add manual route</button></div>
      <fieldset data-containment-cable-table>
        <legend>Supplied cable diameter table</legend>
        <p className="industry-note">Enter the table identifier, revision and source, then one or more cable rows. Cable counts and diameters are the values you provide; no cable library or standard values are included.</p>
        <div className="industry-fields">
          {textField("ct-id", "Cable table id", value.containmentCableTable.tableId, next => change({ ...value, containmentCableTable: { ...value.containmentCableTable, tableId: next } }))}
          {textField("ct-revision", "Cable table revision", value.containmentCableTable.revision, next => change({ ...value, containmentCableTable: { ...value.containmentCableTable, revision: next } }))}
          {textField("ct-source", "Cable table source reference", value.containmentCableTable.sourceReference, next => change({ ...value, containmentCableTable: { ...value.containmentCableTable, sourceReference: next } }))}
        </div>
        {value.containmentCableTable.cables.map((cable, index) => <fieldset key={`${cable.cableId}-${index}`} data-containment-cable-row>
          <legend>Cable table row {index + 1}</legend>
          <div className="industry-fields">
            {textField(`ct-${index}-id`, "Cable type id", cable.cableId, next => change({ ...value, containmentCableTable: { ...value.containmentCableTable, cables: value.containmentCableTable.cables.map((row, i) => i === index ? { ...row, cableId: next } : row) } }))}
            {textField(`ct-${index}-circuit`, "Circuit id", cable.circuitId, next => change({ ...value, containmentCableTable: { ...value.containmentCableTable, cables: value.containmentCableTable.cables.map((row, i) => i === index ? { ...row, circuitId: next } : row) } }))}
            {textField(`ct-${index}-count`, "Cable count for circuit", cable.count, next => change({ ...value, containmentCableTable: { ...value.containmentCableTable, cables: value.containmentCableTable.cables.map((row, i) => i === index ? { ...row, count: next } : row) } }), "numeric")}
          </div>
          {operandFields(`ct-${index}-diameter`, "Outside diameter (mm)", cable.diameterMm, next => change({ ...value, containmentCableTable: { ...value.containmentCableTable, cables: value.containmentCableTable.cables.map((row, i) => i === index ? { ...row, diameterMm: next } : row) } }))}
          <button type="button" onClick={() => change({ ...value, containmentCableTable: { ...value.containmentCableTable, cables: value.containmentCableTable.cables.filter((_, i) => i !== index) } })}>Remove cable table row {index + 1}</button>
        </fieldset>)}
        <div className="industry-actions"><button type="button" disabled={value.containmentCableTable.cables.length >= 5000} onClick={() => change({ ...value, containmentCableTable: { ...value.containmentCableTable, cables: [...value.containmentCableTable.cables, createEmptyElectricalContainmentCable()] } })}>Add cable diameter row</button></div>
      </fieldset>
      <CsvImportBox marker="containment-import" legend="Import legacy containment routes and segments from a CSV" pasteLabel="Containment CSV (paste)" uploadLabel="Or upload a containment CSV file" buttonLabel="Import manual containment routes" maxChars={MAX_CONTAINMENT_IMPORT_CHARS} existingSources={value.containmentSegments.map(row => row.lengthM.sourceReference)}
        note={`Columns: ${CONTAINMENT_IMPORT_COLUMNS.join(", ")}; optionally ${OPTIONAL_CONTAINMENT_IMPORT_COLUMNS.join(", ")}. One row is one straight segment; put a route's circuits (separated by commas, quoted) and its allowance on each of its rows, and they must agree. A blank or Unknown length is refused, not read as zero; a blank allowance means none supplied. If any row is wrong nothing is imported. Each length keeps its file and line as its source. This reads a table you supply: it applies no standard and no column alias.`}
        run={(text, fileName) => {
          const result = parseContainmentCsv(text, { fileName, existingRouteIds: value.containmentRoutes.map(row => row.routeId.trim()), existingSegmentSources: value.containmentSegments.map(row => row.lengthM.sourceReference) });
          if (!result.ok) return { ok: false, lines: result.problems };
          change({ ...value, containmentRoutes: [...value.containmentRoutes, ...result.routes.map(row => ({ ...createEmptyElectricalContainmentRoute(), ...row }))], containmentSegments: [...value.containmentSegments, ...result.segments.map(row => ({ ...createEmptyElectricalContainmentSegment(), ...row }))] });
          return { ok: true, lines: [result.sentence] };
        }} />
    </fieldset>

    <div className="industry-actions"><button type="submit" disabled={disabled}>Calculate electrical draft</button></div>
    {calculationNotice && <p ref={calculationNoticeRef} tabIndex={-1} className="industry-error" role="status" data-electrical-calculation-status>{calculationNotice}</p>}
    {evaluation && evaluation.error && !voltageDropNotice && <p className="industry-error" role="alert" data-electrical-error="true">{evaluation.error}</p>}
    {resultToShow && <ElectricalDraftResult result={resultToShow} otherSectionsArePrevious={otherSectionsArePrevious} />}
    {summary && <ElectricalSummaryExport summary={summary} projectId={projectId} disabled={disabled || draftPending || !projectId} />}
  </form>;
}

function ProtectionCurveTableEditor({ value, onChange }: { value: ElectricalProtectionCurveTableForm; onChange: (value: ElectricalProtectionCurveTableForm | null) => void }) {
  const prefix = useId();
  const setTable = (patch: Partial<ElectricalProtectionCurveTableForm>) => onChange({ ...value, ...patch });
  return <div data-protection-curve-table-editor>
    <div className="industry-fields">
      <label htmlFor={`${prefix}-table-id`}>Curve table id<input id={`${prefix}-table-id`} value={value.tableId} onChange={event => setTable({ tableId: event.currentTarget.value })} /></label>
      <label htmlFor={`${prefix}-table-revision`}>Curve table revision<input id={`${prefix}-table-revision`} value={value.revision} onChange={event => setTable({ revision: event.currentTarget.value })} /></label>
      <label htmlFor={`${prefix}-table-source`}>Curve table source reference<input id={`${prefix}-table-source`} value={value.sourceReference} onChange={event => setTable({ sourceReference: event.currentTarget.value })} /></label>
    </div>
    {value.deviceCurves.map((curve, curveIndex) => <fieldset key={curveIndex}>
      <legend>Device curve {curveIndex + 1}</legend>
      <div className="industry-fields">
        <label htmlFor={`${prefix}-curve-${curveIndex}-device`}>Curve for device<input id={`${prefix}-curve-${curveIndex}-device`} value={curve.deviceId} onChange={event => setTable({ deviceCurves: value.deviceCurves.map((row, index) => index === curveIndex ? { ...row, deviceId: event.currentTarget.value } : row) })} /></label>
      </div>
      {curve.points.map((point, pointIndex) => <fieldset key={pointIndex}>
        <legend>Curve point {pointIndex + 1}</legend>
        <div className="industry-fields">
          <div className="industry-operand-row">
            <label htmlFor={`${prefix}-curve-${curveIndex}-point-${pointIndex}-fault`}>Fault current (kA)<input id={`${prefix}-curve-${curveIndex}-point-${pointIndex}-fault`} inputMode="decimal" value={point.faultCurrentKa.value} onChange={event => setTable({ deviceCurves: value.deviceCurves.map((row, index) => index === curveIndex ? { ...row, points: row.points.map((item, itemIndex) => itemIndex === pointIndex ? { ...item, faultCurrentKa: { ...item.faultCurrentKa, value: event.currentTarget.value } } : item) } : row) })} /></label>
            <label htmlFor={`${prefix}-curve-${curveIndex}-point-${pointIndex}-fault-source`}>Fault current source reference<input id={`${prefix}-curve-${curveIndex}-point-${pointIndex}-fault-source`} value={point.faultCurrentKa.sourceReference} onChange={event => setTable({ deviceCurves: value.deviceCurves.map((row, index) => index === curveIndex ? { ...row, points: row.points.map((item, itemIndex) => itemIndex === pointIndex ? { ...item, faultCurrentKa: { ...item.faultCurrentKa, sourceReference: event.currentTarget.value } } : item) } : row) })} /></label>
          </div>
          <div className="industry-operand-row">
            <label htmlFor={`${prefix}-curve-${curveIndex}-point-${pointIndex}-time`}>Trip time (ms)<input id={`${prefix}-curve-${curveIndex}-point-${pointIndex}-time`} inputMode="decimal" value={point.tripTimeMs.value} onChange={event => setTable({ deviceCurves: value.deviceCurves.map((row, index) => index === curveIndex ? { ...row, points: row.points.map((item, itemIndex) => itemIndex === pointIndex ? { ...item, tripTimeMs: { ...item.tripTimeMs, value: event.currentTarget.value } } : item) } : row) })} /></label>
            <label htmlFor={`${prefix}-curve-${curveIndex}-point-${pointIndex}-time-source`}>Trip time source reference<input id={`${prefix}-curve-${curveIndex}-point-${pointIndex}-time-source`} value={point.tripTimeMs.sourceReference} onChange={event => setTable({ deviceCurves: value.deviceCurves.map((row, index) => index === curveIndex ? { ...row, points: row.points.map((item, itemIndex) => itemIndex === pointIndex ? { ...item, tripTimeMs: { ...item.tripTimeMs, sourceReference: event.currentTarget.value } } : item) } : row) })} /></label>
        </div>
        </div>
        <button type="button" disabled={curve.points.length <= 1} onClick={() => setTable({ deviceCurves: value.deviceCurves.map((row, index) => index === curveIndex ? { ...row, points: row.points.filter((_, itemIndex) => itemIndex !== pointIndex) } : row) })}>Remove curve point {pointIndex + 1}</button>
      </fieldset>)}
      <div className="industry-actions"><button type="button" disabled={curve.points.length >= 1000} onClick={() => setTable({ deviceCurves: value.deviceCurves.map((row, index) => index === curveIndex ? { ...row, points: [...row.points, createEmptyElectricalProtectionCurvePoint()] } : row) })}>Add curve point</button></div>
      <button type="button" onClick={() => setTable({ deviceCurves: value.deviceCurves.filter((_, index) => index !== curveIndex) })}>Remove device curve {curveIndex + 1}</button>
    </fieldset>)}
    <div className="industry-actions"><button type="button" disabled={value.deviceCurves.length >= 100} onClick={() => setTable({ deviceCurves: [...value.deviceCurves, createEmptyElectricalProtectionDeviceCurve()] })}>Add device curve</button></div>
    <button type="button" onClick={() => onChange(null)}>Remove curve table</button>
  </div>;
}

function ProtectionFaultAssumptionSetEditor({ value, onChange }: { value: ElectricalProtectionFaultAssumptionSetForm; onChange: (value: ElectricalProtectionFaultAssumptionSetForm | null) => void }) {
  const set = (patch: Partial<ElectricalProtectionFaultAssumptionSetForm>) => onChange({ ...value, ...patch });
  return <div data-electrical-protection-fault-assumption-set>
    <div className="industry-fields">
      <label htmlFor="protection-fault-assumption-set-id">Fault assumption set id<input id="protection-fault-assumption-set-id" value={value.setId} onChange={event => set({ setId: event.currentTarget.value })} /></label>
      <label htmlFor="protection-fault-assumption-set-revision">Fault assumption set revision<input id="protection-fault-assumption-set-revision" value={value.revision} onChange={event => set({ revision: event.currentTarget.value })} /></label>
      <label htmlFor="protection-fault-assumption-set-source">Fault assumption set source reference<input id="protection-fault-assumption-set-source" value={value.sourceReference} onChange={event => set({ sourceReference: event.currentTarget.value })} /></label>
    </div>
    <button type="button" onClick={() => onChange(null)}>Remove fault assumption set</button>
  </div>;
}
