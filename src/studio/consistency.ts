import { designQuantities } from "./architect/geometry.ts";
import { designMaterialSyncBlockedReason, designPrefix } from "./architect/materialBridge.ts";
import type { ArchitectProject } from "./architect/model.ts";
import { layersOf } from "./architect/drawingLayers.ts";
import type { ProjectMaterials } from "./construction/projectMaterials.ts";
import type { PriceBookLibrary } from "./pricing/priceBooks.ts";

/**
 * Q-07: do the drawing, the model and the quantities agree, in numbers, right now? The export log says a file is out of date by its
 * revision number; this compares what the outputs actually say with what the model computes, and names each disagreement with both figures:
 *   - the material register's design lines against the quantities the design computes (a figure typed over by hand at the current revision is
 *     invisible to the register sync, which tests only the revision text),
 *   - the latest issued drawing set against the model as it is now (the issue froze its geometry, so the difference is measured, not guessed),
 *   - issued quotes against newer revisions of the price books they were priced from.
 * Pure functions over data already saved with the project. Nothing here changes any record.
 */
export type ConsistencyCode =
  | "register-behind" | "register-edited" | "register-differs" | "register-missing-line" | "register-orphan-line" | "register-unit" | "register-quantity-unknown" | "register-revision-only"
  | "issue-behind-model" | "issue-revision-only" | "issue-unmeasured" | "issue-free-dimensions-not-measured" | "issue-notes-not-measured" | "issue-layers-not-measured"
  | "quote-price-book-newer";
export type ConsistencyFinding = { code: ConsistencyCode; state: "differ" | "note"; message: string; numbers?: Record<string, number> };
/** none: nothing to compare. unknown: the data could not be read or measured, so nothing is claimed. agree: no disagreement. differ: at least one. */
export type ConsistencySection = { id: "register" | "drawings" | "quotes"; status: "none" | "unknown" | "agree" | "differ"; summary: string; findings: ConsistencyFinding[]; numbers?: Record<string, number> };

const TOL_M2 = 0.005; // the two decimals a quantity is shown in
/** The kinds whose objects can carry a layer id, as the revision delta lists them for the same rule (revisionDelta.ts). */
const LAYERED = ["walls", "openings", "slabs", "roofs", "lines", "circles", "arcs", "grids", "roomTags", "dimensions", "freeDimensions", "polylines", "splines", "blockInstances", "placedNotes"] as const;
const m2 = (v: number) => v.toFixed(2);
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const section = (id: ConsistencySection["id"], status: ConsistencySection["status"], summary: string, findings: ConsistencyFinding[] = [], numbers?: Record<string, number>): ConsistencySection => ({ id, status, summary, findings, ...(numbers ? { numbers } : {}) });

