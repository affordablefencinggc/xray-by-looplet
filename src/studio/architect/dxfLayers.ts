import { DEFAULT_LAYER_NAME, MAX_DRAWING_LAYERS, MAX_LAYER_NAME, defaultLayer, type DrawingLayer } from "./drawingLayers.ts";
import type { ArchitectProject } from "./model.ts";

/**
 * C-06: drawing layers in a DXF file.
 *
 * Out: a design that has a layer table writes one DXF layer for each of its layers, under the layer's name, and every object goes on the layer it is on. A hidden layer is written frozen (its objects
 * are still in the file: hiding is a view, not a deletion) and a locked layer is written locked. A design without a layer table is written as it always was: one `LEVEL_<level name>` layer per level.
 *
 * In (a file that is not X-Ray's own unchanged drawing): each line, polyline, circle and arc is put on a layer of its DXF layer's name. "0", "General" and X-Ray's own `LEVEL_` layers are the default
 * layer; any other name becomes a layer of that name, with the frozen or switched off state read as hidden and the locked state as locked. A layer that holds none of the imported objects is not made.
 */

// ---- out ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------

/** A DXF layer name may not contain these (AutoCAD refuses them), nor control characters. */
const FORBIDDEN = /[<>/\\":;?*|,=`]|\p{Cc}/gu;
export const dxfSafeName = (name: string): string => name.replace(FORBIDDEN, "_").trim() || "_";

/**
 * The DXF layer name of each drawing layer, by layer id, or null for a design without a layer table (which keeps its LEVEL_ layers). Names are made safe for a CAD reader and kept apart from
 * each other without regard to case ("0" is CAD's own default layer, so no layer takes it; `LEVEL_` is X-Ray's own prefix, so no layer starts with it).
 */
export function dxfLayerNames(p: Pick<ArchitectProject, "drawingLayers">): Map<string, string> | null {
  if (!p.drawingLayers) return null;
  const unique = uniqueSafeNames(p.drawingLayers.map((l) => l.name), { reserved: ["0"], escapeLevel: true });
  return new Map(p.drawingLayers.map((l, i) => [l.id, unique[i]!]));
}

/** Names a CAD reader accepts, each different from the others without regard to case (a repeat gets _2, _3, ...). `reserved` names are never taken; `escapeLevel` keeps X-Ray's own LEVEL_ prefix to itself. */
export function uniqueSafeNames(names: readonly string[], options: { reserved?: readonly string[]; escapeLevel?: boolean } = {}): string[] {
  const used = new Set((options.reserved ?? []).map((n) => n.toLowerCase()));
  return names.map((raw) => {
    const safe = dxfSafeName(raw), base = options.escapeLevel && /^LEVEL_/i.test(safe) ? "_" + safe : safe;
    let name = base, n = 1;
    while (used.has(name.toLowerCase())) name = `${base}_${++n}`;
    used.add(name.toLowerCase());
    return name;
  });
}

/** One record of the DXF layer table as it is written: group 70 is 1 when frozen and 4 when locked, group 62 is the colour (7, white or black). */
export type DxfLayerOut = { name: string; flags: number; colour: number };
export const FROZEN = 1;
export const LOCKED = 4;

/** The layer table to write: the design's layers, or one `LEVEL_` layer per level when it has none. */
export function dxfLayerTable(p: ArchitectProject, names: Map<string, string> | null): DxfLayerOut[] {
  if (names && p.drawingLayers) return p.drawingLayers.map((l) => ({ name: names.get(l.id)!, flags: (l.visible ? 0 : FROZEN) | (l.locked ? LOCKED : 0), colour: 7 }));
  return [...new Set(p.levels.map((l) => "LEVEL_" + l.name.replace(/[^a-z0-9_-]/gi, "_")))].map((name) => ({ name, flags: 0, colour: 7 }));
}

/** The design with every layer shown, so that what is on a hidden layer is still written to the file. (Without a hidden layer it is the design itself.) */
export function withEveryLayerShown(p: ArchitectProject): ArchitectProject {
  return p.drawingLayers?.some((l) => !l.visible) ? { ...p, drawingLayers: p.drawingLayers.map((l) => ({ ...l, visible: true })) } : p;
}

// ---- in ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------

/** What the file's layer table says about one layer. */
export type DxfLayerRecord = { name: string; hidden: boolean; locked: boolean };

/**
 * The layer table of a DXF file, read from its text: the name (group 2), whether it is frozen (group 70, bit 1 or 2) or switched off (a negative colour, group 62), and whether it is locked
 * (group 70, bit 4). The parser the geometry goes through does not report the locked state, so the table is read here.
 */
export function readDxfLayerTable(text: string): DxfLayerRecord[] {
  const rows = text.split(/\r\n|\r|\n/), out: DxfLayerRecord[] = [];
  let inTable = false, tableNext = false, current: { name?: string; flags: number; colour: number } | null = null;
  const finish = () => {
    if (current?.name !== undefined) out.push({ name: current.name, hidden: (current.flags & 3) !== 0 || current.colour < 0, locked: (current.flags & LOCKED) !== 0 });
    current = null;
  };
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const code = rows[i].trim(), value = rows[i + 1].trim();
    if (tableNext) {
      inTable = code === "2" && value === "LAYER";
      tableNext = false;
      continue;
    }
    if (code === "0") {
      finish();
      if (value === "TABLE") tableNext = true;
      else if (value === "ENDTAB" || value === "ENDSEC") inTable = false;
      else if (value === "LAYER" && inTable) current = { flags: 0, colour: 7 };
      continue;
    }
    if (!inTable || !current) continue;
    if (code === "2") current.name = value;
    else if (code === "70") current.flags = Number.parseInt(value, 10) || 0;
    else if (code === "62") current.colour = Number.parseInt(value, 10) || 0;
  }
  finish();
  return out;
}

