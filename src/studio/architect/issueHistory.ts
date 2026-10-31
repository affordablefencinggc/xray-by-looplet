import { z } from "zod";
import type { ArchitectProject } from "./model.ts";
import { authoredSheets, sheetLayoutSchema } from "./authoredSheetSet.ts";
import {
  type IssueSetReview,
  assertIssueReviewCurrent,
  ISSUE_PURPOSE_MAX,
  ISSUE_SHEET_MAX,
} from "./issueSet.ts";
import { sha256Hex } from "./designedScene.ts";
import { plotStylesSchema } from "./plotStyles.ts";
import { drawingLayerSchema } from "./drawingLayers.ts";
import { sheetReferenceSchema } from "./sheetReferenceSchema.ts";
import { blockDefinitionSchema, blockInstanceSchema } from "./blockSchema.ts";
import { noteSchema } from "./noteSchema.ts";

/**
 * D-09: Drawing revisions and supersession.
 *
 * Acceptance is "old revision remains retrievable and visibly superseded".
 *
 * When an issue set is exported (D-13), this module captures an immutable
 * issue record in the project (`project.issues`). When subsequent revisions are
 * released, prior issues and overlapping sheets are marked superseded with an
 * audit pointer to the superseding issue, while keeping historical layouts
 * retrievable and byte-identical.
 */

export const issuedSheetRecordSchema = z
  .object({
    sheetId: z.string().min(1),
    number: z.string().min(1).max(40),
    name: z.string().min(1).max(120),
    size: z.enum(["A1", "A3"]),
    scale: z.string().min(1).max(20),
    viewports: z.number().int().positive(),
    layoutHash: z.string().min(1),
    layout: sheetLayoutSchema,
    status: z.enum(["current", "superseded"]).default("current"),
    supersededAt: z.string().optional(),
    supersededByRevision: z.string().optional(),
    supersededByIssueId: z.string().optional(),
  })
  .strict();

export type IssuedSheetRecord = z.infer<typeof issuedSheetRecordSchema>;

export const projectGeometrySnapshotSchema = z
  .object({
    revision: z.number().int().positive(),
    designRevision: z.string().max(40),
    units: z.literal("mm").default("mm"),
    section: z.object({ a: z.tuple([z.number().finite(), z.number().finite()]), b: z.tuple([z.number().finite(), z.number().finite()]) }).strict().optional(),
    levels: z.array(z.any()),
    walls: z.array(z.any()),
    openings: z.array(z.any()),
    slabs: z.array(z.any()),
    roofs: z.array(z.any()),
    lines: z.array(z.any()).default([]),
    circles: z.array(z.any()).default([]),
    arcs: z.array(z.any()).default([]),
    grids: z.array(z.any()).default([]),
    roomTags: z.array(z.any()).default([]),
    dimensions: z.array(z.any()).default([]),
    /**
     * C-12: free dimensions. Every issue made from the rule of 2026-10-30 stores the list, an empty one when the design had none, so a missing list means only that the issue was made before the rule:
     * a comparison then says the list was not recorded and never assumes it was empty.
     */
    freeDimensions: z.array(z.any()).optional(),
    /** C-01 and C-02: polylines and cubic splines, absent when none were drawn so that an issue made before they existed reads back unchanged. */
    polylines: z.array(z.any()).optional(),
    splines: z.array(z.any()).optional(),
    /**
     * C-06: the layer table the sheets were issued with, absent when the design had none (every object on the one default layer). Objects carry their own layer ids, so without the table a re-created
     * issue could not say which layers were hidden when it was issued.
     */
    drawingLayers: z.array(drawingLayerSchema).min(1).max(100).optional(),
    /** C-13: the plot styles the sheets were issued with, so a recreated drawing plots as the issued one did. Absent when none were declared. */
    plotStyles: plotStylesSchema.optional(),
    /** C-10: the block definitions and instances the design had, absent when it had none, so a re-created sheet draws them as issued. */
    blockDefinitions: z.array(blockDefinitionSchema).max(200).optional(),
    blockInstances: z.array(blockInstanceSchema).max(2000).optional(),
    /**
     * D-12: the cross-sheet references and the places of the callouts the design had when the issue was made, absent when it had none (or when the issue was made before they were frozen), so that a
     * re-created sheet prints the callouts the issued sheet had.
     */
    /**
     * C-12 (b): the placed notes. Every issue made since stores the list, an empty one when the design had none, so a missing list means only that the issue was made before notes were kept: a comparison
     * then says the list was not recorded and never assumes it was empty (the same rule as the free dimensions).
     */
    placedNotes: z.array(noteSchema).max(3000).optional(),
    sheetReferences: z.array(sheetReferenceSchema).max(200).optional(),
    calloutPlacements: z.array(z.object({ referenceId: z.string().min(1).max(100), x: z.number().finite().min(0).max(2000), y: z.number().finite().min(0).max(2000) }).strict()).max(200).optional(),
    notes: z.string().max(5000).optional(),
  })
  .strict();

