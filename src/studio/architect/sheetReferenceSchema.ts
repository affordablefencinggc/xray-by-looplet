import { z } from "zod";

/**
 * D-12: a cross-sheet reference as the design holds it (the same record that was kept in this browser until the references moved into the design): a label, the sheet it is on, the sheet it points
 * to, and either the live sheet (toIssueId null) or one issued revision. A reference may be marked as the target of the design's section line (section: true), which the Section tool does not store itself: the design has
 * one section line, so at most one reference carries the marker. The rules between records (no repeated id, no repeated label on one sheet, one section target) are in validateSheetReferences.
 */
export const SHEET_REFERENCE_MAX = 200;
export const sheetReferenceSchema = z
  .object({
    id: z.string().min(1).max(100),
    label: z.string().max(60).refine((s) => s.trim().length > 0, "A reference needs a label."),
    fromSheetId: z.string().min(1).max(100),
    toSheetId: z.string().min(1).max(100),
    toIssueId: z.string().min(1).max(100).nullable(),
    /** A detail on the target sheet (one of its viewports); absent when the reference points at the whole sheet. */
    toViewportId: z.string().min(1).max(100).nullable().optional(),
    /** Set (true) on the reference that is the target of the design's section line; absent on every other. */
    section: z.literal(true).optional(),
    createdAt: z.string().min(1).max(40),
  })
  .strict();

export function validateSheetReferences(list: readonly z.infer<typeof sheetReferenceSchema>[] | undefined): void {
  const refs = list ?? [];
  if (new Set(refs.map((r) => r.id)).size !== refs.length) throw Error("A cross-sheet reference id is repeated.");
  if (refs.filter((r) => r.section).length > 1) throw Error("The design has one section line, so only one reference can be its target.");
  const seen = new Set<string>();
  for (const r of refs) {
    const key = `${r.fromSheetId}|${r.label.trim().toLowerCase()}`;
    if (seen.has(key)) throw Error(`This sheet already has a reference labelled ${r.label.trim()}.`);
    seen.add(key);
  }
}
