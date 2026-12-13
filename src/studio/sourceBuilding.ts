import { z } from "zod";

export const BUILDING_SCENE_URL = "/models/ruffles/source-building.json";
export const BUILDING_SOURCE_URL = "/models/ruffles/source.pdf";
export const BUILDING_CATALOG = [
  {
    id: "crown-wharf",
    title: "Illustrative 28F Tower Demo (Synthetic Sample)",
    sceneUrl: "/models/crown-wharf/source-building.json",
    sourceUrl: "/models/crown-wharf/source.pdf",
    sha256: "32a99e7680a94f7690bc1639913563f279a3452bcb9f0dd4e4ef63997ab2639a",
    sample: false,
  },
  {
    id: "caroline",
    title: "Caroline",
    sceneUrl: "/models/caroline/source-building.json",
    sourceUrl: "/models/caroline/source.pdf",
    sha256: "f62cf82411d5343fd67f2c51b9a0092d70c885c147f9e7b417a6204b4edf11eb",
    sample: false,
  },
  {
    id: "ruffles",
    title: "Ruffles house (prepared sample)",
    sceneUrl: BUILDING_SCENE_URL,
    sourceUrl: BUILDING_SOURCE_URL,
    sha256: "7bc2b13848091c42d8601d9acc8d8b8888cff193c32b416c9d61478887864a33",
    sample: true,
  },
] as const;
export const ROOF_CATEGORIES = new Set(["roof", "roof-trim", "solar", "skylight"]);
export const WALL_CATEGORIES = new Set(["wall", "window", "door", "opening", "trim"]);
const number = z.number().finite().min(-10000).max(10000);
const point = z.tuple([number, number]);
const vector = z.tuple([number, number, number]);
const evidence = z.enum(["traced", "dimensioned", "inferred"]);
const sourceRef = z
  .object({
    page: z.number().int().min(1).max(2000),
    region: z.tuple([number, number, number, number]),
    trace: z.array(point).max(10000).optional(),
    dimension: z
      .object({
        value: z.number().finite().positive(),
        unit: z.string().max(20),
        text: z.string().max(300),
      })
      .strict()
      .optional(),
    evidenceState: evidence,
    note: z.string().max(3000),
  })
  .strict();
