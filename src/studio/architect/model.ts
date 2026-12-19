import { z } from "zod";
import { documentRevisionSchema } from "../domain.ts";
import { sheetReferenceSchema, validateSheetReferences } from "./sheetReferenceSchema.ts";
import { blockDefinitionSchema, blockInstanceSchema, validateBlocks } from "./blockSchema.ts";
import { PARAMETER_LIMIT, CONSTRAINT_LIMIT, constraintSchema, parameterSchema, settleConstraints, validateParameters, withoutConstraintsOn } from "./parameterSchema.ts";
import { sheetLayoutSchema, authoredSheetSetSchema, validateAuthoredSheets } from "./authoredSheetSet.ts";
import { issueRecordSchema, type IssueRecord, type IssuedSheetRecord } from "./issueHistory.ts";
import { alterationDraftRecordSchema } from "./alterationDraftSchema.ts";
import { validateAlterationDrafts } from "./alterationDrafts.ts";
import { alterationIssueRecordSchema } from "./alterationIssueSchema.ts";
import { validateAlterationIssues } from "./alterationIssues.ts";
import { plotStylesSchema } from "./plotStyles.ts";
import { followAnchors } from "./dimensionAnchors.ts";
import { describeLockedViolations, drawingLayerSchema, lockedViolations, validateDrawingLayers } from "./drawingLayers.ts";
import { coordinateSystemsSchema, validateCoordinateSystems } from "./coordinateSystems.ts";
import { noteSchema } from "./noteSchema.ts";
export type Point = [number, number];
const n = z.number().finite().min(-1e6).max(1e6),
  positive = z.number().finite().positive().max(1e6),
  id = z.string().min(1).max(100),
  point = z.tuple([n, n]);
const civilCoordinate = z.number().finite().min(-1e12).max(1e12);
const civilPoint = z.tuple([civilCoordinate, civilCoordinate]);
const civilPoint3 = z.tuple([civilCoordinate, civilCoordinate, civilCoordinate]);
const landXmlAlignmentSchema = z.object({
  id,
  name: z.string().trim().min(1).max(120),
  stationStartMm: civilCoordinate,
  points: z.array(civilPoint).min(2).max(5000),
}).strict();
const landXmlSurfaceSchema = z.object({
  id,
  name: z.string().trim().min(1).max(120),
  points: z.array(civilPoint3).min(3).max(50000),
  faces: z.array(z.tuple([
    z.number().int().nonnegative().max(49999),
    z.number().int().nonnegative().max(49999),
    z.number().int().nonnegative().max(49999),
  ])).min(1).max(100000),
}).strict().superRefine((surface, context) => {
  surface.faces.forEach((face, index) => {
    const [a, b, c] = face;
    if (a >= surface.points.length || b >= surface.points.length || c >= surface.points.length) {
      context.addIssue({ code: "custom", path: ["faces", index], message: "Surface face refers to a missing point." });
      return;
    }
    if (a === b || b === c || c === a) {
      context.addIssue({ code: "custom", path: ["faces", index], message: "Surface face repeats a point." });
      return;
    }
    const pa = surface.points[a], pb = surface.points[b], pc = surface.points[c];
    const ab = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const ac = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const cross = [
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0],
    ];
    if (cross.every((component) => component === 0))
      context.addIssue({ code: "custom", path: ["faces", index], message: "Surface face has no three-dimensional area." });
  });
});
const landXmlSchema = z.object({
  alignments: z.array(landXmlAlignmentSchema).max(1000),
  surfaces: z.array(landXmlSurfaceSchema).max(100),
}).strict();
// C-06: layerId (optional, so earlier records stay valid and are on the default layer) puts an object on a drawing layer. Not the wall's `layers`, which are its material layers.
const entity = { id, revision: z.number().int().positive(), layerId: id.optional() };
const anchorRefSchema = z.object({ id, end: z.enum(["a", "b", "center", "start", "end"]) }).strict();
const lifecycle = z.object({
  status: z.enum(["existing", "new", "demolished", "repaired"]),
  reference: z.string().trim().min(1).max(500),
}).strict().optional();
const externalReferenceRevisionSchema = documentRevisionSchema
  .pick({ id: true, name: true, kind: true, importedAt: true, pageCount: true, sha256: true, source: true })
  .extend({
    kind: z.enum(["pdf", "dxf", "svg", "dwg"]),
    pageCount: z.number().int().positive(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    source: z.enum(["web", "desktop"]),
  })
  .strict();
const externalReferenceSchema = z.object({
  id,
  revision: externalReferenceRevisionSchema,
  sizeBytes: z.number().int().positive().max(500 * 1024 * 1024),
  linkedAt: z.string().datetime({ offset: true }),
}).strict();
export const layerSchema = z
  .object({
    id,
    name: z.string().min(1).max(120),
    thickness: positive,
    kind: z.enum(["solid", "assembly", "void"]),
    hatch: z.enum(["brick", "concrete", "timber", "insulation", "glass", "none"]),
    densityKgM3: positive.nullable(),
    rateM2: z.number().finite().nonnegative().max(1e7).nullable(),
    supplierReference: z.string().max(500),
    rateRevision: z.string().max(100),
    wastePercent: z.number().min(0).max(100),
  })
  .strict();
/** Authored before-alteration shape for a repair whose geometry changes.
 * It records only the earlier dimensions of this same authored wall; it never
 * reconstructs a survey, rewrites frozen issue history or invents an assembly.
 * Absent, a repaired element keeps its unchanged-across-stages meaning.
 */
export const repairBasisSchema = z
  .object({
    reference: z.string().trim().min(1).max(500),
    height: positive,
  })
  .strict();
const wallSchema = z
  .object({
    ...entity,
    lifecycle,
    repairBasis: repairBasisSchema.optional(),
    levelId: id,
    name: z.string().min(1).max(120),
    a: point,
    b: point,
    height: positive,
    /** Architect Track Phase 1: optional signed perpendicular arc sagitta (mm) for curved walls; 0/omitted = straight. */
    bulgeMm: z.number().finite().min(-50000).max(50000).optional(),
    /** CR-06: When true, top of wall trims/extends cleanly to any roof plane overhead (trapezoid / gable). */
    attachTopToRoof: z.boolean().optional(),
    layers: z.array(layerSchema).min(1).max(12),
  })
  .strict();
const openingTypeEnum = z.enum([
  "hinged",
  "double",
  "sliding",
  "stacker",
  "cavity-slider",
  "bifold",
  "garage-sectional",
  "cased-opening",
  "sliding-window",
  "awning",
  "casement",
  "fixed",
  "louvre",
  "bifold-window",
]);
const openingSchema = z
  .object({
    ...entity,
    lifecycle,
    // Explicit authored intent for a demolished door/window in a retained wall.
    // retain-void keeps the authored cut; infill closes it using only the host
    // wall's own authored layers. Neither is ever inferred by a resolver.
    demolitionDisposition: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("retain-void"), reference: z.string().trim().min(1).max(500) }).strict(),
      z.object({ kind: z.literal("infill"), reference: z.string().trim().min(1).max(500) }).strict(),
      z.object({
        kind: z.literal("partial-infill"),
        reference: z.string().trim().min(1).max(500),
        remainingVoid: z.object({
          offset: n,
          width: positive,
          height: positive,
          sill: z.number().finite().nonnegative().max(1e6),
        }).strict(),
      }).strict(),
    ]).optional(),
    wallId: id,
    tag: z.string().min(1).max(30),
    kind: z.enum(["door", "window", "void"]),
    /** CR-07: Specific architectural opening type (sliding, stacker, cavity-slider, bifold, garage-sectional, cased-opening, awning, fixed, louvre, etc.). */
    openingType: openingTypeEnum.optional(),
    panelCount: z.number().int().min(0).max(12).optional(),
    glazed: z.boolean().optional(),
    /** Slice 9: Optional per-opening architectural glazing style, frame finish, and exterior privacy batten screen. */
    glassStyle: z.enum(["coastal-smoked", "crystal-low-iron", "sky-mirror", "warm-bronze", "twilight-glow"]).optional(),
    frameFinish: z.enum(["monument-black", "brushed-bronze", "gunmetal", "spotted-gum", "surfmist-white"]).optional(),
    privacyScreen: z.enum(["none", "vertical-black-battens", "vertical-timber-battens"]).optional(),
    /** CR-08: Repeatable type mark (e.g. D04) + unique instance mark (e.g. D04-1). */
    typeMark: z.string().min(1).max(30).optional(),
    instanceMark: z.string().min(1).max(40).optional(),
    offset: n,
    width: positive,
    height: positive,
    sill: z.number().finite().nonnegative().max(1e6),
    hinge: z.enum(["left", "right"]),
    swing: z.enum(["in", "out"]),
  })
  .strict();
