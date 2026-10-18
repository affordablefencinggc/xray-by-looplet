// The starting values for framing a wall, and who they came from. Every number the wall framing list needs that a person could reasonably want to
// change lives here, with where it came from: "your-rule" (Daniel's own rule), "researched" (found in a source, still to be checked against your supplier
// and the standard) or "assumed" (common practice, no source found). Settings > Framing shows the same table and lets a person change any of it;
// the choice is kept on this device. Nothing here is a structural design, and nothing here enters a quote.
import { STUD_SIZES, type StudSizeId } from "./wallFraming.ts";

export const FRAMING_DEFAULTS_STORAGE_KEY = "xray.framing-defaults.v2";
export const LEGACY_FRAMING_DEFAULTS_STORAGE_KEY = "xray.framing-defaults.v1";
export const FRAMING_RESEARCH_DATE = "2026-10-17";

export type Provenance = "your-rule" | "researched" | "assumed";
export type FramingGroup = "Walls" | "Corners and junctions" | "Doors" | "Windows" | "Carport and garage openings" | "Finding corners and openings";

export type FramingDefaults = {
  wallHeightM: number;
  studSize: StudSizeId;
  doubleTopPlate: boolean;
  staggerStuds: boolean;
  staggerNoggings: boolean;
  noggingRowsAuto: boolean;
  noggingRows: number;
  maxNoggingGapM: number;
  kerfM: number;
  cornerStuds: number;
  junctionStuds: number;
  doorWidthM: number;
  doorHeadM: number;
  doorJacks: number;
  windowWidthM: number;
  windowHeadM: number;
  windowSillM: number;
  windowJacks: number;
  tripleFromWidthM: number;
  wideWidthM: number;
  wideHeadM: number;
  wideJacks: number;
  joinToleranceM: number;
  markerToleranceM: number;
};

type NumberSpec = { type: "number"; min: number; max: number; step: number };
type IntegerSpec = { type: "integer"; min: number; max: number };
export type FieldSpec = {
  key: keyof FramingDefaults;
  label: string;
  unit: string;
  group: FramingGroup;
  provenance: Provenance;
  /** A hard user rule displayed in settings but not switchable off. */
  fixedByRule?: boolean;
  /** Where the value came from, in words a person can check. */
  basis: string;
  /** A small primary or industry reference for the stated framing context. */
  reference?: { label: string; href: string };
} & (NumberSpec | IntegerSpec | { type: "boolean" } | { type: "choice"; options: readonly { value: string; label: string }[] });

const PEKAJ = "https://www.pekajgroup.com.au/blog/an-estimators-guide-to-frame-take-off-in-australia";
const BUDA = "https://www.buda.com.au/blogs/news/door-frame-sizing-explained-what-you-need-to-know";

