import type { SourceBuilding } from "./sourceBuilding.ts";

/**
 * What the person should know about HOW the walls of a traced model were read, beyond the counts: the walls came from a pale tint or are thicker than
 * the usual limit, or some wall-like shapes were left out. Said in the view itself, not only in the collapsed limits, because a model that looks
 * finished but is missing part of the building is worse than a refusal.
 */
export function planTraceReadNotes(summary: SourceBuilding["summary"]): string[] {
  const notes: string[] = [];
  if (summary.readMode === "tinted")
    notes.push("The walls on this sheet are painted in a pale tint, paler than the dark fill this reader normally needs, so the most common wall-like fill was read as the walls. Check the model against the plan.");
  if (summary.readMode === "thick")
    notes.push(`Some walls are thicker than 400 mm (up to ${Math.round(summary.thicknessMm?.max ?? 0)} mm). They were read as masonry or retaining walls, and their thickness is measured from the drawing.`);
  if (summary.tiltDeg !== undefined)
    notes.push(`This plan is drawn about ${Math.abs(Math.round(summary.tiltDeg))} degrees off square on the sheet. It was turned back to square to be read, so the model is shown square; the source links still point at the tilted drawing on the sheet.`);
  if (summary.angledWalls !== undefined)
    notes.push(angledWallsNote(summary.angledWalls, summary.angles ?? []));
  const thick = summary.excludedThickBands ?? 0;
  if (thick > 0)
    notes.push(`${thick} filled band${thick === 1 ? "" : "s"} thicker than 400 mm ${thick === 1 ? "was" : "were"} not read as ${thick === 1 ? "a wall" : "walls"}. If the building has thicker walls, they are missing from this model.`);
  const outside = summary.excludedOutsideRegion ?? 0;
  if (outside > 0)
    notes.push(`${outside} wall-like band${outside === 1 ? "" : "s"} outside the area the drawing occupies ${outside === 1 ? "was" : "were"} not used (a title block or a frame is the usual reason). If part of the building is missing from the model, this is why.`);
  return notes;
}

/** What the person should know about an outline that was thinned to fit: how many shapes the sheet has, how many were left out and how far the longest of those reaches on the page. */
export function thinnedOutlineNote(thinned: { pathsKept: number; pathsDropped: number; largestDroppedPt: number }): string {
  const { pathsKept, pathsDropped } = thinned, one = pathsDropped === 1;
  const reach = Math.round(thinned.largestDroppedPt * 10) / 10;
  return `This sheet has ${(pathsKept + pathsDropped).toLocaleString("en-US")} drawing shapes, more than one answer can carry, so the ${pathsDropped.toLocaleString("en-US")} shortest ${one ? "is" : "are"} left out: ${one ? "it does not" : "none of them"} reach${one ? "" : "es"} further than ${reach} points on the page (text outlines, hatching and small symbols go first). The ${pathsKept.toLocaleString("en-US")} longest ${pathsKept === 1 ? "is" : "are"} drawn.`;
}

/** "4 walls drawn about 30 degrees off the rest of the plan were read by turning the sheet back ...": what the person should know about walls at another angle than the plan's own. */
export function angledWallsNote(walls: number, angles: readonly number[]): string {
  const where = angles.length ? ` about ${angles.map((angle) => Math.abs(Math.round(angle))).join(" and ")}` : "";
  return `${walls} wall${walls === 1 ? "" : "s"} drawn${where} degrees off the rest of the plan ${walls === 1 ? "was" : "were"} read by turning the sheet back by that angle. ${walls === 1 ? "It is" : "They are"} shown at ${walls === 1 ? "its" : "their"} angle, with no roof over ${walls === 1 ? "it" : "them"}, and ${walls === 1 ? "is" : "are"} not framed. The openings in ${walls === 1 ? "it are" : "them are"} not read.`;
}

/**
 * What the model is NOT of: "3 of the 14 sheets have no verified scale and were not read", or null when every sheet was read (or an older result does not say).
 * A person who sees one plan sheet should know that other sheets were left out, because one of them may be another storey.
 */
