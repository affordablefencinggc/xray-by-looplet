import type { ElectricalForm } from "./electricalForm.ts";

const importedMention = (reference: ElectricalForm["identityReferences"][number]) =>
  reference.importedFromCsv === true || /^Imported from .+, line \d+$/i.test(reference.sourceReference ?? "");

/** Returns a plain refusal reason before the registry or any linked record is changed. */
export function electricalCircuitRenameError(form: ElectricalForm, registryIndex: number, previousId: string, nextId: string): string | null {
  if (registryIndex < 0 || registryIndex >= form.identityCircuits.length) return "Circuit rename was not saved because the selected row is no longer in the list.";
  const oldId = previousId.trim();
  const next = nextId.trim();
  if (next === "") return oldId === "" ? null : "Circuit id cannot be empty. The previous id and linked records were kept.";
  if (oldId === next) return null;
  if (form.identityCircuits.some((row, index) => index !== registryIndex && row.circuitId.trim() === next)) {
    return `Circuit id ${next} already exists. The previous id and linked records were kept.`;
  }
  if (oldId === "") return null;
  if (form.identityCircuits.some((row, index) => index !== registryIndex && row.circuitId.trim() === oldId)) {
    return `Circuit id ${oldId} appears more than once, so it cannot be renamed without ambiguity.`;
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
  const next = nextId.trim();
  if (oldId === next) return form;
  const updatedRegistry = form.identityCircuits.map((row, index) => index === registryIndex ? { ...row, circuitId: next } : row);
  const base = { ...form, identityCircuits: updatedRegistry, calculated: false };
  if (oldId === "") return base;
  const replaceId = <T extends { circuitId: string }>(rows: T[]): T[] => rows.map(row => row.circuitId.trim() === oldId ? { ...row, circuitId: next } : row);
  const routes = form.containmentRoutes.map(route => ({
    ...route,
    circuitIds: route.circuitIds.split(",").map(value => value.trim()).map(value => value === oldId ? next : value).join(", "),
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
    identityReferences: form.identityReferences.map(reference => reference.circuitId.trim() === oldId && !importedMention(reference)
      ? { ...reference, circuitId: next }
      : reference),
    containmentRoutes: routes,
  };
}
