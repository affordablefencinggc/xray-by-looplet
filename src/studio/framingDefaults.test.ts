import assert from "node:assert/strict";
import test from "node:test";
import {
  FRAMING_DEFAULTS_STORAGE_KEY,
  LEGACY_FRAMING_DEFAULTS_STORAGE_KEY,
  FRAMING_FIELDS,
  PROJECT_FRAMING_DEFAULTS_SCHEMA,
  changedFields,
  copyLegacyFramingDefaultsToProject,
  fieldAccepts,
  hasLegacyFramingDefaults,
  hasProjectFramingDefaults,
  jacksForWidth,
  loadFramingDefaults,
  noggingRowsFor,
  openingSize,
  projectFramingDefaultsStorageKey,
  researchedFramingDefaults,
  sanitizeFramingDefaults,
  saveFramingDefaults,
  type StorageLike,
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

test("the fixed framing rules remain true in baseline, validation and sanitization", () => {
  const source = Object.fromEntries(FRAMING_FIELDS.map((f) => [f.key, f.provenance]));
  assert.equal(source.studSize, "your-rule");
  assert.equal(source.cornerStuds, "your-rule");
  assert.equal(source.windowJacks, "your-rule");
  assert.equal(source.wideJacks, "your-rule");
  assert.equal(source.maxNoggingGapM, "researched");
  for (const key of ["wallHeightM", "doorWidthM", "windowWidthM", "windowSillM", "joinToleranceM", "junctionStuds"]) assert.equal(source[key], "assumed", `${key} has no source and says so`);
  const d = researchedFramingDefaults();
  assert.equal(d.doubleTopPlate, true);
  assert.equal(d.staggerStuds, true);
  assert.equal(d.staggerNoggings, true);
  assert.equal(fieldAccepts("doubleTopPlate", false), false, "the ribbon plate cannot be switched off");
  assert.equal(fieldAccepts("staggerStuds", false), false, "the stud rows cannot be switched off");
  assert.equal(fieldAccepts("staggerNoggings", false), false, "staggering cannot be switched off");
  const sanitized = sanitizeFramingDefaults({ doubleTopPlate: false, staggerStuds: false, staggerNoggings: false }).values;
  assert.equal(sanitized.doubleTopPlate, true);
  assert.equal(sanitized.staggerStuds, true);
  assert.equal(sanitized.staggerNoggings, true);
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
  assert.equal(values.doubleTopPlate, true, "a string cannot disable the ribbon plate");
  assert.deepEqual(problems.map((p) => p.key).sort(), ["doorJacks", "studSize"]);
  assert.ok(!("extra" in values));
  for (const bad of [null, undefined, 4, "x", [1, 2]]) assert.deepEqual(sanitizeFramingDefaults(bad).values, researchedFramingDefaults());
  assert.equal(fieldAccepts("wallHeightM", Number.NaN), false);
  assert.equal(fieldAccepts("wallHeightM", 7), false);
  assert.equal(fieldAccepts("wallHeightM", 1.79), false);
  assert.equal(fieldAccepts("noggingRows", 2.5), false, "rows are whole numbers");
});

test("project profile keys are unique and saved profiles contain only one project's adjustable choices", () => {
  const storage = memory();
  const projectId = "project/A:alpha";
  const key = projectFramingDefaultsStorageKey(projectId);
  assert.equal(key, "xray:framing-defaults:v3:project%2FA%3Aalpha");
  assert.notEqual(key, projectFramingDefaultsStorageKey("project-A:alpha"));
  assert.throws(() => projectFramingDefaultsStorageKey(""));

  const edited = { ...researchedFramingDefaults(), wallHeightM: 2.7, windowSillM: 1.05, studSize: "70x35" as const, doubleTopPlate: false, staggerNoggings: false };
  assert.equal(saveFramingDefaults(projectId, edited, storage), true);
  assert.deepEqual(JSON.parse(storage.values.get(key)!), {
    schema: PROJECT_FRAMING_DEFAULTS_SCHEMA,
    projectId,
    values: {
      wallHeightM: 2.7,
      studSize: "70x35",
      windowSillM: 1.05,
      doubleTopPlate: true,
      staggerStuds: true,
      staggerNoggings: true,
    },
  });
  const loaded = loadFramingDefaults(projectId, storage);
  assert.deepEqual(loaded.values, { ...edited, doubleTopPlate: true, staggerStuds: true, staggerNoggings: true });
  assert.deepEqual(loaded.problems, []);
  assert.deepEqual(changedFields(loaded.values).sort(), ["studSize", "wallHeightM", "windowSillM"]);
  assert.equal(hasProjectFramingDefaults(projectId, storage), true);
});

test("a framing change in Project A cannot appear in Project B", () => {
  const storage = memory();
  const projectA = "project-a";
  const projectB = "project-b";
  const aValues = { ...researchedFramingDefaults(), wallHeightM: 2.7, doorJacks: 2 };

  assert.equal(saveFramingDefaults(projectA, aValues, storage), true);
  assert.equal(loadFramingDefaults(projectA, storage).values.wallHeightM, 2.7);
  const b = loadFramingDefaults(projectB, storage);
  assert.equal(b.values.wallHeightM, 2.4, "B receives the researched baseline, never A's profile");
  assert.equal(b.values.doorJacks, 1);
  assert.equal(storage.values.has(projectFramingDefaultsStorageKey(projectB)), false, "opening B does not create or copy a profile");
  assert.equal(hasProjectFramingDefaults(projectB, storage), false);
});

test("a former device-wide profile is retained but never silently copied into a project", () => {
  const legacy = JSON.stringify({ wallHeightM: 2.7, studSize: "70x35", doubleTopPlate: false, staggerStuds: false, staggerNoggings: false });
  const storage = memory({ [FRAMING_DEFAULTS_STORAGE_KEY]: legacy });
  const projectA = "project-a";
  const projectB = "project-b";

  assert.equal(hasLegacyFramingDefaults(storage), true);
  assert.equal(loadFramingDefaults(projectA, storage).values.wallHeightM, 2.4, "legacy settings are not used merely by opening A");
  assert.equal(loadFramingDefaults(projectB, storage).values.studSize, "90x45", "legacy settings are not used merely by opening B");
  assert.equal(storage.values.get(FRAMING_DEFAULTS_STORAGE_KEY), legacy, "the old backup is untouched");
  assert.equal(storage.values.has(projectFramingDefaultsStorageKey(projectA)), false);

  const copied = copyLegacyFramingDefaultsToProject(projectA, storage);
  assert.equal(copied.copied, true);
  assert.equal(copied.sourceKey, FRAMING_DEFAULTS_STORAGE_KEY);
  assert.equal(copied.values.wallHeightM, 2.7);
  assert.equal(copied.values.studSize, "70x35");
  assert.equal(copied.values.doubleTopPlate, true);
  assert.equal(copied.values.staggerStuds, true);
  assert.equal(copied.values.staggerNoggings, true);
  assert.equal(storage.values.get(FRAMING_DEFAULTS_STORAGE_KEY), legacy, "an explicit copy still preserves the legacy backup");
  assert.equal(loadFramingDefaults(projectB, storage).values.wallHeightM, 2.4, "copying into A leaves B at its own baseline");
});

test("a readable v1 backup may be explicitly copied when v2 is corrupt, without deleting either backup", () => {
  const corruptV2 = "{not json";
  const v1 = JSON.stringify({ wallHeightM: 2.7, doubleTopPlate: false, staggerNoggings: false });
  const storage = memory({ [FRAMING_DEFAULTS_STORAGE_KEY]: corruptV2, [LEGACY_FRAMING_DEFAULTS_STORAGE_KEY]: v1 });
  const copied = copyLegacyFramingDefaultsToProject("project-a", storage);
  assert.equal(copied.copied, true);
  assert.equal(copied.sourceKey, LEGACY_FRAMING_DEFAULTS_STORAGE_KEY);
  assert.equal(copied.values.wallHeightM, 2.7);
  assert.equal(copied.values.doubleTopPlate, true);
  assert.equal(copied.values.staggerNoggings, true);
  assert.equal(storage.values.get(FRAMING_DEFAULTS_STORAGE_KEY), corruptV2);
  assert.equal(storage.values.get(LEGACY_FRAMING_DEFAULTS_STORAGE_KEY), v1);
});

test("a malformed or mismatched project record cannot leak values across the project boundary", () => {
  const projectA = "project-a";
  const wrongRecord = JSON.stringify({
    schema: PROJECT_FRAMING_DEFAULTS_SCHEMA,
    projectId: "project-b",
    values: { wallHeightM: 2.7, doubleTopPlate: false, staggerStuds: false, staggerNoggings: false },
  });
  const storage = memory({ [projectFramingDefaultsStorageKey(projectA)]: wrongRecord });
  const loaded = loadFramingDefaults(projectA, storage);
  assert.equal(loaded.values.wallHeightM, 2.4);
  assert.equal(loaded.values.doubleTopPlate, true);
  assert.equal(loaded.problems.length, 1);
  assert.equal(storage.values.get(projectFramingDefaultsStorageKey(projectA)), wrongRecord, "a read never mutates a suspect record");
  assert.equal(hasProjectFramingDefaults(projectA, storage), true, "legacy copy cannot overwrite a suspect project record");

  const staleFixedRules = memory({
    [projectFramingDefaultsStorageKey(projectA)]: JSON.stringify({
      schema: PROJECT_FRAMING_DEFAULTS_SCHEMA,
      projectId: projectA,
      values: { wallHeightM: 2.7, doubleTopPlate: false, staggerStuds: false, staggerNoggings: false },
    }),
  });
  const normalized = loadFramingDefaults(projectA, staleFixedRules).values;
  assert.equal(normalized.wallHeightM, 2.7);
  assert.equal(normalized.doubleTopPlate, true);
  assert.equal(normalized.staggerStuds, true);
  assert.equal(normalized.staggerNoggings, true);
});

test("a damaged store, missing store or throwing store never stops the app or falls back to legacy values", () => {
  const project = "project-a";
  const corrupt = memory({ [projectFramingDefaultsStorageKey(project)]: "{not json", [FRAMING_DEFAULTS_STORAGE_KEY]: JSON.stringify({ wallHeightM: 2.7 }) });
  assert.deepEqual(loadFramingDefaults(project, corrupt).values, researchedFramingDefaults());
  assert.equal(loadFramingDefaults(project, corrupt).problems.length, 1);
  assert.equal(storageValue(corrupt, FRAMING_DEFAULTS_STORAGE_KEY), JSON.stringify({ wallHeightM: 2.7 }), "corrupt v3 must not fall back to global v2");
  assert.deepEqual(loadFramingDefaults(project, null).values, researchedFramingDefaults());
  const throwing: StorageLike = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("full"); }, removeItem: () => { throw new Error("blocked"); } };
  assert.deepEqual(loadFramingDefaults(project, throwing).values, researchedFramingDefaults());
  assert.equal(saveFramingDefaults(project, { ...researchedFramingDefaults(), wallHeightM: 3 }, throwing), false);
  assert.equal(saveFramingDefaults(project, researchedFramingDefaults(), null), false);
  assert.equal(copyLegacyFramingDefaultsToProject(project, throwing).copied, false);
});

