import type { ElectricalForm } from "./electricalForm.ts";

const importedMention = (reference: ElectricalForm["identityReferences"][number]) =>
  reference.importedFromCsv === true || /^Imported from .+, line \d+$/i.test(reference.sourceReference ?? "");

const normalizedCircuitId = (value: string) => value.trim().toUpperCase();
const duplicateCircuitMessage = (id: string, place: string) =>
  `Circuit id ${id} already ${place} (circuit ids are compared without case). Remove or rename one of the rows before saving.`;

function locallyReferencedCircuitIds(form: ElectricalForm): string[] {
  return [
    ...form.loads.map(row => row.circuitId),
    ...form.assignments.map(row => row.circuitId),
    ...form.voltageRuns.map(row => row.circuitId),
    ...form.protectionCircuits.map(row => row.circuitId),
    ...form.protectionDevices.map(row => row.circuitId),
    ...form.earthingCircuits.map(row => row.circuitId),
    ...form.testRequirements.map(row => row.circuitId),
    ...form.testResults.map(row => row.circuitId),
    ...form.identityReferences.filter(reference => !importedMention(reference)).map(row => row.circuitId),
    ...form.containmentRoutes.flatMap(route => route.circuitIds.split(",")),
    ...form.containmentCableTable.cables.map(row => row.circuitId),
  ].map(normalizedCircuitId).filter(Boolean);
}

function locallyReferencedOnlyOnBoard(form: ElectricalForm, circuitKey: string, boardId: string): boolean {
  const targetBoard = boardId.trim().toUpperCase();
  if (!targetBoard) return false;
  let matched = false;
  let otherOrUnscoped = false;
  const inspect = (circuitId: string, referencedBoard: string) => {
    if (normalizedCircuitId(circuitId) !== circuitKey) return;
    if (referencedBoard.trim().toUpperCase() !== targetBoard) otherOrUnscoped = true;
    else matched = true;
  };
  const inspectUnscoped = (circuitId: string) => {
    if (normalizedCircuitId(circuitId) === circuitKey) otherOrUnscoped = true;
  };
  for (const row of form.loads) inspect(row.circuitId, row.boardId);
  for (const row of form.assignments) inspect(row.circuitId, row.boardId);
  for (const row of form.identityReferences.filter(reference => !importedMention(reference))) inspect(row.circuitId, row.boardId);
  for (const row of form.voltageRuns) inspectUnscoped(row.circuitId);
  for (const row of form.protectionCircuits) inspectUnscoped(row.circuitId);
  for (const row of form.protectionDevices) inspectUnscoped(row.circuitId);
  for (const row of form.earthingCircuits) inspectUnscoped(row.circuitId);
  for (const row of form.testRequirements) inspectUnscoped(row.circuitId);
  for (const row of form.testResults) inspectUnscoped(row.circuitId);
  for (const route of form.containmentRoutes) {
    for (const circuitId of route.circuitIds.split(",")) inspectUnscoped(circuitId);
  }
  for (const cable of form.containmentCableTable.cables) inspectUnscoped(cable.circuitId);
  return matched && !otherOrUnscoped;
}

function hasAmbiguousRegistryId(form: ElectricalForm, registryIndex: number, oldKey: string): boolean {
  return oldKey !== "" && form.identityCircuits.some((row, index) => index !== registryIndex && normalizedCircuitId(row.circuitId) === oldKey);
}

/**
 * A duplicate saved registry row can be recovered by adopting a same-board id
 * carried by local records and absent from the circuit list. This changes the
 * registry row only; the duplicate old id linked records stay as entered.
 */
function canRecoverByAdoptingScheduleId(form: ElectricalForm, registryIndex: number, oldKey: string, nextKey: string): boolean {
  if (!oldKey || oldKey === nextKey || !hasAmbiguousRegistryId(form, registryIndex, oldKey)) return false;
  if (form.identityCircuits.some(row => normalizedCircuitId(row.circuitId) === nextKey)) return false;
  const boardId = form.identityCircuits[registryIndex]?.boardId ?? "";
  return locallyReferencedOnlyOnBoard(form, nextKey, boardId);
}