const skylightSchema = z
  .object({
    ...entity,
    lifecycle,
    levelId: id,
    roofId: id.optional(),
    tag: z.string().min(1).max(30),
    typeMark: z.string().min(1).max(30).optional(),
    kind: z.enum(["skylight-pitched", "skylight-flat", "roof-window", "sunroof-louvre"]),
    center: point,
    width: positive,
    length: positive,
    angleDeg: n.optional(),
    operable: z.boolean().optional(),
  })
  .strict();
const stairSchema = z
  .object({
    ...entity,
    lifecycle,
    levelId: id,
    toLevelId: id.optional(),
    name: z.string().min(1).max(120),
    layout: z.enum(["straight", "L", "U"]),
    stairKind: z.enum(["standard", "fire-isolated", "scissor-fire", "external-egress"]).optional(),
    fireRating: z.string().max(40).optional(),
    enclosureWallThicknessMm: positive.max(600).optional(),
    doorSide: z.enum(["south", "north", "east", "west"]).optional(),
    origin: point,
    width: positive,
    length: positive,
    riseMm: positive,
    goingMm: positive.optional(),
    riserCount: z.number().int().min(2).max(60).optional(),
    angleDeg: n.optional(),
    cutUpperSlab: z.boolean().optional(),
  })
  .strict();
const elevatorSchema = z
  .object({
    ...entity,
    lifecycle,
    levelId: id,
    toLevelId: id.optional(),
    tag: z.string().min(1).max(32),
    name: z.string().min(1).max(120),
    kind: z.enum(["passenger", "fire-fighter", "goods", "stretcher"]),
    center: point,
    shaftWidthMm: positive.max(20000),
    shaftDepthMm: positive.max(20000),
    angleDeg: n.optional(),
    wallThicknessMm: positive.max(600).optional(),
    doorSide: z.enum(["south", "north", "east", "west"]).optional(),
    doorWidthMm: positive.max(6000).optional(),
    doorHeightMm: positive.max(4000).optional(),
    pitDepthMm: z.number().finite().nonnegative().max(10000).optional(),
    overrunMm: z.number().finite().nonnegative().max(15000).optional(),
    fireRating: z.string().max(40).optional(),
    carLevelIndex: z.number().int().nonnegative().max(250).optional(),
    cutSlabs: z.boolean().optional(),
  })
  .strict();
const columnSchema = z
  .object({
    ...entity,
    lifecycle,
    levelId: id,
    name: z.string().min(1).max(120),
    center: point,
    shape: z.enum(["square", "round", "steel-shs", "steel-uc"]),
    widthMm: positive,
    depthMm: positive,
    heightMm: positive,
    material: z.string().max(100),
  })
  .strict();
const beamSchema = z
  .object({
    ...entity,
    lifecycle,
    levelId: id,
    name: z.string().min(1).max(120),
    a: point,
    b: point,
    elevationMm: n,
    widthMm: positive,
    depthMm: positive,
    material: z.string().max(100),
  })
  .strict();
const balustradeSchema = z
  .object({
    ...entity,
    lifecycle,
    levelId: id,
    name: z.string().min(1).max(120),
    a: point,
    b: point,
    heightMm: positive,
    style: z.enum(["glass", "baluster", "wire", "solid"]),
    offsetMm: n.optional(),
  })
  .strict();
const servicePointSchema = z
  .object({
    ...entity,
    lifecycle,
    levelId: id,
    type: z.enum([
      "downpipe",
      "stormwater-outlet",
      "garden-tap",
      "meter-box",
      "switchboard",
      "nbn",
      "gas-meter",
      "hot-water-unit",
      "ac-condenser",
      "solar-inverter",
      "rainwater-tank",
    ]),
    tag: z.string().min(1).max(32),
    name: z.string().min(1).max(120),
    hostKind: z.enum(["wall", "roof-edge", "free"]),
    hostId: id.optional(),
    edgeIndex: z.number().int().min(0).max(200).optional(),
    offsetMm: z.number().finite().min(0).max(1e6).optional(),
    heightMm: z.number().finite().min(0).max(1e6),
    point: point.optional(),
    side: z.enum(["outside", "inside"]).optional(),
    sizeSpec: z.string().max(160).optional(),
    supplierReference: z.string().max(160).optional(),
    notes: z.string().max(500).optional(),
  })
  .strict();
const footingSchema = z
  .object({
    ...entity,
    lifecycle,
    levelId: id,
    tag: z.string().min(1).max(32),
    name: z.string().min(1).max(120),
    kind: z.enum(["pad-footing", "pier-footing", "strip-footing", "edge-beam"]),
    center: point.optional(),
    shape: z.enum(["round", "square"]).optional(),
    a: point.optional(),
    b: point.optional(),
    widthMm: positive,
    depthMm: positive,
    heightMm: positive,
    concreteGrade: z.string().max(80).optional(),
    reinforcement: z.string().max(160).optional(),
    notes: z.string().max(500).optional(),
  })
  .strict();
const roofTrussSchema = z
  .object({
    ...entity,
    lifecycle,
    levelId: id,
    tag: z.string().min(1).max(32),
    name: z.string().min(1).max(120),
    kind: z.enum(["fink", "king-post", "scissor", "skillion", "hip-jack"]),
    a: point,
    b: point,
    pitchDeg: z.number().finite().min(1).max(60),
    overhangMm: z.number().finite().min(0).max(5000),
    spacingMm: positive,
    elevationMm: n,
    material: z.string().max(160).optional(),
    notes: z.string().max(500).optional(),
  })
  .strict();
const underlaySchema = z
  .object({
    id,
    levelId: id,
    name: z.string().min(1).max(240),
    widthMm: positive,
    heightMm: positive,
    origin: point,
    rotationDeg: n,
    opacity: z.number().finite().min(0.05).max(1),
    locked: z.boolean(),
    dataUrl: z.string().max(12_000_000).optional(),
  })
  .strict();
const boundarySchema = {
  ...entity,
  lifecycle,
  levelId: id,
  name: z.string().min(1).max(120),
  points: z.array(point).min(3).max(200),
};
export const MAX_ARCHITECT_LEVELS = 250;

const levelSchema = z.object({ id, name: z.string().min(1).max(100), elevation: n, height: positive }).strict();
const slabSchema = z
  .object({
    ...boundarySchema,
    thickness: positive,
    offset: n,
    material: z.string().max(100),
    /** CR-11: Slab / floor / deck type + edge thickening & decking board specs for m² + lm takeoffs. */
    slabType: z.enum(["concrete", "timber-floor", "timber-deck", "paving", "pool"]).optional(),
    edgeThickeningMm: z.number().finite().nonnegative().max(2000).optional(),
    deckBoardWidthMm: positive.max(500).optional(),
    deckBoardThicknessMm: positive.max(200).optional(),
    deckBoardGapMm: z.number().finite().nonnegative().max(50).optional(),
    joistDirectionDeg: z.number().finite().min(0).max(360).optional(),
    /** #170: Optional per-vertex top-surface elevations (mm relative to level FFL, matching `points`) for sloped slabs/driveways. */
    vertexElevationsMm: z.array(n).min(3).max(200).optional(),
  })
  .strict();
