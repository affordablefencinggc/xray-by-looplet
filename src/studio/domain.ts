import { serviceBookSchema } from "./architect/serviceBook.ts";
import { z } from "zod";
import {
  calibrationSchema,
  createUnverifiedCalibration,
  IDENTITY_DOCUMENT_TO_CANVAS,
} from "./calibration.ts";

export { calibrationSchema } from "./calibration.ts";
export type { Calibration } from "./calibration.ts";

export const JOB_SCHEMA_VERSION = 2 as const;
export const LEGACY_JOB_SCHEMA_VERSION = 1 as const;

const isoDateTime = z.string().datetime({ offset: true });
const pointSchema = z.object({ x: z.number().finite(), y: z.number().finite() });
/** How a takeoff geometry record was first created; absence on old records means unknown. */
export const quantityOriginSchema = z.enum(["manual", "assistant", "model", "mixed", "unrecorded"]);
export type QuantityOrigin = z.infer<typeof quantityOriginSchema>;
export type QuantityCreationOrigin = Extract<QuantityOrigin, "manual" | "assistant">;
const sourceReferenceSchema = z.object({
  documentId: z.string().min(1),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
const requiredEntityRevision = z
  .number()
  .int()
  .positive()
  .optional()
  .superRefine((revision, context) => {
    if (revision === undefined)
      context.addIssue({ code: "custom", message: "Version 2 entities require a revision." });
  });

export const fenceSystemSchema = z.enum([
  "unselected",
  "colorbond",
  "timber-paling",
  "pool",
  "chain-wire",
  "custom",
]);
export const groundTypeSchema = z.enum([
  "unselected",
  "soil",
  "concrete",
  "rock",
  "retaining-wall",
  "mixed",
]);
export const reviewStatusSchema = z.enum(["draft", "needs-review", "approved", "rejected"]);

export const runCornerSchema = z.object({
  id: z.string().min(1),
  vertexIndex: z.number().int().nonnegative(),
  treatment: z.enum(["standard", "boxed", "mitred", "end", "custom"]),
  notes: z.string().max(500),
});

export const postOverrideSchema = z.object({
  id: z.string().min(1),
  vertexIndex: z.number().int().nonnegative(),
  postSize: z.string().max(120),
  lengthM: z.number().positive().max(10).nullable(),
  embedmentM: z.number().positive().max(5).nullable(),
  notes: z.string().max(500),
});

export const siteDetailsSchema = z.object({
  address: z.string().max(300),
  estimator: z.string().max(120),
  inspectionDate: z.string().max(20),
  notes: z.string().max(5000),
});

export const documentRevisionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(300),
  kind: z.enum(["pdf", "dxf", "svg", "dwg", "ifc", "unknown"]),
  importedAt: isoDateTime,
  pageCount: z.number().int().positive().nullable(),
  sha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
  source: z.enum(["sample", "web", "desktop"]),
  /**
   * Present only when this CAD document was drawn as a vector PDF sheet at import
   * (engine cad_view). The decision is made once, before any measurement exists,
   * and is what keeps coordinates unambiguous: a document without it keeps the
   * legacy renderer forever, so earlier measurements are never reinterpreted.
   */
  cadView: z.object({
    renderer: z.literal("cad-view-v1"),
    pdfSha256: z.string().regex(/^[a-f0-9]{64}$/),
    /** Page size of the recorded sheet; lets a re-rendered sheet be accepted when the coordinates are identical. */
    widthPt: z.number().finite().positive().optional(),
    heightPt: z.number().finite().positive().optional(),
    ratio: z.string().max(20).nullable(),
    mmPerPt: z.number().finite().positive().nullable(),
    unit: z.string().max(10),
    unitBasis: z.string().max(300),
    unitVerified: z.boolean(),
  }).strict().optional(),
});

/** Present only for general takeoffs. Absent means the established fencing specification. */
export const constructionRunSpecificationSchema = z.object({
  assembly: z.enum(["generic", "wall", "partition", "slab", "conduit"]),
  trade: z.string().max(120),
  quantity: z.enum(["length", "area", "volume"]),
  widthM: z.number().finite().positive().max(10000).nullable(),
  depthM: z.number().finite().positive().max(1000).nullable(),
  reference: z.string().max(2000),
}).strict();

/**
 * A project-local, explicitly curated drawing lineage. This records only what
 * an operator confirms; file names, import times and hashes never decide which
 * issue is current.
 */
export const sourceDrawingRevisionEntrySchema = z.object({
  documentId: z.string().min(1).max(200),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  revisionLabel: z.string().max(80).nullable(),
  issueDateText: z.string().max(40).nullable(),
  metadataConfirmed: z.boolean(),
  /** The earlier source this revision explicitly replaces, if known. */
  supersedesDocumentId: z.string().min(1).max(200).nullable(),
  /** Operator attestation for a complete takeoff on this exact, fingerprinted issue. */
  takeoffCompleteness: z.object({
    scope: z.literal("quantity-v1"),
    evidenceFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    coveredItemIds: z.array(z.string().min(1).max(120)).max(10000),
    confirmedAt: isoDateTime,
  }).strict().optional(),
}).strict();

export const sourceDrawingRecordSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string().min(1).max(200),
  drawingNumber: z.string().max(80).nullable(),
  discipline: z.string().max(80).nullable(),
  revisions: z.array(sourceDrawingRevisionEntrySchema).min(1).max(1000),
  /** Explicit operator choice; null means no current issue has been confirmed. */
  currentDocumentId: z.string().min(1).max(200).nullable(),
}).strict();

export const sourceDrawingRegisterSchema = z.object({
  schemaVersion: z.literal(1),
  drawings: z.array(sourceDrawingRecordSchema).max(1000),
}).strict();

export type SourceDrawingRevisionEntry = z.infer<typeof sourceDrawingRevisionEntrySchema>;
export type SourceDrawingRecord = z.infer<typeof sourceDrawingRecordSchema>;
export type SourceDrawingRegister = z.infer<typeof sourceDrawingRegisterSchema>;

/** Supporting files are classified and linked only by an explicit operator choice. */
export const supportingDocumentTypeSchema = z.enum([
  "survey",
  "geotechnical-report",
  "engineering-report",
  "services-plan",
  "approval",
  "specification",
  "schedule",
  "other",
]);

export const supportingDocumentScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("project") }).strict(),
  z.object({
    kind: z.literal("drawings"),
    drawingIds: z.array(z.string().min(1).max(200)).min(1).max(1000),
  }).strict(),
]);

