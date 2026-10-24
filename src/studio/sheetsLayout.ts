/**
 * Drawings > Sheets & files: how tall the sheet list and the plan are. Both can be dragged (or moved with the arrow keys) and the sizes
 * are remembered on this device. The stored value is untrusted: anything that is not a plain number inside its bounds is replaced by the
 * default, a read or write that fails changes nothing and never throws.
 */
export const SHEETS_LAYOUT_KEY = "xray:sheets-layout:v1";

export type SizeBounds = { min: number; max: number; fallback: number; step: number; bigStep: number };
export type SheetsLayout = { listHeight: number; planHeight: number };
export type LayoutStorage = Pick<Storage, "getItem" | "setItem">;

export const LIST_BOUNDS: SizeBounds = { min: 96, max: 1200, fallback: 300, step: 24, bigStep: 96 };
export const PLAN_BOUNDS: SizeBounds = { min: 240, max: 2400, fallback: 640, step: 24, bigStep: 96 };
export const DEFAULT_LAYOUT: SheetsLayout = { listHeight: LIST_BOUNDS.fallback, planHeight: PLAN_BOUNDS.fallback };

/** A size inside its bounds, in whole pixels. Anything that is not a finite number falls back to the default. */
export function clampSize(value: unknown, bounds: SizeBounds): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return bounds.fallback;
  return Math.min(bounds.max, Math.max(bounds.min, Math.round(value)));
}

/** The size a keyboard key asks for, or null when the key does nothing here. Up makes the box smaller, down makes it larger. */
export function sizeForKey(current: number, key: string, shift: boolean, bounds: SizeBounds): number | null {
  const step = shift ? bounds.bigStep : bounds.step;
  if (key === "ArrowDown") return clampSize(current + step, bounds);
  if (key === "ArrowUp") return clampSize(current - step, bounds);
  if (key === "Home") return bounds.min;
  if (key === "End") return bounds.max;
  return null;
}

export function parseLayout(text: string | null): SheetsLayout {
  try {
    if (!text) return { ...DEFAULT_LAYOUT };
    const raw = JSON.parse(text) as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_LAYOUT };
    const own = (key: string) => Object.prototype.hasOwnProperty.call(raw, key) ? (raw as Record<string, unknown>)[key] : undefined;
    return { listHeight: clampSize(own("listHeight"), LIST_BOUNDS), planHeight: clampSize(own("planHeight"), PLAN_BOUNDS) };
  } catch { return { ...DEFAULT_LAYOUT }; }
}

export function readLayout(storage: LayoutStorage | null): SheetsLayout {
  try { return parseLayout(storage?.getItem(SHEETS_LAYOUT_KEY) ?? null); } catch { return { ...DEFAULT_LAYOUT }; }
}

/** False when the browser could not save the sizes; the sizes still hold for this visit. */
export function writeLayout(storage: LayoutStorage | null, layout: SheetsLayout): boolean {
  try { if (!storage) return false; storage.setItem(SHEETS_LAYOUT_KEY, JSON.stringify(layout)); return true; } catch { return false; }
}

let current: SheetsLayout | null = null;
const listeners = new Set<() => void>();
function browserStorage(): LayoutStorage | null { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } }

export function getSheetsLayout(): SheetsLayout {
  if (!current) current = readLayout(browserStorage());
  return current;
}
export function subscribeSheetsLayout(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function setSheetsLayout(patch: Partial<SheetsLayout>) {
  const before = getSheetsLayout();
  const next = { listHeight: clampSize(patch.listHeight ?? before.listHeight, LIST_BOUNDS), planHeight: clampSize(patch.planHeight ?? before.planHeight, PLAN_BOUNDS) };
  if (next.listHeight === before.listHeight && next.planHeight === before.planHeight) return;
  current = next;
  writeLayout(browserStorage(), next);
  for (const listener of listeners) listener();
}
