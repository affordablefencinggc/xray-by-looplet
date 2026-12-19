import { ArchitectPreparationRejected } from './actionOutcome.ts';
import { z } from "zod";
import { defaultLayers, NCC_MIN_STAIR_GOING_MM, newWall, validateProject, type ArchitectProject, type Point } from "../architect/model.ts";
import { WALL_TYPE_PRESETS } from "../architect/wallPresets.ts";
import { withDesignSourceTag } from "../formats/ifcMaterialBridge.ts";

const id = z.string().min(1).max(100);
export const ARCHITECT_BATCH_LIMIT = 200;
const coordinate = z.number().finite().min(-1e6).max(1e6);
const point = z.tuple([coordinate, coordinate]);
const positive = z.number().finite().positive().max(1e6);
const reference = { ref: z.string().min(1).max(80).optional() };
const name = z.string().trim().min(1).max(120);
const polygon = z.array(point).min(3).max(200);
const doorOpeningType = z.enum([
  "hinged", "double", "sliding", "stacker", "cavity-slider", "bifold", "garage-sectional", "cased-opening",
]);
const windowOpeningType = z.enum([
  "sliding-window", "awning", "casement", "fixed", "louvre", "bifold-window",
]);
const openingGlassStyle = z.enum([
  "coastal-smoked", "crystal-low-iron", "sky-mirror", "warm-bronze", "twilight-glow",
]);
const openingFrameFinish = z.enum([
  "monument-black", "brushed-bronze", "gunmetal", "spotted-gum", "surfmist-white",
]);
const openingPrivacyScreen = z.enum([
  "none", "vertical-black-battens", "vertical-timber-battens",
]);
const opening = {
  ...reference, wallRef: id,
  offsetMm: coordinate.optional(),
  centerOffsetMm: coordinate.optional(),
  startEdgeOffsetMm: coordinate.optional(),
  centered: z.boolean().optional(),
  widthMm: positive, heightMm: positive,
  tag: z.string().trim().min(1).max(30), typeMark: z.string().trim().min(1).max(30).optional(),
  panelCount: z.number().int().min(0).max(12).optional(),
  glazed: z.boolean().optional(),
  hinge: z.enum(["left", "right"]), swing: z.enum(["in", "out"]),
  glassStyle: openingGlassStyle.optional(),
  frameFinish: openingFrameFinish.optional(),
  privacyScreen: openingPrivacyScreen.optional(),
};
const pitch = z.number().min(0).max(89.9);
const eaves = z.number().min(0).max(3000);
const gableEdges = z.array(z.number().int().nonnegative().max(199)).max(200);
const columnShape = z.enum(["square", "round", "steel-shs", "steel-uc"]);
const balustradeStyle = z.enum(["glass", "baluster", "wire", "solid"]);
const skylightKind = z.enum(["skylight-pitched", "skylight-flat", "roof-window", "sunroof-louvre"]);
const footingKind = z.enum(["pad-footing", "pier-footing", "strip-footing", "edge-beam"]);
const trussKind = z.enum(["fink", "king-post", "scissor", "skillion", "hip-jack"]);
const stairKind = z.enum(["standard", "fire-isolated", "scissor-fire", "external-egress"]);
const elevatorKind = z.enum(["passenger", "fire-fighter", "goods", "stretcher"]);
const shaftDoorSide = z.enum(["south", "north", "east", "west"]);
const servicePointType = z.enum([
  "downpipe", "stormwater-outlet", "garden-tap", "meter-box", "switchboard",
  "nbn", "gas-meter", "hot-water-unit", "ac-condenser", "solar-inverter", "rainwater-tank",
]);
const wallPresetSchema = z.enum([
  "curtain-wall", "curtain-wall-150", "glass",
  "concrete", "concrete-200",
  "blockwork", "blockwork-140",
  "timber", "timber-stud-90", "timber-stud-70",
  "brick", "brick-veneer-260", "double-brick-230", "single-brick-110",
]);
const WALL_PRESET_ALIAS: Record<string, string> = {
  "curtain-wall": "curtain-wall-150",
  glass: "curtain-wall-150",
  concrete: "concrete-200",
  blockwork: "blockwork-140",
  timber: "timber-stud-90",
  brick: "brick-veneer-260",
};
function resolveWallPreset(preset?: string) {
  if (!preset) return null;
  const targetId = WALL_PRESET_ALIAS[preset] ?? preset;
  return WALL_TYPE_PRESETS.find((item) => item.id === targetId) ?? null;
}
export const architectOperationSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("wall"), ...reference, levelId: id, a: point, b: point, heightMm: positive.optional(), thicknessMm: positive.optional(), bulgeMm: z.number().finite().min(-50000).max(50000).optional(), name: name.optional(), templateWallId: id.optional(), wallPreset: wallPresetSchema.optional(), facade: wallPresetSchema.optional(), attachTopToRoof: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal("door"), ...opening, openingType: doorOpeningType.optional() }).strict(),
  z.object({ kind: z.literal("window"), ...opening, openingType: windowOpeningType.optional(), sillMm: z.number().finite().nonnegative().max(1e6) }).strict(),
  z.object({ kind: z.literal("line"), ...reference, levelId: id, a: point, b: point }).strict(),
  z.object({ kind: z.literal("room"), ...reference, levelId: id, point, name: z.string().trim().min(1).max(100) }).strict(),
  /** A new storey. Later operations in the same batch may use its ref as their levelId. */
  z.object({ kind: z.literal("level"), ...reference, name: z.string().trim().min(1).max(100), elevationMm: coordinate, heightMm: positive }).strict(),
  z.object({ kind: z.literal("slab"), ...reference, levelId: id, points: polygon, thicknessMm: positive, offsetMm: coordinate.optional(), name: name.optional(), material: z.string().trim().max(100).optional() }).strict(),
  z.object({
    kind: z.literal("stair"), ...reference, levelId: id, toLevelId: id, origin: point,
    widthMm: positive, lengthMm: positive, angleDeg: coordinate.optional(), cutUpperSlab: z.boolean().optional(),
    layout: z.enum(["straight", "L", "U"]).optional(), stairKind: stairKind.optional(),
    fireRating: z.string().trim().max(40).optional(), enclosureWallThicknessMm: positive.max(600).optional(),
    doorSide: shaftDoorSide.optional(), name: name.optional(),
  }).strict(),
  /** Full multi-storey fire-isolated escape stair core (NCC D1/D2): stacks fire-rated U/scissor concrete stair flights + enclosures from levelId to toLevelId (or top storey). */
  z.object({
    kind: z.literal("fire-stair-core"), ...reference, levelId: id, toLevelId: id.optional(), origin: point,
    widthMm: positive.optional(), lengthMm: positive.optional(), angleDeg: coordinate.optional(),
    stairKind: z.enum(["fire-isolated", "scissor-fire"]).optional(),
    fireRating: z.string().trim().max(40).optional(), enclosureWallThicknessMm: positive.max(600).optional(),
    doorSide: shaftDoorSide.optional(), cutUpperSlab: z.boolean().optional(), name: name.optional(),
  }).strict(),
  /** Full vertical elevator / lift shaft + landing doors + cab + pit + rooftop overrun from levelId to toLevelId (or top storey). */
  z.object({
    kind: z.literal("elevator"), ...reference, levelId: id, toLevelId: id.optional(), center: point,
    elevatorKind: elevatorKind.optional(), shaftWidthMm: positive.max(20000).optional(), shaftDepthMm: positive.max(20000).optional(),
    angleDeg: coordinate.optional(), wallThicknessMm: positive.max(600).optional(), doorSide: shaftDoorSide.optional(),
    doorWidthMm: positive.max(6000).optional(), doorHeightMm: positive.max(4000).optional(),
    pitDepthMm: z.number().finite().nonnegative().max(10000).optional(),
    overrunMm: z.number().finite().nonnegative().max(15000).optional(),
    fireRating: z.string().trim().max(40).optional(), carLevelIndex: z.number().int().nonnegative().max(250).optional(),
    cutSlabs: z.boolean().optional(), tag: z.string().trim().min(1).max(32).optional(), name: name.optional(),
  }).strict(),
  z.object({
    kind: z.literal("column"), ...reference, levelId: id, center: point,
    shape: columnShape.optional(), widthMm: positive.optional(), depthMm: positive.optional(),
    heightMm: positive.optional(), material: z.string().trim().max(100).optional(), name: name.optional(),
  }).strict(),
  z.object({
    kind: z.literal("beam"), ...reference, levelId: id, a: point, b: point,
    elevationMm: coordinate.optional(), widthMm: positive.optional(), depthMm: positive.optional(),
    material: z.string().trim().max(100).optional(), name: name.optional(),
  }).strict(),
  z.object({
    kind: z.literal("balustrade"), ...reference, levelId: id, a: point, b: point,
    heightMm: positive.optional(), style: balustradeStyle.optional(), offsetMm: coordinate.optional(), name: name.optional(),
  }).strict(),
  z.object({
    kind: z.literal("skylight"), ...reference, levelId: id, roofRef: id.optional(), center: point,
    widthMm: positive, lengthMm: positive, skylightKind: skylightKind.optional(),
    angleDeg: coordinate.optional(), operable: z.boolean().optional(), tag: z.string().trim().min(1).max(30).optional(),
  }).strict(),
  z.object({
    kind: z.literal("footing"), ...reference, levelId: id, footingKind,
    center: point.optional(), shape: z.enum(["round", "square"]).optional(),
    a: point.optional(), b: point.optional(),
    widthMm: positive.optional(), depthMm: positive.optional(), heightMm: positive.optional(),
    concreteGrade: z.string().trim().max(80).optional(), reinforcement: z.string().trim().max(160).optional(),
    tag: z.string().trim().min(1).max(32).optional(), name: name.optional(), notes: z.string().trim().max(500).optional(),
  }).strict(),
  z.object({
    kind: z.literal("truss"), ...reference, levelId: id, trussKind: trussKind.optional(),
    a: point, b: point, pitchDeg: z.number().finite().min(1).max(60).optional(),
    overhangMm: z.number().finite().min(0).max(5000).optional(), spacingMm: positive.optional(),
    elevationMm: coordinate.optional(), material: z.string().trim().max(160).optional(),
    tag: z.string().trim().min(1).max(32).optional(), name: name.optional(), notes: z.string().trim().max(500).optional(),
  }).strict(),
  z.object({
    kind: z.literal("service-point"), ...reference, levelId: id, serviceType: servicePointType,
    hostKind: z.enum(["wall", "roof-edge", "free"]).optional(), hostRef: id.optional(),
    edgeIndex: z.number().int().min(0).max(200).optional(), offsetMm: z.number().finite().min(0).max(1e6).optional(),
    point: point.optional(), heightMm: z.number().finite().min(0).max(1e6).optional(),
    side: z.enum(["outside", "inside"]).optional(), sizeSpec: z.string().trim().max(160).optional(),
    tag: z.string().trim().min(1).max(32).optional(), name: name.optional(), notes: z.string().trim().max(500).optional(),
  }).strict(),
  z.object({ kind: z.literal("roof"), ...reference, levelId: id, points: polygon, offsetMm: coordinate.optional(), eavesMm: eaves.optional(), pitchDeg: pitch.optional(), gableEdges: gableEdges.optional(), name: name.optional() }).strict(),
  /** Closed wall loop around a polygon on one level; one wall per edge. */
  z.object({ kind: z.literal("footprint"), levelId: id, points: polygon, heightMm: positive.optional(), name: name.optional(), templateWallId: id.optional(), wallPreset: wallPresetSchema.optional(), facade: wallPresetSchema.optional() }).strict(),
  /** Repeat a footprint over N storeys: new levels stacked on the base, walls on every storey, optional slabs and a top roof. */
  z.object({
    kind: z.literal("extrude"), points: polygon, storeys: z.number().int().min(1).max(100), storeyHeightMm: positive.optional(),
    baseLevelId: id.optional(), levelNamePrefix: z.string().trim().min(1).max(60).optional(), slabs: z.boolean().optional(),
    wallPreset: wallPresetSchema.optional(), facade: wallPresetSchema.optional(),
    roof: z.union([z.literal(false), z.object({ pitchDeg: pitch.optional(), eavesMm: eaves.optional(), gableEdges: gableEdges.optional() }).strict()]).optional(),
  }).strict(),
]);
export const architectReadSchema = z.object({ expectedJobId: id }).strict();
export const architectRevisionSchema = z.object({ expectedJobId: id, expectedRevision: z.number().int().positive() }).strict();
export const architectDrawSchema = architectRevisionSchema.extend({
  operations: z.array(architectOperationSchema).min(1).max(ARCHITECT_BATCH_LIMIT),
  /** When true, clears existing building elements before applying operations in one undoable commit (#204). */
  clearExisting: z.boolean().optional(),
  /** When set with clearExisting, resets stale storeys (e.g. from a prior IFC import) to one clean level (#213). */
  resetLevels: z.object({
    id: id.optional(),
    name: z.string().trim().min(1).max(100),
    elevationMm: coordinate,
    heightMm: positive,
  }).strict().optional(),
  /** Provenance source marker written on clearExisting rebuilds so stale IFC coverage badges clear (#210). */
  designSourceTag: z.string().trim().min(1).max(80).optional(),
}).strict();
export type ArchitectDrawInput = z.infer<typeof architectDrawSchema>;
export type ArchitectRevisionInput = z.infer<typeof architectRevisionSchema>;
export type ArchitectOpeningPlacement = {
  wallLengthMm: number;
  startEdgeMm: number;
  centerMm: number;
  endEdgeMm: number;
  widthMm: number;
  isCentered: boolean;
  offCenterByMm: number;
};
export type ArchitectCreatedElement = { ref?: string; kind: string; id: string; placement?: ArchitectOpeningPlacement };

