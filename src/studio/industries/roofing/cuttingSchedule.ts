import type { NestedSheet } from "./stockNesting.ts";

export type OffcutFilter = "all" | "reusable" | "scrap";
export interface CuttingScheduleGroup {
  key: string;
  sheets: NestedSheet[];
  netCost: number;
}

/** Presentation only: never alter the nesting result, round grouping keys or merge cut identities. */
export function buildCuttingSchedule(
  sheets: readonly NestedSheet[],
  { query = "", offcut = "all", grouped = true }: { query?: string; offcut?: OffcutFilter; grouped?: boolean } = {},
): CuttingScheduleGroup[] {
  const search = query.trim().toLocaleLowerCase();
  const groups = new Map<string, CuttingScheduleGroup>();
  for (const sheet of sheets) {
    if (offcut !== "all" && sheet.offcutClassification !== offcut) continue;
    const text = `Sheet #${sheet.sheetIndex + 1} ${sheet.stockLengthM}m ${sheet.cuts.map(c => c.label).join(" ")}`;
    if (search && !text.toLocaleLowerCase().includes(search)) continue;
    const key = grouped ? JSON.stringify([
      sheet.stockLengthM, sheet.usedLengthM, sheet.kerfLossM, sheet.offcutLengthM,
      sheet.offcutClassification, sheet.grossCost, sheet.salvageCredit, sheet.netCost,
      sheet.cuts.map(c => [c.lengthM, c.startOffsetM, c.endOffsetM, c.kerfOffsetM]),
    ]) : String(sheet.sheetIndex);
    const group = groups.get(key);
    if (group) {
      group.sheets.push(sheet);
      group.netCost += sheet.netCost;
    } else {
      groups.set(key, { key, sheets: [sheet], netCost: sheet.netCost });
    }
  }
  return [...groups.values()];
}

export function cuttingSchedulePage(groups: CuttingScheduleGroup[], requestedPage: number, pageSize = 10) {
  const size = Math.max(1, Math.floor(pageSize) || 10);
  const pageCount = Math.max(1, Math.ceil(groups.length / size));
  const page = Math.min(Math.max(0, Math.floor(requestedPage) || 0), pageCount - 1);
  return { page, pageCount, groups: groups.slice(page * size, (page + 1) * size) };
}