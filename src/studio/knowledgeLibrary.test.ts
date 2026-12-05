import test from "node:test";
import assert from "node:assert/strict";
import {
  BAY_COUNT_TEMPLATE,
  evaluateCalculationTemplate,
  insertDetailSymbol,
  instantiateAssembly,
  linkSpecificationClause,
  loadFavouritePalette,
  mapClassificationCode,
  resolveCatalogueProduct,
  roundTripPropertySet,
  saveFavouritePalette,
  searchKnowledgeLibrary,
  validateAssetName,
} from "./knowledgeLibrary.ts";

test("K-01..K-10: knowledge library, naming, classification, templates, properties, search and palettes", () => {
  // K-01
  const inst = instantiateAssembly({ id: "asm-1", name: "Colorbond 1800 Bay", source: "AFGC Standard", unit: "m", revision: "R3" }, "inst-1");
  assert.equal(inst.source, "AFGC Standard");
  assert.equal(inst.unit, "m");
  assert.equal(inst.revision, "R3");

  // K-02
  const prod = resolveCatalogueProduct("LYS-NEET-1800");
  assert.ok(prod && prod.manufacturer === "Lysaght" && prod.revision === "2026-R1");

  // K-03
  const det = insertDetailSymbol({ id: "det-1", title: "Post Footing Detail", discipline: "fencing", attribution: "AFGC Drafting Std" }, "pl-1");
  assert.equal(det.attribution, "AFGC Drafting Std");
  assert.equal(det.discipline, "fencing");

  // K-04
  assert.equal(validateAssetName("ARC-A101-R01").ok, true);
  const badName = validateAssetName("plan final v2");
  assert.equal(badName.ok, false);
  if (!badName.ok) assert.match(badName.message, /DISCIPLINE-CODE-R##/);

  // K-05
  assert.equal(mapClassificationCode("FNC-POST-65", "Uniclass"), "Pr_20_85_32_30");
  assert.equal(mapClassificationCode("FNC-POST-65", "NATSPEC"), "0221-FENCING-POST");
  assert.equal(mapClassificationCode("UNKNOWN", "Uniclass"), null);

  // K-06
  const clause = linkSpecificationClause("wall-1", "NATSPEC 0221", "Metal fencing", "2026-A");
  assert.equal(clause.issuedRevision, "2026-A");

  // K-07
  const calc = evaluateCalculationTemplate(BAY_COUNT_TEMPLATE, 10, 2.4);
  assert.equal(calc.ok, true);
  if (calc.ok) {
    assert.equal(calc.result, 5);
    assert.equal(calc.formula, "ceil(lengthM / spacingM)");
  }
  assert.equal(evaluateCalculationTemplate(BAY_COUNT_TEMPLATE, -5, 2.4).ok, false);

  // K-08
  const props = roundTripPropertySet({ setId: "pset-1", properties: { fireRating: "FRL 60/60/60", heightMm: 1800, loadBearing: false } });
  assert.deepEqual(props.properties, { fireRating: "FRL 60/60/60", heightMm: 1800, loadBearing: false });

  // K-09
  const entries = [
    { id: "1", title: "Galvanised Post", tags: ["fencing", "steel"], requiredRole: "public" as const },
    { id: "2", title: "Internal Margin Steel Rate", tags: ["steel", "private"], requiredRole: "admin" as const },
  ];
  const pub = searchKnowledgeLibrary(entries, "steel", ["public"]);
  assert.deepEqual(pub.map((e) => e.id), ["1"]);

  // K-10
  const map = new Map<string, string>([["xray:fencing-job:v2", '{"id":"j1"}']]);
  const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
  assert.equal(saveFavouritePalette(["Run", "Gate", "Post"], storage), true);
  assert.deepEqual(loadFavouritePalette(storage), ["Run", "Gate", "Post"]);
  assert.equal(map.get("xray:fencing-job:v2"), '{"id":"j1"}');
});
