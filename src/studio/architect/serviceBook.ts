import { z } from "zod";
import { parseServiceStudy, serviceStudyCurrent, type SavedStudy } from "./serviceStudy.ts";
import { serviceRoutingBody, type RoutingSpec } from "./serviceRouting.ts";
import type { ArchitectProject } from "./model.ts";

/** One active coordinated set and exactly one reversible transaction, even after reload.
 * Stored inside the project record. No other job, quote or drawing table owns this data. */
export type ServiceBook = {
  schema: "xray.service-book/v1";
  current: SavedStudy | null;
  alternate: SavedStudy | null;
  next: "undo" | "redo" | null;
  copiedInputs?: RoutingSpec;
};
export type ServiceChange = { kind: "accept"; study: SavedStudy } | { kind: "remove" } | { kind: "undo" } | { kind: "redo" };

const saved = z.unknown().transform((v, ctx) => {
  try { return parseServiceStudy(v); }
  catch { ctx.addIssue({ code: "custom", message: "Invalid service geometry or receipt." }); return z.NEVER; }
});
const copiedInputs = z.unknown().transform((value, ctx) => {
  try { return serviceRoutingBody(value).request as RoutingSpec; }
  catch { ctx.addIssue({ code: "custom", message: "Invalid copied route inputs." }); return z.NEVER; }
});
export const serviceBookSchema = z.object({
  schema: z.literal("xray.service-book/v1"),
  current: saved.nullable(), alternate: saved.nullable(),
  next: z.enum(["undo", "redo"]).nullable(), copiedInputs: copiedInputs.optional(),
}).strict().refine(v => v.next === null
  ? !!v.copiedInputs && !v.current && !v.alternate
  : !!(v.current || v.alternate), "A route history step needs a saved set or copied inputs.");

export function serviceBookForCopy(book?: ServiceBook): ServiceBook | undefined {
  // The source design belongs to the original job. The copy needs a fresh coordination run.
  const spec = book?.current?.spec ?? book?.copiedInputs;
  return spec && { schema: "xray.service-book/v1", current: null, alternate: null, next: null, copiedInputs: structuredClone(spec) };
}

export function routeLength(study?: SavedStudy | null) {
  return study?.routes.reduce((sum, row) => sum + row.lengthMm, 0) ?? 0;
}

export function routeChanges(previous: SavedStudy | null, candidate: SavedStudy | null) {
  const old = new Map(previous?.routes.map(r => [r.id, r]));
  const next = new Map(candidate?.routes.map(r => [r.id, r]));
  return [...new Set([...old.keys(), ...next.keys()])].map(id => {
    const before = old.get(id), after = next.get(id);
    const state = !before ? "Added" : !after ? "Removed" :
      before.trade !== after.trade || JSON.stringify(before.size) !== JSON.stringify(after.size) ||
      JSON.stringify(before.points) !== JSON.stringify(after.points) ? "Changed" : "Same";
    return { id, state, before: before?.lengthMm, after: after?.lengthMm, delta: (after?.lengthMm ?? 0) - (before?.lengthMm ?? 0) };
  });
}

export function changeServiceBook(book: ServiceBook | undefined, change: ServiceChange, project: ArchitectProject): ServiceBook {
  const prior = book?.current ?? null;
  if (book && [prior, book.alternate].some(s => s && s.designId !== project.id)) throw Error("Route history belongs to another project.");
  if (change.kind === "undo" || change.kind === "redo") {
    if (!book || book.next !== change.kind) throw Error("This route history step is no longer available.");
    // A historical set can return for inspection, but is hidden from the model if its geometry is stale.
    return { ...book, current: book.alternate, alternate: prior, next: change.kind === "undo" ? "redo" : "undo" };
  }
  if (change.kind !== "accept" && change.kind !== "remove") throw Error("Unknown service change.");
  if (change.kind === "remove" && !prior) throw Error("There is no saved route set to remove.");
  const candidate = change.kind === "accept" ? parseServiceStudy(change.study) : null;
  if (candidate && (candidate.sourceRevision !== project.revision || !serviceStudyCurrent(candidate, project)))
    throw Error("This design changed. Recalculate before saving routes.");
  if (candidate && prior && candidate.inputSha256 === prior.inputSha256 &&
      JSON.stringify(candidate) === JSON.stringify(prior)) throw Error("These routes are already saved.");
  return { schema: "xray.service-book/v1", current: candidate, alternate: prior, next: "undo",
    ...(book?.copiedInputs && !prior ? { copiedInputs: book.copiedInputs } : {}) };
}
