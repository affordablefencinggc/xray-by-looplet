import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDemolitionStripOutSchedule,
  matchExistingInterface,
  type StripOutItem,
} from "./phasingLifecycle.ts";

test("PH-02: separates disposal, salvage, hazardous, and new-work lines with unit-keyed subtotals", () => {
  const items: StripOutItem[] = [
    {
      id: "d-1",
      description: "Concrete footing break-out",
      workStream: "demolition",
      category: "disposal",
      netQuantity: 10,
      unit: "m3",
      bulkingFactor: 1.35,
      allowancePerUnitAud: 120,
    },
    {
      id: "d-2",
      description: "Steel scrap cartage",
      workStream: "demolition",
      category: "disposal",
      netQuantity: 450,
      unit: "kg",
      allowancePerUnitAud: 0.4,
    },
    {
      id: "s-1",
      description: "Salvage sliding gate frames",
      workStream: "demolition",
      category: "salvage",
      netQuantity: 3,
      unit: "ea",
      allowancePerUnitAud: 150,
    },
    {
      id: "h-1",
      description: "Bonded asbestos cement sheet removal",
      workStream: "demolition",
      category: "hazardous",
      netQuantity: 18.5,
      unit: "m2",
      bulkingFactor: 1.1,
      hazmatType: "asbestos",
      allowancePerUnitAud: 160,
    },
    {
      id: "n-1",
      description: "Supply new Colorbond panels",
      workStream: "new-work",
      category: "new-supply",
      netQuantity: 25,
      unit: "m2",
      allowancePerUnitAud: 140,
    },
  ];

  const report = buildDemolitionStripOutSchedule(items);

  assert.equal(report.demolitionLines.length, 4);
  assert.equal(report.newWorkLines.length, 1);
  assert.equal(report.disposalLines.length, 2);
  assert.equal(report.salvageLines.length, 1);
  assert.equal(report.hazardousLines.length, 1);

  // Incompatible units in disposal (m3 vs kg) must never be merged
  const disposalM3 = report.unitSubtotals.find(
    (s) => s.category === "disposal" && s.unit === "m3",
  );
  const disposalKg = report.unitSubtotals.find(
    (s) => s.category === "disposal" && s.unit === "kg",
  );
  assert.ok(disposalM3);
  assert.ok(disposalKg);
  assert.equal(disposalM3.netQuantity, 10);
  assert.equal(disposalM3.bulkedQuantity, 13.5);
  assert.equal(disposalM3.allowanceAud, 1200);
  assert.equal(disposalKg.netQuantity, 450);
  assert.equal(disposalKg.bulkedQuantity, 450);
  assert.equal(disposalKg.allowanceAud, 180);

  assert.equal(report.totalsAud.disposal, 1380);
  assert.equal(report.totalsAud.salvage, 450);
  assert.equal(report.totalsAud.hazardous, 2960);
  assert.equal(report.totalsAud.totalDemolition, 4790);
  assert.equal(report.totalsAud.newWork, 3500);
  assert.ok(report.warnings.some((w) => /Hazardous/i.test(w)));
});

test("PH-02: enforces hazmat boundary and workStream/category invariants", () => {
  assert.throws(
    () =>
      buildDemolitionStripOutSchedule([
        {
          id: "bad-haz-1",
          description: "Hazardous missing hazmatType",
          workStream: "demolition",
          category: "hazardous",
          netQuantity: 5,
          unit: "m2",
          hazmatType: "none",
          allowancePerUnitAud: 100,
        },
      ]),
    /hazmatType/i,
  );

  assert.throws(
    () =>
      buildDemolitionStripOutSchedule([
        {
          id: "bad-haz-2",
          description: "Disposal carrying lead-paint",
          workStream: "demolition",
          category: "disposal",
          netQuantity: 5,
          unit: "m2",
          hazmatType: "lead-paint",
          allowancePerUnitAud: 100,
        },
      ]),
    /cannot specify hazmatType/i,
  );

  assert.throws(
    () =>
      buildDemolitionStripOutSchedule([
        {
          id: "bad-ws-1",
          description: "Demolition marked new-supply",
          workStream: "demolition",
          category: "new-supply",
          netQuantity: 5,
          unit: "m2",
          allowancePerUnitAud: 100,
        },
      ]),
    /new-supply/i,
  );

  assert.throws(
    () =>
      buildDemolitionStripOutSchedule([
        {
          id: "bad-ws-2",
          description: "New work marked disposal",
          workStream: "new-work",
          category: "disposal",
          netQuantity: 5,
          unit: "m3",
          allowancePerUnitAud: 100,
        },
      ]),
    /new-work/i,
  );

  assert.throws(
    () =>
      buildDemolitionStripOutSchedule([
        {
          id: "bad-bulk",
          description: "Invalid bulking < 1",
          workStream: "demolition",
          category: "disposal",
          netQuantity: 5,
          unit: "m3",
          bulkingFactor: 0.8,
          allowancePerUnitAud: 50,
        },
      ]),
    /bulkingFactor/i,
  );
});

