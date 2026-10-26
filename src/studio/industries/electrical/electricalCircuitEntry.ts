import { electricalCircuitRenameError, renameElectricalCircuit } from "./electricalCircuitRename.ts";
import {
  createEmptyElectricalAssignment,
  createEmptyElectricalIdentityCircuit,
  createEmptyElectricalLoad,
  createEmptyElectricalVoltageRun,
  type ElectricalForm,
} from "./electricalForm.ts";

type CircuitIdGroup = {
  circuitIds: Set<string>;
  boardIds: Set<string>;
  identityIndexes: number[];
  loadIndexes: number[];
  assignmentIndexes: number[];
  voltageRunIndexes: number[];
};

export type ElectricalCircuitEntryRow = {
  key: string;
  circuitId: string;
  boardId: string;
  boardValues: string[];
  connectedKw: ElectricalForm["loads"][number]["connectedKw"];
  loadSourceReference: string;
  phase: ElectricalForm["loads"][number]["phase"];
  wayNumber: string;
  loadCount: number;
  wayCount: number;
  identityCount: number;
  voltageRunCount: number;
  editBlockReason: string | null;
};

export type ElectricalCircuitEntryDraft = {
  circuitId: string;
  boardId: string;
  connectedKw: string;
  loadSourceReference: string;
  wayNumber: string;
  phase: ElectricalForm["loads"][number]["phase"];
  includeVoltageDrop: boolean;
};

export type ElectricalCircuitEntryPatch = Partial<{
  boardId: string;
  connectedKw: ElectricalForm["loads"][number]["connectedKw"];
  phase: ElectricalForm["loads"][number]["phase"];
  wayNumber: string;
}>;

export type ElectricalCircuitEntryChange = { value: ElectricalForm; error: string | null };

const circuitKey = (value: string) => value.trim().toUpperCase();
const blankOperand = () => ({ value: "", sourceReference: "" });

function addToGroup(
  groups: Map<string, CircuitIdGroup>,
  circuitId: string,
  kind: "identity" | "load" | "assignment" | "voltageRun",
  index: number,
  boardId = "",
) {
  const key = circuitKey(circuitId);
  if (!key) return;
  let group = groups.get(key);
  if (!group) {
    group = { circuitIds: new Set(), boardIds: new Set(), identityIndexes: [], loadIndexes: [], assignmentIndexes: [], voltageRunIndexes: [] };
    groups.set(key, group);
  }
  group.circuitIds.add(circuitId);
  if (boardId.trim()) group.boardIds.add(boardId.trim());
  if (kind === "identity") group.identityIndexes.push(index);
  if (kind === "load") group.loadIndexes.push(index);
  if (kind === "assignment") group.assignmentIndexes.push(index);
  if (kind === "voltageRun") group.voltageRunIndexes.push(index);
}

function groupsFromForm(form: ElectricalForm): Map<string, CircuitIdGroup> {
  const groups = new Map<string, CircuitIdGroup>();
  form.identityCircuits.forEach((row, index) => addToGroup(groups, row.circuitId, "identity", index, row.boardId));
  form.loads.forEach((row, index) => addToGroup(groups, row.circuitId, "load", index, row.boardId));
  form.assignments.forEach((row, index) => addToGroup(groups, row.circuitId, "assignment", index, row.boardId));
  form.voltageRuns.forEach((row, index) => addToGroup(groups, row.circuitId, "voltageRun", index));
  return groups;
}

function ambiguityFor(group: CircuitIdGroup): string | null {
  if (group.circuitIds.size > 1) return "This circuit id is written differently in its saved sections. Keep the original records and edit them below.";
  if (group.identityIndexes.length > 1) return "There are " + group.identityIndexes.length + " listed-circuit rows below. They are kept as saved.";
  if (group.loadIndexes.length > 1) return "There are " + group.loadIndexes.length + " load rows below. They are kept as saved.";
  if (group.assignmentIndexes.length > 1) return "There are " + group.assignmentIndexes.length + " way rows below. They are kept as saved.";
  if (group.boardIds.size > 1) return "The saved sections list this circuit on different boards. The conflicting values are kept below.";
  return null;
}

