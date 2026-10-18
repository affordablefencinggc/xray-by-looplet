import assert from "node:assert/strict";
import test from "node:test";
import {
  FRAMING_DEFAULTS_STORAGE_KEY, LEGACY_FRAMING_DEFAULTS_STORAGE_KEY, FRAMING_FIELDS, changedFields, fieldAccepts, jacksForWidth, loadFramingDefaults, noggingRowsFor, openingSize,
  researchedFramingDefaults, sanitizeFramingDefaults, saveFramingDefaults, type StorageLike,
} from "./framingDefaults.ts";

function memory(initial: Record<string, string> = {}): StorageLike & { values: Map<string, string> } {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
}

test("every default has a field entry, a source and a value its own field accepts", () => {
  const defaults = researchedFramingDefaults();
  assert.deepEqual([...FRAMING_FIELDS.map((f) => f.key)].sort(), Object.keys(defaults).sort(), "the table and the defaults list the same fields");
  assert.equal(new Set(FRAMING_FIELDS.map((f) => f.key)).size, FRAMING_FIELDS.length, "no field twice");
  for (const field of FRAMING_FIELDS) {
    assert.ok(field.basis.length > 20, `${field.key} says where it came from`);
    assert.ok(["your-rule", "researched", "assumed"].includes(field.provenance));
    assert.ok(fieldAccepts(field.key, defaults[field.key]), `${field.key} = ${String(defaults[field.key])} is inside its own limits`);
  }
});

test("the rules the builder stated are marked as his, and nothing unsourced is marked researched", () => {
  const source = Object.fromEntries(FRAMING_FIELDS.map((f) => [f.key, f.provenance]));
  assert.equal(source.studSize, "your-rule");        // 90 mm at 600, 70 mm at 450
  assert.equal(source.cornerStuds, "your-rule");     // 2 at every corner
  assert.equal(source.windowJacks, "your-rule");     // doubled jack studs
  assert.equal(source.wideJacks, "your-rule");       // tripled for carport-size openings
  assert.equal(source.maxNoggingGapM, "researched"); // 1350 mm, Pekaj
  for (const key of ["wallHeightM", "doorWidthM", "windowWidthM", "windowSillM", "joinToleranceM", "junctionStuds"]) assert.equal(source[key], "assumed", `${key} has no source and says so`);
  const d = researchedFramingDefaults();
  assert.equal(d.studSize, "90x45");
  assert.equal(d.doubleTopPlate, true);
  assert.equal(d.staggerStuds, true);
  assert.equal(d.staggerNoggings, true);
  assert.equal(source.doubleTopPlate, "your-rule");
  assert.equal(source.staggerStuds, "your-rule");
  assert.equal(source.staggerNoggings, "your-rule");
  assert.equal(fieldAccepts("doubleTopPlate", false), false, "the ribbon plate cannot be switched off");
  assert.equal(fieldAccepts("staggerStuds", false), false, "the stud rows cannot be switched off");
  assert.equal(fieldAccepts("staggerNoggings", false), false, "staggering cannot be switched off");
  assert.equal(d.cornerStuds, 2);
  assert.equal(d.maxNoggingGapM, 1.35);
});

test("noggin rows come from the largest allowed gap, rounding the number of gaps UP", () => {
  const auto = { noggingRowsAuto: true, noggingRows: 3, maxNoggingGapM: 1.35 };
  const rows = (h: number) => noggingRowsFor(h, auto);
  assert.equal(rows(1.8), 1, "1.8 m is 2 gaps of 0.9 m");
  assert.equal(rows(2.4), 1);
  assert.equal(rows(2.7), 1, "2.7 m is exactly 2 gaps of 1.35 m");
  assert.equal(rows(2.71), 2, "a hair over 2 gaps needs a third gap, so a second row");
  assert.equal(rows(4.05), 2);
  assert.equal(rows(4.06), 3);
  assert.equal(rows(6), 4, "the engine allows at most 4");
  assert.equal(noggingRowsFor(2.4, { ...auto, noggingRowsAuto: false }), 3, "by hand, the person's number is used");
  assert.equal(noggingRowsFor(1.8, { ...auto, maxNoggingGapM: 3 }), 0, "a wall shorter than the gap needs no row");
});