export function checkDesignAgainstRegister(design: ArchitectProject | null, register: ProjectMaterials | null): ConsistencySection {
  if (!design) return section("register", "none", "No architectural design is saved for this project, so there is nothing to compare with the material register.");
  if (!register) return section("register", "unknown", "The material register could not be read, so the design was not compared with it.");
  if (designMaterialSyncBlockedReason(design, null)) return section("register", "none", "This design is classified for alteration work, so its register lines come from a reviewed alteration basis. The design quantities are not compared with the register here.");
  let rows: ReturnType<typeof designQuantities>["rows"];
  try { rows = designQuantities(design).rows.filter(r => r.areaM2 > 1e-9); }
  catch { return section("register", "unknown", "The design quantities could not be computed, so the register was not compared with them."); }
  const prefix = designPrefix(design);
  const linked = register.materials.filter(m => m.physicalKey.startsWith(prefix));
  const designM2 = rows.reduce((s, r) => s + r.areaM2, 0);
  if (!linked.length) return section("register", "none", rows.length
    ? `None of the design's ${plural(rows.length, "quantity line")} (${m2(designM2)} m2) is in the material register yet. Nothing is out of step; sync from Design > Architectural workspace > Materials & cost before pricing from the register.`
    : "The design has no quantity lines yet, and the register holds none from it.");
  const byKey = new Map(linked.map(m => [m.physicalKey, m]));
  const findings: ConsistencyFinding[] = [];
  const differ = (code: ConsistencyCode, message: string, numbers?: Record<string, number>) => findings.push({ code, state: "differ", message, ...(numbers ? { numbers } : {}) });
  let registerM2 = 0, revisionOnly = 0, revisionOnlyFrom = 0;
  for (const row of rows) {
    const reg = byKey.get(prefix + row.id);
    if (!reg) { differ("register-missing-line", `Design line "${row.name}" (${m2(row.areaM2)} m2) is not in the material register. Sync to add it.`, { designM2: r4(row.areaM2) }); continue; }
    if (reg.stock.unit !== "m2") { differ("register-unit", `Register line "${row.name}" is counted in ${reg.stock.unit}, but the design line is in m2, so the two cannot be compared. The sync stops at an edited unit, so review the line first.`); continue; }
    const quantity = reg.stock.quantity;
    if (quantity === null) { differ("register-quantity-unknown", `Register line "${row.name}" has no quantity; the design computes ${m2(row.areaM2)} m2 for it.`, { designM2: r4(row.areaM2) }); continue; }
    registerM2 += quantity;
    const recorded = /^Design revision (\d+); (\d+(?:\.\d+)?) m2/.exec(reg.calculation);
    const recordedRevision = recorded ? Number(recorded[1]) : null, recordedM2 = recorded ? Number(recorded[2]) : null;
    if (Math.abs(quantity - row.areaM2) <= TOL_M2) {
      if (recordedRevision !== null && recordedRevision !== design.revision) { revisionOnly += 1; revisionOnlyFrom = recordedRevision; }
      continue;
    }
    const numbers = { registerM2: r4(quantity), designM2: r4(row.areaM2), ...(recordedM2 === null ? {} : { recordedM2: r4(recordedM2) }) };
    if (recordedRevision === design.revision && recordedM2 !== null && Math.abs(recordedM2 - row.areaM2) <= TOL_M2)
      differ("register-edited", `Register line "${row.name}" says ${m2(quantity)} m2, but its own calculation records ${m2(recordedM2)} m2 from design revision ${recordedRevision} and the design still computes ${m2(row.areaM2)} m2: the quantity was edited by hand after the sync. Syncing will not correct it, because the sync treats a line from the current revision as matching. Put the quantity back, or record why it differs.`, numbers);
    else if (recordedRevision !== null && recordedRevision !== design.revision) {
      const delta = row.areaM2 - quantity;
      differ("register-behind", `Register line "${row.name}" holds ${m2(quantity)} m2 from design revision ${recordedRevision}; the design is now revision ${design.revision} and computes ${m2(row.areaM2)} m2 for it (${m2(Math.abs(delta))} m2 ${delta > 0 ? "more" : "less"}). Sync the register again before pricing from it.`, numbers);
    } else differ("register-differs", `Register line "${row.name}" holds ${m2(quantity)} m2 and the design computes ${m2(row.areaM2)} m2 for it.`, numbers);
  }
  const rowKeys = new Set(rows.map(r => prefix + r.id));
  for (const reg of linked) {
    if (rowKeys.has(reg.physicalKey) || !reg.stock.quantity) continue;
    differ("register-orphan-line", `Register line "${reg.stock.description}" still holds ${m2(reg.stock.quantity)} m2 but the design no longer has that line. Sync to retire it.`, { registerM2: r4(reg.stock.quantity) });
    registerM2 += reg.stock.quantity;
  }
  const numbers = { lines: rows.length, designM2: r4(designM2), registerM2: r4(registerM2) };
  const disagreements = findings.length;
  if (!disagreements && revisionOnly) findings.push({ code: "register-revision-only", state: "note", message: revisionOnly === 1
    ? `1 register line was synced from design revision ${revisionOnlyFrom} and the design is now revision ${design.revision}, but its quantity is unchanged (${m2(registerM2)} m2).`
    : `${revisionOnly} register lines were synced from an earlier design revision (the design is now revision ${design.revision}), but their quantities are unchanged.` });
  if (disagreements) return section("register", "differ", `${plural(disagreements, "disagreement")} between the design and the material register (design ${m2(designM2)} m2, register ${m2(registerM2)} m2).`, findings, numbers);
  return section("register", "agree", `Design revision ${design.revision} and the material register agree: ${plural(rows.length, "line")}, ${m2(designM2)} m2 in the design and ${m2(registerM2)} m2 in the register.`, findings, numbers);
}

