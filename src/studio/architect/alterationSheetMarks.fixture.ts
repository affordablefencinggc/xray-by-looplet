import { validateProject, type ArchitectProject } from "./model.ts";
import { richDesign } from "./richDesign.fixture.ts";
import { createAlterationBasis } from "./alterationStage.ts";
import { appendAlterationIssue, createAlterationIssueRecord, defaultAlterationIssueSheets } from "./alterationIssues.ts";
import type { PlotStyles } from "./plotStyles.ts";

/**
 * C-13: a design to put through the alteration issue-set PDF. The rich design (existing work, three layers, curves, blocks, notes, an issued drawing set, a saved draft), the declared plot styles below, and one formal alteration set issued from it. The
 * plan's labels stand where the design puts them (STUDIO at 3000, 3000; WORKSHOP at 7500, 3000; the note "Check on site" at 3000, 7600, south of the building), so the orientation and the scale of a page can be read from where they stand. Ids are fixed names.
 */
export const ALTERATION_PLOT = {
  issue: "issue-c13-alteration",
  /** Declared pen colours and paper weights: cut outlines 0.5 mm, hatching 0.18 mm, doors and windows 0.35 mm, dimensions 0.25 mm in red, text in blue. Roles not named keep the app's own colour and weight. */
  styles: {
    wall: { colour: "#112233", weightMm: 0.5 },
    hatch: { weightMm: 0.18 },
    opening: { weightMm: 0.35 },
    dimension: { colour: "#cc0000", weightMm: 0.25 },
    text: { colour: "#0000aa" },
  } satisfies PlotStyles,
};

/** `styles: null` declares none (a design from before plot styles). `scale` registers every sheet of the set at that scale ("1:100" when left out), so a test can register one the drawing does not fit. */
export function plottedAlterationProject(options: { styles?: PlotStyles | null; jobId?: string; scale?: string } = {}): ArchitectProject {
  let p = richDesign(options.jobId ?? "c13-alteration");
  // The rich design keeps a hidden and a locked polyline 30 m away; they are left out here so that the pages show the building at a readable size (a sheet is fitted to everything on its level).
  p.polylines = (p.polylines ?? []).filter((e) => e.points.every((pt) => pt[0] < 20000));
  if (options.styles !== null) p.plotStyles = options.styles ?? ALTERATION_PLOT.styles;
  p = validateProject(p);
  const basis = createAlterationBasis(p, "Survey A basis");
  const sheets = options.scale ? defaultAlterationIssueSheets(p).map((sheet) => ({ ...sheet, scale: options.scale! })) : undefined;
  return appendAlterationIssue(p, createAlterationIssueRecord(p, basis, { purpose: "For plot styles", sheets, metadata: { id: ALTERATION_PLOT.issue, issuedAt: "2026-11-06T00:00:00.000Z" } }));
}