const keyOf = (name: string) => name.trim().toLowerCase();
const shortName = (name: string) => (name.trim().length > MAX_LAYER_NAME ? name.trim().slice(0, MAX_LAYER_NAME).trim() : name.trim());
const list = (names: string[]) => names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");

export type ImportedLayers = {
  /** The layer table of the imported design, or undefined when every object is on an untouched default layer (the design then has no table, as before). */
  drawingLayers: DrawingLayer[] | undefined;
  /** The layer id for an object whose DXF layer has this name; undefined for the default layer (an object on it carries no layer id). */
  layerIdFor: (dxfName: string | undefined) => string | undefined;
  warnings: string[];
};

/**
 * Map the DXF layer names of the imported objects to drawing layers. `usedNames` is the layer of each object that is imported, in file order. `ours` says the file carries an X-Ray design, whose
 * `LEVEL_` layers are the default layer. At most MAX_DRAWING_LAYERS layers are made (the default layer counts): objects of the layers that do not fit go on the default layer, and the warning says so.
 */
export function importedLayers(table: readonly DxfLayerRecord[], usedNames: readonly (string | undefined)[], ours: boolean, makeId: () => string = () => globalThis.crypto.randomUUID()): ImportedLayers {
  // Layers are told apart by their whole names, without regard to case (as CAD does); only the name a layer is given here is shortened (review finding 15: two names that agree in their first 60 characters stay two layers).
  const state = new Map(table.map((r) => [keyOf(r.name), r]));
  const isDefault = (name: string) => !name.trim() || keyOf(name) === "0" || keyOf(name) === keyOf(DEFAULT_LAYER_NAME) || (ours && /^LEVEL_/i.test(name.trim()));
  // The layers the objects use, in the order of the file's layer table (a layer the table does not list comes after them, in the order the objects use it).
  const first = new Map<string, string>(), at = new Map(table.map((r, i) => [keyOf(r.name), i]));
  for (const raw of usedNames) {
    if (raw === undefined || isDefault(raw)) continue;
    if (!first.has(keyOf(raw))) first.set(keyOf(raw), raw.trim());
  }
  const ordered = [...first.entries()].sort(([a], [b]) => (at.get(a) ?? Number.MAX_SAFE_INTEGER) - (at.get(b) ?? Number.MAX_SAFE_INTEGER));
  const room = MAX_DRAWING_LAYERS - 1, order = new Map(ordered.slice(0, room)), turnedAway = new Set(ordered.slice(room).map(([key]) => key));
  // The names given: a name that fits is kept (those first, so a short name in the file is never taken by a shortened one); a long one is cut to fit, and when that is taken it ends _2, _3 and so on, like the exporter's repeats.
  const given = new Map<string, string>(), taken = new Set([keyOf(DEFAULT_LAYER_NAME)]), shortened: string[] = [];
  for (const [key, raw] of order) if (raw.length <= MAX_LAYER_NAME) { given.set(key, raw); taken.add(key); }
  for (const [key, raw] of order) {
    if (given.has(key)) continue;
    let name = shortName(raw);
    for (let n = 2; taken.has(keyOf(name)); n++) name = shortName(raw).slice(0, MAX_LAYER_NAME - `_${n}`.length).trimEnd() + `_${n}`;
    given.set(key, name);
    taken.add(keyOf(name));
    shortened.push(`${raw} (now ${name})`);
  }
  const base = state.get(keyOf(DEFAULT_LAYER_NAME)) ?? state.get("0"), general: DrawingLayer = { ...defaultLayer(), visible: !base?.hidden, locked: base?.locked ?? false };
  const made: DrawingLayer[] = [...order.keys()].map((key) => ({ id: makeId(), name: given.get(key)!, visible: !state.get(key)?.hidden, locked: state.get(key)?.locked ?? false }));
  const byKey = new Map([...order.keys()].map((key, i) => [key, made[i]!.id]));
  const untouched = !made.length && general.visible && !general.locked;
  const warnings: string[] = [];
  const hidden = made.filter((l) => !l.visible).map((l) => l.name), locked = made.filter((l) => l.locked).map((l) => l.name);
  if (hidden.length) warnings.push(`Layers frozen or switched off in the file are hidden here: ${list(hidden)}. Show them in the Layers panel.`);
  if (locked.length) warnings.push(`Layers locked in the file are locked here: ${list(locked)}. Unlock them in the Layers panel to edit them.`);
  if (!general.visible || general.locked) warnings.push(`The ${DEFAULT_LAYER_NAME} layer (layer 0 in the file) is ${general.visible ? "locked" : "hidden"} here, as in the file.`);
  if (turnedAway.size) warnings.push(`This file uses more layers than a design can hold (${MAX_DRAWING_LAYERS}): ${turnedAway.size} ${turnedAway.size === 1 ? "layer's objects were" : "layers' objects were"} put on the ${DEFAULT_LAYER_NAME} layer.`);
  if (shortened.length) warnings.push(`Layer names are at most ${MAX_LAYER_NAME} characters, so these were shortened: ${list(shortened)}.`);
  return {
    drawingLayers: untouched ? undefined : [general, ...made],
    layerIdFor: (dxfName) => (dxfName === undefined || isDefault(dxfName) ? undefined : byKey.get(keyOf(dxfName))),
    warnings,
  };
}
