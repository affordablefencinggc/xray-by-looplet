import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { categories } from "./catalogue.mjs";
import { industries } from "./industries.mjs";

const generated = JSON.parse(readFileSync("public/industry-coverage/catalogue.json", "utf8"));

test("Residential Building profile scopes decks through low-rise work without claiming readiness", () => {
  const profile = industries.find((item) => item.name === "Residential building — decks to low-rise buildings");
  assert.ok(profile, "the residential builder workflow has its own filter profile");
  assert.equal(profile.id, "IND-39", "Residential Building retains its original profile identity");
  assert.equal(profile.roles, "Residential builder / low-rise contractor");
  assert.equal(profile.state, "not-tested");
  assert.match(profile.scenario, /deck, alteration, dwelling or low-rise building/i);
  assert.match(profile.inputs, /boundary and level survey/i);
  assert.match(profile.inputs, /selected local construction code and jurisdiction documents/i);
  assert.match(profile.outputs, /site set-out, excavation, underground services where documented, footings and slabs, residential framing/i);

  const expected = ["A", "B", "D", "E", "I", "J", "Q", "U", "V", "Z", "C", "F", "G", "H", "L", "M", "N", "P", "PH", "R", "S", "SO", "T", "W", "Y"];
  assert.deepEqual(profile.categories, expected);
  assert.ok(profile.categories.every((id) => categories.some((category) => category.id === id)));

  const generatedProfile = generated.industries.find((item) => item.id === profile.id);
  assert.deepEqual(generatedProfile, profile, "generated A–Z catalogue contains the same scope-only profile");
  assert.equal(generated.industries.length, 68);
  assert.equal(generated.extensions.find((item) => item.id === "XRAY.EXT.001")?.legacyAlias, "F-15");
});

test("adding the profile leaves prior profile identities and A–Z checked count unchanged", () => {
  assert.deepEqual(
    industries.slice(0, 68).map(({ id }) => id),
    Array.from({ length: 68 }, (_, index) => `IND-${String(index + 1).padStart(2, "0")}`),
  );

  const requirements = generated.categories.flatMap((category) => category.items);
  const checked = requirements.filter((item) => item.checked).map((item) => item.id).sort();
  const baseline = ["B-01", "B-07", "B-10", "D-02", "D-09", "Q-03", "T-01", "T-09", "T-10", "T-13"];
  assert.deepEqual(baseline.filter((id) => !checked.includes(id)), [], "a row that was checked before the profile is no longer checked");
  const verified = requirements.filter((item) => item.state === "verified").map((item) => item.id).sort();
  assert.deepEqual(checked, verified, "the checked set is exactly the verified rows; the scope-only profile adds none");
  assert.equal(requirements.some((item) => item.id === "F-15"), false);
});

test("SO (6 links) and PH (5 links) mapping gaps are closed while XRAY.EXT.001 stays separate from the 375 rows", () => {
  const soIds = industries.filter((p) => p.categories.includes("SO")).map((p) => p.id);
  const phIds = industries.filter((p) => p.categories.includes("PH")).map((p) => p.id);
  assert.deepEqual(soIds, ["IND-26", "IND-29", "IND-39", "IND-41", "IND-43", "IND-44"]);
  assert.deepEqual(phIds, ["IND-01", "IND-07", "IND-39", "IND-45", "IND-68"]);
  const requirements = generated.categories.flatMap((category) => category.items);
  assert.equal(requirements.length, 375);
  assert.equal(generated.extensions.length, 1);
  assert.equal(generated.extensions[0].id, "XRAY.EXT.001");
  assert.equal(requirements.some((item) => item.id === "XRAY.EXT.001"), false);
});