test("an opening starts at its kind's size; a window as wide as the threshold gets three jack studs", () => {
  const d = researchedFramingDefaults();
  assert.deepEqual(openingSize("door", d), { widthM: 0.87, headM: 2.1, sillM: 0, jacksPerSide: 1 });
  assert.deepEqual(openingSize("window", d), { widthM: 1.2, headM: 2.1, sillM: 0.9, jacksPerSide: 2 });
  assert.deepEqual(openingSize("wide", d), { widthM: 3, headM: 2.1, sillM: 0, jacksPerSide: 3 });
  assert.equal(jacksForWidth("window", 1.79, d), 2);
  assert.equal(jacksForWidth("window", 1.8, d), 3);
  assert.equal(jacksForWidth("window", 2.4, d), 3);
  assert.equal(jacksForWidth("door", 2.4, d), 1, "doors keep their own count");
  assert.equal(openingSize("window", { ...d, windowWidthM: 2.1 }).jacksPerSide, 3, "a wider default window is tripled automatically");
});

test("an unusable saved field falls back on its own and the rest is kept", () => {
  const { values, problems } = sanitizeFramingDefaults({ wallHeightM: 2.7, studSize: "100x50", doorJacks: 7, windowSillM: 1.0, extra: "ignored", doubleTopPlate: "yes" });
  assert.equal(values.wallHeightM, 2.7);
  assert.equal(values.windowSillM, 1.0);
  assert.equal(values.studSize, "90x45", "an unknown stud size is refused");
  assert.equal(values.doorJacks, 1, "7 jack studs a side is outside the limit");
  assert.equal(values.doubleTopPlate, true, "a string is not a yes or no, so the always-ribbon-plate rule remains active");
  assert.deepEqual(problems.map((p) => p.key).sort(), ["doorJacks", "studSize"]);
  assert.ok(!("extra" in values));
  for (const bad of [null, undefined, 4, "x", [1, 2]]) assert.deepEqual(sanitizeFramingDefaults(bad).values, researchedFramingDefaults());
  assert.equal(fieldAccepts("wallHeightM", Number.NaN), false);
  assert.equal(fieldAccepts("wallHeightM", 7), false);
  assert.equal(fieldAccepts("wallHeightM", 1.79), false);
  assert.equal(fieldAccepts("noggingRows", 2.5), false, "rows are whole numbers");
});

test("fixed framing rules are saved by default, and adjustable values survive a reload", () => {
  const storage = memory();
  const d = researchedFramingDefaults();
  assert.equal(saveFramingDefaults(d, storage), true);
  assert.deepEqual(JSON.parse(storage.values.get(FRAMING_DEFAULTS_STORAGE_KEY)!), { doubleTopPlate: true, staggerStuds: true, staggerNoggings: true });
  const edited = { ...d, wallHeightM: 2.7, windowSillM: 1.05, studSize: "70x35" as const, doubleTopPlate: false, staggerNoggings: false };
  assert.equal(saveFramingDefaults(edited, storage), true);
  assert.deepEqual(JSON.parse(storage.values.get(FRAMING_DEFAULTS_STORAGE_KEY)!), {
    wallHeightM: 2.7, studSize: "70x35", windowSillM: 1.05, doubleTopPlate: true, staggerStuds: true, staggerNoggings: true,
  });
  const loaded = loadFramingDefaults(storage);
  assert.deepEqual(loaded.values, { ...edited, doubleTopPlate: true, staggerStuds: true, staggerNoggings: true });
  assert.deepEqual(loaded.problems, []);
  assert.deepEqual(changedFields(loaded.values).sort(), ["studSize", "wallHeightM", "windowSillM"]);
  assert.deepEqual(changedFields(d), []);
});