export const FRAMING_FIELDS: readonly FieldSpec[] = [
  { key: "wallHeightM", label: "Wall height", unit: "m", group: "Walls", type: "number", min: 1.8, max: 6, step: 0.05, provenance: "assumed",
    basis: "2.4 m is the usual residential stud height; the research lists 2400 and 2700 mm stock, and 2.7 m frames are also common. Set it to match the job." },
  { key: "studSize", label: "Studs", unit: "", group: "Walls", type: "choice", provenance: "your-rule",
    options: STUD_SIZES.map((entry) => ({ value: entry.id, label: `${entry.label} at ${entry.centreMm} mm centres` })),
    basis: "Your rule: 90 mm studs at 600 mm centres, 70 mm studs at 450 mm centres. Centres are maximums, never averages." },
  { key: "doubleTopPlate", label: "Ribbon plate (second top plate)", unit: "", group: "Walls", type: "boolean", provenance: "your-rule", fixedByRule: true,
    basis: "Your rule: every generated framed wall has a second, continuous top plate (ribbon plate). This is your framing rule, not a building-code check; a project drawing or qualified designer may specify a different detail for a particular wall." },
  { key: "staggerStuds", label: "Stagger studs across the wall", unit: "", group: "Walls", type: "boolean", provenance: "your-rule", fixedByRule: true,
    basis: "Your rule: generated walls use two staggered stud rows on inferred wide plates (140 mm for 90×45, 120 mm for 70×35), at the selected centres on each face. The deep timber dimension runs along the wall. This is an inferred display assembly; the drawing may not specify this build-up. It is not an acoustic, structural or code-compliance design.",
    reference: { label: "YourHome: staggered or double-stud systems must be designed and built as tested", href: "https://www.yourhome.gov.au/live-adapt/noise-control" } },
  { key: "staggerNoggings", label: "Stagger noggings around the centre line", unit: "", group: "Walls", type: "boolean", provenance: "your-rule", fixedByRule: true,
    basis: "Your rule: generated noggings alternate above and below the row centre line. This is your framing rule, not a building-code check." },
  { key: "noggingRowsAuto", label: "Choose noggin rows from the wall height", unit: "", group: "Walls", type: "boolean", provenance: "researched",
    basis: `Noggins at no more than the gap below (${PEKAJ}).` },
  { key: "maxNoggingGapM", label: "Largest gap between noggin rows", unit: "m", group: "Walls", type: "number", min: 0.3, max: 3, step: 0.05, provenance: "researched",
    basis: `1350 mm maximum vertical spacing, from an Australian framing take-off guide (${PEKAJ}); not yet checked against the standard or your supplier.` },
  { key: "noggingRows", label: "Noggin rows when set by hand", unit: "rows", group: "Walls", type: "integer", min: 0, max: 4, provenance: "assumed",
    basis: "Used only when the choice above is off." },
  { key: "kerfM", label: "Saw cut between pieces", unit: "m", group: "Walls", type: "number", min: 0, max: 0.01, step: 0.001, provenance: "assumed",
    basis: "Ignored (0) unless you set it. The cut optimiser already reports the real offcut." },

  { key: "cornerStuds", label: "Studs at every corner", unit: "studs", group: "Corners and junctions", type: "integer", min: 0, max: 6, provenance: "your-rule",
    basis: "Your rule: 2 studs at every corner. They stand beside the end stud of the wall that carries the corner. Where two walls meet, the longer one carries it, so a corner is counted once." },
  { key: "junctionStuds", label: "Extra studs where another wall joins", unit: "studs", group: "Corners and junctions", type: "integer", min: 0, max: 6, provenance: "assumed",
    basis: "Your rule asks for extra studs at a junction; the research left the number blank. 2 is assumed: one to carry the joining wall's end and one for its lining." },

  { key: "doorWidthM", label: "Door opening width", unit: "m", group: "Doors", type: "number", min: 0.5, max: 2.5, step: 0.01, provenance: "assumed",
    basis: `A standard door leaf is 820 mm wide by 2040 mm high (door heights 2040, 2050 and 2350 and widths 520 to 1020 mm are listed at ${BUDA}). 0.87 m is the 820 leaf plus a 50 mm framing allowance, an assumption.` },
  { key: "doorHeadM", label: "Door opening height", unit: "m", group: "Doors", type: "number", min: 1.8, max: 3, step: 0.01, provenance: "assumed",
    basis: "2040 mm leaf plus a 50 mm framing allowance, rounded up to 2.1 m. An assumption." },
  { key: "doorJacks", label: "Jack studs each side of a door", unit: "studs", group: "Doors", type: "integer", min: 1, max: 3, provenance: "assumed",
    basis: "One each side is assumed for a door; raise it for a heavy door." },

  { key: "windowWidthM", label: "Window opening width", unit: "m", group: "Windows", type: "number", min: 0.3, max: 6, step: 0.05, provenance: "assumed",
    basis: "1.2 m is a common window size. No source was found, so this is an assumption." },
  { key: "windowHeadM", label: "Window head height above the floor", unit: "m", group: "Windows", type: "number", min: 0.6, max: 3, step: 0.05, provenance: "assumed",
    basis: "Windows are normally headed level with the doors, so 2.1 m is assumed." },
  { key: "windowSillM", label: "Window sill height above the floor", unit: "m", group: "Windows", type: "number", min: 0.3, max: 2, step: 0.05, provenance: "assumed",
    basis: "0.9 m is a common sill height. An assumption." },
  { key: "windowJacks", label: "Jack studs each side of a window", unit: "studs", group: "Windows", type: "integer", min: 1, max: 3, provenance: "your-rule",
    basis: "Your rule: windows get doubled jack studs." },
  { key: "tripleFromWidthM", label: "Windows at least this wide get 3 jack studs each side", unit: "m", group: "Windows", type: "number", min: 0.6, max: 12, step: 0.05, provenance: "assumed",
    basis: "Your rule: bigger windows get tripled jack studs. The size is not stated; 1.8 m is assumed because it is the second step of your lintel table." },

  { key: "wideWidthM", label: "Carport or garage opening width", unit: "m", group: "Carport and garage openings", type: "number", min: 1.8, max: 12, step: 0.1, provenance: "assumed",
    basis: "3.0 m is a single carport or double-garage-door size. An assumption." },
  { key: "wideHeadM", label: "Carport or garage opening height", unit: "m", group: "Carport and garage openings", type: "number", min: 1.8, max: 3.5, step: 0.05, provenance: "assumed",
    basis: "2.1 m, level with the doors. An assumption." },
  { key: "wideJacks", label: "Jack studs each side of a wide opening", unit: "studs", group: "Carport and garage openings", type: "integer", min: 1, max: 3, provenance: "your-rule",
    basis: "Your rule: carport-size openings get tripled jack studs." },

  { key: "joinToleranceM", label: "Wall ends this close count as meeting", unit: "m", group: "Finding corners and openings", type: "number", min: 0.02, max: 1.5, step: 0.01, provenance: "assumed",
    basis: "Hand-drawn runs rarely land on exactly the same point. Two ends within this distance are treated as one corner, and an end this close to the side of another wall as a junction." },
  { key: "markerToleranceM", label: "A door or window marker this close to a wall belongs to it", unit: "m", group: "Finding corners and openings", type: "number", min: 0.05, max: 3, step: 0.05, provenance: "assumed",
    basis: "A marker is placed on the wall it is nearest to, when it is within this distance." },
] as const;