const object = z
  .object({
    level: z.enum(["ground", "upper", "roof"]).optional(),
    storey: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).optional(),
    id: z.string().min(1).max(200),
    category: z.enum([
      "wall",
      "room",
      "roof",
      "roof-trim",
      "slab",
      "column",
      "window",
      "door",
      "opening",
      "fixture",
      "solar",
      "skylight",
      "trim",
      "fence",
      "stair",
      "frame-plate",
      "frame-bottom-plate",
      "frame-top-plate",
      "frame-ribbon-plate",
      "frame-stud",
      "frame-corner",
      "frame-junction",
      "frame-king",
      "frame-jack",
      "frame-crip_over",
      "frame-crip_under",
      "frame-sill",
      "frame-lintel",
      "frame-noggin",
    ]),
    label: z.string().min(1).max(300),
    positions: z.array(number).min(9).max(600000),
    indices: z.array(z.number().int().nonnegative()).min(3).max(600000),
    material: z.string().min(1).max(100),
    sourceRefs: z.array(sourceRef).min(1).max(30),
    evidenceState: evidence,
    note: z.string().max(3000).optional(),
    /** Set only on a wall the automatic trace read at another angle than the rest of the plan: that angle in degrees. The wall is drawn at its angle; its box is not square to the plan's axes. */
    angleDeg: z.number().finite().min(-45).max(45).optional(),
    /** What the automatic trace made of an opening: its kind, where that came from, and the head and sill heights above the floor (mm). A tagged opening also carries the tag's stated size. */
    opening: z
      .object({
        kind: z.enum(["door", "window", "unclassified"]),
        source: z.enum(["tag", "arc", "rule", "none"]),
        widthMm: z.number().finite().positive().max(20000),
        headMm: z.number().finite().min(0).max(10000),
        sillMm: z.number().finite().min(0).max(10000),
        statedWidthMm: z.number().finite().positive().max(20000).optional(),
        statedHeightMm: z.number().finite().positive().max(20000).optional(),
        tag: z.string().max(100).optional(),
        /** How the sheet tagged it: a printed size tag ("1200H -1510W ASW"), a mark and its schedule row ("D1"), a drawing office's shorthand ("12-30asw"), or a bare plan mark ("D01"). */
        tagForm: z.enum(["printed", "schedule", "shorthand", "mark"]).optional(),
        /** The tag's code (ASW, ROLLER DOOR) or, for a mark, the mark itself, and the type the code usually means ("sliding window"); the sheet may print no legend. */
        tagCode: z.string().max(20).optional(),
        tagType: z.string().max(60).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
const sceneSchema = z
  .object({
    schema: z.literal("xray.source-building/v1"),
    source: z
      .object({
        name: z.string().min(1).max(300),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        pageCount: z.number().int().min(1).max(2000),
        title: z.string().min(1).max(300).optional(),
        author: z.string().min(1).max(300).optional(),
        license: z.string().min(1).max(100).optional(),
        licenseUrl: z
          .string()
          .url()
          .max(1000)
          .refine((v) => new URL(v).protocol === "https:")
          .optional(),
      })
      .strict(),
    units: z.literal("m"),
    coordinateSystem: z.string().min(1).max(300),
    presentation: z.object({
      cameraDirection: vector.refine((v) => v[1] > 0 && Math.hypot(v[0], v[2]) > 0),
      planUp: vector.refine((v) => v[1] === 0 && Math.hypot(v[0], v[2]) > 0).optional(),
      edgeOpacity: z.number().min(0).max(1),
    }).strict().optional(),
    bounds: z.object({ min: vector, max: vector }).strict(),
    floorElevations: z.object({ ground: number, upper: number }).strict().optional(),
    storeys: z.array(z.object({
      id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).refine((id) => !["all", "ground", "upper"].includes(id)),
      label: z.string().min(1).max(100),
      elevation: number,
    }).strict()).min(1).max(250).optional(),
    materials: z.record(
      z.string().min(1).max(100),
      z
        .object({
          color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
          opacity: z.number().min(0).max(1).optional(),
          roughness: z.number().min(0).max(1).optional(),
          metalness: z.number().min(0).max(1).optional(),
        })
        .strict(),
    ),
    objects: z.array(object).min(1).max(5000),
    assumptions: z.array(z.string().max(3000)).min(1).max(100),
    diagnostics: z.record(z.string().max(100), z.unknown()).optional(),
    sourceSheets: z
      .array(
        z
          .object({
            page: z.number().int().min(1).max(2000),
            title: z.string().min(1).max(300),
            image: z.string().regex(/^\/models\/[a-z0-9-]+\/source-page-\d+\.png$/).optional(),
            width: z.number().positive().max(10000),
            height: z.number().positive().max(10000),
            role: z.string().max(100),
          })
          .strict(),
      )
      .min(1)
      .max(2000),
    summary: z
      .object({
        floors: z.number().int().min(1).max(250).optional(),
        wallRuns: z.number().int().nonnegative(),
        openings: z.number().int().nonnegative(),
        apertures: z.number().int().nonnegative().optional(),
        ruleConfirmedWindows: z.number().int().nonnegative().optional(),
        fromClosedBands: z.number().int().nonnegative().optional(),
        fromOpenPairs: z.number().int().nonnegative().optional(),
        excludedOutsideRegion: z.number().int().nonnegative().optional(),
        excludedThickBands: z.number().int().nonnegative().optional(),
        /** Openings a door swing arc sits on, and openings nothing in the drawing classifies; windows are `ruleConfirmedWindows`. */
        doors: z.number().int().nonnegative().optional(),
        unclassifiedOpenings: z.number().int().nonnegative().optional(),
        /** Openings that are windows, by a tag on the sheet or paired interior lines (`ruleConfirmedWindows` counts only the lines); doors, windows and unclassified add up to `openings`. */
        windows: z.number().int().nonnegative().optional(),
        /** Of the windows, those read only from separate lines drawn across the gap between its jambs (no tag, no paired-line confirmation): a sliding glass door drawn the same way would look the same. Present only when there are some. */
        glazingWindows: z.number().int().positive().optional(),
        /** The window and door tags read from the sheet's text, how many sat at an opening of about their size, and the door head the door tags give. */
        openingTags: z.object({
          found: z.number().int().nonnegative(),
          matched: z.number().int().nonnegative(),
          /** Of the matched ones, openings found only because the tag pointed to them (a wall piece beside them was too short for the wall reader). */
          recovered: z.number().int().nonnegative().optional(),
          /** Of the recovered ones, openings against the side of a wall that crosses their line (wall on one side only along it). */
          atWall: z.number().int().positive().optional(),
          /** Present when the sheet prints no size tags and its marks ("D1") are sized by an opening schedule: how many marks were read (every tag counted here is one). */
          fromSchedule: z.number().int().positive().optional(),
          /** Present when the sheet's tags are a drawing office's shorthand ("21-24SD": height and width in decimetres, then a type): how many were read (every tag counted here is one). No opening is made from such a tag. */
          shorthand: z.number().int().positive().optional(),
          /** Present when bare architectural marks ("D01", "W01") were read without a size schedule: kind only, never inventing widths or heights. */
          bareMarks: z.number().int().positive().optional(),
          unmatchedWindows: z.number().int().nonnegative(),
          unmatchedDoors: z.number().int().nonnegative(),
          /** Of the unmatched tags, those that stand within reach only of openings of another width (counted by kind): not called missing, since such an opening may be theirs, read differently. */
          besideWindows: z.number().int().positive().optional(),
          besideDoors: z.number().int().positive().optional(),
          doorHeadMm: z.number().positive().nullable(),
        }).strict().optional(),
        /** The sheet's own overall dimension strings checked against the walls' overall size: how many strings were read and which agree. Only agreement confirms the scale; none agreeing says nothing. */
        dimensionCheck: z.object({
          page: z.number().int().min(1).max(2000),
          checked: z.number().int().positive().max(200),
          agree: z.array(z.object({
            axis: z.enum(["width", "depth"]),
            modelMm: z.number().int().positive(),
            sheetMm: z.number().int().positive(),
            text: z.string().min(1).max(40),
          }).strict()).max(2),
        }).strict().optional(),
        excludedRegularArray: z.number().int().nonnegative().optional(),
        wallHeightM: z.number().positive().optional(),
        thicknessMm: z.object({
          min: z.number().positive().nullable(),
          median: z.number().positive().nullable(),
          max: z.number().positive().nullable(),
        }).strict().optional(),
        /** Explicit timber wall framing spec printed on the drawing set (e.g. '90 x 45 MGP10'). */
        wallSchedule: z.object({
          studSize: z.enum(["90x45", "70x35"]),
          thicknessMm: z.number().positive(),
          text: z.string().min(1).max(120),
          page: z.number().int().min(1).max(2000).optional(),
        }).strict().optional(),
        /** #163: Total wall openings listed in the drawing set's Door & Window Schedule for count reconciliation against traced openings. */
        openingSchedule: z.object({
          total: z.number().int().positive(),
          doors: z.number().int().nonnegative(),
          windows: z.number().int().nonnegative(),
          page: z.number().int().min(1).max(1000).optional(),
        }).strict().optional(),
        readMode: z.enum(["poche", "outline", "shape", "stroke", "tinted", "thick"]).optional(),
        /** Set only when the plan is drawn tilted on the sheet: how many degrees off square it is. The sheet was turned back to square to be read, so the model is square. */
        tiltDeg: z.number().finite().min(-45).max(45).optional(),
        /** Walls drawn at another angle than the plan's own, read by turning the sheet back by that angle (counted in `wallRuns` too), and the angles in degrees. */
        angledWalls: z.number().int().positive().optional(),
        angles: z.array(z.number().finite().min(-45).max(45)).min(1).max(3).optional(),
        calibration: z.object({
          mmPerPt: z.number().positive(),
          value: z.string().min(1).max(100).nullable(),
          verified: z.boolean(),
          source: z.string().min(1).max(100),
        }).strict().optional(),
        roofFaces: z.number().int().nonnegative(),
        roofForm: z.enum(["hip", "gable", "skillion"]).nullable().optional(),
        roofFormEvidence: z.enum(["inferred", "dimensioned", "ambiguous"]).nullable().optional(),
        roofPitchDeg: z.number().finite().min(5).max(60).nullable().optional(),
        roofPitchRatio: z.string().regex(/^\d{1,2}(?:\.\d+)?:12$/).nullable().optional(),
        roofPitchEvidence: z.enum(["inferred", "dimensioned", "ambiguous"]).nullable().optional(),
        objects: z.number().int().positive(),
        visibleNamedRooms: z.number().int().nonnegative(),
        method: z.string().max(300),
        status: z.string().max(100),
      })
      .strict(),
  })
  .strict();

export type SourceBuilding = z.infer<typeof sceneSchema>;
export type BuildingPart = SourceBuilding["objects"][number];

export function parseSourceBuilding(input: unknown): SourceBuilding {
  const scene = sceneSchema.parse(input),
    ids = new Set<string>(),
    sheets = new Map(scene.sourceSheets.map((s) => [s.page, s]));
  if (
    sheets.size !== scene.sourceSheets.length ||
    scene.sourceSheets.some((s) => s.page > scene.source.pageCount)
  )
    throw Error("Source sheet identity is inconsistent.");
  if (
    scene.bounds.min.some((v, i) => v >= scene.bounds.max[i]) ||
    scene.summary.objects !== scene.objects.length
  )
    throw Error("Scene bounds or object count is inconsistent.");
  if (
    scene.floorElevations &&
    (scene.floorElevations.upper <= scene.floorElevations.ground ||
      scene.floorElevations.ground < scene.bounds.min[1] ||
      scene.floorElevations.upper > scene.bounds.max[1])
  )
    throw Error("Floor elevations are outside the source building.");
  let coordinates = 0;
  const storeys = new Map(scene.storeys?.map((s) => [s.id, s]));
  if (scene.storeys && (storeys.size !== scene.storeys.length || scene.storeys.some((s, i) =>
    s.elevation < scene.bounds.min[1] || s.elevation > scene.bounds.max[1] ||
    (i > 0 && s.elevation <= scene.storeys![i - 1].elevation))))
    throw Error("Storey identities or elevations are inconsistent.");
  for (const part of scene.objects) {
    if ((scene.storeys && !part.storey) || (part.storey && !storeys.has(part.storey)))
      throw Error("Part refers to an unavailable storey.");
    if (ids.has(part.id) || !Object.hasOwn(scene.materials, part.material))
      throw Error("Duplicate part or missing material.");
    ids.add(part.id);
    coordinates += part.positions.length;
    if (
      // Bounded at 9M floats (3M vertices) so large multi-storey commercial imports render in Rich 3D while staying safe against DoS.
      coordinates > 9000000 ||
      part.positions.length % 3 ||
      part.indices.length % 3 ||
      part.indices.some((i) => i >= part.positions.length / 3)
    )
      throw Error("Invalid or oversized triangle mesh.");
    if (
      part.positions.some(
        (v, i) => v < scene.bounds.min[i % 3] - 0.01 || v > scene.bounds.max[i % 3] + 0.01,
      )
    )
      throw Error("Part exceeds declared scene bounds.");
    for (const ref of part.sourceRefs) {
      const sheet = sheets.get(ref.page);
      if (!sheet) throw Error("Part refers to an unavailable source sheet.");
      const [l, t, r, b] = ref.region;
      if (l < 0 || t < 0 || r <= l || b <= t || r > sheet.width || b > sheet.height)
        throw Error("Source region is outside the original sheet.");
      if (ref.trace?.some(([x, y]) => x < 0 || y < 0 || x > sheet.width || y > sheet.height))
        throw Error("Source trace is outside the original sheet.");
    }
  }
  return scene;
}

export function buildingPartOnFloor(part: BuildingPart, floor: string): boolean {
  if (floor === "all") return true;
  if (part.storey) return part.storey === floor;
  if (floor === "ground") return part.level !== "upper" && part.level !== "roof";
  if (floor === "upper") return part.level !== "ground";
  return false;
}

export async function sourceBytesMatch(
  scene: SourceBuilding,
  bytes: Uint8Array,
  declaredSha256: string,
): Promise<boolean> {
  if (
    !bytes.byteLength ||
    bytes.byteLength > 100 * 1024 * 1024 ||
    declaredSha256 !== scene.source.sha256
  )
    return false;
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer);
  return (
    Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("") ===
    scene.source.sha256
  );
}

export async function fetchBuildingBytes(
  url: string,
  limit: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error(`Source asset could not be loaded (${response.status}).`);
  if (Number(response.headers.get("content-length")) > limit)
    throw Error("Source asset exceeds the supported size.");
  const reader = response.body?.getReader();
  if (!reader) throw Error("Source asset stream is unavailable.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.length;
      if (length > limit) throw Error("Source asset exceeds the supported size.");
      chunks.push(next.value);
    }
  } catch (error) {
    await reader.cancel();
    throw error;
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}