function wallLengthMmOf(wall: { a: Point; b: Point }): number {
  return Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
}

/**
 * X-Ray's architect model stores `opening.offset` as the OPENING CENTRE along the host wall
 * (see model.ts `o.offset - o.width / 2` .. `o.offset + o.width / 2`, geometry.ts `wallAtHeight`,
 * drawing.ts, and designedScene.ts). Resolve every assistant placement mode to that exact centre
 * coordinate so manual and Live Assistant placement agree to 0 mm in every wall direction.
 */
function resolveOpeningCenterOffset(
  wallLenMm: number,
  widthMm: number,
  spec: { offsetMm?: number; centerOffsetMm?: number; startEdgeOffsetMm?: number; centered?: boolean },
  fallbackCenterMm?: number,
): number {
  if (spec.centered === true) {
    return Math.round(wallLenMm / 2);
  }
  if (spec.centerOffsetMm !== undefined) {
    return Math.round(spec.centerOffsetMm);
  }
  if (spec.startEdgeOffsetMm !== undefined) {
    return Math.round(spec.startEdgeOffsetMm + widthMm / 2);
  }
  if (spec.offsetMm !== undefined) {
    return spec.offsetMm;
  }
  if (fallbackCenterMm !== undefined) return fallbackCenterMm;
  throw Error("Opening needs offsetMm (centre), centerOffsetMm (centre), startEdgeOffsetMm (start edge), or centered: true.");
}

export function describeOpeningPlacement(
  wallLenMm: number,
  centerOffsetMm: number,
  widthMm: number,
): ArchitectOpeningPlacement {
  const centerMm = Math.round(centerOffsetMm);
  const startEdgeMm = Math.round(centerOffsetMm - widthMm / 2);
  const endEdgeMm = Math.round(centerOffsetMm + widthMm / 2);
  const wallMid = wallLenMm / 2;
  const offCenterByMm = Math.round(centerOffsetMm - wallMid);
  return {
    wallLengthMm: Math.round(wallLenMm),
    startEdgeMm,
    centerMm,
    endEdgeMm,
    widthMm: Math.round(widthMm),
    isCentered: Math.abs(offCenterByMm) <= 1,
    offCenterByMm,
  };
}

const DEFAULT_STOREY_MM = 3000, DEFAULT_EAVES_MM = 450, DEFAULT_PITCH_DEG = 22.5;

/**
 * #241: Strip sketch dimension annotations from room tag names so annotations like
 * "1.8 m CORRIDOR", "BEDROOM 1 (3.6 × 3.2 m)", or "3500 x 2400 OFFICE" become clean
 * room names ("CORRIDOR", "BEDROOM 1", "OFFICE"). Never empties a purely numeric label.
 */