export const supportingDrawingReferenceSchema = z.object({
  drawingId: z.string().min(1).max(200),
  sourceDocumentId: z.string().min(1).max(200),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

export const supportingDocumentEntrySchema = z.object({
  id: z.string().min(1).max(200),
  documentId: z.string().min(1).max(200),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  type: supportingDocumentTypeSchema,
  title: z.string().min(1).max(200),
  reviewState: z.enum(["needs-review", "confirmed-current", "superseded"]),
  scope: supportingDocumentScopeSchema,
  /** Exact plan issues the report was reviewed against; never inferred from names or dates. */
  drawingReferences: z.array(supportingDrawingReferenceSchema).max(1000),
  note: z.string().max(1000),
}).strict();

export const requiredSupportingDocumentSchema = z.object({
  id: z.string().min(1).max(200),
  type: supportingDocumentTypeSchema,
  label: z.string().min(1).max(200),
  scope: supportingDocumentScopeSchema,
  /** Evidence is attached to a requirement only after an explicit operator selection. */
  evidenceEntryIds: z.array(z.string().min(1).max(200)).max(2000),
}).strict();

export const supportingDocumentRegisterSchema = z.object({
  schemaVersion: z.literal(1),
  entries: z.array(supportingDocumentEntrySchema).max(2000),
  /** Empty means the project has no declared required supporting documents. */
  requirements: z.array(requiredSupportingDocumentSchema).max(1000),
}).strict();

export type SupportingDocumentType = z.infer<typeof supportingDocumentTypeSchema>;
export type SupportingDocumentScope = z.infer<typeof supportingDocumentScopeSchema>;
export type SupportingDrawingReference = z.infer<typeof supportingDrawingReferenceSchema>;
export type SupportingDocumentRegisterEntry = z.infer<typeof supportingDocumentEntrySchema>;
export type RequiredSupportingDocument = z.infer<typeof requiredSupportingDocumentSchema>;
export type SupportingDocumentRegister = z.infer<typeof supportingDocumentRegisterSchema>;

export const runSpecificationSchema = z.object({
  construction: constructionRunSpecificationSchema.optional(),
  constructionEnabled: z.boolean().optional(),
  system: fenceSystemSchema,
  customSystem: z.string().max(120),
  profile: z.string().max(120),
  heightM: z.number().positive().max(10).nullable(),
  bayWidthM: z.number().positive().max(20).nullable(),
  ground: groundTypeSchema,
  slope: z.enum(["unselected", "level", "stepped", "raked", "mixed"]),
  removalRequired: z.boolean(),
  removalMaterial: z.string().max(120),
  removalLengthM: z.number().positive().max(10000).nullable(),
  disposalRequired: z.boolean(),
  access: z.enum(["unselected", "clear", "restricted", "hand-carry", "plant-required"]),
  sleepers: z.enum(["none", "timber", "concrete", "custom", "unselected"]),
  retainingRequired: z.boolean(),
  retainingType: z.enum([
    "unselected",
    "none",
    "timber-sleeper",
    "concrete-sleeper",
    "masonry",
    "existing",
    "custom",
  ]),
  retainingHeightM: z.number().nonnegative().max(10).nullable(),
  retainingCondition: z.string().max(500),
  corners: z.array(runCornerSchema),
  postOverrides: z.array(postOverrideSchema),
  notes: z.string().max(2000),
}).refine((spec) => spec.constructionEnabled !== true || spec.construction !== undefined, {
  message: "General construction requires a construction specification.",
  path: ["construction"],
});

export const gateSpecificationSchema = z.object({
  widthM: z.number().positive().max(30).nullable(),
  heightM: z.number().positive().max(10).nullable(),
  type: z.enum(["unselected", "single", "double", "sliding", "pedestrian", "custom"]),
  customType: z.string().max(120),
  openingDirection: z.enum([
    "unselected",
    "inward",
    "outward",
    "sliding-left",
    "sliding-right",
    "reversible",
    "not-applicable",
  ]),
  hingeSide: z.enum(["unselected", "left", "right", "double", "not-applicable"]),
  hardware: z.string().max(500),
  latch: z.string().max(200),
  postSize: z.string().max(120),
  finish: z.string().max(200),
  clearanceM: z.number().nonnegative().max(5).nullable(),
  motorised: z.boolean(),
  notes: z.string().max(1000),
});

export const revisionEventSchema = z.object({
  id: z.string().min(1),
  sequence: z.number().int().positive(),
  occurredAt: isoDateTime,
  entityType: z.enum(["job", "run", "gate", "photo"]),
  entityId: z.string().min(1),
  action: z.enum(["create", "update", "delete", "reorder", "link", "unlink", "approve", "reject"]),
  summary: z.string().min(1).max(500),
});

export const reviewDecisionSchema = z
  .object({
    status: reviewStatusSchema,
    decidedAt: isoDateTime.nullable(),
    decidedBy: z.string().max(120),
    note: z.string().max(1000),
  })
  .superRefine((decision, context) => {
    const isDecision = decision.status === "approved" || decision.status === "rejected";
    if (isDecision && decision.decidedAt === null) {
      context.addIssue({
        code: "custom",
        path: ["decidedAt"],
        message: "Approved and rejected decisions require a decision timestamp.",
      });
    }
    if (isDecision && !decision.decidedBy.trim()) {
      context.addIssue({
        code: "custom",
        path: ["decidedBy"],
        message: "Approved and rejected decisions require an actor.",
      });
    }
    if (!isDecision && decision.decidedAt !== null) {
      context.addIssue({
        code: "custom",
        path: ["decidedAt"],
        message: "Draft and needs-review records cannot retain a decision timestamp.",
      });
    }
    if (!isDecision && decision.decidedBy.trim()) {
      context.addIssue({
        code: "custom",
        path: ["decidedBy"],
        message: "Draft and needs-review records cannot retain a decision actor.",
      });
    }
  });

export const fenceRunSchema = z.object({
  id: z.string().min(1),
  revision: requiredEntityRevision,
  /** Optional for older jobs; missing provenance is displayed as unrecorded, never guessed. */
  quantityOrigin: quantityOriginSchema.optional(),
  /** Exact imported drawing identity; absent/null is retained for legacy/sample traces. */
  sourceRef: sourceReferenceSchema.nullable().optional(),
  sheet: z.number().int().nonnegative(),
  label: z.string().min(1).max(120),
  points: z.array(pointSchema).min(2),
  lengthM: z.number().nonnegative().finite(),
  grossLengthM: z.number().nonnegative().finite().optional(),
  gateDeductionM: z.number().nonnegative().finite().optional(),
  netLengthM: z.number().nonnegative().finite().optional(),
  specification: runSpecificationSchema,
  photoIds: z.array(z.string()),
  review: reviewDecisionSchema,
});

export const gateSchema = z
  .object({
    id: z.string().min(1),
    revision: requiredEntityRevision,
    /** Optional for older jobs; missing provenance is displayed as unrecorded, never guessed. */
    quantityOrigin: quantityOriginSchema.optional(),
    /** Exact imported drawing identity; absent/null is retained for legacy/sample traces. */
    sourceRef: sourceReferenceSchema.nullable().optional(),
    sheet: z.number().int().nonnegative(),
    label: z.string().min(1).max(120),
    point: pointSchema,
    runId: z.string().nullable(),
    segmentIndex: z.number().int().nonnegative().nullable().optional(),
    segmentT: z.number().min(0).max(1).nullable().optional(),
    photoIds: z.array(z.string()),
    review: reviewDecisionSchema,
  })
  .merge(gateSpecificationSchema);

export const photoEvidenceSchema = z.object({
  id: z.string().min(1),
  revision: z.number().int().positive(),
  name: z.string().min(1).max(300),
  mimeType: z.string().max(120),
  sizeBytes: z
    .number()
    .int()
    .nonnegative()
    .max(25 * 1024 * 1024),
  sha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
  order: z.number().int().nonnegative(),
  addedAt: isoDateTime,
  updatedAt: isoDateTime,
  capturedAt: isoDateTime.nullable(),
  source: z.enum(["web", "desktop"]),
  caption: z.string().max(500),
  runIds: z.array(z.string()),
  gateIds: z.array(z.string()),
});

export const bomLineSchema = z.object({
  id: z.string().min(1),
  item: z.string().min(1),
  quantity: z.number().nonnegative().finite(),
  unit: z.string().min(1).max(20),
  formula: z.string(),
  confidenceTier: z.enum(["reconciled", "single-source", "needs-human"]),
  evidenceIds: z.array(z.string()),
  rate: z.number().nonnegative().finite().nullable(),
  amount: z.number().nonnegative().finite().nullable(),
  reviewRequired: z.boolean(),
});

export const quoteDraftSchema = z.object({
  id: z.string().min(1),
  createdAt: isoDateTime,
  status: z.enum(["unpriced", "ready", "sent"]),
  lines: z.array(bomLineSchema),
  subtotal: z.number().nonnegative().finite().nullable(),
  tax: z.number().nonnegative().finite().nullable(),
  total: z.number().nonnegative().finite().nullable(),
  loopletReceipt: z.string().nullable(),
});

/** Explicit, reviewed classification; absence preserves a legacy area markup. */
export const sourceAreaMeasurementSchema = z.object({
  entityType: z.enum(["room-area", "roof-plane"]),
  revision: z.number().int().positive(),
  holes: z.array(z.array(pointSchema.strict()).min(3).max(100000)).max(1000),
  roofSlope: z.object({
    pitchDegrees: z.number().finite().min(0).lt(90),
    azimuthDegrees: z.number().finite().min(0).lt(360),
    source: z.object({
      documentId: z.string().trim().min(1),
      sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
      sheet: z.number().int().nonnegative(),
      reference: z.string().trim().min(1).max(2000),
    }).strict(),
  }).strict().nullable(),
}).strict().superRefine((measurement, context) => {
  if (measurement.entityType === "room-area" && measurement.roofSlope !== null) {
    context.addIssue({ code: "custom", path: ["roofSlope"], message: "A room area cannot carry a roof slope." });
  }
});
export type SourceAreaMeasurement = z.infer<typeof sourceAreaMeasurementSchema>;

export const sourceAnnotationSchema = z.object({
  id: z.string().min(1),
  /** Optional for older jobs; missing provenance is displayed as unrecorded, never guessed. */
  quantityOrigin: quantityOriginSchema.optional(),
  /** "marker" is one placed count point. "angle" is two arm ends around a vertex (three points, degrees). */
  kind: z.enum(["sketch", "area", "marker", "angle"]),
  label: z.string().max(200),
  value: z.number().finite().nonnegative(),
  unit: z.string().max(20),
  sheet: z.number().int().nonnegative(),
  points: z.array(pointSchema).min(1).max(100000),
  documentId: z.string().min(1),
  sourceSha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
  coordinateSpace: z.enum(["source-page-v1", "legacy-unverified"]),
  measurement: sourceAreaMeasurementSchema.optional(),
});
export const documentWorkspaceSchema = z.object({
  documentId: z.string().min(1),
  sourceSha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
  sheet: z.number().int().nonnegative(),
  calibrations: z.array(calibrationSchema),
  runs: z.array(fenceRunSchema),
  gates: z.array(gateSchema),
  annotations: z.array(sourceAnnotationSchema).max(10000),
  photos: z.array(photoEvidenceSchema),
  bom: z.array(bomLineSchema),
  quoteDraft: quoteDraftSchema.nullable(),
  status: z.enum(["draft", "in-review", "quote-ready", "sent"]),
  revisionHistory: z.array(revisionEventSchema).max(1000),
});
/**
 * A named thing the estimator is taking off ("Boundary fence", "Slab", "Downpipes").
 * Definitions are job-level and reusable across sheets; which measurements belong
 * to which item is recorded separately, so run/area/gate shapes (and their
 * review and revision logic) are untouched.
 */
export const takeoffItemSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(120),
  kind: z.enum(["length", "area", "count"]),
  /** Allowance added when the quantity is ordered; 0 means none. */
  wastePercent: z.number().finite().min(0).max(100),
  /**
   * How the item is bought: a stock length in metres, a pack in square metres or a pack of whole
   * units. Absent means the order quantity is bought exactly as measured.
   */
  packSize: z.number().finite().positive().max(1_000_000).optional(),
  note: z.string().max(500),
  /**
   * T-15: the node of the project's Quantity classification worksheet this item belongs to. The node's code, label and
   * place in the hierarchy are read live from the worksheet; the path is kept only to say what it was if the node goes.
   * Absent means not classified.
   */
  classification: z.object({
    nodeKey: z.string().min(1).max(240),
    hierarchyId: z.string().max(240),
    pathAtBinding: z.string().max(2000),
    boundAt: isoDateTime,
  }).strict().optional(),
  /** T-06: who does the work (for example Carpentry), and the package it is let in (for example "WP-2 Roof"). Absent means none. */
  trade: z.string().trim().min(1).max(120).optional(),
  workPackage: z.string().trim().min(1).max(120).optional(),
}).strict();