test("loading a fresh settings store persists fixed framing rules before the first preference edit", () => {
  const storage = memory();
  const loaded = loadFramingDefaults(storage);
  assert.equal(loaded.values.doubleTopPlate, true);
  assert.equal(loaded.values.staggerStuds, true);
  assert.equal(loaded.values.staggerNoggings, true);
  assert.deepEqual(JSON.parse(storage.values.get(FRAMING_DEFAULTS_STORAGE_KEY)!), {
    doubleTopPlate: true,
    staggerStuds: true,
    staggerNoggings: true,
  });
});

test("migrating a v1 save preserves other choices and upgrades old framing flags to the user's rules", () => {
  const storage = memory({
    [LEGACY_FRAMING_DEFAULTS_STORAGE_KEY]: JSON.stringify({ wallHeightM: 2.7, studSize: "70x35", doubleTopPlate: false, staggerNoggings: false }),
  });
  const loaded = loadFramingDefaults(storage);
  assert.equal(loaded.values.wallHeightM, 2.7);
  assert.equal(loaded.values.studSize, "70x35");
  assert.equal(loaded.values.doubleTopPlate, true);
  assert.equal(loaded.values.staggerStuds, true);
  assert.equal(loaded.values.staggerNoggings, true, "the new user rule is added during migration");
  assert.deepEqual(loaded.problems, []);
  assert.equal(storage.values.has(LEGACY_FRAMING_DEFAULTS_STORAGE_KEY), false, "the legacy save is removed after migration");
  assert.deepEqual(JSON.parse(storage.values.get(FRAMING_DEFAULTS_STORAGE_KEY)!), {
    wallHeightM: 2.7, studSize: "70x35", doubleTopPlate: true, staggerStuds: true, staggerNoggings: true,
  });
});

test("a stale or malformed v2 save cannot switch either fixed framing rule off", () => {
  for (const stored of [
    { doubleTopPlate: false, staggerStuds: false, staggerNoggings: false, wallHeightM: 2.7 },
    { doubleTopPlate: "false", staggerStuds: null, staggerNoggings: null, wallHeightM: 2.7 },
  ]) {
    const storage = memory({ [FRAMING_DEFAULTS_STORAGE_KEY]: JSON.stringify(stored) });
    const loaded = loadFramingDefaults(storage);
    assert.equal(loaded.values.doubleTopPlate, true);
    assert.equal(loaded.values.staggerStuds, true);
    assert.equal(loaded.values.staggerNoggings, true);
    assert.deepEqual(JSON.parse(storage.values.get(FRAMING_DEFAULTS_STORAGE_KEY)!), {
      wallHeightM: 2.7, doubleTopPlate: true, staggerStuds: true, staggerNoggings: true,
    });
  }
});

test("a damaged save, a missing store or a store that throws never stops the app", () => {
  assert.deepEqual(loadFramingDefaults(memory({ [FRAMING_DEFAULTS_STORAGE_KEY]: "{not json" })).values, researchedFramingDefaults());
  assert.equal(loadFramingDefaults(memory({ [FRAMING_DEFAULTS_STORAGE_KEY]: "{not json" })).problems.length, 1);
  assert.deepEqual(loadFramingDefaults(null).values, researchedFramingDefaults());
  const throwing: StorageLike = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("full"); }, removeItem: () => { throw new Error("blocked"); } };
  assert.deepEqual(loadFramingDefaults(throwing).values, researchedFramingDefaults());
  assert.equal(saveFramingDefaults({ ...researchedFramingDefaults(), wallHeightM: 3 }, throwing), false);
  assert.equal(saveFramingDefaults(researchedFramingDefaults(), null), false);
  assert.equal(FRAMING_DEFAULTS_STORAGE_KEY, "xray.framing-defaults.v2");
  assert.equal(LEGACY_FRAMING_DEFAULTS_STORAGE_KEY, "xray.framing-defaults.v1");
});