/** One display row per exact, case-insensitive circuit id across the existing draft arrays. */
export function buildElectricalCircuitEntryRows(form: ElectricalForm): ElectricalCircuitEntryRow[] {
  const groups = groupsFromForm(form);
  return [...groups.entries()].map(([key, group]) => {
    const circuitId = [...group.circuitIds][0] ?? "";
    const load = group.loadIndexes.length === 1 ? form.loads[group.loadIndexes[0]] : undefined;
    const assignment = group.assignmentIndexes.length === 1 ? form.assignments[group.assignmentIndexes[0]] : undefined;
    return {
      key,
      circuitId,
      boardId: group.boardIds.size === 1 ? [...group.boardIds][0] : "",
      boardValues: [...group.boardIds],
      connectedKw: load?.connectedKw ?? blankOperand(),
      loadSourceReference: load?.connectedKw.sourceReference ?? "",
      phase: load?.phase ?? "not stated",
      wayNumber: assignment?.wayNumber ?? "",
      loadCount: group.loadIndexes.length,
      wayCount: group.assignmentIndexes.length,
      identityCount: group.identityIndexes.length,
      voltageRunCount: group.voltageRunIndexes.length,
      editBlockReason: ambiguityFor(group),
    };
  });
}

function hasUnlabelledData(form: ElectricalForm): number {
  const loadHasData = (row: ElectricalForm["loads"][number]) =>
    row.boardId.trim() !== "" || row.connectedKw.value.trim() !== "" || row.connectedKw.sourceReference.trim() !== ""
    || (row.diversityFactor?.value ?? "").trim() !== "" || (row.diversityFactor?.sourceReference ?? "").trim() !== ""
    || row.phase !== "not stated";
  const assignmentHasData = (row: ElectricalForm["assignments"][number]) =>
    row.boardId.trim() !== "" || row.wayNumber.trim() !== "" || row.phase !== "not stated" || row.deviceId.trim() !== ""
    || (row.equipmentRatingA?.value ?? "").trim() !== "" || (row.equipmentRatingA?.sourceReference ?? "").trim() !== ""
    || row.equipmentRevision.trim() !== "" || row.sourceReference.trim() !== "";
  const voltageRunHasData = (row: ElectricalForm["voltageRuns"][number]) =>
    [row.nominalVoltageV, row.loadCurrentA, row.routeLengthM, row.cableMvPerAmpM, row.maxDropPercent, row.powerFactor]
      .some((operand) => (operand?.value ?? "").trim() !== "" || (operand?.sourceReference ?? "").trim() !== "");
  const unlabelledLoads = form.loads.filter((row) => !row.circuitId.trim() && loadHasData(row)).length;
  const unlabelledWays = form.assignments.filter((row) => !row.circuitId.trim() && assignmentHasData(row)).length;
  const unlabelledRuns = form.voltageRuns.filter((row) => !row.circuitId.trim() && voltageRunHasData(row)).length;
  const unlabelledCircuits = form.identityCircuits.filter((row) => !row.circuitId.trim() && (row.boardId.trim() !== "" || row.description.trim() !== "" || row.sourceReference.trim() !== "")).length;
  return unlabelledLoads + unlabelledWays + unlabelledRuns + unlabelledCircuits;
}

export function countUnlabelledElectricalCircuitEntries(form: ElectricalForm): number {
  return hasUnlabelledData(form);
}

function unchanged(form: ElectricalForm, error: string): ElectricalCircuitEntryChange {
  return { value: form, error };
}

function findRow(form: ElectricalForm, circuitId: string): ElectricalCircuitEntryRow | undefined {
  return buildElectricalCircuitEntryRows(form).find((row) => row.key === circuitKey(circuitId));
}