const roofSchema = z
  .object({
    ...boundarySchema,
    offset: n,
    eaves: z.number().min(0).max(3000),
    fasciaHeight: z.number().min(0).max(1000).default(140),
    fasciaThickness: z.number().min(0.1).max(100).default(20),
    gutterEnabled: z.boolean().default(true),
    gutterWidth: z.number().min(20).max(1000).default(125),
    gutterDepth: z.number().min(20).max(1000).default(90),
    gutterThickness: z.number().min(0.1).max(10).default(1.2),
    edges: z
      .array(z.object({ pitch: z.number().min(0).max(89.9), gable: z.boolean() }).strict())
      .min(3)
      .max(200),
  })
  .strict();
const lineSchema = z.object({ ...entity, a: point, b: point, levelId: id }).strict();
const circleSchema = z.object({ ...entity, center: point, radius: positive, levelId: id }).strict();
const arcSchema = z
  .object({
    ...entity,
    levelId: id,
    center: point,
    radius: positive,
    startAngle: n,
    endAngle: n,
    clockwise: z.boolean(),
  })
  .strict();
const polylineSchema = z
  .object({ ...entity, levelId: id, points: z.array(point).min(2).max(2000), closed: z.boolean() })
  .strict()
  .refine((e) => !e.closed || e.points.length >= 3, "A closed polyline needs at least three points.");
const splineSchema = z
  .object({ ...entity, levelId: id, controlPoints: z.array(point).min(4).max(200), tolerance: z.number().finite().min(0.01).max(100) })
  .strict();
const gridSchema = z
  .object({
    ...entity,
    label: z.string().min(1).max(20),
    axis: z.enum(["x", "y"]),
    position: n,
  })
  .strict();
const roomTagSchema = z.object({ ...entity, point, levelId: id, name: z.string().min(1).max(100) }).strict();
const dimensionSchema = z.object({ ...entity, wallId: id, offset: n }).strict();
const freeDimensionSchema = z
  .object({ ...entity, levelId: id, a: point, b: point, offset: n, aRef: anchorRefSchema.optional(), bRef: anchorRefSchema.optional() })
  .strict();

const schema = z
  .object({
    schema: z.literal("xray.architect/v1"),
    id,
    revision: z.number().int().positive(),
    name: z.string().min(1).max(200),
    address: z.string().max(500),
    designRevision: z.string().max(40),
    units: z.literal("mm"),
    levels: z.array(levelSchema).min(1).max(MAX_ARCHITECT_LEVELS),
    walls: z.array(wallSchema).max(5000),
    openings: z.array(openingSchema).max(5000),
    slabs: z.array(slabSchema).max(1000),
    /** CR-07: Roof-hosted skylights, roof windows & operable louvred sunroofs. Optional so older projects remain valid. */
    skylights: z.array(skylightSchema).max(500).optional(),
    /** CR-10: Structure & circulation objects (stairs with upper-slab void cutouts, elevators/lifts, columns/posts, beams, balustrades). */
    stairs: z.array(stairSchema).max(500).optional(),
    elevators: z.array(elevatorSchema).max(200).optional(),
    columns: z.array(columnSchema).max(3000).optional(),
    beams: z.array(beamSchema).max(2000).optional(),
    balustrades: z.array(balustradeSchema).max(2000).optional(),
    /** S2: Building services & fixture points (downpipes, taps, meter boxes, NBN, gas, HWU, AC, solar, tanks). */
    servicePoints: z.array(servicePointSchema).max(2000).optional(),
    /** S4: Structural footings/piers & roof trusses. */
    footings: z.array(footingSchema).max(3000).optional(),
    trusses: z.array(roofTrussSchema).max(2000).optional(),
    /** CR-09: Per-level trace plan underlays (calibrated, lockable, fadable). */
    underlays: z.array(underlaySchema).max(MAX_ARCHITECT_LEVELS).optional(),
    roofs: z.array(roofSchema).max(1000),
    lines: z.array(lineSchema).max(3000),
    circles: z.array(circleSchema).max(1000),
    arcs: z.array(arcSchema).max(1000),
    // C-01 and C-02: a polyline is one object of two or more points (a closed one of three or more); a spline is a cubic B-spline given by its control points and a tolerance in mm. Optional so earlier records stay valid.
    polylines: z.array(polylineSchema).max(1000).optional(),
    splines: z.array(splineSchema).max(1000).optional(),
    // C-10: block definitions (named sets of drafted shapes around a base point, with attributes) and their instances on a level. Optional so earlier records stay valid.
    blockDefinitions: z.array(blockDefinitionSchema).max(200).optional(),
    blockInstances: z.array(blockInstanceSchema).max(2000).optional(),
    // C-11: named driving dimensions and the constraints that let them drive walls (see parameterSchema.ts).
    parameters: z.array(parameterSchema).max(PARAMETER_LIMIT).optional(),
    constraints: z.array(constraintSchema).max(CONSTRAINT_LIMIT).optional(),
    grids: z.array(gridSchema).max(100),
    roomTags: z.array(roomTagSchema).max(2000),
    dimensions: z.array(dimensionSchema).max(5000),
    // C-12: a linear dimension between two picked points, not hosted by a wall. Optional so earlier records stay valid.
    // aRef and bRef (optional too): the wall or line end, circle or curve centre, or curve end that the point was picked on. The point is read from that element again whenever the design is validated (dimensionAnchors.ts).
    freeDimensions: z.array(freeDimensionSchema).max(3000).optional(),
    // C-12: placed text with an optional leader (noteSchema.ts). Optional so earlier records stay valid.
    placedNotes: z.array(noteSchema).max(3000).optional(),
    // C-06: the drawing layers (name, visible, locked); the default layer is always in it. Optional so earlier records stay valid: no table means the one default layer.
    drawingLayers: z.array(drawingLayerSchema).min(1).max(100).optional(),
    // C-05: where the design's (0, 0) is in the world, and named local origins (user coordinate systems). Optional so earlier records stay valid.
    coordinateSystems: coordinateSystemsSchema.optional(),
    // C-13: a pen colour and a paper line weight per drawing role, honoured by the sheet preview and the PDF. Optional so earlier records stay valid.
    plotStyles: plotStylesSchema.optional(),
    section: z.object({ a: point, b: point }).strict(),
    // I-05: separately retained LandXML civil alignments (horizontal, mm) and TIN surfaces (3D, mm). Optional for older projects.
    landXml: landXmlSchema.optional(),
    // I-10: exact linked source revision records; source bytes live in the existing project document store.
    externalReferences: z.array(externalReferenceSchema).max(100).optional(),
    sheet: sheetLayoutSchema,
    sheetSet: authoredSheetSetSchema.optional(),
    // D-12: where each cross-sheet reference is printed as a detail callout on its own sheet, in paper millimetres from the sheet's top-left corner.
    // The reference itself is a record in the sheet register (sheetReferenceRules.ts); this says where it is drawn. Optional so earlier records stay valid.
    // D-12: the cross-sheet references themselves (they were a record kept in this browser only, so a backup carried the places and no callouts). Optional so earlier records stay valid.
    sheetReferences: z.array(sheetReferenceSchema).max(200).optional(),
    calloutPlacements: z.array(z.object({ referenceId: id, x: z.number().finite().min(0).max(2000), y: z.number().finite().min(0).max(2000) }).strict()).max(200).optional(),
    issues: z.array(issueRecordSchema).optional(),
    alterationDrafts: z.array(alterationDraftRecordSchema).max(5).optional(),
    alterationIssues: z.array(alterationIssueRecordSchema).max(10).optional(),
    notes: z.string().max(5000),
  })
  .strict();

/**
 * #159: Shell schema for incremental validation in `revise()`: enforces all top-level scalar/metadata fields,
 * strict unknown-key rejection, and every entity array's min/max count, while letting `revise()` run per-element
 * Zod schemas only on new or edited elements when `previous` is already validated.
 */