/** The values a new job starts with. Every one is also listed, with its source, in FRAMING_FIELDS. */
export function researchedFramingDefaults(): FramingDefaults {
  return {
    wallHeightM: 2.4, studSize: "90x45", doubleTopPlate: true, staggerStuds: true, staggerNoggings: true, noggingRowsAuto: true, noggingRows: 1, maxNoggingGapM: 1.35, kerfM: 0,
    cornerStuds: 2, junctionStuds: 2,
    doorWidthM: 0.87, doorHeadM: 2.1, doorJacks: 1,
    windowWidthM: 1.2, windowHeadM: 2.1, windowSillM: 0.9, windowJacks: 2, tripleFromWidthM: 1.8,
    wideWidthM: 3, wideHeadM: 2.1, wideJacks: 3,
    joinToleranceM: 0.25, markerToleranceM: 0.6,
  };
}

const SPEC = new Map(FRAMING_FIELDS.map((field) => [field.key, field]));

/** Is this one value acceptable for its field? */
export function fieldAccepts(key: keyof FramingDefaults, value: unknown): boolean {
  const spec = SPEC.get(key);
  if (!spec) return false;
  if (spec.fixedByRule) return value === true;
  switch (spec.type) {
    case "boolean": return typeof value === "boolean";
    case "choice": return typeof value === "string" && spec.options.some((option) => option.value === value);
    case "integer": return typeof value === "number" && Number.isInteger(value) && value >= spec.min && value <= spec.max;
    case "number": return typeof value === "number" && Number.isFinite(value) && value >= spec.min - 1e-9 && value <= spec.max + 1e-9;
  }
}

export type DefaultsProblem = { key: keyof FramingDefaults; message: string };

/**
 * Anything unusable (a stale save, a hand-edited file, another version) falls back to the researched value for that field alone, and is reported;
 * the rest of what the person saved is kept.
 */
export function sanitizeFramingDefaults(raw: unknown): { values: FramingDefaults; problems: DefaultsProblem[] } {
  const values = researchedFramingDefaults();
  const problems: DefaultsProblem[] = [];
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return { values, problems };
  const source = raw as Record<string, unknown>;
  for (const field of FRAMING_FIELDS) {
    if (field.fixedByRule) {
      (values as Record<string, unknown>)[field.key] = true;
      continue;
    }
    if (!(field.key in source)) continue;
    if (fieldAccepts(field.key, source[field.key])) (values as Record<string, unknown>)[field.key] = source[field.key];
    else problems.push({ key: field.key, message: `${field.label}: the saved value is not usable, so ${String(values[field.key])} is used.` });
  }
  // The door and window heads must leave room for the lintel above them, whatever the wall height is set to later; the engine says so in words if not.
  return { values, problems };
}

/** Rows of noggins for a wall: no gap taller than `maxNoggingGapM`. 2.4 m and 2.7 m walls get 1 row, up to 4.05 m get 2, and so on, to the engine's limit of 4. */
export function noggingRowsFor(heightM: number, defaults: Pick<FramingDefaults, "noggingRowsAuto" | "noggingRows" | "maxNoggingGapM">): number {
  if (!defaults.noggingRowsAuto) return defaults.noggingRows;
  const gaps = Math.ceil(heightM / defaults.maxNoggingGapM - 1e-9);          // spacings are maximums: round the number of gaps UP
  return Math.min(4, Math.max(0, gaps - 1));
}

export type OpeningKind = "door" | "window" | "wide";
export const OPENING_KINDS: readonly { kind: OpeningKind; label: string; plural: string }[] = [
  { kind: "door", label: "Door", plural: "Doors" },
  { kind: "window", label: "Window", plural: "Windows" },
  { kind: "wide", label: "Carport or garage opening", plural: "Carport and garage openings" },
];

export type OpeningSize = { widthM: number; headM: number; sillM: number; jacksPerSide: number };

