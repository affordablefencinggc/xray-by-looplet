// Stacking the plan sheets of a drawing as floors. The engine reads each sheet on its own; the person says which sheets are floors and in what order, because a
// sheet that reads as a plan may be a ground floor, a first floor, a roof plan or a site plan, and nothing in the drawing says which. These are the words and the choices.

export const FLOOR_NAMES = ["ground floor", "first floor", "second floor", "third floor"] as const;
export const MAX_FLOORS = FLOOR_NAMES.length;

export interface PlanSheet {
  page: number;
  wallRuns: number;
}

/** The sheets that can still be added above the floors chosen so far: those that read as plans and are not already floors, while there is room for another floor. */
export function sheetsToStack(planSheets: readonly PlanSheet[] | undefined, current: number, floors: readonly number[] | undefined): PlanSheet[] {
  const used = new Set([current, ...(floors ?? [])]);
  if ((floors?.length ?? 1) >= MAX_FLOORS) return [];
  return (planSheets ?? []).filter((sheet) => !used.has(sheet.page));
}

/** The label of the next floor to be added: the second sheet is the first floor, and so on. */
export function nextFloorName(floors: readonly number[] | undefined): string {
  return FLOOR_NAMES[Math.min(floors?.length ?? 1, MAX_FLOORS - 1)];
}

/** Why a sheet is offered: "Page 8 also reads as a plan (12 walls)." */
export function offerText(sheet: PlanSheet): string {
  return `Page ${sheet.page} also reads as a plan (${sheet.wallRuns} wall${sheet.wallRuns === 1 ? "" : "s"}).`;
}

/** What is on screen once floors are stacked: "Floors, ground first: page 6 (ground floor), page 8 (first floor)." */
export function stackedText(floors: readonly number[]): string {
  return `Floors, ground first: ${floors.map((page, index) => `page ${page} (${FLOOR_NAMES[index]})`).join(", ")}.`;
}