const projectShellSchema = schema.extend({
  levels: z.array(z.unknown()).min(1).max(MAX_ARCHITECT_LEVELS),
  walls: z.array(z.unknown()).max(5000),
  openings: z.array(z.unknown()).max(5000),
  slabs: z.array(z.unknown()).max(1000),
  skylights: z.array(z.unknown()).max(500).optional(),
  stairs: z.array(z.unknown()).max(500).optional(),
  elevators: z.array(z.unknown()).max(200).optional(),
  columns: z.array(z.unknown()).max(3000).optional(),
  beams: z.array(z.unknown()).max(2000).optional(),
  balustrades: z.array(z.unknown()).max(2000).optional(),
  servicePoints: z.array(z.unknown()).max(2000).optional(),
  footings: z.array(z.unknown()).max(3000).optional(),
  trusses: z.array(z.unknown()).max(2000).optional(),
  underlays: z.array(z.unknown()).max(MAX_ARCHITECT_LEVELS).optional(),
  roofs: z.array(z.unknown()).max(1000),
  lines: z.array(z.unknown()).max(3000),
  circles: z.array(z.unknown()).max(1000),
  arcs: z.array(z.unknown()).max(1000),
  polylines: z.array(z.unknown()).max(1000).optional(),
  splines: z.array(z.unknown()).max(1000).optional(),
  blockDefinitions: z.array(z.unknown()).max(200).optional(),
  blockInstances: z.array(z.unknown()).max(2000).optional(),
  parameters: z.array(z.unknown()).max(PARAMETER_LIMIT).optional(),
  constraints: z.array(z.unknown()).max(CONSTRAINT_LIMIT).optional(),
  grids: z.array(z.unknown()).max(100),
  roomTags: z.array(z.unknown()).max(2000),
  dimensions: z.array(z.unknown()).max(5000),
  freeDimensions: z.array(z.unknown()).max(3000).optional(),
  placedNotes: z.array(z.unknown()).max(3000).optional(),
});

const ENTITY_ELEMENT_SCHEMAS: ReadonlyArray<readonly [keyof ArchitectProject, z.ZodTypeAny]> = [
  ["levels", levelSchema],
  ["walls", wallSchema],
  ["openings", openingSchema],
  ["slabs", slabSchema],
  ["skylights", skylightSchema],
  ["stairs", stairSchema],
  ["elevators", elevatorSchema],
  ["columns", columnSchema],
  ["beams", beamSchema],
  ["balustrades", balustradeSchema],
  ["servicePoints", servicePointSchema],
  ["footings", footingSchema],
  ["trusses", roofTrussSchema],
  ["underlays", underlaySchema],
  ["roofs", roofSchema],
  ["lines", lineSchema],
  ["circles", circleSchema],
  ["arcs", arcSchema],
  ["polylines", polylineSchema],
  ["splines", splineSchema],
  ["blockDefinitions", blockDefinitionSchema],
  ["blockInstances", blockInstanceSchema],
  ["parameters", parameterSchema],
  ["constraints", constraintSchema],
  ["grids", gridSchema],
  ["roomTags", roomTagSchema],
  ["dimensions", dimensionSchema],
  ["freeDimensions", freeDimensionSchema],
  ["placedNotes", noteSchema],
];

const VALIDATED_PROJECTS = new WeakSet<ArchitectProject>();
export type ArchitectProject = z.infer<typeof schema>;
export type ArchitectExternalReference = z.infer<typeof externalReferenceSchema>;
export type { IssueRecord, IssuedSheetRecord };
export type Wall = ArchitectProject["walls"][number];
export type Opening = ArchitectProject["openings"][number];
export type Layer = z.infer<typeof layerSchema>;
export type Roof = ArchitectProject["roofs"][number];
export type Slab = ArchitectProject["slabs"][number];
export type Skylight = NonNullable<ArchitectProject["skylights"]>[number];
export type Stair = NonNullable<ArchitectProject["stairs"]>[number];
export type Elevator = NonNullable<ArchitectProject["elevators"]>[number];
export type Column = NonNullable<ArchitectProject["columns"]>[number];
export type Beam = NonNullable<ArchitectProject["beams"]>[number];
export type Balustrade = NonNullable<ArchitectProject["balustrades"]>[number];
export type Footing = NonNullable<ArchitectProject["footings"]>[number];
export type RoofTruss = NonNullable<ArchitectProject["trusses"]>[number];
export type LevelUnderlay = NonNullable<ArchitectProject["underlays"]>[number];
export const uuid = () => crypto.randomUUID();
export const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
export const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
export const mul = (a: Point, s: number): Point => [a[0] * s, a[1] * s];
export const unit = (a: Point, b: Point): Point => mul(sub(b, a), 1 / distance(a, b));
export const area = (p: Point[]) =>
  Math.abs(p.reduce((s, a, i) => s + cross(a, p[(i + 1) % p.length]), 0)) / 2;
export const perimeter = (p: Point[]) =>
  p.reduce((s, a, i) => s + distance(a, p[(i + 1) % p.length]), 0);
export const wallThickness = (w: Wall) => w.layers.reduce((s, l) => s + l.thickness, 0);
export function intersection(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  segments = true,
): Point | null {
  const r = sub(b, a),
    s = sub(d, c),
    den = cross(r, s);
  if (Math.abs(den) < 1e-8) return null;
  const t = cross(sub(c, a), s) / den,
    u = cross(sub(c, a), r) / den;
  if (segments && (t < -0.000001 || t > 1.000001 || u < -0.000001 || u > 1.000001)) return null;
  return add(a, mul(r, t));
}
export function projectPoint(p: Point, a: Point, b: Point, clamp = true) {
  const v = sub(b, a),
    l = distance(a, b),
    t = ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / (l * l);
  return add(a, mul(v, clamp ? Math.max(0, Math.min(1, t)) : t));
}
export function pointInPolygon(p: Point, ring: Point[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j];
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      inside = !inside;
  }
  return inside;
}
export function validateProject(value: unknown): ArchitectProject {
  const p = schema.parse(value);
  return validateProjectInvariants(p);
}