/** The size an opening of this kind starts with. A window at least `tripleFromWidthM` wide gets 3 jack studs each side, as the rule says. */
export function openingSize(kind: OpeningKind, defaults: FramingDefaults): OpeningSize {
  if (kind === "door") return { widthM: defaults.doorWidthM, headM: defaults.doorHeadM, sillM: 0, jacksPerSide: defaults.doorJacks };
  if (kind === "wide") return { widthM: defaults.wideWidthM, headM: defaults.wideHeadM, sillM: 0, jacksPerSide: defaults.wideJacks };
  return {
    widthM: defaults.windowWidthM, headM: defaults.windowHeadM, sillM: defaults.windowSillM,
    jacksPerSide: defaults.windowWidthM >= defaults.tripleFromWidthM - 1e-9 ? 3 : defaults.windowJacks,
  };
}

/** Jack studs for an opening of a given width once the width is known (used when a person changes a window's width by hand). */
export function jacksForWidth(kind: OpeningKind, widthM: number, defaults: FramingDefaults): number {
  if (kind === "door") return defaults.doorJacks;
  if (kind === "wide") return defaults.wideJacks;
  return widthM >= defaults.tripleFromWidthM - 1e-9 ? 3 : defaults.windowJacks;
}

// ---- keeping the choice on this device --------------------------------------------------------------------------------------------------------------
export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function loadFramingDefaults(storage: StorageLike | null = browserStorage()): { values: FramingDefaults; problems: DefaultsProblem[] } {
  if (!storage) return sanitizeFramingDefaults(null);
  let text: string | null = null;
  let isLegacy = false;
  try {
    text = storage.getItem(FRAMING_DEFAULTS_STORAGE_KEY);
    if (!text) {
      text = storage.getItem(LEGACY_FRAMING_DEFAULTS_STORAGE_KEY);
      isLegacy = text !== null;
    }
  } catch {
    return sanitizeFramingDefaults(null);
  }
  if (!text) {
    const defaults = sanitizeFramingDefaults(null);
    // Keep the fixed framing rules explicitly present in this browser profile's
    // settings store, even when every adjustable value is still at its baseline.
    saveFramingDefaults(defaults.values, storage);
    return defaults;
  }
  try {
    const raw = JSON.parse(text) as unknown;
    const loaded = sanitizeFramingDefaults(raw);
    if (!isLegacy) {
      const stored = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
      if (stored.doubleTopPlate !== true || stored.staggerStuds !== true || stored.staggerNoggings !== true) {
        saveFramingDefaults(loaded.values, storage);
      }
      return loaded;
    }

    // The v1 baseline allowed a single top plate and did not have the stagger rules. Daniel's
    // explicit always-on rules supersede that old baseline; retain all other valid choices.
    const migrated = loaded.values;
    if (saveFramingDefaults(migrated, storage)) {
      try { storage.removeItem(LEGACY_FRAMING_DEFAULTS_STORAGE_KEY); } catch { /* the v2 save remains authoritative */ }
    }
    return { ...loaded, values: migrated };
  } catch {
    return { values: researchedFramingDefaults(), problems: [{ key: "wallHeightM", message: "The saved framing defaults could not be read, so the starting defaults are used." }] };
  }
}

export function saveFramingDefaults(values: FramingDefaults, storage: StorageLike | null = browserStorage()): boolean {
  if (!storage) return false;
  try {
    // Enforce the always-on rules even if a stale caller bypasses the field validator.
    const normalized = { ...values, doubleTopPlate: true, staggerStuds: true, staggerNoggings: true };
    const researched = researchedFramingDefaults();
    const changed = Object.fromEntries(FRAMING_FIELDS.filter((field) => normalized[field.key] !== researched[field.key]).map((field) => [field.key, normalized[field.key]]));
    // Store the fixed rules explicitly. Other baseline values remain
    // implicit so future researched defaults can still reach this device.
    storage.setItem(FRAMING_DEFAULTS_STORAGE_KEY, JSON.stringify({
      ...changed,
      doubleTopPlate: true,
      staggerStuds: true,
      staggerNoggings: true,
    }));
    // A new v2 write is authoritative even if an older tab or backup left the legacy key behind.
    storage.removeItem(LEGACY_FRAMING_DEFAULTS_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

function browserStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Which fields differ from the researched value (for the "changed" mark and the reset button). */
export function changedFields(values: FramingDefaults): (keyof FramingDefaults)[] {
  const researched = researchedFramingDefaults();
  return FRAMING_FIELDS.filter((field) => values[field.key] !== researched[field.key]).map((field) => field.key);
}

export const PROVENANCE_LABEL: Record<Provenance, string> = { "your-rule": "your rule", researched: "researched", assumed: "assumed" };
