import { authoredSheets } from "./authoredSheetSet.ts";
import { storageWriteFailure } from "../../lib/storageFailure.ts";
import { issueHistory } from "./issueHistory.ts";
import type { ArchitectProject } from "./model.ts";
import { validateSheetReferences } from "./sheetReferenceSchema.ts";
import { targetViewports } from "./sheetDetailTargets.ts";

/**
 * D-12: explicit references from one drawing sheet to another sheet, optionally pinned to the issued revision of that sheet. A reference is a
 * record the person makes in the sheet register: a label ("Detail 3"), the sheet it is on, the sheet it points to, and either the live sheet or
 * one issued revision. Opening it shows the intended sheet at the intended revision. It says so plainly when that revision has since been
 * superseded, or when the target sheet is archived or gone. A reference can also be placed on its sheet as a drawn callout (sheetCallouts.ts), which is a
 * link inside an issued PDF set when its target is a sheet of that issue; the reference itself is part of the design (sheetReferences); the record in this browser is only read, once, to move older references in (migrateLegacyReferences).
 */
export const SHEET_REFERENCE_LIMIT = 200;
export type SheetReference = { id: string; label: string; fromSheetId: string; toSheetId: string; toIssueId: string | null; /** True on the reference that is the target of the design's section line (at most one); absent on every other. */ section?: true; /** A detail (viewport) on the target sheet, absent for the whole sheet. */ toViewportId?: string | null; createdAt: string };
export type SheetReferenceSession = { projectId: string; value: SheetReference[]; raw: string | null; blocked: boolean; error: string | null };
type Store = Pick<Storage, "getItem" | "setItem">;

export const sheetReferencesKey = (projectId: string) => {
  if (!projectId.trim()) throw Error("A project identity is required for sheet references.");
  return `xray:sheet-references:v1:${encodeURIComponent(projectId)}`;
};

function valid(e: unknown): e is SheetReference {
  if (!e || typeof e !== "object") return false;
  const r = e as Record<string, unknown>;
  return typeof r.id === "string" && r.id.length > 0 && typeof r.label === "string" && r.label.trim().length > 0 && r.label.length <= 60
    && typeof r.fromSheetId === "string" && typeof r.toSheetId === "string" && (r.toIssueId === null || typeof r.toIssueId === "string") && (r.toViewportId === undefined || r.toViewportId === null || typeof r.toViewportId === "string") && (r.section === undefined || r.section === true) && typeof r.createdAt === "string";
}

export function readSheetReferences(storage: Pick<Storage, "getItem">, projectId: string): SheetReferenceSession {
  let raw: string | null = null;
  try {
    raw = storage.getItem(sheetReferencesKey(projectId));
    if (raw === null) return { projectId, value: [], raw, blocked: false, error: null };
    const parsed = JSON.parse(raw) as { projectId?: unknown; references?: unknown };
    if (!parsed || parsed.projectId !== projectId || !Array.isArray(parsed.references) || !parsed.references.every(valid) || parsed.references.length > SHEET_REFERENCE_LIMIT) throw Error("unreadable");
    return { projectId, value: parsed.references as SheetReference[], raw, blocked: false, error: null };
  } catch {
    return { projectId, value: [], raw, blocked: true, error: "Saved sheet references could not be read. They are preserved; adding or removing references is blocked." };
  }
}

/** Compare-and-write at this project's address only. Returns the new session; a blocked or stale session writes nothing. */
export function saveSheetReferences(storage: Store, session: SheetReferenceSession, next: SheetReference[]): SheetReferenceSession {
  if (session.blocked) return session;
  try {
    if (!next.every(valid) || next.length > SHEET_REFERENCE_LIMIT) throw Error("Sheet references are invalid.");
    const key = sheetReferencesKey(session.projectId);
    if (storage.getItem(key) !== session.raw) return { ...session, blocked: true, error: "Sheet references changed in another window. Reload before editing." };
    const raw = JSON.stringify({ projectId: session.projectId, references: next });
    storage.setItem(key, raw);
    return { projectId: session.projectId, value: next, raw, blocked: false, error: null };
  } catch (e) { return { ...session, error: storageWriteFailure("Sheet references", e, { plural: true }) }; }
}

export type ReferenceStatus =
  | { state: "ok"; text: string }
  | { state: "superseded"; text: string; supersededByRevision: string | null }
  | { state: "archived" | "missing"; text: string };

const sheetLabel = (number: string, name: string) => `${number} ${name}`;

const DETAIL_GONE: ReferenceStatus = { state: "missing", text: "The detail this points to is no longer on that sheet." };
/** The label of the detail a reference points at on its target, null for the whole sheet, "gone" when the target no longer has it. */
function detailOf(project: ArchitectProject, ref: SheetReference): string | null {
  if (!ref.toViewportId) return null;
  return targetViewports(project, ref.toSheetId, ref.toIssueId).find((d) => d.id === ref.toViewportId)?.label ?? "gone";
}