function validateProjectInvariants(p: ArchitectProject): ArchitectProject {
  const ids = new Set<string>(),
    levels = new Set(p.levels.map((l) => l.id));
  for (const list of [
    p.levels,
    p.walls,
    p.openings,
    p.slabs,
    p.roofs,
    p.skylights ?? [],
    p.stairs ?? [],
    p.elevators ?? [],
    p.columns ?? [],
    p.beams ?? [],
    p.balustrades ?? [],
    p.servicePoints ?? [],
    p.footings ?? [],
    p.trusses ?? [],
    p.underlays ?? [],
    p.lines,
    p.circles,
    p.arcs,
    p.grids,
    p.roomTags,
    p.dimensions,
    p.freeDimensions ?? [],
    p.placedNotes ?? [],
    p.polylines ?? [],
    p.splines ?? [],
    p.landXml?.alignments ?? [],
    p.landXml?.surfaces ?? [],
    p.blockInstances ?? [],
  ])
    for (const e of list) {
      if (ids.has(e.id)) throw Error("Duplicate physical identity.");
      ids.add(e.id);
      if ("levelId" in e && !levels.has(e.levelId))
        throw Error("Entity refers to a missing level.");
    }
  const referenceIds = new Set<string>();
  const referenceDocuments = new Set<string>();
  for (const reference of p.externalReferences ?? []) {
    if (referenceIds.has(reference.id)) throw Error("Duplicate external reference identity.");
    if (referenceDocuments.has(reference.revision.id)) throw Error("An external source revision cannot be linked twice.");
    referenceIds.add(reference.id);
    referenceDocuments.add(reference.revision.id);
  }
  validateDrawingLayers(p);
  validateCoordinateSystems(p);
  for (const w of p.walls) {
    if (distance(w.a, w.b) < 1) throw Error("A wall must be at least 1 mm long.");
    // A before-alteration shape is meaningless unless the wall is authored as
    // repaired; it must never silently survive a later classification change.
    if (w.repairBasis && w.lifecycle?.status !== "repaired")
      throw Error("A changed-repair before state requires a wall classified as repaired.");
    if (new Set(w.layers.map((l) => l.id)).size !== w.layers.length)
      throw Error("Duplicate wall layer.");
    for (const l of w.layers)
      if (l.rateM2 !== null && (!l.supplierReference.trim() || !l.rateRevision.trim()))
        throw Error("A price needs its supplier reference and rate revision.");
  }
  for (const line of p.lines)
    if (distance(line.a, line.b) < 1) throw Error("A line must be at least 1 mm long.");
  // CR-08: Multiple openings may share a repeatable type mark (e.g. D04 × 3, W01 × 3); unique entity `id` still enforced above.
  const wallsById = new Map(p.walls.map((w) => [w.id, w]));
  const openingsByWall = new Map<string, typeof p.openings>();
  for (const o of p.openings) {
    let bucket = openingsByWall.get(o.wallId);
    if (!bucket) {
      bucket = [];
      openingsByWall.set(o.wallId, bucket);
    }
    bucket.push(o);
  }
  for (const o of p.openings) {
    const w = wallsById.get(o.wallId);
    if (!w) throw Error("Opening has no host wall.");
    const wallLen = distance(w.a, w.b);
    const r1 = (n: number) => Math.round(n * 10) / 10;
    if (o.sill + o.height > w.height + 0.001) {
      const maxSill = Math.max(0, r1(w.height - o.height));
      const maxHeight = Math.max(0, r1(w.height - o.sill));
      throw Error(
        `Opening "${o.tag}" does not fit within host wall "${w.name}": sill (${r1(o.sill)} mm) + height (${r1(o.height)} mm) = ${r1(o.sill + o.height)} mm exceeds wall height (${r1(w.height)} mm). Allowed sill range: 0–${maxSill} mm (or max opening height: ${maxHeight} mm).`,
      );
    }
    if (o.width > wallLen + 0.001) {
      throw Error(
        `Opening "${o.tag}" does not fit within host wall "${w.name}": width (${r1(o.width)} mm) exceeds wall length (${r1(wallLen)} mm). Maximum allowed width is ${r1(wallLen)} mm.`,
      );
    }
    if (o.offset - o.width / 2 < -0.001 || o.offset + o.width / 2 > wallLen + 0.001) {
      throw Error(
        `Opening "${o.tag}" does not fit within host wall "${w.name}": centre offset (${r1(o.offset)} mm) extends past the wall end (wall length ${r1(wallLen)} mm). Allowed offset range: ${r1(o.width / 2)}–${r1(wallLen - o.width / 2)} mm.`,
      );
    }
    if (o.kind === "door" && o.sill !== 0) throw Error("Door sill must be zero.");
    if (o.demolitionDisposition && (o.lifecycle?.status !== "demolished" || o.kind === "void"))
      throw Error("Retain-void disposition requires a demolished door or window.");
    if (o.demolitionDisposition?.kind === "partial-infill") {
      const rv = o.demolitionDisposition.remainingVoid;
      if (
        rv.offset - rv.width / 2 < o.offset - o.width / 2 - 0.001 ||
        rv.offset + rv.width / 2 > o.offset + o.width / 2 + 0.001 ||
        rv.sill < o.sill - 0.001 ||
        rv.sill + rv.height > o.sill + o.height + 0.001
      )
        throw Error("Partial infill remaining void must fit within the opening.");
    }
    for (const other of openingsByWall.get(o.wallId) ?? [])
      if (
        other.id < o.id &&
        Math.abs(other.offset - o.offset) < (other.width + o.width) / 2 - 0.001 &&
        other.sill < o.sill + o.height - 0.001 &&
        o.sill < other.sill + other.height - 0.001
      ) {
        const oStatus = o.lifecycle?.status;
        const otherStatus = other.lifecycle?.status;
        const isNonConcurrentReplacement =
          (oStatus === "demolished" && otherStatus === "new") ||
          (oStatus === "new" && otherStatus === "demolished");
        if (!isNonConcurrentReplacement)
          throw Error(
            `Hosted openings overlap on wall "${w.name}": "${other.tag}" (${Math.round(other.offset - other.width / 2)}–${Math.round(other.offset + other.width / 2)} mm) overlaps "${o.tag}" (${Math.round(o.offset - o.width / 2)}–${Math.round(o.offset + o.width / 2)} mm).`,
          );
      }
  }
  // C-12: a dimension end that follows an element takes that element's point now, so a reading is never older than the geometry it measures.
  followAnchors(p);
  for (const d of p.freeDimensions ?? [])
    if (distance(d.a, d.b) < 1) throw Error("A free dimension must span at least 1 mm.");
  for (const d of p.dimensions)
    if (!wallsById.has(d.wallId)) throw Error("Dimension refers to a missing wall.");
  for (const b of [...p.slabs, ...p.roofs]) {
    if (area(b.points) < 1) throw Error("Boundary has no area.");
    for (let i = 0; i < b.points.length; i++) {
      if (distance(b.points[i], b.points[(i + 1) % b.points.length]) < 1)
        throw Error("Boundary has duplicate points.");
      for (let j = i + 2; j < b.points.length; j++) {
        if (i === 0 && j === b.points.length - 1) continue;
        if (
          intersection(
            b.points[i],
            b.points[(i + 1) % b.points.length],
            b.points[j],
            b.points[(j + 1) % b.points.length],
          )
        )
          throw Error("Boundary crosses itself.");
      }
    }
  }
  for (const s of p.slabs) {
    if (s.vertexElevationsMm && s.vertexElevationsMm.length !== s.points.length) {
      throw Error("Slab vertex elevations must match the slab boundary vertex count.");
    }
  }
  for (const r of p.roofs) {
    if (r.edges.length !== r.points.length) throw Error("Every roof edge needs a pitch setting.");
    const turns = r.points
      .map((a, i) =>
        cross(
          sub(r.points[(i + 1) % r.points.length], a),
          sub(r.points[(i + 2) % r.points.length], r.points[(i + 1) % r.points.length]),
        ),
      )
      .filter((t) => Math.abs(t) > 0.001);
    if (turns.some((t) => Math.sign(t) !== Math.sign(turns[0])))
      throw Error("Split a concave roof into convex roof zones.");
    if (r.edges.every((e) => e.gable))
      throw Error("A roof needs at least one pitched or flat edge.");
  }
  validateAuthoredSheets(p);
  validateSheetReferences(p.sheetReferences);
  validateBlocks(p.blockDefinitions, p.blockInstances);
  validateParameters(p);
  if (new Set((p.calloutPlacements ?? []).map((c) => c.referenceId)).size !== (p.calloutPlacements ?? []).length)
    throw Error("A cross-sheet reference can be placed on its sheet only once.");
  validateAlterationDrafts(p);
  validateAlterationIssues(p);
  if (distance(p.section.a, p.section.b) < 1) throw Error("Section line must have a direction.");
  VALIDATED_PROJECTS.add(p);
  return p;
}

