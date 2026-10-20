export type CapabilityChecklistChecks = Record<string, boolean>;

export type CapabilityChecklistSnapshot = {
  projectId: string;
  checks: CapabilityChecklistChecks;
  error: string;
};

type ChecklistStorage = Pick<Storage, "getItem" | "setItem">;

export function capabilitiesChecklistStorageKey(projectId: string): string {
  return `xray.capabilities-checklist.v1:${projectId}`;
}

export function readCapabilitiesChecklist(
  projectId: string,
  storage: Pick<ChecklistStorage, "getItem"> | null,
): CapabilityChecklistSnapshot {
  if (!storage) return { projectId, checks: {}, error: "" };
  try {
    const value = JSON.parse(storage.getItem(capabilitiesChecklistStorageKey(projectId)) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) throw Error();
    return {
      projectId,
      checks: Object.fromEntries(
        Object.entries(value).filter(([key, checked]) => key.length < 100 && typeof checked === "boolean"),
      ) as CapabilityChecklistChecks,
      error: "",
    };
  } catch {
    return {
      projectId,
      checks: {},
      error: "Saved checklist could not be read. Your drawing data is unaffected.",
    };
  }
}

export function capabilitiesChecklistForProject(
  projectId: string,
  snapshot: CapabilityChecklistSnapshot | null,
): { ready: boolean; checks: CapabilityChecklistChecks; error: string } {
  if (!snapshot || snapshot.projectId !== projectId) return { ready: false, checks: {}, error: "" };
  return { ready: true, checks: snapshot.checks, error: snapshot.error };
}

export function saveCapabilitiesChecklist(
  projectId: string,
  loadedProjectId: string,
  checks: CapabilityChecklistChecks,
  storage: Pick<ChecklistStorage, "setItem">,
): boolean {
  if (projectId !== loadedProjectId) return false;
  storage.setItem(capabilitiesChecklistStorageKey(projectId), JSON.stringify(checks));
  return true;
}
