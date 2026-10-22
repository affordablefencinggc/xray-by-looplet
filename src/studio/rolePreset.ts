import type { Pane } from "./store";

export const ROLE_PRESET_KEY = "xray.role-preset.v1";
export type RolePreset = "everyone" | "architect" | "estimator";

/**
 * A role preset only chooses where the app opens. It never hides a screen and never changes or copies project data: an architect and an
 * estimator open the same project record, one from the Design screen and the other from Estimate. There are no accounts yet, so the
 * choice is a preference of this browser profile, not of a signed-in person.
 */
export const ROLE_PRESETS: readonly { id: RolePreset; label: string; opensOn: string; pane: Pane; detail: string }[] = [
  { id: "everyone", label: "Everyone", opensOn: "Drawings", pane: "sheets", detail: "Opens on Drawings: open a plan, then measure, design, price and check." },
  { id: "architect", label: "Architect", opensOn: "Design", pane: "sketch", detail: "Opens on Design > Sketch & redesign, where the building is drawn and edited." },
  { id: "estimator", label: "Estimator", opensOn: "Estimate", pane: "cost", detail: "Opens on Estimate > Costs & pricing, where price books and quotes are built." },
];

export function readRolePreset(raw: string | null): RolePreset {
  return ROLE_PRESETS.some(p => p.id === raw) ? (raw as RolePreset) : "everyone";
}

export function landingPane(preset: RolePreset): Pane {
  return (ROLE_PRESETS.find(p => p.id === preset) ?? ROLE_PRESETS[0]).pane;
}

export function loadRolePreset(storage: Pick<Storage, "getItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage): RolePreset {
  try { return readRolePreset(storage?.getItem(ROLE_PRESET_KEY) ?? null); } catch { return "everyone"; }
}

export function saveRolePreset(preset: RolePreset, storage: Pick<Storage, "setItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage): boolean {
  try { storage?.setItem(ROLE_PRESET_KEY, preset); return Boolean(storage); } catch { return false; }
}
