import { z } from "zod";
import { projectToClashBoxes } from "../architect/clashBoxes.ts";
import { detectClashes } from "../architect/clashCheck.ts";
import type { ArchitectProject } from "../architect/model.ts";

export const designSections = ["levels", "walls", "openings", "slabs", "roofs", "stairs", "elevators", "roomTags", "columns", "checks"] as const;
export const inspectionFields = {
  section: z.enum(designSections).optional(),
  expectedRevision: z.number().int().positive().optional(),
  offset: z.number().int().nonnegative().optional(),
  clearanceMm: z.number().finite().nonnegative().optional(),
};
type Inspection = { [K in keyof typeof inspectionFields]: z.infer<typeof inspectionFields[K]> };

/** A targeted read is bound to the mounted snapshot. Never send a slice as if it were the entire project. */
export function inspectDesign(raw: unknown, args: Partial<Inspection> & { expectedJobId: string }) {
  const { section, expectedRevision, offset = 0, clearanceMm = 100 } = args;
  if (args.clearanceMm !== undefined && section !== "checks") throw Error("Clearance applies only to checks.");
  if (args.offset !== undefined && !section) throw Error("Choose a design section before paging.");
  if (offset > 0 && expectedRevision === undefined) throw Error("Use the design revision from the first page.");
  const snapshot = raw as { project?: ArchitectProject; pendingDraft?: boolean; blocked?: boolean; ready?: boolean; error?: string };
  const p = snapshot?.project;
  if (!p || p.id !== args.expectedJobId || !Number.isInteger(p.revision)) throw Error("Read the current design again before inspecting it.");
  if (expectedRevision !== undefined && p.revision !== expectedRevision) throw Error("The design revision changed. Read the design again from the start.");
  if (!section) return raw;
  if (snapshot.blocked || snapshot.ready === false || snapshot.error) throw Error("Resolve the design loading or recovery issue before inspecting it.");
  // Same scope and defaults as ClashCheckPanel. A roof intersection cannot be inferred from this check.
  const report = section === "checks" ? detectClashes(projectToClashBoxes(p), { hardToleranceMm: 1, clearanceMm }) : null;
  const rows = section === "checks" ? report!.findings : p[section] ?? [];
  if (offset > rows.length) throw Error("The requested offset is beyond the end of this design section.");
  const items: unknown[] = [];
  let size = 0;
  for (let i = offset; i < rows.length && items.length < 40; i++) {
    const length = JSON.stringify(rows[i]).length;
    if (size + length > 60000 && items.length) break;
    if (length > 90000) throw Error("This design item is too large for one tool result. Inspect it in Design.");
    items.push(rows[i]);
    size += length;
  }
  return {
    projectId: p.id, designRevision: p.revision, pendingDraft: !!snapshot.pendingDraft, section,
    ...(report && {
      scope: "Model wall and column bounding boxes only. No roof test or compliance assessment.",
      hardToleranceMm: 1, clearanceMm, checkedElements: report.checkedElements,
      hardCount: report.hardCount, clearanceCount: report.clearanceCount,
    }),
    offset, total: rows.length, items, nextOffset: offset + items.length < rows.length ? offset + items.length : null,
  };
}