type Loose = { id?: unknown; name?: unknown; revision?: unknown } & Record<string, unknown>;
/** Everything a sheet prints from the design: a list a revision never had is none (polylines, splines and free dimensions came after the first issues). */
const COLLECTIONS = ["levels", "walls", "openings", "slabs", "roofs", "lines", "circles", "arcs", "polylines", "splines", "grids", "roomTags", "dimensions", "freeDimensions", "blockInstances", "blockDefinitions", "placedNotes"] as const;
const fingerprint = (element: Loose) => JSON.stringify({ ...element, revision: 0 });

export function checkIssuedDrawings(design: ArchitectProject | null): ConsistencySection {
  if (!design) return section("drawings", "none", "No architectural design is saved for this project, so there are no issued drawings to compare with it.");
  const latest = design.issues?.at(-1);
  if (!latest) return section("drawings", "none", "No drawing set has been issued from the saved design yet, so there are no issued drawings to compare with it.");
  const date = latest.issuedAt.slice(0, 10);
  const head = `Issue "${latest.purpose}" (design revision ${latest.designRevision}, issued ${date})`;
  const headWithModel = `Issue "${latest.purpose}" (design revision ${latest.designRevision}, model revision ${latest.modelRevision}, issued ${date})`;
  if (latest.modelRevision === design.revision) return section("drawings", "agree", `${head} was made from the model as it is now (revision ${design.revision}).`);
  if (!latest.snapshot) return section("drawings", "unknown", "The difference between the latest issued drawing set and the model cannot be measured.",
    [{ code: "issue-unmeasured", state: "note", message: `${head} was made at model revision ${latest.modelRevision}; the model is now revision ${design.revision}. This issue holds no frozen geometry, so the difference cannot be measured.` }]);
  const then = latest.snapshot;
  let changed = 0, added = 0, removed = 0, layers = 0, unmeasured = false, notesUnmeasured = false, layersUnmeasured = false, thenM2 = 0, nowM2 = 0, largest: { name: string; was: number; now: number } | null = null;
  try {
    const was = new Map(designQuantities({ ...design, levels: then.levels, walls: then.walls, openings: then.openings, slabs: then.slabs, roofs: then.roofs } as ArchitectProject).rows.map(r => [r.id, r] as const));
    const now = new Map(designQuantities(design).rows.map(r => [r.id, r] as const));
    for (const r of was.values()) thenM2 += r.areaM2;
    for (const r of now.values()) nowM2 += r.areaM2;
    for (const [id, r] of now) {
      const before = was.get(id)?.areaM2 ?? 0, delta = Math.abs(r.areaM2 - before);
      if (delta > TOL_M2 && (!largest || delta > Math.abs(largest.now - largest.was))) largest = { name: r.name, was: before, now: r.areaM2 };
    }
    for (const [id, r] of was) if (!now.has(id) && r.areaM2 > TOL_M2 && (!largest || r.areaM2 > Math.abs(largest.now - largest.was))) largest = { name: r.name, was: r.areaM2, now: 0 };
    // An issue made before the rule of 2026-10-30 may hold no free-dimension list: it cannot say whether free dimensions were on its sheets, so they are not measured and never called added.
    for (const key of COLLECTIONS) {
      if (key === "freeDimensions" && !Array.isArray(then.freeDimensions)) { unmeasured = true; continue; }
      // The same for notes (C-12 b): an issue made before notes were kept cannot say whether its sheets had any.
      if (key === "placedNotes" && !Array.isArray(then.placedNotes)) { notesUnmeasured = true; continue; }
      const before = new Map(((then as unknown as Record<string, Loose[]>)[key] ?? []).map(e => [String(e.id), fingerprint(e)])), after = new Map(((design as unknown as Record<string, Loose[]>)[key] ?? []).map(e => [String(e.id), fingerprint(e)]));
      for (const [id, text] of after) { if (!before.has(id)) added += 1; else if (before.get(id) !== text) changed += 1; }
      for (const id of before.keys()) if (!after.has(id)) removed += 1;
    }
    // An issue made in wave 28 froze objects with their layer ids but not the layer table: which layers its sheets showed is not known, so the layers are not measured (review finding 17), as the
    // revision delta refuses to re-create such an issue. An issue with no table whose objects carry no layer is a design without layers, measured as before.
    const frozen = then as unknown as Record<string, { layerId?: string }[] | undefined>;
    layersUnmeasured = !then.drawingLayers && LAYERED.some(kind => frozen[kind]?.some(object => object.layerId));
    // A layer shown or hidden since the issue changes what the sheets would print although no object changed (C-06). A layer in only one of them is covered by the objects that moved on to it or off it.
    const shown = new Map(layersOf(then).map(layer => [layer.id, layer.visible] as const));
    if (!layersUnmeasured) for (const layer of layersOf(design)) if (shown.has(layer.id) && shown.get(layer.id) !== layer.visible) layers += 1;
  } catch {
    return section("drawings", "unknown", `${head} was made at model revision ${latest.modelRevision}; the model is now revision ${design.revision}. The frozen geometry could not be measured against the model, so nothing is claimed.`);
  }
  const notMeasured: ConsistencyFinding[] = [
    ...(unmeasured ? [{ code: "issue-free-dimensions-not-measured", state: "note", message: "Free dimensions were not measured: this issue did not record its free-dimension list." } as const] : []),
    ...(notesUnmeasured ? [{ code: "issue-notes-not-measured", state: "note", message: "Notes were not measured: this issue did not record its list of notes." } as const] : []),
    ...(layersUnmeasured ? [{ code: "issue-layers-not-measured", state: "note", message: "Drawing layers were not measured: this issue froze objects on layers but not its layer table, so which of them its sheets showed is not known." } as const] : []),
  ];
  const notRecorded = [unmeasured ? "free dimensions" : "", notesUnmeasured ? "notes" : "", layersUnmeasured ? "the drawing layers" : ""].filter(Boolean).join(" and ");
  if (!changed && !added && !removed && !layers) return section("drawings", "agree", notRecorded ? `The latest issued drawing set matches the model for what could be measured; ${notRecorded} were not recorded.` : "The latest issued drawing set still shows the model.",
    [...notMeasured, { code: "issue-revision-only", state: "note", message: `${head} was made at model revision ${latest.modelRevision}; the model is now revision ${design.revision} but its geometry is unchanged${notRecorded ? " for what could be measured" : ", so the sheets still show the model"}.` }]);
  const numbers = { thenM2: r4(thenM2), nowM2: r4(nowM2), changedElements: changed, addedElements: added, removedElements: removed, ...(layers ? { layersShownOrHidden: layers } : {}) };
  const message = `${headWithModel} does not match the model any more (now revision ${design.revision}). The sheets show ${m2(thenM2)} m2 of quantity lines; the model now has ${m2(nowM2)} m2: ${changed} ${changed === 1 ? "element" : "elements"} changed, ${added} added, ${removed} removed.${layers ? ` ${layers} ${layers === 1 ? "layer is" : "layers are"} shown or hidden differently.` : ""}${largest ? ` Largest change: "${largest.name}" ${m2(largest.was)} -> ${m2(largest.now)} m2 (${largest.now - largest.was >= 0 ? "+" : "-"}${m2(Math.abs(largest.now - largest.was))}).` : ""} Issue a new drawing set before sending these sheets.`;
  return section("drawings", "differ", `The latest issued drawing set no longer matches the model.`, [{ code: "issue-behind-model", state: "differ", message, numbers }, ...notMeasured], numbers);
}