function storageValue(storage: StorageLike, key: string): string | null {
  return storage.getItem(key);
}

// B-12 / B-13: the live framing store used to keep its own copy of the project's choices and write all of them from it, so a window whose copy was stale put its older
// values over the other window's change (the storage listener only exists while the Framing settings are open), and a refused write was swallowed so the field
// snapped back with no explanation.
test("the framing store re-reads before it writes, and says in words why a change was refused", async () => {
  const values = new Map<string, string>();
  let full = false;
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { if (full) throw new DOMException("Failed to execute 'setItem' on 'Storage': Setting the value of '" + key + "' exceeded the quota.", "QuotaExceededError"); values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage, addEventListener() {}, removeEventListener() {} } });
  const { useStudio } = await import("./store.ts");
  const store = await import("./framingDefaultsStore.ts");
  const projectId = useStudio.getState().job.id;
  const key = projectFramingDefaultsStorageKey(projectId);
  const baseline = researchedFramingDefaults();

  assert.equal(store.setFramingDefault("wallHeightM", 2.7), true);
  assert.equal(JSON.parse(values.get(key)!).values.wallHeightM, 2.7);
  // Another window saves a different choice. This window never heard (no event): its next change must still keep it.
  const theirs = JSON.parse(values.get(key)!);
  theirs.values.maxNoggingGapM = 1.1;
  values.set(key, JSON.stringify(theirs));
  assert.equal(store.setFramingDefault("studSize", (baseline.studSize === "90x45" ? "70x35" : "90x45") as never), true);
  const stored = JSON.parse(values.get(key)!).values;
  assert.equal(stored.maxNoggingGapM, 1.1, "the other window's choice survives this window's change");
  assert.equal(stored.wallHeightM, 2.7);
  assert.equal(store.getFramingDefaults().maxNoggingGapM, 1.1, "and this window now shows it");

  // A full browser refuses the change; the control keeps the stored value and the person is told why.
  const before = values.get(key);
  full = true;
  assert.equal(store.setFramingDefault("wallHeightM", 3.1), false);
  assert.equal(values.get(key), before, "the stored choices are exactly as they were");
  assert.equal(store.getFramingDefaults().wallHeightM, 2.7);
  const message = store.getFramingSaveError();
  assert.ok(message && message.includes("This browser's storage is full"), String(message));
  assert.ok(!/setItem|Failed to execute|exceeded the quota/.test(message!), message!);
  full = false;
  assert.equal(store.setFramingDefault("wallHeightM", 3.1), true);
  assert.equal(store.getFramingSaveError(), null, "a change that is stored clears the message");
});