export type ProjectGeometrySnapshot = z.infer<typeof projectGeometrySnapshotSchema>;

export const issueRecordSchema = z
  .object({
    id: z.string().min(1),
    issuedAt: z.string().min(1),
    purpose: z.string().min(1).max(ISSUE_PURPOSE_MAX),
    designRevision: z.string().min(1).max(40),
    modelRevision: z.number().int().positive(),
    projectName: z.string().min(1).max(200),
    projectAddress: z.string().max(500).optional(),
    status: z.enum(["current", "superseded"]).default("current"),
    // Q-10: the declared checker and limitations, frozen with the issue. Typed by the person; not an authenticated identity.
    signOff: z.object({ checker: z.string().min(1).max(120), limitations: z.string().min(1).max(500), signedAt: z.string().min(1) }).strict().optional(),
    supersededAt: z.string().optional(),
    supersededById: z.string().optional(),
    supersededByRevision: z.string().optional(),
    sheets: z.array(issuedSheetRecordSchema).min(1).max(ISSUE_SHEET_MAX),
    snapshot: projectGeometrySnapshotSchema.optional(),
  })
  .strict();

export type IssueRecord = z.infer<typeof issueRecordSchema>;

/**
 * All recorded drawing issues in chronological order.
 */
export function issueHistory(p: ArchitectProject): IssueRecord[] {
  return p.issues ? [...p.issues] : [];
}

/**
 * Retrieve a specific past issue record by ID.
 */
export function retrieveIssue(p: ArchitectProject, issueId: string): IssueRecord | undefined {
  return p.issues?.find((issue) => issue.id === issueId);
}

/**
 * Retrieve a specific frozen sheet record from an issue.
 */
export function retrieveIssuedSheet(
  p: ArchitectProject,
  issueId: string,
  sheetId: string,
): IssuedSheetRecord | undefined {
  const issue = retrieveIssue(p, issueId);
  return issue?.sheets.find((s) => s.sheetId === sheetId);
}

/**
 * Pure function: records a new drawing issue set and marks prior overlapping issues/sheets as superseded.
 *
 * Enforces:
 * 1. Stale-review guard via `assertIssueReviewCurrent`.
 * 2. Immutable frozen sheet layout snapshots and deterministic layout SHA-256 hashes.
 * 3. Supersession linking: prior issues are transitioned to `superseded` with a timestamp and pointer.
 * 4. Fail-closed validation before return.
 */
