import { CALLOUT_RADIUS_MM } from "./sheetCallouts.ts";

/**
 * D-12: where a cross-sheet reference is drawn on its sheet.
 *
 * A reference (sheetReferenceRules.ts) is a record in the sheet register. A placement says where on its own sheet that reference is printed as a
 * callout. It is kept in its own record, per project, so a reference made before callouts existed is simply not placed and nothing about it changes.
 * The position is in paper millimetres from the sheet's top-left corner, the bubble's centre.
 */
export const CALLOUT_PLACEMENT_LIMIT = 200;
export type CalloutPlacement = { referenceId: string; x: number; y: number };
export type CalloutPlacementSession = { projectId: string; value: CalloutPlacement[]; raw: string | null; blocked: boolean; error: string | null };
type Store = Pick<Storage, "getItem" | "setItem">;

/** The sheet frame is 8 mm in from the paper edge; the title block takes the bottom 42 mm (see exportDrawingPdf and the paper preview). */
const FRAME_MM = 8, TITLE_BLOCK_MM = 42;

export const calloutPlacementsKey = (projectId: string) => {
  if (!projectId.trim()) throw Error("A project identity is required for placed callouts.");
  return `xray:sheet-callouts:v1:${encodeURIComponent(projectId)}`;
};

function valid(e: unknown): e is CalloutPlacement {
  if (!e || typeof e !== "object") return false;
  const r = e as Record<string, unknown>;
  return typeof r.referenceId === "string" && r.referenceId.length > 0 && r.referenceId.length <= 100
    && typeof r.x === "number" && Number.isFinite(r.x) && r.x >= 0 && r.x <= 2000
    && typeof r.y === "number" && Number.isFinite(r.y) && r.y >= 0 && r.y <= 2000;
}

export function readCalloutPlacements(storage: Pick<Storage, "getItem">, projectId: string): CalloutPlacementSession {
  let raw: string | null = null;
  try {
    raw = storage.getItem(calloutPlacementsKey(projectId));
    if (raw === null) return { projectId, value: [], raw, blocked: false, error: null };
    const parsed = JSON.parse(raw) as { projectId?: unknown; placements?: unknown };
    if (!parsed || parsed.projectId !== projectId || !Array.isArray(parsed.placements) || !parsed.placements.every(valid) || parsed.placements.length > CALLOUT_PLACEMENT_LIMIT) throw Error("unreadable");
    return { projectId, value: parsed.placements as CalloutPlacement[], raw, blocked: false, error: null };
  } catch {
    return { projectId, value: [], raw, blocked: true, error: "Saved callout positions could not be read. They are preserved; placing or removing callouts is blocked." };
  }
}

/** Compare-and-write at this project's address only. Returns the new session; a blocked or stale session writes nothing. */
export function saveCalloutPlacements(storage: Store, session: CalloutPlacementSession, next: CalloutPlacement[]): CalloutPlacementSession {
  if (session.blocked) return session;
  try {
    if (!next.every(valid) || next.length > CALLOUT_PLACEMENT_LIMIT) throw Error("Callout positions are invalid.");
    const key = calloutPlacementsKey(session.projectId);
    if (storage.getItem(key) !== session.raw) return { ...session, blocked: true, error: "Callout positions changed in another window. Reload before editing." };
    const raw = JSON.stringify({ projectId: session.projectId, placements: next });
    storage.setItem(key, raw);
    return { projectId: session.projectId, value: next, raw, blocked: false, error: null };
  } catch (e) { return { ...session, error: `Callout positions were not saved: ${e instanceof Error ? e.message : String(e)}` }; }
}

/** Put a reference's callout at a point on a sheet of this paper size (millimetres). A reference has one place; placing it again moves it. */
export function placeCallout(list: readonly CalloutPlacement[], referenceId: string, at: { x: number; y: number }, paper: readonly [number, number]): CalloutPlacement[] {
  const margin = FRAME_MM + CALLOUT_RADIUS_MM;
  const [w, h] = paper;
  const lowest = h - TITLE_BLOCK_MM - CALLOUT_RADIUS_MM - 2;
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y) || at.x < margin || at.x > w - margin || at.y < margin || at.y > lowest)
    throw Error("Place the callout inside the sheet's frame, above the title block.");
  const placement = { referenceId, x: Math.round(at.x * 10) / 10, y: Math.round(at.y * 10) / 10 };
  if (list.some((p) => p.referenceId === referenceId)) return list.map((p) => (p.referenceId === referenceId ? placement : p));
  if (list.length >= CALLOUT_PLACEMENT_LIMIT) throw Error("The project has the maximum number of placed callouts.");
  return [...list, placement];
}

export function removeCalloutPlacement(list: readonly CalloutPlacement[], referenceId: string): CalloutPlacement[] {
  return list.filter((p) => p.referenceId !== referenceId);
}
