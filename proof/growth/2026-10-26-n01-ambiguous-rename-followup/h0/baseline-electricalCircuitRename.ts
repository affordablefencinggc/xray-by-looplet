import type { ElectricalForm } from "../../../../src/studio/industries/electrical/electricalForm.ts";

const importedMention = (reference: ElectricalForm["identityReferences"][number]) =>
  reference.importedFromCsv === true || /^Imported from .+, line \d+$/i.test(reference.sourceReference ?? "");

/**
 * Commits a circuit id edit that began in the registry. The selected registry row has already
 * received the new text in the controlled input; this function propagates only an unambiguous
 * prior id through locally owned records and typed mentions. Imported CSV mentions stay as
 * supplied so a stale external id remains visible to the identity check.
 */
export function renameElectricalCircuit(form: ElectricalForm, registryIndex: number, previousId: string, nextId: string): ElectricalForm {
  const oldId = previousId.trim();
  const next = nextId;
  const updatedRegistry = form.identityCircuits.map((row, index) => index === registryIndex ? { ...row, circuitId: next } : row);
  const base = { ...form, identityCircuits: updatedRegistry, calculated: false };
  if (registryIndex < 0 || registryIndex >= form.identityCircuits.length || oldId === "" || oldId === next.trim()) return base;
  // After the selected row has changed, another remaining old id makes the rename ambiguous.
  if (form.identityCircuits.some((row, index) => index !== registryIndex && row.circuitId.trim() === oldId)) return base;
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