export const takeoffAssignmentSchema = z.object({
  entityType: z.enum(["run", "sketch", "area", "gate", "marker", "perimeter"]),
  entityId: z.string().min(1).max(200),
  itemId: z.string().min(1).max(120),
}).strict();

export const takeoffOverlapDecisionSchema = z.enum(["include-both", "exclude-left", "exclude-right"]);
export type TakeoffOverlapDecision = z.infer<typeof takeoffOverlapDecisionSchema>;

const takeoffOverlapEntityReferenceSchema = z.object({
  entityType: z.enum(["run", "sketch", "marker", "area"]),
  entityId: z.string().min(1).max(200),
  geometryFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

/** A local operator decision for one exact-source, exact-geometry overlap pair. */
export const takeoffOverlapReviewSchema = z.object({
  pairId: z.string().regex(/^[a-f0-9]{64}$/),
  projectId: z.string().min(1).max(200),
  documentId: z.string().min(1).max(200),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  sheet: z.number().int().nonnegative(),
  itemId: z.string().min(1).max(120),
  left: takeoffOverlapEntityReferenceSchema,
  right: takeoffOverlapEntityReferenceSchema,
  decision: takeoffOverlapDecisionSchema,
  reviewedAt: isoDateTime,
  reviewedBy: z.string().trim().min(1).max(120),
}).strict().superRefine((review, context) => {
  const leftKey = `${review.left.entityType}:${review.left.entityId}`;
  const rightKey = `${review.right.entityType}:${review.right.entityId}`;
  if (leftKey >= rightKey) {
    context.addIssue({ code: "custom", path: ["left"], message: "Overlap pair entities must be unique and in canonical order." });
  }
});
export type TakeoffOverlapReview = z.infer<typeof takeoffOverlapReviewSchema>;

/** An operator-confirmed link from one takeoff measurement to one part in an exact-source model. */
export const takeoffModelPartAssociationSchema = z.object({
  id: z.string().min(1).max(200),
  projectId: z.string().min(1).max(200),
  documentId: z.string().min(1).max(200),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  modelFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  modelKind: z.enum(["components", "plan-trace", "framing"]),
  entityType: z.enum(["run", "sketch", "area", "gate", "marker", "perimeter"]),
  entityId: z.string().min(1).max(200),
  modelPartId: z.string().min(1).max(300),
  modelPartLabel: z.string().min(1).max(300),
  modelPartType: z.string().min(1).max(200),
  modelPartPage: z.number().int().positive().max(1000).nullable(),
  linkedAt: isoDateTime,
}).strict();

export type TakeoffModelPartAssociation = z.infer<typeof takeoffModelPartAssociationSchema>;
export type TakeoffModelPartAssociationDraft = Omit<TakeoffModelPartAssociation, "id" | "linkedAt">;

export type TakeoffItem = z.infer<typeof takeoffItemSchema>;
export type TakeoffAssignment = z.infer<typeof takeoffAssignmentSchema>;

const fencingJobDataSchema = z.object({
  schemaVersion: z.literal(JOB_SCHEMA_VERSION),
  id: z.string().min(1),
  revision: z.number().int().positive(),
  name: z.string().min(1).max(200),
  trade: z.enum(["general", "fencing"]),
  status: z.enum(["draft", "in-review", "quote-ready", "sent"]),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  /** Project-owned workflow selection; absence in older records means Auto-detect. */
  disciplineId: z.string().trim().min(1).max(80).optional(),
  site: siteDetailsSchema,
  documents: z.array(documentRevisionSchema),
  /** Optional for legacy v2 jobs; absent records are never reconstructed from filenames. */
  serviceBook: serviceBookSchema.optional(),
  sourceDrawingRegister: sourceDrawingRegisterSchema.optional(),
  /** Optional project-scoped links to imported supporting documents and explicit requirements. */
  supportingDocumentRegister: supportingDocumentRegisterSchema.optional(),
  activeDocumentId: z.string().nullable(),
  calibrations: z.array(calibrationSchema),
  runs: z.array(fenceRunSchema),
  gates: z.array(gateSchema),
  photos: z.array(photoEvidenceSchema),
  bom: z.array(bomLineSchema),
  quoteDraft: quoteDraftSchema.nullable(),
  revisionHistory: z.array(revisionEventSchema).max(1000),
  annotations: z.array(sourceAnnotationSchema).max(10000).optional(),
  /** Named takeoff items and the measurements assigned to them (see takeoffItems.ts). */
  takeoffItems: z.array(takeoffItemSchema).max(500).optional(),
  takeoffAssignments: z.array(takeoffAssignmentSchema).max(20000).optional(),
  /** Source-, geometry- and assignment-bound operator decisions for overlapping length takeoffs. */
  takeoffOverlapReviews: z.array(takeoffOverlapReviewSchema).max(20000).optional(),
  /** Explicit project/source-bound model part links; never create or alter quantities. */
  takeoffModelPartAssociations: z.array(takeoffModelPartAssociationSchema).max(20000).optional(),
  documentWorkspaces: z.record(z.string(), documentWorkspaceSchema).optional(),
  activeSheet: z.number().int().nonnegative().optional(),
  componentRegistry: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1).max(200),
        note: z.string().max(1000),
      }),
    )
    .max(1000)
    .optional(),
});
function refineFencingJob(
  job: z.infer<typeof fencingJobDataSchema>,
  context: z.RefinementCtx,
): void {
  if ([job.serviceBook?.current, job.serviceBook?.alternate].some(s => s && s.designId !== job.id)) {
    context.addIssue({ code: "custom", path: ["serviceBook"], message: "Service routes belong to another design." });
  }
  const documentIds = new Set<string>();
  for (let index = 0; index < job.documents.length; index += 1) {
    const document = job.documents[index];
    if (documentIds.has(document.id)) {
      context.addIssue({
        code: "custom",
        path: ["documents", index, "id"],
        message: `Duplicate document revision ID: ${document.id}.`,
      });
    }
    documentIds.add(document.id);
  }
  if (job.activeDocumentId !== null && !documentIds.has(job.activeDocumentId)) {
    context.addIssue({
      code: "custom",
      path: ["activeDocumentId"],
      message: `Active document ${job.activeDocumentId} is not present in the document revisions.`,
    });
  }
  if (job.sourceDrawingRegister) {
    const drawingIds = new Set<string>();
    const registeredDocumentIds = new Set<string>();
    for (let drawingIndex = 0; drawingIndex < job.sourceDrawingRegister.drawings.length; drawingIndex += 1) {
      const drawing = job.sourceDrawingRegister.drawings[drawingIndex];
      const drawingPath = ["sourceDrawingRegister", "drawings", drawingIndex] as const;
      if (drawingIds.has(drawing.id)) {
        context.addIssue({ code: "custom", path: [...drawingPath, "id"], message: `Duplicate source drawing ID: ${drawing.id}.` });
      }
      drawingIds.add(drawing.id);

      const revisionIds = new Set<string>();
      for (let revisionIndex = 0; revisionIndex < drawing.revisions.length; revisionIndex += 1) {
        const revision = drawing.revisions[revisionIndex];
        if (revisionIds.has(revision.documentId)) {
          context.addIssue({ code: "custom", path: [...drawingPath, "revisions", revisionIndex, "documentId"], message: `Duplicate document in drawing lineage: ${revision.documentId}.` });
        }
        revisionIds.add(revision.documentId);

        if (registeredDocumentIds.has(revision.documentId)) {
          context.addIssue({ code: "custom", path: [...drawingPath, "revisions", revisionIndex, "documentId"], message: `Document ${revision.documentId} is already registered to another drawing.` });
        }
        registeredDocumentIds.add(revision.documentId);

        const sourceDocument = job.documents.find((document) => document.id === revision.documentId);
        if (!sourceDocument) {
          context.addIssue({ code: "custom", path: [...drawingPath, "revisions", revisionIndex, "documentId"], message: `Drawing revision ${revision.documentId} is not in this project.` });
        } else if (sourceDocument.source === "sample") {
          context.addIssue({ code: "custom", path: [...drawingPath, "revisions", revisionIndex, "documentId"], message: "Sample documents cannot be registered as project drawings." });
        } else if (!sourceDocument.sha256 || sourceDocument.sha256 !== revision.sourceSha256) {
          context.addIssue({ code: "custom", path: [...drawingPath, "revisions", revisionIndex, "sourceSha256"], message: "Drawing revision hash must match the exact imported source." });
        }

        if (revision.supersedesDocumentId && revision.supersedesDocumentId === revision.documentId) {
          context.addIssue({ code: "custom", path: [...drawingPath, "revisions", revisionIndex, "supersedesDocumentId"], message: "A drawing revision cannot supersede itself." });
        }
      }

      for (let revisionIndex = 0; revisionIndex < drawing.revisions.length; revisionIndex += 1) {
        const revision = drawing.revisions[revisionIndex];
        if (revision.supersedesDocumentId && !revisionIds.has(revision.supersedesDocumentId)) {
          context.addIssue({ code: "custom", path: [...drawingPath, "revisions", revisionIndex, "supersedesDocumentId"], message: "A superseded revision must belong to the same drawing." });
        }
      }

      if (drawing.currentDocumentId && !revisionIds.has(drawing.currentDocumentId)) {
        context.addIssue({ code: "custom", path: [...drawingPath, "currentDocumentId"], message: "The selected current drawing must be one of its registered revisions." });
      }

      const supersedesByDocument = new Map(drawing.revisions.map((revision) => [revision.documentId, revision.supersedesDocumentId]));
      const visiting = new Set<string>();
      const visited = new Set<string>();
      const hasCycle = (id: string): boolean => {
        if (visiting.has(id)) return true;
        if (visited.has(id)) return false;
        visiting.add(id);
        const predecessor = supersedesByDocument.get(id);
        const cycle = predecessor ? hasCycle(predecessor) : false;
        visiting.delete(id);
        visited.add(id);
        return cycle;
      };
      if ([...revisionIds].some(hasCycle)) {
        context.addIssue({ code: "custom", path: [...drawingPath, "revisions"], message: "Drawing revision supersession links cannot contain a cycle." });
      }
    }
  }
  if (job.supportingDocumentRegister) {
    const drawingIds = new Set((job.sourceDrawingRegister?.drawings ?? []).map((drawing) => drawing.id));
    const drawingSourceDocumentIds = new Set(
      (job.sourceDrawingRegister?.drawings ?? []).flatMap((drawing) => drawing.revisions.map((revision) => revision.documentId)),
    );
    const supportingEntryIds = new Set<string>();
    const supportingDocumentIds = new Set<string>();
    const checkScope = (scope: z.infer<typeof supportingDocumentScopeSchema>, path: (string | number)[]) => {
      if (scope.kind !== "drawings") return;
      const seen = new Set<string>();
      for (let index = 0; index < scope.drawingIds.length; index += 1) {
        const drawingId = scope.drawingIds[index]!;
        if (seen.has(drawingId)) {
          context.addIssue({ code: "custom", path: [...path, "drawingIds", index], message: `Duplicate drawing link ${drawingId}.` });
        }
        seen.add(drawingId);
        if (!drawingIds.has(drawingId)) {
          context.addIssue({ code: "custom", path: [...path, "drawingIds", index], message: `Drawing ${drawingId} is not registered in this project.` });
        }
      }
    };

    for (let index = 0; index < job.supportingDocumentRegister.entries.length; index += 1) {
      const entry = job.supportingDocumentRegister.entries[index]!;
      const path = ["supportingDocumentRegister", "entries", index] as const;
      if (supportingEntryIds.has(entry.id)) {
        context.addIssue({ code: "custom", path: [...path, "id"], message: `Duplicate supporting-document entry ID: ${entry.id}.` });
      }
      supportingEntryIds.add(entry.id);
      if (supportingDocumentIds.has(entry.documentId)) {
        context.addIssue({ code: "custom", path: [...path, "documentId"], message: `Source ${entry.documentId} is already listed in the supporting-document register.` });
      }
      supportingDocumentIds.add(entry.documentId);

      const sourceDocument = job.documents.find((document) => document.id === entry.documentId);
      if (!sourceDocument) {
        context.addIssue({ code: "custom", path: [...path, "documentId"], message: `Supporting source ${entry.documentId} is not in this project.` });
      } else if (sourceDocument.source === "sample") {
        context.addIssue({ code: "custom", path: [...path, "documentId"], message: "Sample documents cannot be registered as project supporting documents." });
      } else if (!sourceDocument.sha256 || sourceDocument.sha256 !== entry.sourceSha256) {
        context.addIssue({ code: "custom", path: [...path, "sourceSha256"], message: "Supporting-document hash must match the exact imported source." });
      }
      if (drawingSourceDocumentIds.has(entry.documentId)) {
        context.addIssue({ code: "custom", path: [...path, "documentId"], message: "A registered drawing issue cannot also be listed as a supporting document." });
      }
      checkScope(entry.scope, [...path, "scope"]);
      const refsByDrawing = new Map<string, typeof entry.drawingReferences[number]>();
      for (let referenceIndex = 0; referenceIndex < entry.drawingReferences.length; referenceIndex += 1) {
        const reference = entry.drawingReferences[referenceIndex]!;
        const referencePath = [...path, "drawingReferences", referenceIndex];
        if (refsByDrawing.has(reference.drawingId)) {
          context.addIssue({ code: "custom", path: [...referencePath, "drawingId"], message: `Duplicate linked plan family ${reference.drawingId}.` });
        }
        refsByDrawing.set(reference.drawingId, reference);
        const drawing = job.sourceDrawingRegister?.drawings.find((item) => item.id === reference.drawingId);
        const revision = drawing?.revisions.find((item) => item.documentId === reference.sourceDocumentId);
        if (!revision) {
          context.addIssue({ code: "custom", path: [...referencePath, "sourceDocumentId"], message: "Linked plan issue must belong to the selected project drawing family." });
        } else if (revision.sourceSha256 !== reference.sourceSha256) {
          context.addIssue({ code: "custom", path: [...referencePath, "sourceSha256"], message: "Linked plan hash must match the exact registered drawing issue." });
        }
      }
      const scopedDrawingIds = entry.scope.kind === "drawings" ? entry.scope.drawingIds : [];
      if (scopedDrawingIds.length !== entry.drawingReferences.length || scopedDrawingIds.some((id) => !refsByDrawing.has(id))) {
        context.addIssue({ code: "custom", path: [...path, "drawingReferences"], message: "Each drawing-scoped supporting document must link one exact source issue for every selected drawing." });
      }
    }

    const requirementIds = new Set<string>();
    for (let index = 0; index < job.supportingDocumentRegister.requirements.length; index += 1) {
      const requirement = job.supportingDocumentRegister.requirements[index]!;
      const path = ["supportingDocumentRegister", "requirements", index] as const;
      if (requirementIds.has(requirement.id)) {
        context.addIssue({ code: "custom", path: [...path, "id"], message: `Duplicate supporting-document requirement ID: ${requirement.id}.` });
      }
      requirementIds.add(requirement.id);
      checkScope(requirement.scope, [...path, "scope"]);
      const seenEntryIds = new Set<string>();
      for (let linkIndex = 0; linkIndex < requirement.evidenceEntryIds.length; linkIndex += 1) {
        const entryId = requirement.evidenceEntryIds[linkIndex]!;
        const entry = job.supportingDocumentRegister.entries.find((candidate) => candidate.id === entryId);
        if (seenEntryIds.has(entryId)) {
          context.addIssue({ code: "custom", path: [...path, "evidenceEntryIds", linkIndex], message: `Duplicate supporting-document evidence link ${entryId}.` });
        }
        seenEntryIds.add(entryId);
        if (!entry) {
          context.addIssue({ code: "custom", path: [...path, "evidenceEntryIds", linkIndex], message: `Supporting-document evidence ${entryId} is not registered in this project.` });
          continue;
        }
        if (entry.type !== requirement.type) {
          context.addIssue({ code: "custom", path: [...path, "evidenceEntryIds", linkIndex], message: "Linked evidence must have the same explicitly recorded document type as the requirement." });
        }
        if (requirement.scope.kind === "project") {
          if (entry.scope.kind !== "project") {
            context.addIssue({ code: "custom", path: [...path, "evidenceEntryIds", linkIndex], message: "Project-wide requirements can only link project-wide supporting documents." });
          }
        } else if (entry.scope.kind === "drawings") {
          const requiredDrawingIds = requirement.scope.drawingIds;
          const evidenceDrawingIds = entry.scope.drawingIds;
          if (!requiredDrawingIds.some((drawingId) => evidenceDrawingIds.includes(drawingId))) {
            context.addIssue({ code: "custom", path: [...path, "evidenceEntryIds", linkIndex], message: "Linked evidence must apply to at least one drawing named by the requirement." });
          }
        }
      }
    }
  }
  const sheets = new Set<number>();
  for (let index = 0; index < job.calibrations.length; index += 1) {
    const sheet = job.calibrations[index].sheet;
    if (sheets.has(sheet)) {
      context.addIssue({
        code: "custom",
        path: ["calibrations", index, "sheet"],
        message: `Only one calibration is allowed for sheet ${sheet}.`,
      });
    }
    sheets.add(sheet);
  }
  const runIds = new Set<string>();
  for (let index = 0; index < job.runs.length; index += 1) {
    const run = job.runs[index];
    if (run.revision === undefined) {
      context.addIssue({
        code: "custom",
        path: ["runs", index, "revision"],
        message: "Version 2 fence runs require a revision.",
      });
    }
    if (runIds.has(run.id)) {
      context.addIssue({
        code: "custom",
        path: ["runs", index, "id"],
        message: `Duplicate fence run ID: ${run.id}.`,
      });
    }
    runIds.add(run.id);
    const lengthFieldCount = [run.grossLengthM, run.gateDeductionM, run.netLengthM].filter(
      (value) => value !== undefined,
    ).length;
    if (lengthFieldCount !== 0 && lengthFieldCount !== 3) {
      context.addIssue({
        code: "custom",
        path: ["runs", index],
        message: "Run gross, gate deduction and net lengths must be recorded together.",
      });
    }
    if (
      run.netLengthM !== undefined &&
      run.grossLengthM !== undefined &&
      run.gateDeductionM !== undefined
    ) {
      const expectedNet = Math.max(0, run.grossLengthM - run.gateDeductionM);
      if (
        Math.abs(run.netLengthM - expectedNet) > 1e-9 ||
        Math.abs(run.lengthM - run.netLengthM) > 1e-9
      ) {
        context.addIssue({
          code: "custom",
          path: ["runs", index],
          message: "Run gross, gate deduction, net and compatibility lengths are inconsistent.",
        });
      }
    }
    const cornerIds = new Set<string>();
    const cornerVertices = new Set<number>();
    for (let cornerIndex = 0; cornerIndex < run.specification.corners.length; cornerIndex += 1) {
      const corner = run.specification.corners[cornerIndex];
      if (cornerIds.has(corner.id) || cornerVertices.has(corner.vertexIndex)) {
        context.addIssue({
          code: "custom",
          path: ["runs", index, "specification", "corners", cornerIndex],
          message: "Each run vertex may have only one uniquely identified corner treatment.",
        });
      }
      if (corner.vertexIndex >= run.points.length) {
        context.addIssue({
          code: "custom",
          path: ["runs", index, "specification", "corners", cornerIndex, "vertexIndex"],
          message: "Corner treatment references a vertex outside the run.",
        });
      }
      cornerIds.add(corner.id);
      cornerVertices.add(corner.vertexIndex);
    }
    const postIds = new Set<string>();
    const postVertices = new Set<number>();
    for (let postIndex = 0; postIndex < run.specification.postOverrides.length; postIndex += 1) {
      const post = run.specification.postOverrides[postIndex];
      if (postIds.has(post.id) || postVertices.has(post.vertexIndex)) {
        context.addIssue({
          code: "custom",
          path: ["runs", index, "specification", "postOverrides", postIndex],
          message: "Each run vertex may have only one uniquely identified post override.",
        });
      }
      if (post.vertexIndex >= run.points.length) {
        context.addIssue({
          code: "custom",
          path: ["runs", index, "specification", "postOverrides", postIndex, "vertexIndex"],
          message: "Post override references a vertex outside the run.",
        });
      }
      postIds.add(post.id);
      postVertices.add(post.vertexIndex);
    }
    if (new Set(run.photoIds).size !== run.photoIds.length) {
      context.addIssue({
        code: "custom",
        path: ["runs", index, "photoIds"],
        message: "Run photo links must be unique.",
      });
    }
  }
  const gateIds = new Set<string>();
  for (let index = 0; index < job.gates.length; index += 1) {
    const gate = job.gates[index];
    if (gate.revision === undefined) {
      context.addIssue({
        code: "custom",
        path: ["gates", index, "revision"],
        message: "Version 2 gates require a revision.",
      });
    }
    if (gateIds.has(gate.id)) {
      context.addIssue({
        code: "custom",
        path: ["gates", index, "id"],
        message: `Duplicate gate ID: ${gate.id}.`,
      });
    }
    gateIds.add(gate.id);
    if (
      (gate.segmentIndex === null) !== (gate.segmentT === null) ||
      (gate.segmentIndex === undefined) !== (gate.segmentT === undefined)
    ) {
      context.addIssue({
        code: "custom",
        path: ["gates", index],
        message: "Gate segment index and interpolation must be present together.",
      });
    }
    if (gate.runId) {
      const run = job.runs.find((entry) => entry.id === gate.runId);
      if (!run)
        context.addIssue({
          code: "custom",
          path: ["gates", index, "runId"],
          message: `Gate references missing run ${gate.runId}.`,
        });
      else if (run.sheet !== gate.sheet)
        context.addIssue({
          code: "custom",
          path: ["gates", index, "sheet"],
          message: "Gate and associated run must be on the same sheet.",
        });
      else if (
        gate.segmentIndex === undefined ||
        gate.segmentIndex === null ||
        gate.segmentT === undefined ||
        gate.segmentT === null
      ) {
        context.addIssue({
          code: "custom",
          path: ["gates", index],
          message: "An associated gate requires a segment placement.",
        });
      } else if (gate.segmentIndex >= run.points.length - 1) {
        context.addIssue({
          code: "custom",
          path: ["gates", index, "segmentIndex"],
          message: "Gate segment is outside its associated run.",
        });
      } else {
        const start = run.points[gate.segmentIndex];
        const end = run.points[gate.segmentIndex + 1];
        const expected = {
          x: start.x + (end.x - start.x) * gate.segmentT,
          y: start.y + (end.y - start.y) * gate.segmentT,
        };
        if (Math.hypot(gate.point.x - expected.x, gate.point.y - expected.y) > 1e-6) {
          context.addIssue({
            code: "custom",
            path: ["gates", index, "point"],
            message: "Gate point does not match its segment placement.",
          });
        }
      }
    } else if (gate.segmentIndex !== undefined && gate.segmentIndex !== null) {
      context.addIssue({
        code: "custom",
        path: ["gates", index, "segmentIndex"],
        message: "An unassociated gate cannot retain a segment placement.",
      });
    }
    if (new Set(gate.photoIds).size !== gate.photoIds.length) {
      context.addIssue({
        code: "custom",
        path: ["gates", index, "photoIds"],
        message: "Gate photo links must be unique.",
      });
    }
  }
  const photoIds = new Set<string>();
  const photoOrders = new Set<number>();
  for (let index = 0; index < job.photos.length; index += 1) {
    const photo = job.photos[index];
    if (photoIds.has(photo.id)) {
      context.addIssue({
        code: "custom",
        path: ["photos", index, "id"],
        message: `Duplicate photo evidence ID: ${photo.id}.`,
      });
    }
    if (photoOrders.has(photo.order)) {
      context.addIssue({
        code: "custom",
        path: ["photos", index, "order"],
        message: `Duplicate photo evidence order: ${photo.order}.`,
      });
    }
    if (
      new Set(photo.runIds).size !== photo.runIds.length ||
      new Set(photo.gateIds).size !== photo.gateIds.length
    ) {
      context.addIssue({
        code: "custom",
        path: ["photos", index],
        message: "Photo evidence links must be unique.",
      });
    }
    for (const runId of photo.runIds) {
      const run = job.runs.find((entry) => entry.id === runId);
      if (!run)
        context.addIssue({
          code: "custom",
          path: ["photos", index, "runIds"],
          message: `Photo references missing run ${runId}.`,
        });
      else if (!run.photoIds.includes(photo.id))
        context.addIssue({
          code: "custom",
          path: ["photos", index, "runIds"],
          message: `Photo and run ${runId} must link to each other.`,
        });
    }
    for (const gateId of photo.gateIds) {
      const gate = job.gates.find((entry) => entry.id === gateId);
      if (!gate)
        context.addIssue({
          code: "custom",
          path: ["photos", index, "gateIds"],
          message: `Photo references missing gate ${gateId}.`,
        });
      else if (!gate.photoIds.includes(photo.id))
        context.addIssue({
          code: "custom",
          path: ["photos", index, "gateIds"],
          message: `Photo and gate ${gateId} must link to each other.`,
        });
    }
    photoIds.add(photo.id);
    photoOrders.add(photo.order);
  }
  for (let expectedOrder = 0; expectedOrder < job.photos.length; expectedOrder += 1) {
    if (!photoOrders.has(expectedOrder)) {
      context.addIssue({
        code: "custom",
        path: ["photos"],
        message: "Photo evidence order must be contiguous from zero.",
      });
      break;
    }
  }
  for (let index = 0; index < job.runs.length; index += 1) {
    for (const photoId of job.runs[index].photoIds) {
      const photo = job.photos.find((entry) => entry.id === photoId);
      if (!photo || !photo.runIds.includes(job.runs[index].id)) {
        context.addIssue({
          code: "custom",
          path: ["runs", index, "photoIds"],
          message: `Run references missing or one-way photo ${photoId}.`,
        });
      }
    }
  }
  for (let index = 0; index < job.gates.length; index += 1) {
    for (const photoId of job.gates[index].photoIds) {
      const photo = job.photos.find((entry) => entry.id === photoId);
      if (!photo || !photo.gateIds.includes(job.gates[index].id)) {
        context.addIssue({
          code: "custom",
          path: ["gates", index, "photoIds"],
          message: `Gate references missing or one-way photo ${photoId}.`,
        });
      }
    }
  }
  const eventIds = new Set<string>();
  const eventSequences = new Set<number>();
  for (let index = 0; index < job.revisionHistory.length; index += 1) {
    const event = job.revisionHistory[index];
    if (
      eventIds.has(event.id) ||
      eventSequences.has(event.sequence) ||
      event.sequence > job.revision
    ) {
      context.addIssue({
        code: "custom",
        path: ["revisionHistory", index],
        message: "Revision events require unique IDs and sequences no newer than the job revision.",
      });
    }
    if (index > 0 && event.sequence <= job.revisionHistory[index - 1].sequence) {
      context.addIssue({
        code: "custom",
        path: ["revisionHistory", index, "sequence"],
        message: "Revision events must be stored in ascending sequence order.",
      });
    }
    eventIds.add(event.id);
    eventSequences.add(event.sequence);
  }

  const activeDocument = job.documents.find((item) => item.id === job.activeDocumentId);
  if (
    job.activeSheet !== undefined &&
    activeDocument?.pageCount != null &&
    job.activeSheet >= activeDocument.pageCount
  )
    context.addIssue({
      code: "custom",
      path: ["activeSheet"],
      message: "Active sheet is outside the selected source.",
    });
  const annotationIds = new Set<string>();
  for (const [index, annotation] of (job.annotations ?? []).entries()) {
    if (
      annotationIds.has(annotation.id) ||
      annotation.documentId !== job.activeDocumentId ||
      annotation.sourceSha256 !== (activeDocument?.sha256 ?? null) ||
      (activeDocument?.pageCount != null && annotation.sheet >= activeDocument.pageCount) ||
      (annotation.kind === "area" && annotation.points.length < 3) ||
      (annotation.kind === "sketch" && annotation.points.length < 2) ||
      (annotation.kind === "marker" && annotation.points.length !== 1) ||
      (annotation.kind === "angle" && annotation.points.length !== 3) ||
      (annotation.coordinateSpace === "source-page-v1" && annotation.sourceSha256 === null)
    ) {
      context.addIssue({
        code: "custom",
        path: ["annotations", index],
        message: "Annotation identity, source binding or page is invalid.",
      });
    }
    annotationIds.add(annotation.id);
  }
  const snapshots = Object.entries(job.documentWorkspaces ?? {});
  if (snapshots.length > 100)
    context.addIssue({
      code: "custom",
      path: ["documentWorkspaces"],
      message: "Too many document workspaces.",
    });
  for (const [id, workspace] of snapshots) {
    const source = job.documents.find((item) => item.id === id);
    if (
      !source ||
      id !== workspace.documentId ||
      id === job.activeDocumentId ||
      workspace.sourceSha256 !== (source.sha256 ?? null) ||
      (source.pageCount != null && workspace.sheet >= source.pageCount)
    ) {
      context.addIssue({
        code: "custom",
        path: ["documentWorkspaces", id],
        message: "Workspace source binding or page is invalid.",
      });
      continue;
    }
    // Reuse complete active evidence validation without recursive workspace nesting.
    refineFencingJob(
      {
        ...job,
        ...workspace,
        activeDocumentId: id,
        documentWorkspaces: {},
        activeSheet: workspace.sheet,
      },
      {
        ...context,
        addIssue: (issue) =>
          context.addIssue(
            typeof issue === "string"
              ? { code: "custom", message: issue, path: ["documentWorkspaces", id] }
              : { ...issue, path: ["documentWorkspaces", id, ...(issue.path ?? [])] },
          ),
      },
    );
  }
}
export const fencingJobSchema = fencingJobDataSchema.superRefine(refineFencingJob);