function ensureTextLengths(patch: ElectricalCircuitEntryPatch): string | null {
  if (patch.boardId !== undefined && patch.boardId.length > 1000) return "Board id is longer than 1000 characters. No circuit values were changed.";
  if (patch.connectedKw && patch.connectedKw.value.length > 80) return "Load kW is longer than 80 characters. No circuit values were changed.";
  if (patch.connectedKw && patch.connectedKw.sourceReference.length > 1000) return "Load source reference is longer than 1000 characters. No circuit values were changed.";
  if (patch.wayNumber !== undefined && patch.wayNumber.length > 80) return "Way number is longer than 80 characters. No circuit values were changed.";
  return null;
}

/** Updates only a single, unambiguous circuit row and preserves its other supplied details. */
export function updateElectricalCircuitEntry(form: ElectricalForm, circuitId: string, patch: ElectricalCircuitEntryPatch): ElectricalCircuitEntryChange {
  const row = findRow(form, circuitId);
  if (!row) return unchanged(form, "This circuit is no longer listed. No circuit values were changed.");
  const lengthError = ensureTextLengths(patch);
  if (lengthError) return unchanged(form, lengthError);
  if (row.editBlockReason) return unchanged(form, row.editBlockReason + " Edit the detailed rows below; nothing was changed here.");
  if (row.loadCount === 0 && form.loads.length >= 500) return unchanged(form, "The load list is full. No circuit values were changed.");
  if (row.wayCount === 0 && form.assignments.length >= 2000) return unchanged(form, "The way list is full. No circuit values were changed.");

  const loadIndex = row.loadCount === 1 ? form.loads.findIndex((entry) => circuitKey(entry.circuitId) === row.key) : -1;
  const assignmentIndex = row.wayCount === 1 ? form.assignments.findIndex((entry) => circuitKey(entry.circuitId) === row.key) : -1;
  const priorLoad = loadIndex >= 0 ? form.loads[loadIndex] : createEmptyElectricalLoad();
  const priorAssignment = assignmentIndex >= 0 ? form.assignments[assignmentIndex] : createEmptyElectricalAssignment();
  const boardId = patch.boardId ?? row.boardId;
  const load = {
    ...priorLoad,
    circuitId: row.circuitId,
    boardId,
    connectedKw: patch.connectedKw ?? priorLoad.connectedKw,
    phase: patch.phase ?? priorLoad.phase,
  };
  // A three-phase circuit phase is not a single-way phase. Keep any supplied way phase as entered.
  const wayPhase = patch.phase === undefined || patch.phase === "3-phase" ? priorAssignment.phase : patch.phase;
  const assignment = {
    ...priorAssignment,
    circuitId: row.circuitId,
    boardId,
    wayNumber: patch.wayNumber ?? priorAssignment.wayNumber,
    phase: wayPhase,
  };
  const loads = loadIndex < 0
    ? [...form.loads, load]
    : form.loads.map((entry, index) => index === loadIndex ? load : entry);
  const assignments = assignmentIndex < 0
    ? [...form.assignments, assignment]
    : form.assignments.map((entry, index) => index === assignmentIndex ? assignment : entry);
  const identityCircuits = row.identityCount === 1
    ? form.identityCircuits.map((entry) => circuitKey(entry.circuitId) === row.key ? { ...entry, boardId } : entry)
    : form.identityCircuits;
  return { value: { ...form, loads, assignments, identityCircuits, calculated: false }, error: null };
}

function validateDraft(draft: ElectricalCircuitEntryDraft, form: ElectricalForm): string | null {
  const circuitId = draft.circuitId.trim();
  if (!circuitId) return "Enter a circuit id before adding the row.";
  if (circuitId.length > 1000) return "Circuit id is longer than 1000 characters. Nothing was added.";
  if (buildElectricalCircuitEntryRows(form).some((row) => row.key === circuitKey(circuitId))) {
    return "Circuit id " + circuitId + " already appears in the worksheet. No row was added.";
  }
  if (!draft.loadSourceReference.trim()) return "Enter a source reference for the connected load before adding the row.";
  if (draft.boardId.length > 1000) return "Board id is longer than 1000 characters. Nothing was added.";
  if (draft.connectedKw.length > 80) return "Load kW is longer than 80 characters. Nothing was added.";
  if (draft.loadSourceReference.length > 1000) return "Load source reference is longer than 1000 characters. Nothing was added.";
  if (draft.wayNumber.length > 80) return "Way number is longer than 80 characters. Nothing was added.";
  if (form.loads.length >= 500) return "The load list is full. Nothing was added.";
  if (form.assignments.length >= 2000) return "The way list is full. Nothing was added.";
  if (draft.includeVoltageDrop && form.voltageRuns.length >= 200) return "The voltage-drop run list is full. Nothing was added.";
  return null;
}