function validateRevisedProject(
  previous: ArchitectProject,
  draft: ArchitectProject,
  unchangedRefs: ReadonlySet<object>,
): ArchitectProject {
  const parsed = projectShellSchema.parse(draft) as unknown as ArchitectProject;
  for (const [key, elemSchema] of ENTITY_ELEMENT_SCHEMAS) {
    const list = parsed[key] as unknown[] | undefined;
    if (!list) continue;
    const prevList = previous[key] as Array<{ id?: string }> | undefined;
    let prevMap: Map<string, Record<string, unknown>> | null = null;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item && typeof item === "object") {
        if (unchangedRefs.has(item)) continue;
        // Also check non-revisioned arrays (levels, underlays, freeDimensions) against `previous`.
        if (prevList && "id" in item && typeof (item as { id?: unknown }).id === "string") {
          if (!prevMap) {
            prevMap = new Map();
            for (const o of prevList) {
              if (o && typeof o.id === "string") prevMap.set(o.id, o as unknown as Record<string, unknown>);
            }
          }
          const old = prevMap.get((item as { id: string }).id);
          if (old && sameEntityExceptRevision(old, item as Record<string, unknown>)) continue;
        }
      }
      list[i] = elemSchema.parse(item);
    }
  }
  return validateProjectInvariants(parsed);
}
export function defaultLayers(): Layer[] {
  return [
    {
      id: uuid(),
      name: "Brickwork",
      thickness: 110,
      kind: "solid",
      hatch: "brick",
      densityKgM3: null,
      rateM2: null,
      supplierReference: "",
      rateRevision: "",
      wastePercent: 0,
    },
    {
      id: uuid(),
      name: "Cavity",
      thickness: 50,
      kind: "void",
      hatch: "none",
      densityKgM3: null,
      rateM2: null,
      supplierReference: "",
      rateRevision: "",
      wastePercent: 0,
    },
    {
      id: uuid(),
      name: "Stud assembly",
      thickness: 90,
      kind: "assembly",
      hatch: "timber",
      densityKgM3: null,
      rateM2: null,
      supplierReference: "",
      rateRevision: "",
      wastePercent: 0,
    },
    {
      id: uuid(),
      name: "Plasterboard",
      thickness: 10,
      kind: "solid",
      hatch: "none",
      densityKgM3: null,
      rateM2: null,
      supplierReference: "",
      rateRevision: "",
      wastePercent: 0,
    },
  ];
}
export function emptyProject(projectId: string): ArchitectProject {
  return {
    schema: "xray.architect/v1",
    id: projectId,
    revision: 1,
    name: "Untitled project",
    address: "",
    designRevision: "A",
    units: "mm",
    levels: [{ id: uuid(), name: "Ground", elevation: 0, height: 2700 }],
    walls: [],
    openings: [],
    slabs: [],
    roofs: [],
    lines: [],
    circles: [],
    arcs: [],
    grids: [],
    roomTags: [],
    dimensions: [],
    section: { a: [0, 1800], b: [9000, 1800] },
    landXml: { alignments: [], surfaces: [] },
    externalReferences: [],
    sheet: { size: "A3", scale: "50", number: "A-101", northAngle: 0, viewports: [] },
    notes:
      "Authored design. Dimensions and assemblies require design review; no compliance certification.",
  };
}
/** "Wall N" with the first N from the wall count up that no wall already uses: a wall drawn after a deletion or a rename never repeats a name. */
function unusedWallName(p: ArchitectProject) {
  const taken = new Set(p.walls.map((w) => w.name));
  let n = p.walls.length + 1;
  while (taken.has("Wall " + n)) n++;
  return "Wall " + n;
}
export function newWall(
  p: ArchitectProject,
  levelId: string,
  a: Point,
  b: Point,
  layers = defaultLayers(),
): Wall {
  return {
    id: uuid(),
    revision: 1,
    levelId,
    name: unusedWallName(p),
    a,
    b,
    height: p.levels.find((l) => l.id === levelId)!.height,
    layers: structuredClone(layers),
  };
}
export const DEFAULT_UPPER_FLOOR_DEPTH_MM = 300;

export const NCC_MIN_STAIR_GOING_MM = 240;
export const NCC_DEFAULT_STAIR_GOING_MM = 250;

/**
 * Compute stair vertical rise from level-to-level difference (ceiling height + floor/slab depth,
 * e.g. 2,700 + 300 = 3,000 mm) and riser count / going (minimum 240 mm going).
 */
export function computeStairRiseAndRisers(
  p: ArchitectProject,
  levelId: string,
  lengthMm = 3600,
): {
  riseMm: number;
  lengthMm: number;
  riserCount: number;
  treadCount: number;
  riserHeightMm: number;
  goingMm: number;
  nextLevel: ArchitectProject["levels"][number] | null;
  hasUpperLevel: boolean;
} {
  const lvl = p.levels.find((l) => l.id === levelId) ?? p.levels[0]!;
  const sortedLevels = [...p.levels].sort((a, b) => a.elevation - b.elevation);
  const idx = sortedLevels.findIndex((l) => l.id === lvl.id);
  const nextLevel = idx >= 0 && idx + 1 < sortedLevels.length ? sortedLevels[idx + 1]! : null;
  const hasUpperLevel = p.levels.length >= 2 && nextLevel !== null;
  const riseMm = nextLevel
    ? Math.max(500, nextLevel.elevation - lvl.elevation)
    : Math.max(500, lvl.height + DEFAULT_UPPER_FLOOR_DEPTH_MM);
  const riserCount = Math.max(2, Math.round(riseMm / 180));
  const treadCount = Math.max(1, riserCount - 1);
  const riserHeightMm = Math.round((riseMm / riserCount) * 10) / 10;
  const minCompliantLength = treadCount * NCC_MIN_STAIR_GOING_MM;
  const effectiveLengthMm = lengthMm < minCompliantLength ? treadCount * NCC_DEFAULT_STAIR_GOING_MM : lengthMm;
  const goingMm = Math.round(Math.max(NCC_MIN_STAIR_GOING_MM, effectiveLengthMm / treadCount) * 10) / 10;
  return { riseMm, lengthMm: effectiveLengthMm, riserCount, treadCount, riserHeightMm, goingMm, nextLevel, hasUpperLevel };
}

function syncStairMetricsOnEdit(previous: ArchitectProject, draft: ArchitectProject): void {
  const prevById = new Map((previous.stairs ?? []).map((s) => [s.id, s]));
  for (const st of draft.stairs ?? []) {
    const old = prevById.get(st.id);
    if (!old) continue;
    const riseChanged = Math.abs(st.riseMm - old.riseMm) > 0.001;
    const lengthChanged = Math.abs(st.length - old.length) > 0.001;
    const riserManuallyChanged = st.riserCount !== old.riserCount;
    const goingManuallyChanged = st.goingMm !== old.goingMm;
    if (riseChanged && !riserManuallyChanged) {
      st.riserCount = Math.max(2, Math.round(st.riseMm / 180));
    }
    if ((riseChanged || lengthChanged || riserManuallyChanged) && !goingManuallyChanged) {
      const risers = st.riserCount ?? Math.max(2, Math.round(st.riseMm / 180));
      const treads = Math.max(1, risers - 1);
      if (riseChanged && !lengthChanged && st.length < treads * NCC_MIN_STAIR_GOING_MM) {
        st.length = treads * NCC_DEFAULT_STAIR_GOING_MM;
      }
      st.goingMm = Math.round(Math.max(NCC_MIN_STAIR_GOING_MM, st.length / treads) * 10) / 10;
    }
  }
}

/** Deep structural equality ignoring top-level `revision`, avoiding O(N) JSON.stringify allocations per edit (#159). */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameValue(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const ak = Object.keys(ao);
  const bk = Object.keys(bo);
  if (ak.length !== bk.length) return false;
  for (let i = 0; i < ak.length; i++) {
    const key = ak[i]!;
    if (!(key in bo) || !sameValue(ao[key], bo[key])) return false;
  }
  return true;
}

function sameEntityExceptRevision(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  let aCount = 0;
  for (let i = 0; i < ak.length; i++) {
    const key = ak[i]!;
    if (key === "revision" || a[key] === undefined) continue;
    aCount++;
    if (!sameValue(a[key], b[key])) return false;
  }
  let bCount = 0;
  for (let i = 0; i < bk.length; i++) {
    const key = bk[i]!;
    if (key === "revision" || b[key] === undefined) continue;
    bCount++;
  }
  return aCount === bCount;
}

/** #151: Clean non-compounding slab name when copying a level ("Slab · Level N", always < 40 chars). */
export function slabCopyName(sourceName: string, targetLevelName: string): string {
  const cleaned =
    sourceName
      .replace(/(?:\s*\(L\d+\))+\s*$/gi, "")
      .replace(/\s*·\s*[^·]+$/g, "")
      .trim() || "Slab";
  const levelLabel = targetLevelName.trim() || "Level";
  const combined = `${cleaned} · ${levelLabel}`;
  if (combined.length <= 39) return combined;
  const maxBase = Math.max(4, 39 - levelLabel.length - 3);
  return `${cleaned.slice(0, maxBase).trimEnd()} · ${levelLabel}`.slice(0, 39);
}