export function sanitiseRoomLabel(raw: string): string {
  const original = raw.trim();
  if (!original) return original;
  const cleaned = original
    .replace(/\s*\([^)]*\b\d+(?:\.\d+)?\s*(?:mm|cm|m|m²|m2|sqm|ft|in|wide|long|high)\b[^)]*\)/gi, "")
    .replace(/^\s*(?:\d+(?:\.\d+)?\s*(?:[x×]\s*\d+(?:\.\d+)?\s*)?(?:mm|cm|m²|m2|m|sqm|ft)\b\s*(?:wide|long|high)?\s*[-–:/·]?\s*)+/i, "")
    .replace(/(?:\s*[-–:/·]?\s*\b\d+(?:\.\d+)?\s*(?:[x×]\s*\d+(?:\.\d+)?\s*)?(?:mm|cm|m²|m2|m|sqm|ft)\b(?:\s*(?:wide|long|high))?)+\s*$/i, "")
    .replace(/^[-–:/·\s]+|[-–:/·\s]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned.length >= 2 ? cleaned : original;
}

/** Append-only draft: no persistence or UI mutation occurs until the entire batch validates. */
export function prepareArchitectElements(project: ArchitectProject, input: unknown, makeId: () => string = () => crypto.randomUUID()) {
  try { return prepareArchitectElementsDraft(project, input, makeId); }
  catch (error) { throw new ArchitectPreparationRejected(error, project.id, project.revision); }
}
function prepareArchitectElementsDraft(project: ArchitectProject, input: unknown, makeId: () => string) {
  const args = architectDrawSchema.parse(input);
  if (project.id !== args.expectedJobId) throw Error("The active project changed. Read project context again.");
  if (project.revision !== args.expectedRevision) throw Error("The design revision changed. Read the design again before drawing.");
  const draft = structuredClone(validateProject(project));
  if (args.clearExisting) {
    draft.walls = [];
    draft.openings = [];
    draft.slabs = [];
    draft.roofs = [];
    draft.roomTags = [];
    draft.dimensions = [];
    draft.freeDimensions = [];
    draft.lines = [];
    draft.circles = [];
    draft.arcs = [];
    draft.polylines = [];
    draft.splines = [];
    draft.columns = [];
    draft.beams = [];
    draft.balustrades = [];
    draft.stairs = [];
    draft.elevators = [];
    draft.skylights = [];
    // #210: Clear any stale IFC Viewer provenance marker when replacing the design.
    draft.notes = withDesignSourceTag(draft.notes, args.designSourceTag ?? "replaced");
    // #213: Reset stale imported levels (e.g. a 1.8 m IFC footing storey) to a clean single ground level.
    if (args.resetLevels) {
      draft.levels = [{
        id: args.resetLevels.id ?? draft.levels[0]?.id ?? makeId(),
        name: args.resetLevels.name,
        elevation: args.resetLevels.elevationMm,
        height: args.resetLevels.heightMm,
      }];
    }
  }
  const refs = new Map<string, string>(), created: ArchitectCreatedElement[] = [], notices: string[] = [];
  const level = (levelRef: string) => {
    const levelId = refs.get(levelRef) ?? levelRef;
    const found = draft.levels.find(item => item.id === levelId);
    if (!found) throw Error("Choose an existing design level or an earlier level operation reference.");
    return found;
  };
  const wallLayers = (templateWallId?: string, presetKey?: string) => {
    const template = templateWallId ? draft.walls.find(wall => wall.id === templateWallId) : null;
    if (templateWallId && !template) throw Error("Wall assembly template was not found.");
    const preset = !template ? resolveWallPreset(presetKey) : null;
    const source = template ? structuredClone(template.layers) : preset ? preset.buildLayers() : defaultLayers();
    return { template, preset, layers: source.map(layer => ({ ...layer, id: makeId() })) };
  };
  const addWall = (levelId: string, a: Point, b: Point, options: { heightMm?: number; thicknessMm?: number; bulgeMm?: number; name?: string; templateWallId?: string; wallPreset?: string; facade?: string; attachTopToRoof?: boolean }) => {
    const presetKey = options.wallPreset ?? options.facade;
    if (options.thicknessMm !== undefined && (options.templateWallId || presetKey)) throw Error('Choose an explicit wall thickness or an assembly template/preset, not both.');
    const { template, preset, layers } = wallLayers(options.templateWallId, presetKey);
    if (options.thicknessMm !== undefined) layers.splice(0, layers.length, { ...layers[0], name: 'Unspecified wall material', thickness: options.thicknessMm, densityKgM3: null, rateM2: null, supplierReference: '', rateRevision: '', hatch: 'none' });
    const wall = newWall(draft, levelId, a, b, layers);
    wall.id = makeId();
    if (options.name) wall.name = options.name;
    if (options.heightMm !== undefined) wall.height = options.heightMm;
    if (options.bulgeMm !== undefined && Math.abs(options.bulgeMm) >= 1) wall.bulgeMm = options.bulgeMm;
    if (options.attachTopToRoof !== undefined) wall.attachTopToRoof = options.attachTopToRoof;
    draft.walls.push(wall);
    if (!template && !preset) notices.push(options.thicknessMm !== undefined ? `Wall ${wall.id} uses an explicit thickness with unspecified, unpriced material. Thickness is not verified source measurement.` : `Wall ${wall.id} uses the existing unpriced default assembly. Review its layers and dimensions.`);
    return wall;
  };
  const addLevel = (levelName: string, elevation: number, height: number) => {
    const entry = { id: makeId(), name: levelName, elevation, height };
    draft.levels.push(entry);
    return entry;
  };
  const addSlab = (levelId: string, points: Point[], thickness: number, offset: number, slabName: string, material: string) => {
    const slab = { id: makeId(), revision: 1, levelId, name: slabName, points: structuredClone(points), thickness, offset, material };
    draft.slabs.push(slab);
    return slab;
  };
  const addRoof = (levelId: string, points: Point[], offset: number, eavesMm: number, pitchDeg: number, gables: number[], roofName: string) => {
    if (gables.some(index => index >= points.length)) throw Error("Gable edge index exceeds the roof outline.");
    const roof = { id: makeId(), revision: 1, levelId, name: roofName, points: structuredClone(points), offset, eaves: eavesMm,
      fasciaHeight: 140, fasciaThickness: 20, gutterEnabled: true, gutterWidth: 125, gutterDepth: 90, gutterThickness: 1.2,
      edges: points.map((_, index) => ({ pitch: pitchDeg, gable: gables.includes(index) })) };
    draft.roofs.push(roof);
    return roof;
  };
  const footprintWalls = (levelId: string, points: Point[], options: { heightMm?: number; name?: string; templateWallId?: string; wallPreset?: string; facade?: string }) =>
    points.map((a, index) => addWall(levelId, a, points[(index + 1) % points.length], { ...options, name: options.name ? `${options.name} ${index + 1}` : undefined }));
  for (const operation of args.operations) {
    if ("ref" in operation && operation.ref && refs.has(operation.ref)) throw Error("Operation references must be unique within a batch.");
    const kind: string = operation.kind;
    let entityId: string;
    if (operation.kind === "wall") {
      entityId = addWall(level(operation.levelId).id, operation.a, operation.b, operation).id;
    } else if (operation.kind === "door" || operation.kind === "window") {
      const wallId = refs.get(operation.wallRef) ?? operation.wallRef;
      const hostWall = draft.walls.find(wall => wall.id === wallId);
      if (!hostWall) throw Error("Opening needs an existing wall ID or an earlier wall operation reference.");
      const wallLenMm = wallLengthMmOf(hostWall);
      const resolvedOffset = resolveOpeningCenterOffset(wallLenMm, operation.widthMm, operation);
      const placement = describeOpeningPlacement(wallLenMm, resolvedOffset, operation.widthMm);
      if (
        operation.centered !== true &&
        operation.centerOffsetMm === undefined &&
        operation.startEdgeOffsetMm === undefined &&
        operation.offsetMm !== undefined &&
        Math.abs(operation.offsetMm - (wallLenMm - operation.widthMm) / 2) <= 2 &&
        Math.abs(placement.offCenterByMm) >= 10
      ) {
        notices.push(
          `Opening ${operation.tag} offsetMm (${Math.round(operation.offsetMm)} mm) is its CENTRE along the wall (spanning ${placement.startEdgeMm}–${placement.endEdgeMm} mm), placing its centre ${placement.offCenterByMm > 0 ? "+" : ""}${placement.offCenterByMm} mm off the ${Math.round(wallLenMm / 2)} mm wall midpoint. Pass centered: true or centerOffsetMm: ${Math.round(wallLenMm / 2)} to centre it.`,
        );
      }
      entityId = makeId();
      draft.openings.push({ id: entityId, revision: 1, kind: operation.kind, wallId, tag: operation.tag,
        ...(operation.typeMark ? { typeMark: operation.typeMark } : {}),
        ...(operation.openingType ? { openingType: operation.openingType } : {}),
        ...(operation.panelCount !== undefined ? { panelCount: operation.panelCount } : {}),
        ...(operation.glazed !== undefined ? { glazed: operation.glazed } : {}),
        ...(operation.glassStyle ? { glassStyle: operation.glassStyle } : {}),
        ...(operation.frameFinish ? { frameFinish: operation.frameFinish } : {}),
        ...(operation.privacyScreen && operation.privacyScreen !== "none" ? { privacyScreen: operation.privacyScreen } : {}),
        offset: resolvedOffset, width: operation.widthMm, height: operation.heightMm,
        sill: operation.kind === "window" ? operation.sillMm : 0, hinge: operation.hinge, swing: operation.swing });
      if ("ref" in operation && operation.ref) refs.set(operation.ref, entityId);
      created.push({ ...("ref" in operation && operation.ref ? { ref: operation.ref } : {}), kind, id: entityId, placement });
      continue;
    } else if (operation.kind === "line") {
      entityId = makeId();
      draft.lines.push({ id: entityId, revision: 1, levelId: level(operation.levelId).id, a: operation.a, b: operation.b });
    } else if (operation.kind === "room") {
      entityId = makeId();
      draft.roomTags.push({ id: entityId, revision: 1, levelId: level(operation.levelId).id, point: operation.point, name: sanitiseRoomLabel(operation.name) });
    } else if (operation.kind === "level") {
      entityId = addLevel(operation.name, operation.elevationMm, operation.heightMm).id;
    } else if (operation.kind === "slab") {
      const host = level(operation.levelId);
      entityId = addSlab(host.id, operation.points, operation.thicknessMm, operation.offsetMm ?? 0, operation.name ?? `${host.name} slab`, operation.material ?? "Concrete").id;
    } else if (operation.kind === "stair") {
      const lower = level(operation.levelId), upper = level(operation.toLevelId);
      const riseMm = upper.elevation - lower.elevation;
      if (riseMm <= 0) throw Error("A stair needs a destination higher than its starting level.");
      const riserCount = Math.max(2, Math.round(riseMm / 180));
      if (riserCount > 60) throw Error("The rise exceeds the 60-riser limit for one stair.");
      // Keep the requested footprint. Lengthening it automatically could cut a different slab area.
      const goingMm = Math.round(operation.lengthMm / (riserCount - 1) * 10) / 10;
      entityId = makeId();
      const stairs = draft.stairs ??= [];
      stairs.push({
        id: entityId, revision: 1, name: operation.name ?? `Stair ${stairs.length + 1}`,
        levelId: lower.id, toLevelId: upper.id, layout: operation.layout ?? "straight", origin: operation.origin,
        width: operation.widthMm, length: operation.lengthMm, angleDeg: operation.angleDeg ?? 0,
        riseMm, riserCount, goingMm, cutUpperSlab: operation.cutUpperSlab ?? true,
        ...(operation.stairKind ? { stairKind: operation.stairKind } : {}),
        ...(operation.fireRating ? { fireRating: operation.fireRating } : {}),
        ...(operation.enclosureWallThicknessMm !== undefined ? { enclosureWallThicknessMm: operation.enclosureWallThicknessMm } : {}),
        ...(operation.doorSide ? { doorSide: operation.doorSide } : {}),
      });
      if (goingMm < NCC_MIN_STAIR_GOING_MM) notices.push(`Stair ${entityId} has a ${goingMm} mm going. Review its length before relying on this layout.`);
    } else if (operation.kind === "fire-stair-core") {
      const start = level(operation.levelId);
      const sorted = [...draft.levels].sort((a, b) => a.elevation - b.elevation);
      const end = operation.toLevelId ? level(operation.toLevelId) : sorted[sorted.length - 1]!;
      const span = sorted.filter(l => l.elevation >= start.elevation - 1 && l.elevation <= end.elevation + 1);
      if (span.length < 2) throw Error("A fire-stair-core needs at least two levels (a lower starting level and at least one level above it).");
      const stairs = draft.stairs ??= [];
      const coreLabel = operation.name ?? `Fire Escape Stair ${stairs.filter(s => s.stairKind === "fire-isolated" || s.stairKind === "scissor-fire").length + 1}`;
      const widthMm = operation.widthMm ?? 1200;
      const fireKind = operation.stairKind ?? "fire-isolated";
      const fireRating = operation.fireRating ?? "120/120/120";
      const encT = operation.enclosureWallThicknessMm ?? 200;
      const doorSide = operation.doorSide ?? "south";
      let firstId = "";
      for (let i = 0; i < span.length - 1; i++) {
        const lower = span[i]!, upper = span[i + 1]!;
        const riseMm = upper.elevation - lower.elevation;
        if (riseMm <= 0) continue;
        const riserCount = Math.min(60, Math.max(4, Math.round(riseMm / 180)));
        const defaultLen = Math.max(4400, (riserCount - 1) * 260);
        const lengthMm = operation.lengthMm ?? defaultLen;
        const goingMm = Math.round((lengthMm / Math.max(1, riserCount - 1)) * 10) / 10;
        const flightId = makeId();
        if (!firstId) firstId = flightId;
        stairs.push({
          id: flightId, revision: 1, name: `${coreLabel} (${lower.name} -> ${upper.name})`,
          levelId: lower.id, toLevelId: upper.id, layout: "U", stairKind: fireKind,
          fireRating, enclosureWallThicknessMm: encT, doorSide,
          origin: operation.origin, width: widthMm, length: lengthMm, angleDeg: operation.angleDeg ?? 0,
          riseMm, riserCount, goingMm, cutUpperSlab: operation.cutUpperSlab ?? true,
        });
        created.push({ ...(i === 0 && operation.ref ? { ref: operation.ref } : {}), kind: "stair", id: flightId });
      }
      if (operation.ref && firstId) refs.set(operation.ref, firstId);
      notices.push(`Created ${coreLabel}: ${span.length - 1} stacked fire-isolated concrete stair flights (${fireRating} FRL) from ${span[0]!.name} to ${span[span.length - 1]!.name}.`);
      continue;
    } else if (operation.kind === "elevator") {
      const start = level(operation.levelId);
      const sorted = [...draft.levels].sort((a, b) => a.elevation - b.elevation);
      const end = operation.toLevelId ? level(operation.toLevelId) : sorted[sorted.length - 1]!;
      if (end.elevation < start.elevation) throw Error("An elevator's top level cannot be below its starting level.");
      entityId = makeId();
      const elevators = draft.elevators ??= [];
      const elKind = operation.elevatorKind ?? "passenger";
      const tagPrefix = elKind === "fire-fighter" ? "FL" : elKind === "stretcher" ? "SL" : elKind === "goods" ? "GL" : "L";
      const tag = operation.tag ?? `${tagPrefix}${elevators.length + 1}`;
      const defaultW = elKind === "goods" ? 2600 : elKind === "fire-fighter" || elKind === "stretcher" ? 2200 : 2100;
      const defaultD = elKind === "goods" ? 2800 : elKind === "fire-fighter" || elKind === "stretcher" ? 2600 : 2300;
      elevators.push({
        id: entityId, revision: 1, levelId: start.id,
        ...(operation.toLevelId ? { toLevelId: end.id } : {}),
        tag,
        name: operation.name ?? `${elKind === "fire-fighter" ? "Firefighter Lift" : elKind === "stretcher" ? "Stretcher Lift" : elKind === "goods" ? "Goods Lift" : "Passenger Lift"} ${tag}`,
        kind: elKind,
        center: operation.center,
        shaftWidthMm: operation.shaftWidthMm ?? defaultW,
        shaftDepthMm: operation.shaftDepthMm ?? defaultD,
        angleDeg: operation.angleDeg ?? 0,
        wallThicknessMm: operation.wallThicknessMm ?? 200,
        doorSide: operation.doorSide ?? "south",
        doorWidthMm: operation.doorWidthMm ?? 1100,
        doorHeightMm: operation.doorHeightMm ?? 2100,
        pitDepthMm: operation.pitDepthMm ?? 1500,
        overrunMm: operation.overrunMm ?? 3800,
        fireRating: operation.fireRating ?? "120/120/120",
        ...(operation.carLevelIndex !== undefined ? { carLevelIndex: operation.carLevelIndex } : {}),
        cutSlabs: operation.cutSlabs ?? true,
      });
    } else if (operation.kind === "column") {
      const host = level(operation.levelId);
      const widthMm = operation.widthMm ?? 200;
      const shape = operation.shape ?? "square";
      const depthMm = shape === "round" ? widthMm : (operation.depthMm ?? widthMm);
      const heightMm = operation.heightMm ?? host.height;
      entityId = makeId();
      const columns = draft.columns ??= [];
      columns.push({
        id: entityId, revision: 1, levelId: host.id,
        name: operation.name ?? `Column ${columns.length + 1}`,
        center: operation.center, shape, widthMm, depthMm, heightMm,
        material: operation.material ?? (shape.startsWith("steel") ? "Galvanised steel" : "Reinforced concrete"),
      });
    } else if (operation.kind === "beam") {
      const host = level(operation.levelId);
      const widthMm = operation.widthMm ?? 200;
      const depthMm = operation.depthMm ?? 300;
      const elevationMm = operation.elevationMm ?? Math.max(0, host.height - depthMm);
      entityId = makeId();
      const beams = draft.beams ??= [];
      beams.push({
        id: entityId, revision: 1, levelId: host.id,
        name: operation.name ?? `Beam ${beams.length + 1}`,
        a: operation.a, b: operation.b, elevationMm, widthMm, depthMm,
        material: operation.material ?? "Structural steel",
      });
    } else if (operation.kind === "balustrade") {
      const host = level(operation.levelId);
      entityId = makeId();
      const balustrades = draft.balustrades ??= [];
      balustrades.push({
        id: entityId, revision: 1, levelId: host.id,
        name: operation.name ?? `Balustrade ${balustrades.length + 1}`,
        a: operation.a, b: operation.b,
        heightMm: operation.heightMm ?? 1050,
        style: operation.style ?? "glass",
        ...(operation.offsetMm !== undefined ? { offsetMm: operation.offsetMm } : {}),
      });
    } else if (operation.kind === "skylight") {
      const host = level(operation.levelId);
      const roofId = operation.roofRef ? (refs.get(operation.roofRef) ?? operation.roofRef) : undefined;
      entityId = makeId();
      const skylights = draft.skylights ??= [];
      skylights.push({
        id: entityId, revision: 1, levelId: host.id,
        ...(roofId ? { roofId } : {}),
        tag: operation.tag ?? `SK${String(skylights.length + 1).padStart(2, "0")}`,
        kind: operation.skylightKind ?? "skylight-pitched",
        center: operation.center, width: operation.widthMm, length: operation.lengthMm,
        ...(operation.angleDeg !== undefined ? { angleDeg: operation.angleDeg } : {}),
        ...(operation.operable !== undefined ? { operable: operation.operable } : {}),
      });
    } else if (operation.kind === "footing") {
      const host = level(operation.levelId);
      const isPointFooting = operation.footingKind === "pad-footing" || operation.footingKind === "pier-footing";
      if (isPointFooting && !operation.center) throw Error(`Footing (${operation.footingKind}) requires center [x, y] in mm.`);
      if (!isPointFooting && (!operation.a || !operation.b)) throw Error(`Footing (${operation.footingKind}) requires endpoints a and b in mm.`);
      const widthMm = operation.widthMm ?? (operation.footingKind === "pier-footing" ? 450 : operation.footingKind === "pad-footing" ? 900 : 350);
      const depthMm = operation.depthMm ?? widthMm;
      const heightMm = operation.heightMm ?? (operation.footingKind === "pier-footing" ? 2200 : 500);
      entityId = makeId();
      const footings = draft.footings ??= [];
      const tagPrefix = operation.footingKind === "pier-footing" ? "BP" : operation.footingKind === "pad-footing" ? "PF" : operation.footingKind === "edge-beam" ? "EB" : "SF";
      const tag = operation.tag ?? `${tagPrefix}${footings.length + 1}`;
      footings.push({
        id: entityId, revision: 1, levelId: host.id, tag,
        name: operation.name ?? `${operation.footingKind} ${tag}`,
        kind: operation.footingKind,
        ...(isPointFooting ? { center: operation.center, shape: operation.shape ?? (operation.footingKind === "pier-footing" ? "round" : "square") } : { a: operation.a, b: operation.b }),
        widthMm, depthMm, heightMm,
        ...(operation.concreteGrade ? { concreteGrade: operation.concreteGrade } : {}),
        ...(operation.reinforcement ? { reinforcement: operation.reinforcement } : {}),
        ...(operation.notes ? { notes: operation.notes } : {}),
      });
    } else if (operation.kind === "truss") {
      const host = level(operation.levelId);
      entityId = makeId();
      const trusses = draft.trusses ??= [];
      const tag = operation.tag ?? `T${trusses.length + 1}`;
      trusses.push({
        id: entityId, revision: 1, levelId: host.id, tag,
        name: operation.name ?? `Roof truss ${tag}`,
        kind: operation.trussKind ?? "fink",
        a: operation.a, b: operation.b,
        pitchDeg: operation.pitchDeg ?? DEFAULT_PITCH_DEG,
        overhangMm: operation.overhangMm ?? DEFAULT_EAVES_MM,
        spacingMm: operation.spacingMm ?? 600,
        elevationMm: operation.elevationMm ?? host.height,
        ...(operation.material ? { material: operation.material } : {}),
        ...(operation.notes ? { notes: operation.notes } : {}),
      });
    } else if (operation.kind === "service-point") {
      const host = level(operation.levelId);
      const hostKind = operation.hostKind ?? (operation.hostRef ? "wall" : "free");
      const resolvedHostId = operation.hostRef ? (refs.get(operation.hostRef) ?? operation.hostRef) : undefined;
      if (hostKind === "wall" && (!resolvedHostId || !draft.walls.some(w => w.id === resolvedHostId))) {
        throw Error("Wall-hosted service-point requires an existing wall ID or earlier wall ref as hostRef.");
      }
      if (hostKind === "roof-edge" && (!resolvedHostId || !draft.roofs.some(r => r.id === resolvedHostId))) {
        throw Error("Roof-edge service-point requires an existing roof ID or earlier roof ref as hostRef.");
      }
      if (hostKind === "free" && !operation.point) {
        throw Error("Free-standing service-point requires point [x, y] in mm.");
      }
      entityId = makeId();
      const servicePoints = draft.servicePoints ??= [];
      const shortPrefix: Record<string, string> = {
        downpipe: "DP", "stormwater-outlet": "SW", "garden-tap": "GT", "meter-box": "MB",
        switchboard: "SB", nbn: "NBN", "gas-meter": "GM", "hot-water-unit": "HWU",
        "ac-condenser": "AC", "solar-inverter": "INV", "rainwater-tank": "RWT",
      };
      const tag = operation.tag ?? `${shortPrefix[operation.serviceType] ?? "SP"}${servicePoints.length + 1}`;
      servicePoints.push({
        id: entityId, revision: 1, levelId: host.id,
        type: operation.serviceType, tag,
        name: operation.name ?? `${operation.serviceType} ${tag}`,
        hostKind,
        ...(resolvedHostId ? { hostId: resolvedHostId } : {}),
        ...(operation.edgeIndex !== undefined ? { edgeIndex: operation.edgeIndex } : {}),
        ...(operation.offsetMm !== undefined ? { offsetMm: operation.offsetMm } : {}),
        ...(operation.point ? { point: operation.point } : {}),
        heightMm: operation.heightMm ?? 0,
        ...(operation.side ? { side: operation.side } : hostKind === "wall" ? { side: "outside" as const } : {}),
        ...(operation.sizeSpec ? { sizeSpec: operation.sizeSpec } : {}),
        ...(operation.notes ? { notes: operation.notes } : {}),
      });
    } else if (operation.kind === "roof") {
      const host = level(operation.levelId);
      entityId = addRoof(host.id, operation.points, operation.offsetMm ?? host.height, operation.eavesMm ?? DEFAULT_EAVES_MM, operation.pitchDeg ?? DEFAULT_PITCH_DEG, operation.gableEdges ?? [], operation.name ?? `${host.name} roof`).id;
    } else if (operation.kind === "footprint") {
      const walls = footprintWalls(level(operation.levelId).id, operation.points, operation);
      for (const wall of walls) created.push({ kind: "wall", id: wall.id });
      continue;
    } else {
      const height = operation.storeyHeightMm ?? DEFAULT_STOREY_MM, prefix = operation.levelNamePrefix ?? "Level";
      const base = operation.baseLevelId ? level(operation.baseLevelId) : null;
      const start = base ? base.elevation : Math.max(...draft.levels.map(item => item.elevation + item.height));
      const levels = Array.from({ length: operation.storeys }, (_, index) =>
        index === 0 && base ? base : addLevel(`${prefix} ${draft.levels.length + 1}`, start + index * height, height));
      for (const [index, storey] of levels.entries()) {
        if (storey !== base) created.push({ kind: "level", id: storey.id });
        for (const wall of footprintWalls(storey.id, operation.points, { heightMm: storey === base ? undefined : height, wallPreset: operation.wallPreset, facade: operation.facade })) created.push({ kind: "wall", id: wall.id });
        if (operation.slabs) created.push({ kind: "slab", id: addSlab(storey.id, operation.points, 150, 0, `${storey.name} slab`, "Concrete").id });
        if (index === levels.length - 1 && operation.roof !== false) {
          const roof = operation.roof || {};
          created.push({ kind: "roof", id: addRoof(storey.id, operation.points, storey.height, roof.eavesMm ?? DEFAULT_EAVES_MM, roof.pitchDeg ?? DEFAULT_PITCH_DEG, roof.gableEdges ?? [], `${storey.name} roof`).id });
        }
      }
      const facadeNote = operation.wallPreset ?? operation.facade ? ` using ${operation.wallPreset ?? operation.facade} facade assembly` : "";
      notices.push(`Extruded ${operation.storeys} storey(s) of ${operation.points.length} walls at ${height} mm${facadeNote}; storey heights and assemblies are design assumptions for review.`);
      continue;
    }
    if ("ref" in operation && operation.ref) refs.set(operation.ref, entityId);
    created.push({ ...("ref" in operation && operation.ref ? { ref: operation.ref } : {}), kind, id: entityId });
  }
  return { draft: validateProject(draft), created, notices };
}

