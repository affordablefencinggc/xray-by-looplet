import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUILDING_CATALOG } from "./sourceBuilding.ts";
import { SOURCE_SHEET_TITLES, sheetDisplayName } from "./sourceSheetTitles.ts";

const [sourceHash, titles] = Object.entries(SOURCE_SHEET_TITLES)[0];
const firstPage = Math.min(...Object.keys(titles).map(Number));
const firstTitle = titles[firstPage];
const lastPage = Math.max(...Object.keys(titles).map(Number));
const lastTitle = titles[lastPage];

test("curated titles match every catalogue model's sourceSheets", () => {
  for (const entry of BUILDING_CATALOG) {
    const model = JSON.parse(readFileSync(`public${entry.sceneUrl}`, "utf8")) as { source: { sha256: string }; sourceSheets: { page: number; title: string }[] };
    assert.equal(model.source.sha256, entry.sha256, entry.id);
    assert.deepEqual(SOURCE_SHEET_TITLES[entry.sha256], Object.fromEntries(model.sourceSheets.map(sheet => [sheet.page, sheet.title])), entry.id);
  }
});

test("default names take the curated title; renamed pages and unknown sources keep their own name", () => {
  assert.equal(sheetDisplayName(`Sheet ${firstPage}`, firstPage - 1, sourceHash), firstTitle);
  assert.equal(sheetDisplayName(`Sheet ${lastPage}`, lastPage - 1, sourceHash), lastTitle);
  assert.equal(sheetDisplayName("Renamed page", firstPage - 1, sourceHash), "Renamed page");
  assert.equal(sheetDisplayName("Sheet 3", 2, "0".repeat(64)), "Sheet 3");
  assert.equal(sheetDisplayName("Sheet 3", 2, null), "Sheet 3");
});