export function sheetsNotReadText(selection: { sheets?: number; withoutScale?: number; notChecked?: number }): string | null {
  const { sheets, withoutScale = 0, notChecked = 0 } = selection;
  const noScale = sheets !== undefined && withoutScale > 0
    ? `${withoutScale} of the ${sheets} sheets ${withoutScale === 1 ? "has" : "have"} no verified scale and ${withoutScale === 1 ? "was" : "were"} not read` : null;
  const unchecked = notChecked > 0
    ? `${notChecked} more sheet${notChecked === 1 ? " that has" : "s that have"} a scale ${notChecked === 1 ? "was" : "were"} not checked because the set was too big to read in one go` : null;
  return noScale && unchecked ? `${noScale}, and ${unchecked}` : noScale ?? unchecked;
}

/** What to do about the sheets that were not read: set a scale for those without one, choose the page of those that were not checked. */
export function sheetsNotReadAdvice(selection: { withoutScale?: number; notChecked?: number }): string {
  const noScale = (selection.withoutScale ?? 0) > 0, unchecked = (selection.notChecked ?? 0) > 0;
  if (noScale && unchecked) return "If one of them is another floor or the plan you want, set its scale in Takeoff or choose its page in Source page, and regenerate.";
  if (unchecked) return "If one of them is the plan you want, choose its page in Source page.";
  return "If one of them is another floor, set its scale in Takeoff and regenerate.";
}

/**
 * The opening count with what is known about the openings: "13 openings (4 doors, 3 windows, 6 not classified)". A door is an opening a tag on the sheet
 * calls a door or a swing arc sits on, a window one a tag calls a window or paired interior tracks confirm; the rest are not classified, because a gap says
 * nothing on its own. An older scene without the classification gets the plain count.
 */
export function openingsText(summary: SourceBuilding["summary"]): string {
  const breakdown = openingsBreakdown(summary);
  return breakdown === null ? `${summary.openings} openings` : `${summary.openings} openings (${breakdown})`;
}

/** "2 doors, 0 windows, 1 not classified", or null for an older scene that was never classified. */
function openingsBreakdown(summary: SourceBuilding["summary"]): string | null {
  const { doors, unclassifiedOpenings } = summary;
  if (doors === undefined || unclassifiedOpenings === undefined) return null;
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  return `${plural(doors, "door")}, ${plural(summary.windows ?? summary.ruleConfirmedWindows ?? 0, "window")}, ${unclassifiedOpenings} not classified`;
}

/**
 * The line shown with the model when the sheet's own overall dimensions agree with it, or null: a sheet that prints none, or whose strings do not match, says nothing here, because
 * that is not evidence of a wrong scale. Two agreeing dimensions confirm the drawing scale along both directions; one supports it along that direction only. Heights are not checked.
 */
export function dimensionCheckNote(summary: SourceBuilding["summary"]): string | null {
  const check = summary.dimensionCheck;
  if (!check || check.agree.length === 0) return null;
  const metres = (mm: number) => `${(mm / 1000).toFixed(2)} m`;
  const says = (item: (typeof check.agree)[number]) => `${item.axis === "width" ? "wide" : "deep"} (the sheet prints ${item.text})`;
  const found = check.agree.map((item) => `${metres(item.modelMm)} ${says(item)}`).join(" and ");
  if (check.agree.length === 2) return `The sheet's own dimensions agree with the model: it is ${found}. That confirms the drawing scale across the sheet and down it. Heights are not checked.`;
  const other = check.agree[0]!.axis === "width" ? "depth" : "width";
  return `The sheet's own dimensions agree with the model's ${check.agree[0]!.axis}: it is ${found}. That supports the drawing scale in that direction. No printed dimension matched its ${other}, which does not by itself mean the ${other} is wrong. Heights are not checked.`;
}

/**
 * What the person should know about windows read only from their drawn glazing: no tag sized them and no paired lines confirmed them, several separate lines are drawn
 * across the gap between its jambs. A sliding glass door is drawn with the same lines, so they are told to check. Empty when there are none (a sheet that reads today
 * says nothing new).
 */