const levelName = z.string().trim().min(1).max(100);
const nonnegative = z.number().finite().nonnegative().max(1e6);
/** Edits to existing entities; every operation names the stable ID it changes. Removing is explicit, never bulk. */
export const architectEditOperationSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("set-lifecycle"), id, lifecycle: z.object({
    status: z.enum(["existing", "new", "demolished", "repaired"]),
    reference: z.string().trim().min(1).max(500),
  }).strict().nullable() }).strict(),
  z.object({ kind: z.literal("set-opening-disposition"), id, disposition: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("retain-void"), reference: z.string().trim().min(1).max(500) }).strict(),
    z.object({ kind: z.literal("infill"), reference: z.string().trim().min(1).max(500) }).strict(),
    z.object({
      kind: z.literal("partial-infill"),
      reference: z.string().trim().min(1).max(500),
      remainingVoid: z.object({
        offset: coordinate,
        width: positive,
        height: positive,
        sill: nonnegative,
      }).strict(),
    }).strict(),
  ]).nullable() }).strict(),
  z.object({ kind: z.literal("set-wall-repair-basis"), id, basis: z.object({
    heightMm: positive, reference: z.string().trim().min(1).max(500),
  }).strict().nullable() }).strict(),
  /** Removes one entity by ID. Removing a wall also removes its hosted openings and dimensions; a level must be empty first. */
  z.object({ kind: z.literal("remove"), id }).strict(),
  z.object({ kind: z.literal("move-wall"), id, a: point.optional(), b: point.optional() }).strict(),
  z.object({ kind: z.literal("set-wall"), id, name: name.optional(), heightMm: positive.optional(), bulgeMm: z.number().finite().min(-50000).max(50000).nullable().optional(), templateWallId: id.optional(), wallPreset: wallPresetSchema.optional(), facade: wallPresetSchema.optional() }).strict(),
  z.object({ kind: z.literal("set-level"), id, name: levelName.optional(), elevationMm: coordinate.optional(), heightMm: positive.optional() }).strict(),
  z.object({ kind: z.literal("set-slab"), id, name: name.optional(), thicknessMm: positive.optional(), offsetMm: coordinate.optional(), material: z.string().trim().max(100).optional(), points: polygon.optional() }).strict(),
  z.object({ kind: z.literal("set-roof"), id, name: name.optional(), offsetMm: coordinate.optional(), eavesMm: eaves.optional(), pitchDeg: pitch.optional(), gableEdges: gableEdges.optional(), points: polygon.optional() }).strict(),
  z.object({ kind: z.literal("set-opening"), id, offsetMm: coordinate.optional(), centerOffsetMm: coordinate.optional(), startEdgeOffsetMm: coordinate.optional(), centered: z.boolean().optional(), widthMm: positive.optional(), heightMm: positive.optional(), sillMm: nonnegative.optional(),
    tag: z.string().trim().min(1).max(30).optional(), hinge: z.enum(["left", "right"]).optional(), swing: z.enum(["in", "out"]).optional(),
    openingType: z.union([doorOpeningType, windowOpeningType]).optional(),
    panelCount: z.number().int().min(0).max(12).optional(),
    glazed: z.boolean().optional(),
    glassStyle: openingGlassStyle.nullable().optional(),
    frameFinish: openingFrameFinish.nullable().optional(),
    privacyScreen: openingPrivacyScreen.nullable().optional() }).strict(),
  z.object({ kind: z.literal("move-service-point"), id, hostKind: z.enum(["wall", "roof-edge", "free"]).optional(), point: point.optional(), hostId: id.optional(), hostRef: id.optional(), edgeIndex: z.number().int().min(0).max(200).optional(), offsetMm: nonnegative.optional(), heightMm: nonnegative.optional(), side: z.enum(["outside", "inside"]).optional(), name: name.optional(), notes: z.string().trim().max(400).optional() }).strict(),
  z.object({ kind: z.literal("rename-design"), name: z.string().trim().min(1).max(200).optional(), address: z.string().trim().max(500).optional(),
    designRevision: z.string().trim().max(40).optional(), notes: z.string().max(5000).optional() }).strict(),
]);
export const architectEditSchema = architectRevisionSchema.extend({ operations: z.array(architectEditOperationSchema).min(1).max(ARCHITECT_BATCH_LIMIT) }).strict();
export type ArchitectEditInput = z.infer<typeof architectEditSchema>;
export type ArchitectEditedElement = { kind: string; id: string; placement?: ArchitectOpeningPlacement };