test("PH-03: returns exact-match only for active profiles with zero mismatches", () => {
  const exact = matchExistingInterface(
    {
      tieInId: "TIE-1",
      location: "West boundary",
      manufacturer: "Lysaght",
      profileCode: "Neetascreen",
      heightMm: 1800,
      thicknessMm: 0.42,
      finish: "Monument",
      status: "active",
    },
    {
      sku: "LYS-NEET-1800",
      manufacturer: "Lysaght",
      profileCode: "Neetascreen",
      heightMm: 1800,
      thicknessMm: 0.42,
      finish: "Monument",
    },
  );

  assert.equal(exact.matchStatus, "exact-match");
  assert.deepEqual(exact.mismatches, []);
  assert.equal(exact.adapterRequired, null);
  assert.equal(exact.legacyStatus, "active");
});

test("PH-03: discloses discontinued legacy profiles, every mismatch, and required adaptor", () => {
  const sub = matchExistingInterface(
    {
      tieInId: "TIE-2",
      location: "East return",
      manufacturer: "Lysaght",
      profileCode: "Trimdek",
      heightMm: 1800,
      thicknessMm: 0.42,
      finish: "Monument",
      status: "discontinued",
    },
    {
      sku: "STR-KL700-1750",
      manufacturer: "Stramit",
      profileCode: "Klip-Lok 700",
      heightMm: 1750,
      thicknessMm: 0.48,
      finish: "Basalt",
      adapterCode: "ADAPT-KL700-TR",
    },
  );

  assert.equal(sub.matchStatus, "substituted-with-disclosure");
  assert.equal(sub.legacyStatus, "discontinued");
  assert.equal(sub.mismatches.length, 5);
  assert.match(sub.disclosureMessage, /discontinued/i);
  assert.match(sub.disclosureMessage, /Trimdek/);
  assert.match(sub.disclosureMessage, /Height mismatch: 1800 mm vs 1750 mm \(-50 mm\)/);
  assert.equal(sub.adapterRequired, "ADAPT-KL700-TR");

  // Discontinued legacy with identical dimensions still requires disclosure & default adaptor
  const discontinuedSameDim = matchExistingInterface(
    {
      tieInId: "TIE-3",
      location: "South corner",
      manufacturer: "Lysaght",
      profileCode: "Trimdek Old",
      heightMm: 1800,
      thicknessMm: 0.42,
      finish: "Monument",
      status: "discontinued",
    },
    {
      sku: "LYS-TD-NEW",
      manufacturer: "Lysaght",
      profileCode: "Trimdek Old",
      heightMm: 1800,
      thicknessMm: 0.42,
      finish: "Monument",
    },
  );

  assert.equal(discontinuedSameDim.matchStatus, "substituted-with-disclosure");
  assert.equal(
    discontinuedSameDim.adapterRequired,
    "Custom transition flashing / adaptor bracket required",
  );
});