/** #158: Sort levels ascending by FFL elevation (lowest basement first). */
export function sortLevelsByElevation<T extends { elevation: number }>(levels: readonly T[]): T[] {
  return [...levels].sort((a, b) => a.elevation - b.elevation);
}

/** #160: Pick the next active level after deleting `deletedId` (never returning the deleted level, even when deleting index 0). */
export function fallbackLevelAfterDelete<T extends { id: string; elevation: number }>(
  levels: readonly T[],
  deletedId: string,
): T | null {
  const ordered = sortLevelsByElevation(levels);
  const idx = ordered.findIndex((l) => l.id === deletedId);
  const remaining = ordered.filter((l) => l.id !== deletedId);
  if (remaining.length === 0) return null;
  if (idx <= 0) return remaining[0]!;
  return remaining[Math.min(idx - 1, remaining.length - 1)]!;
}

/** #155: Format default column material label from shape and cross-section size. */
export function formatColumnMaterial(
  shape: "square" | "round" | "steel-shs" | "steel-uc",
  widthMm: number,
  depthMm: number,
): string {
  const w = Math.round(widthMm);
  const d = Math.round(depthMm);
  if (shape === "round") return `Ø${w} Round Column`;
  if (shape === "steel-shs") return `${w}×${d} SHS Steel Post`;
  if (shape === "steel-uc") return `${w}×${d} UC Steel Column`;
  return `${w}×${d} Square Column`;
}

/** #155: Rebuild column material label when shape/size changes, preserving explicit custom names without stale size prefixes. */
export function resolveColumnMaterialOnEdit(
  currentMaterial: string,
  prevShape: "square" | "round" | "steel-shs" | "steel-uc",
  prevW: number,
  prevD: number,
  nextShape: "square" | "round" | "steel-shs" | "steel-uc",
  nextW: number,
  nextD: number,
): string {
  const trimmed = currentMaterial.trim();
  const prevAuto = formatColumnMaterial(prevShape, prevW, prevD);
  if (
    !trimmed ||
    trimmed === prevAuto ||
    /^(?:Ø\d+|\d+\s*[×x]\s*\d+)\s+(?:SHS Steel(?: Post)?|UC Steel(?: Column)?|Square Column|Round Column)/i.test(trimmed)
  ) {
    return formatColumnMaterial(nextShape, nextW, nextD);
  }
  const sizePrefix = /^(?:Ø\d+|\d+\s*[×x]\s*\d+)\b/;
  if (sizePrefix.test(trimmed)) {
    const dimText = nextShape === "round" ? `Ø${Math.round(nextW)}` : `${Math.round(nextW)}×${Math.round(nextD)}`;
    return trimmed.replace(sizePrefix, dimText);
  }
  return trimmed;
}

/** #160: Count every element that belongs to a level (for Delete level confirmation). */
export function countElementsOnLevel(
  p: ArchitectProject,
  levelId: string,
): { total: number; breakdown: string } {
  const wallIds = new Set(p.walls.filter((w) => w.levelId === levelId).map((w) => w.id));
  const counts: Array<[string, number]> = [
    ["wall", wallIds.size],
    ["opening", p.openings.filter((o) => wallIds.has(o.wallId)).length],
    ["slab", p.slabs.filter((s) => s.levelId === levelId).length],
    ["roof", p.roofs.filter((r) => r.levelId === levelId).length],
    ["column", (p.columns ?? []).filter((c) => c.levelId === levelId).length],
    ["beam", (p.beams ?? []).filter((b) => b.levelId === levelId).length],
    ["stair", (p.stairs ?? []).filter((s) => s.levelId === levelId).length],
    ["elevator", (p.elevators ?? []).filter((e) => e.levelId === levelId).length],
    ["balustrade", (p.balustrades ?? []).filter((b) => b.levelId === levelId).length],
    ["service point", (p.servicePoints ?? []).filter((sp) => sp.levelId === levelId).length],
    ["skylight", (p.skylights ?? []).filter((s) => s.levelId === levelId).length],
    ["room tag", p.roomTags.filter((r) => r.levelId === levelId).length],
    [
      "drafting/annotation",
      p.lines.filter((e) => e.levelId === levelId).length +
        p.circles.filter((e) => e.levelId === levelId).length +
        p.arcs.filter((e) => e.levelId === levelId).length +
        (p.polylines ?? []).filter((e) => e.levelId === levelId).length +
        (p.splines ?? []).filter((e) => e.levelId === levelId).length +
        (p.blockInstances ?? []).filter((e) => e.levelId === levelId).length +
        p.dimensions.filter((d) => wallIds.has(d.wallId)).length +
        (p.freeDimensions ?? []).filter((d) => d.levelId === levelId).length +
        (p.placedNotes ?? []).filter((e) => e.levelId === levelId).length +
        (p.underlays ?? []).filter((e) => e.levelId === levelId).length,
    ],
  ];
  const nonZero = counts.filter(([, n]) => n > 0);
  const total = nonZero.reduce((sum, [, n]) => sum + n, 0);
  const breakdown = nonZero.map(([label, n]) => `${n} ${label}${n === 1 ? "" : "s"}`).join(", ");
  return { total, breakdown };
}

/** #160: Build a draft removing one level and every element owned by it (1 Undo restores both). */
export function deleteLevel(p: ArchitectProject, levelId: string): ArchitectProject {
  if (p.levels.length <= 1) throw Error("A design must keep at least one level.");
  if (!p.levels.some((l) => l.id === levelId)) throw Error("Level not found.");
  const q = structuredClone(p);
  const goneIds = new Set<string>();
  const keepOnOtherLevels = <T extends { id: string; levelId: string }>(list: T[]): T[] =>
    list.filter((e) => {
      if (e.levelId === levelId) {
        goneIds.add(e.id);
        return false;
      }
      return true;
    });
  q.levels = q.levels.filter((l) => l.id !== levelId);
  q.walls = keepOnOtherLevels(q.walls);
  q.openings = q.openings.filter((o) => {
    if (goneIds.has(o.wallId)) {
      goneIds.add(o.id);
      return false;
    }
    return true;
  });
  q.dimensions = q.dimensions.filter((d) => {
    if (goneIds.has(d.wallId)) {
      goneIds.add(d.id);
      return false;
    }
    return true;
  });
  q.slabs = keepOnOtherLevels(q.slabs);
  q.roofs = keepOnOtherLevels(q.roofs);
  q.lines = keepOnOtherLevels(q.lines);
  q.circles = keepOnOtherLevels(q.circles);
  q.arcs = keepOnOtherLevels(q.arcs);
  q.roomTags = keepOnOtherLevels(q.roomTags);
  if (q.polylines) q.polylines = keepOnOtherLevels(q.polylines);
  if (q.splines) q.splines = keepOnOtherLevels(q.splines);
  if (q.blockInstances) q.blockInstances = keepOnOtherLevels(q.blockInstances);
  if (q.placedNotes) q.placedNotes = keepOnOtherLevels(q.placedNotes);
  if (q.skylights) q.skylights = keepOnOtherLevels(q.skylights);
  if (q.stairs) q.stairs = keepOnOtherLevels(q.stairs);
  if (q.elevators) q.elevators = keepOnOtherLevels(q.elevators).map((e) => (e.toLevelId === levelId ? { ...e, toLevelId: undefined } : e));
  if (q.columns) q.columns = keepOnOtherLevels(q.columns);
  if (q.beams) q.beams = keepOnOtherLevels(q.beams);
  if (q.balustrades) q.balustrades = keepOnOtherLevels(q.balustrades);
  if (q.servicePoints) q.servicePoints = keepOnOtherLevels(q.servicePoints);
  if (q.underlays) q.underlays = keepOnOtherLevels(q.underlays);
  if (q.freeDimensions) {
    q.freeDimensions = q.freeDimensions.filter(
      (d) =>
        d.levelId !== levelId &&
        !(d.aRef && goneIds.has(d.aRef.id)) &&
        !(d.bRef && goneIds.has(d.bRef.id)),
    );
  }
  withoutConstraintsOn(q, goneIds);
  return q;
}