export function glazingWindowsNote(count: number): string {
  if (count <= 0) return "";
  const one = count === 1;
  return ` ${count} of the windows ${one ? "was" : "were"} read only because several separate lines are drawn across ${one ? "its gap" : "each gap"} between ${one ? "its" : "their"} jambs, the way a window frame and its glass are drawn; no tag sized ${one ? "it" : "them"}. A sliding glass door drawn the same way would look the same, so check ${one ? "it" : "them"} against the plan.`;
}

/**
 * The line shown with the model about its openings, or null for an older scene that was never classified. A bare gap is never guessed to be a door or a
 * window. When the sheet carries window and door tags, it says how many openings they sized and how many tags found no opening (those windows and doors are
 * missing from the model).
 */
export function openingsNote(summary: SourceBuilding["summary"]): string | null {
  const breakdown = openingsBreakdown(summary);
  if (breakdown === null) return null;
  const head = `Openings: ${summary.openings} (${breakdown}).${glazingWindowsNote(summary.glazingWindows ?? 0)}`;
  const rules = "a door has a swing arc drawn on it, a window has paired interior lines confirming it, and a bare gap is not guessed.";
  const tags = summary.openingTags;
  if (!tags || tags.found === 0) return `${head} A door has a swing arc drawn on it; a window has paired interior lines confirming it; a bare gap is not guessed.`;
  // A tag that sized nothing but stands within reach only of openings of another width may be one of them read differently: it is not called missing.
  const besideWindows = tags.besideWindows ?? 0, besideDoors = tags.besideDoors ?? 0, beside = besideWindows + besideDoors;
  const missingWindows = tags.unmatchedWindows - besideWindows, missingDoors = tags.unmatchedDoors - besideDoors;
  const lost = missingWindows + missingDoors;
  const atWall = tags.atWall ?? 0, shortBeside = (tags.recovered ?? 0) - atWall;
  const what = [missingWindows ? `${missingWindows} window${missingWindows === 1 ? "" : "s"}` : "", missingDoors ? `${missingDoors} door${missingDoors === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
  // A sheet that prints no size tags may mark its openings ("D1") and list them in an opening schedule: the marks are then what sized the openings.
  const scheduled = (tags.fromSchedule ?? 0) > 0, word = scheduled ? "mark" : "tag";
  if (scheduled && summary.openings === 0) {
    return `${head} The sheet marks ${tags.found} opening${tags.found === 1 ? "" : "s"} on the plan and lists ${tags.found === 1 ? "it" : "them"} in an opening schedule, but no opening was found in the walls, so ${what} ${lost === 1 ? "is" : "are"} missing from this model. A mark gives a size, not a position, so none was placed.`;
  }
  return `${head} ${tags.matched} of the ${tags.found} ${scheduled ? "opening marks on the plan sit at an opening and take their size from the sheet's opening schedule." : "window and door tags on the sheet sit at an opening and give it its size."}` +
    ((tags.shorthand ?? 0) > 0 ? " They are the sheet's shorthand: height and width in decimetres, then a type (21-24SD is 2100 high and 2400 wide). A roller, sectional or panelift door sets no head for the other openings, and no opening is made from a tag." : "") +
    (shortBeside > 0 ? ` ${shortBeside} of those ${shortBeside === 1 ? "openings was" : "openings were"} found only because a ${word} pointed to ${shortBeside === 1 ? "it" : "them"}: a wall piece beside ${shortBeside === 1 ? "it was" : "them was"} too short for the usual reading.` : "") +
    (atWall > 0 ? ` ${atWall} of those ${atWall === 1 ? "openings stands" : "openings stand"} against the side of a wall that crosses ${atWall === 1 ? "its" : "their"} line, with wall on one side only along ${atWall === 1 ? "it" : "them"}: found only because a ${word} pointed to ${atWall === 1 ? "it" : "them"}.` : "") +
    (lost > 0 ? ` ${lost} ${word}${lost === 1 ? " sits" : "s sit"} away from every opening found, so ${what} ${lost === 1 ? "is" : "are"} missing from this model.` : "") +
    (beside > 0 ? ` ${beside} ${word}${beside === 1 ? " stands" : "s stand"} within 1.5 m of an opening found but ${beside === 1 ? "states" : "state"} another width, so ${beside === 1 ? "it sizes" : "they size"} nothing: either that opening is ${beside === 1 ? "its" : "theirs"}, measured differently, or ${beside === 1 ? "its own is" : "their own are"} missing from this model.` : "") +
    ` Without a ${scheduled ? "mark and its schedule row" : "tag"}, ${rules}`;
}

/**
 * #162: Plain, always-visible disclosure beside a traced 3D plan model naming building elements the 2D floor-plan
 * tracer does not reconstruct (deck, posts/columns, railing, overhangs, site slope).
 */
export function untracedScopeNote(scene: Pick<SourceBuilding, "objects">): string {
  const categories = new Set(scene.objects.map((o) => o.category));
  const missing: string[] = [];
  if (!categories.has("slab")) missing.push("deck");
  if (!categories.has("column")) missing.push("posts/columns");
  if (!categories.has("fence")) missing.push("railing");
  missing.push("overhangs", "site slope");
  return `Not traced from 2D floor plan: ${missing.join(", ")}. Measure in Takeoff or model in Design.`;
}

/**
 * #163: Reconcile traced wall openings against the drawing set's Door & Window Schedule (or scheduled plan marks),
 * returning a clear warning whenever the counts differ (e.g. "15 traced vs 16 scheduled").
 */
export function openingScheduleReconciliationNote(summary: SourceBuilding["summary"]): string | null {
  const scheduled =
    summary.openingSchedule?.total ??
    (summary.openingTags && (summary.openingTags.fromSchedule ?? 0) > 0 ? summary.openingTags.found : null) ??
    (summary.openingTags && summary.openingTags.found > summary.openings ? summary.openingTags.found : null);
  if (scheduled === null || scheduled <= 0 || summary.openings === scheduled) return null;
  const diff = Math.abs(scheduled - summary.openings);
  const sheetSuffix = summary.openingSchedule?.page ? ` (sheet ${summary.openingSchedule.page})` : "";
  const tracedDoors = summary.doors;
  const tracedWindows = summary.windows ?? summary.ruleConfirmedWindows;
  const breakdown =
    summary.openingSchedule && tracedDoors !== undefined && tracedWindows !== undefined
      ? ` (${tracedDoors} door${tracedDoors === 1 ? "" : "s"}, ${tracedWindows} window${tracedWindows === 1 ? "" : "s"} traced vs ${summary.openingSchedule.doors} door${summary.openingSchedule.doors === 1 ? "" : "s"}, ${summary.openingSchedule.windows} window${summary.openingSchedule.windows === 1 ? "" : "s"} scheduled)`
      : "";
  const detail =
    summary.openings < scheduled
      ? `${diff} opening${diff === 1 ? "" : "s"} missing from the trace — verify against the door and window schedule${sheetSuffix}.`
      : `${diff} extra gap${diff === 1 ? "" : "s"} traced compared with the door and window schedule${sheetSuffix}.`;
  return `Opening count mismatch: ${summary.openings} traced vs ${scheduled} scheduled${breakdown} — ${detail}`;
}

/**
 * #163: Calm schedule-reconciliation confirmation shown when a PDF Door & Window Schedule was read and
 * matches the traced opening count exactly. Returns null when no schedule was read or counts differ.
 */
export function openingScheduleMatchNote(summary: SourceBuilding["summary"]): string | null {
  const schedule = summary.openingSchedule;
  if (!schedule || schedule.total <= 0 || summary.openings !== schedule.total) return null;
  const sheetSuffix = schedule.page ? ` (sheet ${schedule.page})` : "";
  return `Opening schedule matched: ${summary.openings} traced vs ${schedule.total} scheduled${sheetSuffix}.`;
}