const ENTITY_LISTS = ["walls", "openings", "slabs", "roofs", "lines", "circles", "arcs", "grids", "roomTags", "dimensions"] as const;
const ENTITY_KIND: Record<(typeof ENTITY_LISTS)[number], string> = {
  walls: "wall", openings: "opening", slabs: "slab", roofs: "roof", lines: "line", circles: "circle", arcs: "arc", grids: "grid", roomTags: "roomTag", dimensions: "dimension",
};

/** Edits a clone in place so entity key order (and therefore revise() change detection) is preserved; validates once at the end. */
export function prepareArchitectEdits(project: ArchitectProject, input: unknown, makeId: () => string = () => crypto.randomUUID()) {
  try { return prepareArchitectEditsDraft(project, input, makeId); }
  catch (error) { throw new ArchitectPreparationRejected(error, project.id, project.revision); }
}
function prepareArchitectEditsDraft(project: ArchitectProject, input: unknown, makeId: () => string) {
  const args = architectEditSchema.parse(input);
  if (project.id !== args.expectedJobId) throw Error("The active project changed. Read project context again.");
  if (project.revision !== args.expectedRevision) throw Error("The design revision changed. Read the design again before editing.");
  const draft = structuredClone(validateProject(project));
  const changed: ArchitectEditedElement[] = [], removed: ArchitectEditedElement[] = [], notices: string[] = [];
  const touched = new Set<string>();
  const change = (kind: string, entityId: string) => {
    if (touched.has(entityId)) return;
    touched.add(entityId);
    changed.push({ kind, id: entityId });
  };
  const missing = (entityId: string) => Error(`Entity ${entityId} was not found in the design.`);
  const find = <K extends (typeof ENTITY_LISTS)[number]>(key: K, entityId: string, label: string): ArchitectProject[K][number] => {
    const found = draft[key].find(item => item.id === entityId);
    if (!found) throw draft.levels.some(item => item.id === entityId) || ENTITY_LISTS.some(other => draft[other].some(item => item.id === entityId))
      ? Error(`Entity ${entityId} is not a ${label}.`) : missing(entityId);
    return found;
  };
  const defined = <T extends object>(fields: T) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as Partial<T>;
  const requireChange = (patch: object, what: string) => { if (!Object.keys(patch).length) throw Error(`${what} needs at least one field to change.`); };
  for (const operation of args.operations) {
    if (operation.kind === "remove") {
      const levelIndex = draft.levels.findIndex(item => item.id === operation.id);
      if (levelIndex >= 0) {
        const linkedStairs = (draft.stairs ?? []).filter(stair => stair.levelId === operation.id || stair.toLevelId === operation.id);
        const linkedElevators = (draft.elevators ?? []).filter(el => el.levelId === operation.id || el.toLevelId === operation.id);
        const occupants = ENTITY_LISTS.reduce((count, key) => count + draft[key].filter(item => "levelId" in item && item.levelId === operation.id).length, linkedStairs.length + linkedElevators.length);
        if (occupants) throw Error(`Level ${operation.id} still hosts ${occupants} entit${occupants === 1 ? "y" : "ies"}. Remove or move them before removing the level.`);
        if (draft.levels.length === 1) throw Error("The design needs at least one level.");
        draft.levels.splice(levelIndex, 1);
        removed.push({ kind: "level", id: operation.id });
        continue;
      }
      const optionalLists: Array<readonly [keyof Pick<ArchitectProject, "stairs" | "elevators" | "columns" | "beams" | "balustrades" | "skylights" | "footings" | "trusses" | "servicePoints">, string]> = [
        ["stairs", "stair"], ["elevators", "elevator"], ["columns", "column"], ["beams", "beam"], ["balustrades", "balustrade"], ["skylights", "skylight"], ["footings", "footing"], ["trusses", "truss"], ["servicePoints", "service-point"],
      ];
      let removedOptional = false;
      for (const [listKey, kindLabel] of optionalLists) {
        const arr = draft[listKey];
        const idx = arr?.findIndex(item => item.id === operation.id) ?? -1;
        if (arr && idx >= 0) {
          arr.splice(idx, 1);
          removed.push({ kind: kindLabel, id: operation.id });
          removedOptional = true;
          break;
        }
      }
      if (removedOptional) continue;
      const key = ENTITY_LISTS.find(list => draft[list].some(item => item.id === operation.id));
      if (!key) throw missing(operation.id);
      removed.push({ kind: ENTITY_KIND[key], id: operation.id });
      if (key === "walls") {
        const openings = draft.openings.filter(item => item.wallId === operation.id), dimensions = draft.dimensions.filter(item => item.wallId === operation.id);
        for (const item of openings) removed.push({ kind: "opening", id: item.id });
        for (const item of dimensions) removed.push({ kind: "dimension", id: item.id });
        draft.openings = draft.openings.filter(item => item.wallId !== operation.id);
        draft.dimensions = draft.dimensions.filter(item => item.wallId !== operation.id);
        if (openings.length || dimensions.length)
          notices.push(`Removing wall ${operation.id} also removed ${openings.length} hosted opening(s) and ${dimensions.length} dimension(s).`);
      }
      (draft[key] as { id: string }[]) = (draft[key] as { id: string }[]).filter(item => item.id !== operation.id);
    } else if (operation.kind === "move-wall") {
      const patch = defined({ a: operation.a, b: operation.b });
      requireChange(patch, "Moving a wall");
      const wall = find("walls", operation.id, "wall");
      Object.assign(wall, structuredClone(patch));
      if (draft.openings.some(item => item.wallId === wall.id))
        notices.push(`Wall ${wall.id} moved; hosted opening offsets are measured from its start point and were kept.`);
      change("wall", wall.id);
    } else if (operation.kind === "set-wall") {
      const patch = defined({ name: operation.name, height: operation.heightMm });
      const hasBulge = operation.bulgeMm !== undefined;
      const presetKey = operation.wallPreset ?? operation.facade;
      requireChange({ ...patch, ...(operation.templateWallId ? { templateWallId: operation.templateWallId } : {}), ...(presetKey ? { presetKey } : {}), ...(hasBulge ? { bulgeMm: operation.bulgeMm } : {}) }, "Changing a wall");
      const wall = find("walls", operation.id, "wall");
      if (operation.templateWallId) {
        if (operation.templateWallId === wall.id) throw Error("A wall cannot use itself as its assembly template.");
        const template = draft.walls.find(item => item.id === operation.templateWallId);
        if (!template) throw Error("Wall assembly template was not found.");
        wall.layers = structuredClone(template.layers).map(layer => ({ ...layer, id: makeId() }));
        notices.push(`Wall ${wall.id} now uses the assembly of wall ${template.id}; its thickness follows that assembly.`);
      } else if (presetKey) {
        const preset = resolveWallPreset(presetKey);
        if (!preset) throw Error(`Unknown wall preset "${presetKey}".`);
        wall.layers = preset.buildLayers().map(layer => ({ ...layer, id: makeId() }));
        notices.push(`Wall ${wall.id} now uses the ${preset.label} assembly.`);
      }
      if (operation.bulgeMm !== undefined) {
        if (operation.bulgeMm === null || Math.abs(operation.bulgeMm) < 1) delete wall.bulgeMm;
        else wall.bulgeMm = operation.bulgeMm;
      }
      Object.assign(wall, patch);
      change("wall", wall.id);
    } else if (operation.kind === "set-level") {
      const patch = defined({ name: operation.name, elevation: operation.elevationMm, height: operation.heightMm });
      requireChange(patch, "Changing a level");
      const level = draft.levels.find(item => item.id === operation.id);
      if (!level) throw missing(operation.id);
      Object.assign(level, patch);
      if (patch.height !== undefined) notices.push(`Level ${level.id} height changed; existing walls keep their own heights.`);
      change("level", level.id);
    } else if (operation.kind === "set-slab") {
      const patch = defined({ name: operation.name, thickness: operation.thicknessMm, offset: operation.offsetMm, material: operation.material, points: operation.points });
      requireChange(patch, "Changing a slab");
      const slab = find("slabs", operation.id, "slab");
      Object.assign(slab, structuredClone(patch));
      change("slab", slab.id);
    } else if (operation.kind === "set-roof") {
      const patch = defined({ name: operation.name, offset: operation.offsetMm, eaves: operation.eavesMm, points: operation.points });
      requireChange({ ...patch, ...defined({ pitchDeg: operation.pitchDeg, gableEdges: operation.gableEdges }) }, "Changing a roof");
      const roof = find("roofs", operation.id, "roof");
      Object.assign(roof, structuredClone(patch));
      if (operation.points)
        roof.edges = operation.points.map((_, index) => roof.edges[index] ? { ...roof.edges[index] } : { pitch: DEFAULT_PITCH_DEG, gable: false });
      if (operation.pitchDeg !== undefined) for (const edge of roof.edges) edge.pitch = operation.pitchDeg;
      if (operation.gableEdges) {
        if (operation.gableEdges.some(index => index >= roof.points.length)) throw Error("Gable edge index exceeds the roof outline.");
        roof.edges.forEach((edge, index) => { edge.gable = operation.gableEdges!.includes(index); });
      }
      change("roof", roof.id);
    } else if (operation.kind === "set-lifecycle") {
      const key = (["walls", "openings", "slabs", "roofs"] as const)
        .find(list => draft[list].some(item => item.id === operation.id));
      if (!key) throw Error("Lifecycle requires an existing wall, opening, slab or roof identity.");
      const element = draft[key].find(item => item.id === operation.id)!;
      if (operation.lifecycle === null) delete element.lifecycle;
      else element.lifecycle = operation.lifecycle;
      if ("wallId" in element && operation.lifecycle?.status !== "demolished") delete element.demolitionDisposition;
      if ("layers" in element && operation.lifecycle?.status !== "repaired") delete element.repairBasis;
      change(ENTITY_KIND[key], element.id);
      notices.push(`Element ${element.id}: lifecycle ${element.lifecycle?.status ?? "unassigned"}. Authored classification only; quantities are not phase-filtered and this is not verified survey evidence.`);
    } else if (operation.kind === "set-opening-disposition") {
      const opening = find("openings", operation.id, "opening");
      if (operation.disposition === null) delete opening.demolitionDisposition;
      else {
        if (opening.kind === "void" || opening.lifecycle?.status !== "demolished") throw Error("Demolition disposition requires a demolished door or window.");
        opening.demolitionDisposition = operation.disposition;
      }
      change("opening", opening.id);
      notices.push(`Opening ${opening.id}: ${operation.disposition?.kind === "infill" ? "explicit full infill using the host wall's authored layers" : operation.disposition?.kind === "partial-infill" ? `partial infill reducing opening to void ${operation.disposition.remainingVoid.width}×${operation.disposition.remainingVoid.height} mm` : operation.disposition ? "retain authored void after fixture demolition" : "demolition disposition cleared"}. No infill, source verification or procurement is inferred.`);
    } else if (operation.kind === "set-wall-repair-basis") {
      const wall = find("walls", operation.id, "wall");
      if (operation.basis === null) delete wall.repairBasis;
      else {
        if (wall.lifecycle?.status !== "repaired") throw Error("A before-repair height requires repaired work status.");
        wall.repairBasis = { height: operation.basis.heightMm, reference: operation.basis.reference };
      }
      change("wall", wall.id);
      notices.push(`Wall ${wall.id}: ${operation.basis ? "authored before-repair height recorded; proposed height unchanged" : "before-repair basis cleared"}. No survey verification or quantity approval is inferred.`);
    } else if (operation.kind === "set-opening") {
      const opening = find("openings", operation.id, "opening");
      const hostWall = draft.walls.find(w => w.id === opening.wallId);
      const nextWidth = operation.widthMm ?? opening.width;
      let resolvedOffset = operation.offsetMm;
      if (hostWall && (operation.centered === true || operation.centerOffsetMm !== undefined || operation.startEdgeOffsetMm !== undefined)) {
        resolvedOffset = resolveOpeningCenterOffset(wallLengthMmOf(hostWall), nextWidth, operation, opening.offset);
      }
      const patch = defined({
        offset: resolvedOffset,
        width: operation.widthMm,
        height: operation.heightMm,
        sill: operation.sillMm,
        tag: operation.tag,
        hinge: operation.hinge,
        swing: operation.swing,
        openingType: operation.openingType,
        panelCount: operation.panelCount,
        glazed: operation.glazed,
      });
      const hasFinishChange = operation.glassStyle !== undefined || operation.frameFinish !== undefined || operation.privacyScreen !== undefined;
      requireChange(hasFinishChange ? { ...patch, _finish: true } : patch, "Changing an opening");
      Object.assign(opening, patch);
      if (operation.glassStyle !== undefined) {
        if (operation.glassStyle === null) delete opening.glassStyle;
        else opening.glassStyle = operation.glassStyle;
      }
      if (operation.frameFinish !== undefined) {
        if (operation.frameFinish === null) delete opening.frameFinish;
        else opening.frameFinish = operation.frameFinish;
      }
      if (operation.privacyScreen !== undefined) {
        if (operation.privacyScreen === null || operation.privacyScreen === "none") delete opening.privacyScreen;
        else opening.privacyScreen = operation.privacyScreen;
      }
      let placement: ArchitectOpeningPlacement | undefined;
      if (hostWall) {
        const wallLenMm = wallLengthMmOf(hostWall);
        placement = describeOpeningPlacement(wallLenMm, opening.offset, opening.width);
        if (
          operation.centered !== true &&
          operation.centerOffsetMm === undefined &&
          operation.startEdgeOffsetMm === undefined &&
          operation.offsetMm !== undefined &&
          Math.abs(operation.offsetMm - (wallLenMm - opening.width) / 2) <= 2 &&
          Math.abs(placement.offCenterByMm) >= 10
        ) {
          notices.push(
            `Opening ${opening.tag} offsetMm (${Math.round(operation.offsetMm)} mm) is its CENTRE along the wall (spanning ${placement.startEdgeMm}–${placement.endEdgeMm} mm), placing its centre ${placement.offCenterByMm > 0 ? "+" : ""}${placement.offCenterByMm} mm off the ${Math.round(wallLenMm / 2)} mm wall midpoint. Pass centered: true or centerOffsetMm: ${Math.round(wallLenMm / 2)} to centre it.`,
          );
        }
      }
      if (!touched.has(opening.id)) {
        touched.add(opening.id);
        changed.push({ kind: "opening", id: opening.id, ...(placement ? { placement } : {}) });
      } else if (placement) {
        const existingItem = changed.find(item => item.id === opening.id);
        if (existingItem) existingItem.placement = placement;
      }
    } else if (operation.kind === "move-service-point") {
      const sp = (draft.servicePoints ?? []).find(item => item.id === operation.id);
      if (!sp) throw missing(operation.id);
      const resolvedHostId = operation.hostId ?? operation.hostRef;
      const patch = defined({
        hostKind: operation.hostKind,
        point: operation.point,
        hostId: resolvedHostId,
        edgeIndex: operation.edgeIndex,
        offsetMm: operation.offsetMm,
        heightMm: operation.heightMm,
        side: operation.side,
        name: operation.name,
        notes: operation.notes,
      });
      requireChange(patch, "Moving a service point");
      if (operation.point || operation.hostKind === "free") {
        sp.hostKind = "free";
        delete sp.hostId;
        delete sp.edgeIndex;
        delete sp.offsetMm;
      } else if (operation.hostKind === "wall" || operation.hostKind === "roof-edge") {
        delete sp.point;
      }
      Object.assign(sp, structuredClone(patch));
      change("service-point", sp.id);
    } else {
      const patch = defined({ name: operation.name, address: operation.address, designRevision: operation.designRevision, notes: operation.notes });
      requireChange(patch, "Renaming the design");
      // The demonstration marker is the only thing that keeps sample geometry visibly unverified; renaming never strips it.
      if (patch.name !== undefined && /demonstration/i.test(draft.name) && !/demonstration/i.test(patch.name)) { patch.name = `${patch.name} / demonstration`; notices.push("The design name keeps its demonstration marker because it contains sample geometry."); }
      for (const key of Object.keys(patch) as Array<keyof typeof patch>) notices.push(`Design ${key} changed from ${JSON.stringify(draft[key])} to ${JSON.stringify(patch[key])}.`);
      Object.assign(draft, patch);
      change("design", draft.id);
    }
  }
  return { draft: validateProject(draft), changed, removed, notices };
}