/** Returns a plain refusal reason before the registry or any linked record is changed. */
export function electricalCircuitRenameError(form: ElectricalForm, registryIndex: number, previousId: string, nextId: string): string | null {
  if (registryIndex < 0 || registryIndex >= form.identityCircuits.length) return "Circuit rename was not saved because the selected row is no longer in the list.";
  const oldId = previousId.trim();
  const next = nextId.trim();
  const oldKey = normalizedCircuitId(oldId);
  const nextKey = normalizedCircuitId(next);
  if (nextKey === "") return oldKey === "" ? null : "Circuit id cannot be empty. The previous id and linked records were kept.";
  if (form.identityCircuits.some((row, index) => index !== registryIndex && normalizedCircuitId(row.circuitId) === nextKey)) {
    return duplicateCircuitMessage(next, "exists in the circuit list");
  }
  if (form.identityAliases.some(alias => normalizedCircuitId(alias.aliasId) === nextKey)) {
    return `Circuit id ${next} is already used as an alias. Remove or rename the alias before using this id for a listed circuit.`;
  }
  if (oldKey === nextKey) return null;
  const recoveryAdoption = canRecoverByAdoptingScheduleId(form, registryIndex, oldKey, nextKey);
  if (oldKey !== "" && locallyReferencedCircuitIds(form).includes(nextKey) && !recoveryAdoption) {
    return duplicateCircuitMessage(next, "appears in another record");
  }
  if (hasAmbiguousRegistryId(form, registryIndex, oldKey) && !recoveryAdoption) {
    return `Circuit id ${oldId} appears more than once in the circuit list (ids ignore case), so it cannot be renamed without ambiguity. Remove or rename one of the rows first.`;
  }
  return null;
}

/**
 * Commits a circuit id edit that began in the registry. A refused rename returns the original
 * form without changing any record. Imported CSV mentions stay as supplied so a stale external
 * id remains visible to the identity check.
 */
export function renameElectricalCircuit(form: ElectricalForm, registryIndex: number, previousId: string, nextId: string): ElectricalForm {
  if (electricalCircuitRenameError(form, registryIndex, previousId, nextId)) return form;
  const oldId = previousId.trim();
  const oldKey = normalizedCircuitId(oldId);
  const next = nextId.trim();
  if (oldId === next) return form;
  const recoveryAdoption = canRecoverByAdoptingScheduleId(form, registryIndex, oldKey, normalizedCircuitId(next));
  const updatedRegistry = form.identityCircuits.map((row, index) => index === registryIndex ? { ...row, circuitId: next } : row);
  const updatedAliases = oldKey === "" ? form.identityAliases : form.identityAliases.map(alias => normalizedCircuitId(alias.circuitId) === oldKey ? { ...alias, circuitId: next } : alias);
  const base = { ...form, identityCircuits: updatedRegistry, identityAliases: updatedAliases, calculated: false };
  if (oldKey === "" || recoveryAdoption) return base;
  const replaceId = <T extends { circuitId: string }>(rows: T[]): T[] => rows.map(row => normalizedCircuitId(row.circuitId) === oldKey ? { ...row, circuitId: next } : row);
  const routes = form.containmentRoutes.map(route => ({
    ...route,
    circuitIds: route.circuitIds.split(",").map(value => value.trim()).map(value => normalizedCircuitId(value) === oldKey ? next : value).join(", "),
  }));
  return {
    ...base,
    voltageRuns: replaceId(form.voltageRuns),
    loads: replaceId(form.loads),
    assignments: replaceId(form.assignments),
    protectionCircuits: replaceId(form.protectionCircuits),
    protectionDevices: replaceId(form.protectionDevices),
    earthingCircuits: replaceId(form.earthingCircuits),
    testRequirements: replaceId(form.testRequirements),
    testResults: replaceId(form.testResults),
    identityReferences: form.identityReferences.map(reference => normalizedCircuitId(reference.circuitId) === oldKey && !importedMention(reference)
      ? { ...reference, circuitId: next }
      : reference),
    containmentRoutes: routes,
    containmentCableTable: { ...form.containmentCableTable, cables: replaceId(form.containmentCableTable.cables) },
  };
}