test("PH-02: boundary checks for all four units, undefined/non-none hazmatType, and empty schedules", () => {
  const mixed = buildDemolitionStripOutSchedule([
    {
      id: "d-m2",
      description: "Strip timber cladding",
      workStream: "demolition",
      category: "disposal",
      netQuantity: 25,
      unit: "m2",
      allowancePerUnitAud: 20,
    },
    {
      id: "d-m3",
      description: "Break out concrete",
      workStream: "demolition",
      category: "disposal",
      netQuantity: 10,
      unit: "m3",
      bulkingFactor: 1.35,
      allowancePerUnitAud: 120,
    },
    {
      id: "d-kg",
      description: "Scrap steel",
      workStream: "demolition",
      category: "disposal",
      netQuantity: 450,
      unit: "kg",
      allowancePerUnitAud: 0.4,
    },
    {
      id: "d-ea",
      description: "Remove posts",
      workStream: "demolition",
      category: "disposal",
      netQuantity: 12,
      unit: "ea",
      allowancePerUnitAud: 15,
    },
    {
      id: "n-m2",
      description: "New cladding sheets",
      workStream: "new-work",
      category: "new-supply",
      netQuantity: 40,
      unit: "m2",
      allowancePerUnitAud: 110,
    },
    {
      id: "n-ea",
      description: "New steel posts",
      workStream: "new-work",
      category: "new-supply",
      netQuantity: 8,
      unit: "ea",
      allowancePerUnitAud: 85,
    },
  ]);

  assert.equal(mixed.unitSubtotals.length, 6);
  assert.equal(mixed.totalsAud.disposal, 2060);
  assert.equal(mixed.totalsAud.newWork, 5080);
  assert.ok(mixed.warnings.some((w) => /Category "disposal" spans multiple units/i.test(w)));
  assert.ok(mixed.warnings.some((w) => /Category "new-supply" spans multiple units/i.test(w)));

  // Omitted (undefined) hazmatType on hazardous category must be rejected
  assert.throws(
    () =>
      buildDemolitionStripOutSchedule([
        {
          id: "bad-haz-undef",
          description: "Hazardous omitted hazmatType",
          workStream: "demolition",
          category: "hazardous",
          netQuantity: 4,
          unit: "m2",
          allowancePerUnitAud: 90,
        },
      ]),
    /hazmatType/i,
  );

  // Salvage and new-work items carrying non-"none" hazmatType must be rejected
  assert.throws(
    () =>
      buildDemolitionStripOutSchedule([
        {
          id: "bad-salv-haz",
          description: "Salvage carrying smf",
          workStream: "demolition",
          category: "salvage",
          netQuantity: 4,
          unit: "m2",
          hazmatType: "smf",
          allowancePerUnitAud: 50,
        },
      ]),
    /cannot specify hazmatType/i,
  );
  assert.throws(
    () =>
      buildDemolitionStripOutSchedule([
        {
          id: "bad-nw-haz",
          description: "New work carrying asbestos",
          workStream: "new-work",
          category: "new-supply",
          netQuantity: 4,
          unit: "m2",
          hazmatType: "asbestos",
          allowancePerUnitAud: 50,
        },
      ]),
    /cannot specify hazmatType/i,
  );

  // Additional workStream/category mismatches
  assert.throws(
    () =>
      buildDemolitionStripOutSchedule([
        {
          id: "bad-ws-salv",
          description: "New work marked salvage",
          workStream: "new-work",
          category: "salvage",
          netQuantity: 2,
          unit: "ea",
          allowancePerUnitAud: 50,
        },
      ]),
    /new-work/i,
  );

  const empty = buildDemolitionStripOutSchedule([]);
  assert.equal(empty.totalsAud.totalDemolition, 0);
  assert.equal(empty.totalsAud.newWork, 0);
  assert.ok(empty.warnings.some((w) => /No demolition strip-out/i.test(w)));
});

test("PH-03: active legacy profile with mismatched height, thickness, or finish requires disclosure", () => {
  const activeMismatch = matchExistingInterface(
    {
      tieInId: "TIE-ACT-1",
      location: "North boundary",
      manufacturer: "Lysaght",
      profileCode: "Neetascreen",
      heightMm: 1800,
      thicknessMm: 0.42,
      finish: "Monument",
      status: "active",
    },
    {
      sku: "LYS-NEET-1950-BAS",
      manufacturer: "Lysaght",
      profileCode: "Neetascreen",
      heightMm: 1950,
      thicknessMm: 0.48,
      finish: "Basalt",
    },
  );

  assert.equal(activeMismatch.matchStatus, "substituted-with-disclosure");
  assert.equal(activeMismatch.legacyStatus, "active");
  assert.equal(activeMismatch.mismatches.length, 3);
  assert.match(activeMismatch.disclosureMessage, /Height mismatch: 1800 mm vs 1950 mm \(\+150 mm\)/);
  assert.match(activeMismatch.disclosureMessage, /Thickness mismatch: 0\.42 mm vs 0\.48 mm/);
  assert.match(activeMismatch.disclosureMessage, /Finish changed: Monument -> Basalt/);
  assert.equal(
    activeMismatch.adapterRequired,
    "Custom transition flashing / adaptor bracket required",
  );
});