export function recordDrawingIssue(
  project: ArchitectProject,
  review: IssueSetReview,
  issuedAt: Date,
  makeId: () => string = () => crypto.randomUUID(),
): ArchitectProject {
  assertIssueReviewCurrent(project, review);

  const available = authoredSheets(project);
  const byId = new Map(available.sheets.map((s) => [s.id, s]));

  const issuedTimestamp = issuedAt.toISOString();
  const newIssueId = makeId();
  if (!newIssueId || project.issues?.some(issue => issue.id === newIssueId)) throw Error("Drawing issue ID must be new and nonempty.");

  const newSheets: IssuedSheetRecord[] = review.sheets.map((entry) => {
    const authored = byId.get(entry.sheetId);
    if (!authored) {
      throw Error(`Drawing sheet ${entry.number} cannot be frozen: sheet not found in project.`);
    }
    const layoutClone = structuredClone(authored.layout);
    const layoutHash = sha256Hex(JSON.stringify(layoutClone));

    return {
      sheetId: entry.sheetId,
      number: entry.number,
      name: entry.name,
      size: entry.size,
      scale: entry.scale,
      viewports: entry.viewports,
      layoutHash,
      layout: layoutClone,
      status: "current",
    };
  });

  const snapshot: ProjectGeometrySnapshot = {
    revision: project.revision,
    designRevision: review.designRevision,
    units: project.units,
    section: structuredClone(project.section),
    levels: structuredClone(project.levels),
    walls: structuredClone(project.walls),
    openings: structuredClone(project.openings),
    slabs: structuredClone(project.slabs),
    roofs: structuredClone(project.roofs),
    lines: structuredClone(project.lines ?? []),
    circles: structuredClone(project.circles ?? []),
    arcs: structuredClone(project.arcs ?? []),
    grids: structuredClone(project.grids ?? []),
    roomTags: structuredClone(project.roomTags ?? []),
    dimensions: structuredClone(project.dimensions ?? []),
    freeDimensions: structuredClone(project.freeDimensions ?? []),
    ...(project.polylines?.length ? { polylines: structuredClone(project.polylines) } : {}),
    ...(project.splines?.length ? { splines: structuredClone(project.splines) } : {}),
    ...(project.drawingLayers ? { drawingLayers: structuredClone(project.drawingLayers) } : {}),
    ...(project.plotStyles ? { plotStyles: structuredClone(project.plotStyles) } : {}),
    ...(project.blockDefinitions?.length ? { blockDefinitions: structuredClone(project.blockDefinitions) } : {}),
    ...(project.blockInstances?.length ? { blockInstances: structuredClone(project.blockInstances) } : {}),
    placedNotes: structuredClone(project.placedNotes ?? []),
    ...(project.sheetReferences?.length ? { sheetReferences: structuredClone(project.sheetReferences) } : {}),
    ...(project.calloutPlacements?.length ? { calloutPlacements: structuredClone(project.calloutPlacements) } : {}),
    notes: project.notes,
  };

  const newIssue: IssueRecord = {
    id: newIssueId,
    issuedAt: issuedTimestamp,
    purpose: review.purpose,
    designRevision: review.designRevision,
    modelRevision: review.modelRevision,
    projectName: review.projectName,
    projectAddress: project.address,
    status: "current",
    ...(review.signOff ? { signOff: { ...review.signOff, signedAt: issuedTimestamp } } : {}),
    sheets: newSheets,
    snapshot,
  };

  const currentIssues: IssueRecord[] = (project.issues ?? []).map((prior) => {
    // If prior issue was already superseded, preserve its historical supersession record
    if (prior.status === "superseded") {
      return structuredClone(prior);
    }

    // A prior active issue is now superseded by the newer issue release
    const updatedSheets = prior.sheets.map((s) => {
      const reissued = newSheets.some((ns) => ns.number === s.number || ns.sheetId === s.sheetId);
      if (reissued && s.status !== "superseded") {
        return {
          ...structuredClone(s),
          status: "superseded" as const,
          supersededAt: s.supersededAt ?? issuedTimestamp,
          supersededByRevision: review.designRevision,
          supersededByIssueId: newIssueId,
        };
      }
      return structuredClone(s);
    });

    if (!updatedSheets.every(sheet => sheet.status === "superseded")) {
      return { ...structuredClone(prior), sheets: updatedSheets };
    }

    return {
      ...structuredClone(prior),
      status: "superseded" as const,
      supersededAt: prior.supersededAt ?? issuedTimestamp,
      supersededById: prior.supersededById ?? newIssueId,
      supersededByRevision: prior.supersededByRevision ?? review.designRevision,
      sheets: updatedSheets,
    };
  });

  const updatedProject = structuredClone(project);
  updatedProject.issues = [...currentIssues, newIssue];

  return updatedProject;
}