/**
 * The next revision of a design. A change to an object on a locked layer (C-06), a delete included, is refused with a message naming the object and the layer; `ignoreLocks` is for undo and redo,
 * which put an earlier state back whatever the layers say now.
 */
export function revise(
  previous: ArchitectProject,
  draft: ArchitectProject,
  options: { ignoreLocks?: boolean; skipDraftClone?: boolean } = {},
) {
  const p = options.skipDraftClone ? draft : structuredClone(draft);
  syncStairMetricsOnEdit(previous, p);
  // #158: Keep levels ordered by elevation ascending (lowest FFL first) so picker and 3D stack stay in vertical order.
  p.levels = sortLevelsByElevation(p.levels);
  // C-11: a wall a constraint drives follows what it depends on, or the edit of its ends is refused (before the locks are looked at, so a wall that would move on a locked layer is refused too).
  settleConstraints(previous, p);
  if (!options.ignoreLocks) {
    const refused = lockedViolations(previous, p);
    if (refused.length) throw Error(describeLockedViolations(refused));
  }
  p.id = previous.id;
  p.revision = previous.revision + 1;
  const incremental = VALIDATED_PROJECTS.has(previous);
  const unchangedRefs = incremental ? new Set<object>() : null;
  for (const key of [
    "walls",
    "openings",
    "slabs",
    "roofs",
    "lines",
    "circles",
    "arcs",
    "grids",
    "roomTags",
    "dimensions",
  ] as const) {
    const prevMap = new Map<string, Record<string, unknown>>();
    for (const o of previous[key]) prevMap.set(o.id, o as unknown as Record<string, unknown>);
    for (const e of p[key]) {
      const old = prevMap.get(e.id);
      if (old && sameEntityExceptRevision(old, e as unknown as Record<string, unknown>)) {
        e.revision = old.revision as number;
        unchangedRefs?.add(e);
      } else {
        e.revision = old ? (old.revision as number) + 1 : 1;
      }
    }
  }
  for (const key of ["polylines", "splines", "blockInstances", "blockDefinitions", "parameters", "constraints", "placedNotes", "skylights", "stairs", "elevators", "columns", "beams", "balustrades", "servicePoints"] as const) {
    const prevList = previous[key] as { id: string; revision: number }[] | undefined;
    const prevMap = new Map<string, Record<string, unknown>>();
    if (prevList) for (const o of prevList) prevMap.set(o.id, o as unknown as Record<string, unknown>);
    for (const e of (p[key] ?? []) as { id: string; revision: number }[]) {
      const old = prevMap.get(e.id);
      if (old && sameEntityExceptRevision(old, e as unknown as Record<string, unknown>)) {
        e.revision = old.revision as number;
        unchangedRefs?.add(e);
      } else {
        e.revision = old ? (old.revision as number) + 1 : 1;
      }
    }
  }
  return incremental && unchangedRefs ? validateRevisedProject(previous, p, unchangedRefs) : validateProject(p);
}
export function removeEntity(p: ArchitectProject, id: string) {
  const q = structuredClone(p);
  q.walls = q.walls.filter((w) => w.id !== id);
  q.openings = q.openings.filter((o) => o.id !== id && o.wallId !== id);
  q.dimensions = q.dimensions.filter((d) => d.id !== id && d.wallId !== id);
  if (q.freeDimensions) q.freeDimensions = q.freeDimensions.filter((d) => d.id !== id && d.aRef?.id !== id && d.bRef?.id !== id);
  for (const k of ["slabs", "roofs", "lines", "circles", "arcs", "grids", "roomTags"] as const)
    (q[k] as { id: string }[]) = (q[k] as { id: string }[]).filter((e) => e.id !== id);
  if (q.polylines) q.polylines = q.polylines.filter((e) => e.id !== id);
  if (q.placedNotes) q.placedNotes = q.placedNotes.filter((e) => e.id !== id);
  if (q.splines) q.splines = q.splines.filter((e) => e.id !== id);
  if (q.blockInstances) q.blockInstances = q.blockInstances.filter((e) => e.id !== id);
  if (q.skylights) q.skylights = q.skylights.filter((e) => e.id !== id && e.roofId !== id);
  if (q.stairs) q.stairs = q.stairs.filter((e) => e.id !== id);
  if (q.elevators) q.elevators = q.elevators.filter((e) => e.id !== id);
  if (q.columns) q.columns = q.columns.filter((e) => e.id !== id);
  if (q.beams) q.beams = q.beams.filter((e) => e.id !== id);
  if (q.balustrades) q.balustrades = q.balustrades.filter((e) => e.id !== id);
  if (q.servicePoints) q.servicePoints = q.servicePoints.filter((e) => e.id !== id && e.hostId !== id);
  if (q.underlays) q.underlays = q.underlays.filter((e) => e.id !== id);
  withoutConstraintsOn(q, new Set([id]));
  return revise(p, q);
}
export function demonstration(projectId: string) {
  const p = emptyProject(projectId),
    l = p.levels[0].id;
  p.name = "Courtyard studio / demonstration";
  const points: Point[] = [
    [0, 0],
    [9000, 0],
    [9000, 6000],
    [0, 6000],
  ];
  const physicalLayers = (): Layer[] => [
    { id: uuid(), name: "Brickwork", thickness: 110, kind: "solid", hatch: "brick", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 },
    { id: uuid(), name: "Cavity", thickness: 50, kind: "void", hatch: "none", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 },
  ];
  for (let i = 0; i < 4; i++) p.walls.push(newWall(p, l, points[i], points[(i + 1) % 4], physicalLayers()));
  p.walls.push(
    newWall(p, l, [6000, 0], [6000, 6000], [
      { id: uuid(), name: "Internal lining", thickness: 90, kind: "solid", hatch: "timber", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 },
    ]),
  );
  p.openings.push(
    {
      id: uuid(),
      revision: 1,
      wallId: p.walls[2].id,
      tag: "D01",
      kind: "door",
      offset: 4500,
      width: 1800,
      height: 2400,
      sill: 0,
      hinge: "left",
      swing: "in",
    },
    {
      id: uuid(),
      revision: 1,
      wallId: p.walls[0].id,
      tag: "W01",
      kind: "window",
      offset: 3000,
      width: 2400,
      height: 1400,
      sill: 1000,
      hinge: "left",
      swing: "in",
    },
    {
      id: uuid(),
      revision: 1,
      wallId: p.walls[4].id,
      tag: "D02",
      kind: "door",
      offset: 3000,
      width: 870,
      height: 2100,
      sill: 0,
      hinge: "right",
      swing: "out",
    },
  );
  p.slabs.push({
    id: uuid(),
    revision: 1,
    levelId: l,
    name: "Ground slab",
    points,
    thickness: 150,
    offset: 0,
    material: "Concrete",
  });
  p.roofs.push({
    id: uuid(),
    revision: 1,
    levelId: l,
    name: "Main roof",
    points,
    offset: 2700,
    eaves: 450,
    fasciaHeight: 140,
    fasciaThickness: 20,
    gutterEnabled: true,
    gutterWidth: 125,
    gutterDepth: 90,
    gutterThickness: 1.2,
    edges: points.map(() => ({ pitch: 22.5, gable: false })),
  });
  p.roomTags.push(
    { id: uuid(), revision: 1, levelId: l, point: [3000, 3000], name: "STUDIO" },
    { id: uuid(), revision: 1, levelId: l, point: [7500, 3000], name: "WORKSHOP" },
  );
  for (const w of p.walls.slice(0, 4))
    p.dimensions.push({ id: uuid(), revision: 1, wallId: w.id, offset: -650 });
  p.grids.push(
    { id: uuid(), revision: 1, label: "A", axis: "x", position: 0 },
    { id: uuid(), revision: 1, label: "B", axis: "x", position: 9000 },
    { id: uuid(), revision: 1, label: "1", axis: "y", position: 0 },
    { id: uuid(), revision: 1, label: "2", axis: "y", position: 6000 },
  );
  return validateProject(p);
}