export function checkIssuedQuotes(library: PriceBookLibrary | null): ConsistencySection {
  const quotes = library?.issuedQuotes ?? [];
  if (!library || !quotes.length) return section("quotes", "none", "No quote has been issued from this project's price books yet, so there is nothing to compare.");
  const findings: ConsistencyFinding[] = [];
  for (const quote of quotes) {
    for (const used of quote.pricingBasis.books) {
      const latest = library.books.find(b => b.id === used.id)?.revisions.at(-1);
      if (!latest || latest.revision <= used.revision) continue;
      findings.push({ code: "quote-price-book-newer", state: "differ", numbers: { usedRevision: used.revision, latestRevision: latest.revision },
        message: `Quote "${quote.reference}" (issued ${quote.issue.issuedAt.slice(0, 10)}) was priced from "${used.name}" revision ${used.revision}; revision ${latest.revision} now exists (effective ${latest.metadata.effectiveDate}). Check whether the rates changed before sending the quote again.` });
    }
  }
  if (findings.length) { const behind = new Set(findings.map(f => f.message.split('"')[1])).size; return section("quotes", "differ", `${plural(behind, "issued quote")} ${behind === 1 ? "was" : "were"} priced from a price book that has a newer revision.`, findings); }
  return section("quotes", "agree", `${plural(quotes.length, "issued quote")} ${quotes.length === 1 ? "was" : "were"} priced from the latest revision of every price book ${quotes.length === 1 ? "it" : "they"} used.`);
}