export type ArchitectReplaceInput = {
  expectedJobId: string;
  expectedRevision: number;
  draft: ArchitectProject;
  focusLevelId?: string;
};
export type ArchitectController = {
  read(args: z.infer<typeof architectReadSchema>): unknown | Promise<unknown>;
  draw(args: ArchitectDrawInput): unknown | Promise<unknown>;
  undo(args: ArchitectRevisionInput): unknown | Promise<unknown>;
  /** Optional so older fixtures still register; requestArchitectTool fails closed when absent. */
  edit?(args: ArchitectEditInput): unknown | Promise<unknown>;
  /** Atomic validated full-design replacement for deterministic parametric generators & structural auto-sizers. */
  replace?(args: ArchitectReplaceInput): unknown | Promise<unknown>;
};
let active: { token: symbol; controller: ArchitectController } | null = null;
export const hasArchitectController = () => active !== null;
/** The mounted drafting UI owns registration, its save function and its existing undo stack. */
export function registerArchitectController(controller: ArchitectController): () => void {
  const token = Symbol("architect-controller");
  active = { token, controller };
  if (typeof window !== "undefined") window.dispatchEvent(new Event("xray:architect-controller-ready"));
  return () => { if (active?.token === token) active = null; };
}
export async function requestArchitectTool(action: "read" | "draw" | "undo" | "edit" | "replace", input: unknown): Promise<unknown> {
  const current = active;
  if (!current) throw Error("Open Sketch → Architectural workspace before using this design tool.");
  if (action === "read") return current.controller.read(architectReadSchema.parse(input));
  if (action === "draw") return current.controller.draw(architectDrawSchema.parse(input));
  if (action === "edit") {
    if (!current.controller.edit) throw Error("The mounted Architectural workspace does not support edits.");
    return current.controller.edit(architectEditSchema.parse(input));
  }
  if (action === "replace") {
    if (!current.controller.replace) throw Error("The mounted Architectural workspace does not support full-design replacement.");
    return current.controller.replace(input as ArchitectReplaceInput);
  }
  return current.controller.undo(architectRevisionSchema.parse(input));
}