export function addElectricalCircuitEntry(form: ElectricalForm, draft: ElectricalCircuitEntryDraft): ElectricalCircuitEntryChange {
  const error = validateDraft(draft, form);
  if (error) return unchanged(form, error);
  const circuitId = draft.circuitId.trim();
  const phase = draft.phase;
  const load = {
    ...createEmptyElectricalLoad(),
    circuitId,
    boardId: draft.boardId,
    phase,
    connectedKw: { value: draft.connectedKw, sourceReference: draft.loadSourceReference },
  };
  const assignment = {
    ...createEmptyElectricalAssignment(),
    circuitId,
    boardId: draft.boardId,
    wayNumber: draft.wayNumber,
    phase: phase === "3-phase" ? "not stated" as const : phase,
  };
  return {
    value: {
      ...form,
      loads: [...form.loads, load],
      assignments: [...form.assignments, assignment],
      voltageRuns: draft.includeVoltageDrop ? [...form.voltageRuns, { ...createEmptyElectricalVoltageRun(), circuitId }] : form.voltageRuns,
      calculated: false,
    },
    error: null,
  };
}

export function addElectricalCircuitVoltageRun(form: ElectricalForm, circuitId: string): ElectricalCircuitEntryChange {
  const row = findRow(form, circuitId);
  if (!row) return unchanged(form, "This circuit is no longer listed. No voltage-drop run was added.");
  if (row.voltageRunCount > 0) return unchanged(form, "A voltage-drop run is already listed for " + row.circuitId + ". Edit its details below; no run was added.");
  if (form.voltageRuns.length >= 200) return unchanged(form, "The voltage-drop run list is full. No run was added.");
  return {
    value: { ...form, voltageRuns: [...form.voltageRuns, { ...createEmptyElectricalVoltageRun(), circuitId: row.circuitId }], calculated: false },
    error: null,
  };
}

/** Rename all locally linked records through the same refusal and propagation rules as the circuit list. */
export function renameElectricalCircuitEntry(form: ElectricalForm, previousId: string, nextId: string): ElectricalCircuitEntryChange {
  const row = findRow(form, previousId);
  if (!row) return unchanged(form, "This circuit is no longer listed. No circuit values were changed.");
  if (row.editBlockReason) return unchanged(form, row.editBlockReason + " Edit the detailed rows below; nothing was changed here.");
  const previous = previousId.trim();
  const next = nextId.trim();
  if (!next) return unchanged(form, "Circuit id cannot be empty. The previous id and linked records were kept.");
  if (next.length > 1000) return unchanged(form, "Circuit id is longer than 1000 characters. The previous id and linked records were kept.");

  const registryIndexes = form.identityCircuits
    .map((entry, index) => circuitKey(entry.circuitId) === row.key ? index : -1)
    .filter((index) => index >= 0);
  const usesTemporaryRegistry = registryIndexes.length === 0;
  const registryIndex = usesTemporaryRegistry ? form.identityCircuits.length : registryIndexes[0];
  const candidate = usesTemporaryRegistry
    ? { ...form, identityCircuits: [...form.identityCircuits, { ...createEmptyElectricalIdentityCircuit(), circuitId: previous, boardId: row.boardId }] }
    : form;
  const error = electricalCircuitRenameError(candidate, registryIndex, previous, next);
  if (error) return unchanged(form, error);
  const renamed = renameElectricalCircuit(candidate, registryIndex, previous, next);
  return {
    value: usesTemporaryRegistry ? { ...renamed, identityCircuits: form.identityCircuits } : renamed,
    error: null,
  };
}