/** What opening this reference would show, and whether it can still be trusted as the intended revision. */
export function referenceStatus(project: ArchitectProject, ref: SheetReference): ReferenceStatus {
  const set = authoredSheets(project);
  const live = set.sheets.find(s => s.id === ref.toSheetId);
  if (ref.toIssueId !== null) {
    const issue = issueHistory(project).find(i => i.id === ref.toIssueId);
    const frozen = issue?.sheets.find(s => s.sheetId === ref.toSheetId);
    if (!issue || !frozen) return { state: "missing", text: "The issued revision this points to is no longer in the project's issue history." };
    const detail = detailOf(project, ref);
    if (detail === "gone") return DETAIL_GONE;
    const where = `${sheetLabel(frozen.number, frozen.name)} at Rev ${issue.designRevision}${detail ? `, ${detail}` : ""}`;
    if (frozen.status === "superseded") {
      const by = frozen.supersededByRevision ?? issue.supersededByRevision ?? null;
      return { state: "superseded", supersededByRevision: by, text: `Points to ${where}, which has been superseded${by ? ` by Rev ${by}` : ""}. Check whether this reference should point to the newer revision.` };
    }
    return { state: "ok", text: `Points to ${where}, the current issued revision.` };
  }
  if (!live) return { state: "missing", text: "The sheet this points to is no longer in the project." };
  if (live.archived) return { state: "archived", text: `The sheet ${live.name} is archived. Recover it from Archived drawing sheets to open it.` };
  const detail = detailOf(project, ref);
  if (detail === "gone") return DETAIL_GONE;
  return { state: "ok", text: `Points to ${live.name}${detail ? `, ${detail}` : ""}, the live sheet (not a fixed revision).` };
}

export function addReference(list: readonly SheetReference[], input: { label: string; fromSheetId: string; toSheetId: string; toIssueId: string | null; toViewportId?: string | null; /** The reference is the target of the design's section line. */ section?: boolean }, makeId: () => string = () => crypto.randomUUID(), now: () => string = () => new Date().toISOString()): SheetReference[] {
  const label = input.label.trim();
  if (!label) throw Error("Give the reference a label, for example Detail 3.");
  if (label.length > 60) throw Error("A reference label can be at most 60 characters.");
  if (input.fromSheetId === input.toSheetId && input.toIssueId === null && !input.toViewportId) throw Error("A reference to the same live sheet it is on does nothing. Pick another sheet or an issued revision.");
  if (list.some(r => r.fromSheetId === input.fromSheetId && r.label.toLowerCase() === label.toLowerCase())) throw Error(`This sheet already has a reference labelled ${label}.`);
  if (list.length >= SHEET_REFERENCE_LIMIT) throw Error("The project has the maximum number of sheet references.");
  if (input.section && list.some(r => r.section)) throw Error("The design has one section line and its target is already set. Remove that reference first to make another.");
  return [...list, { id: makeId(), label, fromSheetId: input.fromSheetId, toSheetId: input.toSheetId, toIssueId: input.toIssueId, ...(input.toViewportId ? { toViewportId: input.toViewportId } : {}), ...(input.section ? { section: true as const } : {}), createdAt: now() }];
}

/**
 * The references moved into the design (sheetReferences). A design that has no list of its own yet takes the references saved in this browser, once: the saved record is left exactly as it was
 * (never rewritten, never deleted), and a design that already has a list, even an empty one, never reads it again. A record that cannot be read, or that a design would refuse, is not moved and is
 * reported; the design is returned unchanged in every case but a move. A move is remembered for the project in this browser (movedReferencesKey, a key of its own): an Undo that takes the move back
 * leaves a design with no list, and without the mark the next reload would copy the references in again.
 */
export const movedReferencesKey = (projectId: string) => `xray:sheet-references:moved:v1:${encodeURIComponent(projectId)}`;
export function migrateLegacyReferences(project: ArchitectProject, storage: Pick<Storage, "getItem" | "setItem"> | null): { project: ArchitectProject; moved: number; problem: string | null } {
  if (project.sheetReferences !== undefined || !storage) return { project, moved: 0, problem: null };
  try { if (storage.getItem(movedReferencesKey(project.id)) !== null) return { project, moved: 0, problem: null }; } catch { /* an unreadable mark is no mark: the old record is read as before */ }
  const saved = readSheetReferences(storage, project.id);
  if (saved.blocked) return { project, moved: 0, problem: "Saved sheet references from before could not be read. They are preserved in this browser and were not moved into the design." };
  if (saved.value.length === 0) return { project, moved: 0, problem: null };
  try {
    validateSheetReferences(saved.value);
  } catch (error) {
    return { project, moved: 0, problem: `Saved sheet references could not be moved into the design: ${error instanceof Error ? error.message : String(error)} They are preserved in this browser.` };
  }
  try { storage.setItem(movedReferencesKey(project.id), "1"); } catch { /* the move still happens; without the mark an Undo of it is copied in again at the next reload, as before */ }
  return { project: { ...project, sheetReferences: saved.value.map((r) => ({ ...r })) }, moved: saved.value.length, problem: null };
}