export type FencingJob = z.infer<typeof fencingJobSchema>;
export type SiteDetails = z.infer<typeof siteDetailsSchema>;
export type DocumentRevision = z.infer<typeof documentRevisionSchema>;
export type FenceRun = z.infer<typeof fenceRunSchema>;
export type RunSpecification = z.infer<typeof runSpecificationSchema>;
export type RunCorner = z.infer<typeof runCornerSchema>;
export type PostOverride = z.infer<typeof postOverrideSchema>;
export type GateRecord = z.infer<typeof gateSchema>;
export type GateSpecification = z.infer<typeof gateSpecificationSchema>;
export type PhotoEvidence = z.infer<typeof photoEvidenceSchema>;
export type RevisionEvent = z.infer<typeof revisionEventSchema>;
export type ReviewDecision = z.infer<typeof reviewDecisionSchema>;
export type BomLine = z.infer<typeof bomLineSchema>;
export type QuoteDraft = z.infer<typeof quoteDraftSchema>;

export function createId(prefix: string) {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${prefix}-${random}`;
}

export function createReviewDecision(): ReviewDecision {
  return { status: "draft", decidedAt: null, decidedBy: "", note: "" };
}

export function createRunSpecification(): RunSpecification {
  return {
    system: "unselected",
    customSystem: "",
    profile: "",
    heightM: null,
    bayWidthM: null,
    ground: "unselected",
    slope: "unselected",
    removalRequired: false,
    removalMaterial: "",
    removalLengthM: null,
    disposalRequired: false,
    access: "unselected",
    sleepers: "unselected",
    retainingRequired: false,
    retainingType: "unselected",
    retainingHeightM: null,
    retainingCondition: "",
    corners: [],
    postOverrides: [],
    notes: "",
  };
}

export function createGateSpecification(): GateSpecification {
  return {
    widthM: null,
    heightM: null,
    type: "unselected",
    customType: "",
    openingDirection: "unselected",
    hingeSide: "unselected",
    hardware: "",
    latch: "",
    postSize: "",
    finish: "",
    clearanceM: null,
    motorised: false,
    notes: "",
  };
}

/** New source projects start trade-neutral; existing runs retain their established workflow. */
export function createNewRunSpecification(job: Pick<FencingJob, "runs" | "documents" | "activeDocumentId">): RunSpecification {
  const previous = job.runs.at(-1)?.specification;
  const general = previous
    ? Boolean(previous.construction && previous.constructionEnabled !== false)
    : job.documents.some((doc) => doc.id === job.activeDocumentId && doc.source !== "sample");
  return {
    ...createRunSpecification(),
    ...(general ? { constructionEnabled: true, construction: {
      assembly: "generic" as const, trade: "", quantity: "length" as const,
      widthM: null, depthM: null, reference: "",
    } } : {}),
  };
}

export function createDefaultJob(now = new Date().toISOString()): FencingJob {
  return {
    schemaVersion: JOB_SCHEMA_VERSION,
    id: createId("job"),
    revision: 1,
    name: "New project",
    trade: "general",
    status: "draft",
    createdAt: now,
    updatedAt: now,
    disciplineId: "auto",
    site: {
      address: "",
      estimator: "",
      inspectionDate: "",
      notes: "",
    },
    documents: [
      {
        id: "doc-sample",
        name: "No source plan",
        kind: "pdf",
        importedAt: now,
        pageCount: 1,
        sha256: null,
        source: "sample",
      },
    ],
    activeDocumentId: "doc-sample",
    calibrations: [createUnverifiedCalibration(0)],
    runs: [],
    gates: [],
    photos: [],
    bom: [],
    quoteDraft: null,
    revisionHistory: [],
  };
}

export function parseFencingJob(value: unknown): FencingJob {
  const candidate = typeof value === "string" ? JSON.parse(value) : value;
  const parsed = fencingJobSchema.parse(migrateLegacyJob(candidate));
  return parsed.disciplineId ? parsed : { ...parsed, disciplineId: "auto" };
}

function migrateLegacyJob(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const source = value as Record<string, unknown>;
  if (source.schemaVersion === JOB_SCHEMA_VERSION) return value;
  if (source.schemaVersion !== LEGACY_JOB_SCHEMA_VERSION) return value;
  const calibrated = migrateVersionOneCalibrations(source) as Record<string, unknown>;
  const traced = migrateVersionOneTrace(calibrated) as Record<string, unknown>;
  const runs = Array.isArray(traced.runs)
    ? traced.runs.map((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
        const run = entry as Record<string, unknown>;
        const specification =
          run.specification &&
          typeof run.specification === "object" &&
          !Array.isArray(run.specification)
            ? (run.specification as Partial<RunSpecification>)
            : {};
        return { ...run, specification: { ...createRunSpecification(), ...specification } };
      })
    : traced.runs;
  const gates = Array.isArray(traced.gates)
    ? traced.gates.map((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
        const gate = {
          ...createGateSpecification(),
          ...(entry as Record<string, unknown>),
        } as Record<string, unknown>;
        if (
          typeof gate.runId === "string" &&
          (gate.segmentIndex === null || gate.segmentIndex === undefined)
        ) {
          const run = Array.isArray(runs)
            ? (runs.find(
                (candidate) =>
                  candidate &&
                  typeof candidate === "object" &&
                  (candidate as Record<string, unknown>).id === gate.runId,
              ) as Record<string, unknown> | undefined)
            : undefined;
          const points = Array.isArray(run?.points)
            ? (run.points as Array<{ x: number; y: number }>)
            : [];
          const point =
            gate.point && typeof gate.point === "object" && !Array.isArray(gate.point)
              ? (gate.point as { x: number; y: number })
              : undefined;
          const placement = point ? nearestLegacyGatePlacement(points, point) : null;
          if (placement) return { ...gate, ...placement };
        }
        return gate;
      })
    : traced.gates;
  const photos = Array.isArray(traced.photos)
    ? traced.photos.map((entry, order) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
        const photo = entry as Record<string, unknown>;
        return {
          revision: 1,
          sha256: null,
          order,
          updatedAt: photo.addedAt,
          capturedAt: null,
          source: "web",
          ...photo,
        };
      })
    : traced.photos;
  return {
    ...traced,
    schemaVersion: JOB_SCHEMA_VERSION,
    revision: 1,
    runs,
    gates,
    photos,
    revisionHistory: [],
  };
}

function nearestLegacyGatePlacement(
  points: Array<{ x: number; y: number }>,
  point: { x: number; y: number },
): { point: { x: number; y: number }; segmentIndex: number; segmentT: number } | null {
  let best: {
    point: { x: number; y: number };
    segmentIndex: number;
    segmentT: number;
    distance: number;
  } | null = null;
  for (let segmentIndex = 0; segmentIndex < points.length - 1; segmentIndex += 1) {
    const start = points[segmentIndex];
    const end = points[segmentIndex + 1];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const denominator = dx * dx + dy * dy;
    if (denominator === 0) continue;
    const segmentT = Math.max(
      0,
      Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / denominator),
    );
    const projected = { x: start.x + dx * segmentT, y: start.y + dy * segmentT };
    const distance = Math.hypot(point.x - projected.x, point.y - projected.y);
    if (!best || distance < best.distance)
      best = { point: projected, segmentIndex, segmentT, distance };
  }
  return best && { point: best.point, segmentIndex: best.segmentIndex, segmentT: best.segmentT };
}

function migrateVersionOneTrace(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const job = value as Record<string, unknown>;
  if (job.schemaVersion !== LEGACY_JOB_SCHEMA_VERSION) return value;
  return {
    ...job,
    runs: Array.isArray(job.runs)
      ? job.runs.map((entry) => {
          if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
          const run = entry as Record<string, unknown>;
          const legacyLength = run.lengthM;
          return {
            revision: 1,
            grossLengthM: legacyLength,
            gateDeductionM: 0,
            netLengthM: legacyLength,
            ...run,
          };
        })
      : job.runs,
    gates: Array.isArray(job.gates)
      ? job.gates.map((entry) => {
          if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
          return {
            revision: 1,
            segmentIndex: null,
            segmentT: null,
            ...(entry as Record<string, unknown>),
          };
        })
      : job.gates,
  };
}

function migrateVersionOneCalibrations(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const job = value as Record<string, unknown>;
  if (job.schemaVersion !== LEGACY_JOB_SCHEMA_VERSION || !Array.isArray(job.calibrations))
    return value;
  return {
    ...job,
    calibrations: job.calibrations.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
      const legacy = entry as Record<string, unknown>;
      if ("transform" in legacy || "candidates" in legacy) return entry;
      const source = legacy.source;
      const hasUsableSource = source === "manual" || source === "declared" || source === "inferred";
      const points =
        Array.isArray(legacy.points) && legacy.points.length === 2 ? legacy.points : null;
      const knownDistanceM =
        typeof legacy.knownDistanceM === "number" && legacy.knownDistanceM > 0
          ? legacy.knownDistanceM
          : null;
      const candidateSource =
        source === "manual" && (!points || !knownDistanceM) ? "declared" : source;
      const legacyCandidateId = `legacy-sheet-${String(legacy.sheet)}`;
      const candidates = hasUsableSource
        ? [
            {
              id: legacyCandidateId,
              source: candidateSource,
              metresPerUnit: legacy.metresPerUnit,
              confidence: legacy.confidence,
              inputDistance:
                source === "manual" && knownDistanceM ? { value: knownDistanceM, unit: "m" } : null,
              knownDistanceM,
              points,
              provenance: {
                method: "legacy-v1-migration",
                evidence: "Scale retained from the version 1 calibration record.",
                documentId: null,
              },
            },
          ]
        : [];
      const canRemainLocked = legacy.locked === true && candidates.length === 1;
      return {
        ...legacy,
        locked: canRemainLocked,
        transform: { ...IDENTITY_DOCUMENT_TO_CANVAS },
        inputDistance: candidates[0]?.inputDistance ?? null,
        candidates,
        selectedCandidateId: canRemainLocked ? legacyCandidateId : null,
        conflict: null,
        ...(source === "manual" && candidateSource === "declared" ? { source: "declared" } : {}),
      };
    }),
  };
}

export type JobBlocker = {
  code:
    | "document"
    | "calibration"
    | "runs"
    | "run-specification"
    | "gate-specification"
    | "photo-evidence"
    | "review";
  message: string;
  entityId?: string;
};

export function missingRunSpecificationFields(specification: RunSpecification): string[] {
  const missing: string[] = [];
  if (specification.construction && specification.constructionEnabled !== false) {
    const general = specification.construction;
    if (!general.trade.trim()) missing.push("trade / work package");
    if (!general.reference.trim()) missing.push("quantity source reference");
    if (general.quantity !== "length" && general.widthM === null) missing.push("section width / height");
    if (general.quantity === "volume" && general.depthM === null) missing.push("section depth / thickness");
    return missing;
  }
  if (specification.system === "unselected") missing.push("system");
  if (specification.system === "custom" && !specification.customSystem.trim())
    missing.push("custom system");
  if (!specification.profile.trim()) missing.push("profile");
  if (specification.heightM === null) missing.push("height");
  if (specification.bayWidthM === null) missing.push("bay width");
  if (specification.ground === "unselected") missing.push("ground");
  if (specification.slope === "unselected") missing.push("slope");
  if (specification.access === "unselected") missing.push("access");
  if (specification.sleepers === "unselected") missing.push("sleepers");
  if (specification.removalRequired) {
    if (!specification.removalMaterial.trim()) missing.push("removal material");
    if (specification.removalLengthM === null) missing.push("removal length");
  }
  if (specification.retainingRequired) {
    if (specification.retainingType === "unselected" || specification.retainingType === "none")
      missing.push("retaining type");
    if (specification.retainingHeightM === null) missing.push("retaining height");
  }
  return missing;
}

export function missingGateSpecificationFields(gate: GateRecord): string[] {
  const missing: string[] = [];
  if (gate.widthM === null) missing.push("width");
  if (gate.heightM === null) missing.push("height");
  if (gate.type === "unselected") missing.push("type");
  if (gate.type === "custom" && !gate.customType.trim()) missing.push("custom type");
  if (gate.openingDirection === "unselected") missing.push("opening direction");
  if (gate.hingeSide === "unselected") missing.push("hinge side");
  if (!gate.hardware.trim()) missing.push("hardware");
  if (!gate.latch.trim()) missing.push("latch");
  if (!gate.postSize.trim()) missing.push("post size");
  return missing;
}

export function getJobBlockers(job: FencingJob): JobBlocker[] {
  const blockers: JobBlocker[] = [];
  const activeDocument = job.documents.find((document) => document.id === job.activeDocumentId);
  if (!activeDocument || activeDocument.source === "sample") {
    blockers.push({ code: "document", message: "Import or select a source document." });
  }
  const measurementSheets = [...new Set([
    ...job.runs.map((run) => run.sheet),
    ...(job.annotations ?? [])
      .filter((annotation) => annotation.kind === "sketch" || annotation.kind === "area")
      .map((annotation) => annotation.sheet),
  ])];
  const sheetsNeedingCalibration = measurementSheets.length > 0 ? measurementSheets : [0];
  const calibrationBlockerSheets = new Set<number>();
  for (const sheet of sheetsNeedingCalibration) {
    const calibration = job.calibrations.find((entry) => entry.sheet === sheet);
    const selectedCandidate = calibration?.candidates.find(
      (candidate) => candidate.id === calibration.selectedCandidateId,
    );
    const requiresSourceBinding = activeDocument?.source !== "sample";
    const sourceMismatch = requiresSourceBinding && (
      !activeDocument || Boolean(
        !activeDocument.sha256 ||
        !selectedCandidate ||
        selectedCandidate.provenance.documentId !== activeDocument.id ||
        selectedCandidate.provenance.sourceSha256 !== activeDocument.sha256 ||
        selectedCandidate.source !== calibration?.source ||
        selectedCandidate.metresPerUnit !== calibration?.metresPerUnit,
      )
    );
    const pageOutOfRange = Boolean(
      activeDocument && activeDocument.source !== "sample" &&
      typeof activeDocument.pageCount === "number" && sheet >= activeDocument.pageCount,
    );
    if (
      !calibration?.locked ||
      calibration.source === "unverified" ||
      (activeDocument?.source !== "sample" && calibration.coordinateSpace !== "source-page-v1") ||
      sourceMismatch ||
      pageOutOfRange
    ) {
      calibrationBlockerSheets.add(sheet);
      blockers.push({
        code: "calibration",
        message:
          calibration?.locked &&
          calibration.coordinateSpace !== "source-page-v1" &&
          activeDocument?.source !== "sample"
            ? `Sheet ${sheet + 1} uses legacy source coordinates. Export the preserved evidence before a reviewed retrace; quantities are unverified.`
            : pageOutOfRange
              ? `Sheet ${sheet + 1} is not present in the active source drawing.`
              : sourceMismatch
                ? `Sheet ${sheet + 1} calibration does not match its selected source evidence. Recalibrate that sheet before using its quantities.`
                : `Confirm and lock the drawing scale for sheet ${sheet + 1}.`,
      });
    }
  }
  const areaAnnotations = (job.annotations ?? []).filter((annotation) => annotation.kind === "area");
  if (job.runs.length === 0 && areaAnnotations.length === 0)
    blockers.push({ code: "runs", message: "Trace at least one takeoff run or area measurement." });
  for (const area of areaAnnotations) {
    if (
      activeDocument?.source !== "sample" &&
      activeDocument &&
      (!activeDocument.sha256 ||
        area.documentId !== activeDocument.id ||
        area.sourceSha256 !== activeDocument.sha256)
    ) {
      blockers.push({
        code: "document",
        message: `${area.label || "Area measurement"} is not bound to the active drawing revision. Recreate or review this measurement on the current source.`,
        entityId: area.id,
      });
    }
  }
  for (const run of job.runs) {
    if (activeDocument?.source !== "sample" && activeDocument && (
      !activeDocument.sha256 || run.sourceRef?.documentId !== activeDocument.id ||
      run.sourceRef.sourceSha256 !== activeDocument.sha256
    )) {
      blockers.push({
        code: "document",
        message: `${run.label} is not bound to the active drawing revision. Recreate or review this measurement on the current source.`,
        entityId: run.id,
      });
    }
    const missing = missingRunSpecificationFields(run.specification);
    if (run.specification.construction && run.specification.constructionEnabled !== false) {
      const calibration = job.calibrations.find((entry) => entry.sheet === run.sheet);
      const candidate = calibration?.candidates.find((entry) => entry.id === calibration.selectedCandidateId);
      if (
        (!candidate || candidate.provenance.documentId !== activeDocument?.id ||
          candidate.provenance.sourceSha256 !== activeDocument?.sha256) &&
        !calibrationBlockerSheets.has(run.sheet)
      ) {
        blockers.push({ code: "calibration", message: `${run.label} needs calibration evidence tied to the active drawing.`, entityId: run.id });
      }
    }
    if (missing.length > 0) {
      blockers.push({
        code: "run-specification",
        message: `${run.label} needs ${missing.join(", ")}.`,
        entityId: run.id,
      });
    }
    if (run.review.status !== "approved") {
      blockers.push({
        code: "review",
        message: `${run.label} has not been approved.`,
        entityId: run.id,
      });
    }
  }
  for (const gate of job.gates) {
    if (gate.runId) {
      const run = job.runs.find((entry) => entry.id === gate.runId);
      if (!run) {
        blockers.push({
          code: "document",
          message: `${gate.label} is linked to a run that is no longer available. Review the gate before using its quantity.`,
          entityId: gate.id,
        });
      } else if (
        gate.sheet !== run.sheet ||
        gate.sourceRef?.documentId !== run.sourceRef?.documentId ||
        gate.sourceRef?.sourceSha256 !== run.sourceRef?.sourceSha256
      ) {
        blockers.push({
          code: "document",
          message: `${gate.label} and ${run.label} do not share the same source drawing revision and sheet. Review the gate before using its quantity.`,
          entityId: gate.id,
        });
      }
    }
    if (activeDocument?.source !== "sample" && activeDocument && (
      !activeDocument.sha256 || gate.sourceRef?.documentId !== activeDocument.id ||
      gate.sourceRef.sourceSha256 !== activeDocument.sha256
    )) {
      blockers.push({
        code: "document",
        message: `${gate.label} is not bound to the active drawing revision. Recreate or review this measurement on the current source.`,
        entityId: gate.id,
      });
    }
    const missing = missingGateSpecificationFields(gate);
    if (missing.length > 0) {
      blockers.push({
        code: "gate-specification",
        message: `${gate.label} needs ${missing.join(", ")}.`,
        entityId: gate.id,
      });
    }
    if (gate.review.status !== "approved") {
      blockers.push({
        code: "review",
        message: `${gate.label} has not been approved.`,
        entityId: gate.id,
      });
    }
  }
  for (const photo of job.photos) {
    if (photo.sha256 === null) {
      blockers.push({
        code: "photo-evidence",
        message: `${photo.name} needs its original image bytes reattached.`,
        entityId: photo.id,
      });
    }
  }
  return blockers;
}
