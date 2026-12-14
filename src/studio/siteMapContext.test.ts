import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_AUSTRALIAN_SITES,
  clampMaxTiles,
  clampTileRadiusM,
  isBuildingInsideDemolitionPad,
  latLngToTileCoords,
  partitionSiteNeighbours,
  projectLatLngToLocalMetres,
  tileSpanMetres,
} from "./siteMapContext.ts";

describe("Slice 11: 3-Mode Site Context (Address Map, Clear Old House, Photo Match)", () => {
  it("computes real-world Web Mercator tile coordinates and metre spans accurately at Australian latitudes", () => {
    const gc = SAMPLE_AUSTRALIAN_SITES[0]!; // Mermaid Beach QLD (-28.0416, 153.4352)
    const tile = latLngToTileCoords(gc.lat, gc.lng, gc.zoom);
    assert.ok(tile.x > 485000 && tile.x < 486000);
    assert.ok(tile.y > 304000 && tile.y < 306000);
    const span = tileSpanMetres(gc.lat, 19);
    // At zoom 19 & -28 deg lat, one 256px tile spans ~67.5 metres
    assert.ok(span > 64 && span < 71, `expected ~67.5m tile span, got ${span}`);

    const [dx, dz] = projectLatLngToLocalMetres(gc.lat, gc.lng, gc.lat + 0.0001, gc.lng + 0.0001);
    assert.ok(dx > 9 && dx < 11, `east metres ~9.8m, got ${dx}`);
    assert.ok(dz < -10 && dz > -12, `north = negative Z (~-11.1m), got ${dz}`);
  });

  it("removes the existing house inside the Clear Old House demolition pad while preserving all neighbouring buildings", () => {
    const gc = SAMPLE_AUSTRALIAN_SITES[0]!;
    const cleared = partitionSiteNeighbours({
      neighbours: gc.neighbours,
      clearOldHouse: true,
      padWidthM: 18,
      padDepthM: 22,
      rotationDeg: 0,
    });
    assert.equal(cleared.clearedCount, 1, "removes the 1 existing house centred on the lot");
    assert.equal(cleared.kept.length, 4, "keeps all 4 neighbouring houses across side/rear/street");

    const uncleared = partitionSiteNeighbours({
      neighbours: gc.neighbours,
      clearOldHouse: false,
      padWidthM: 18,
      padDepthM: 22,
      rotationDeg: 0,
    });
    assert.equal(uncleared.clearedCount, 0);
    assert.equal(uncleared.kept.length, 5);

    // Rotated demolition pad matches an elongated existing dwelling rotated 90 degrees
    const longFootprint: [number, number][] = [[-2, -9], [2, -9], [2, 9], [-2, 9]];
    assert.equal(isBuildingInsideDemolitionPad(longFootprint, 22, 8, 90), true);
    assert.equal(isBuildingInsideDemolitionPad(longFootprint, 22, 8, 0), true);
    assert.equal(isBuildingInsideDemolitionPad([[20, 20], [26, 20], [26, 26], [20, 26]], 22, 8, 0), false);
  });

  it("clamps Google 3D Tiles radius (40..150 m) and maxTiles (4..18) cleanly", () => {
    assert.equal(clampTileRadiusM(undefined), 85);
    assert.equal(clampTileRadiusM(Number.NaN), 85);
    assert.equal(clampTileRadiusM(10), 40);
    assert.equal(clampTileRadiusM(120.4), 120);
    assert.equal(clampTileRadiusM(300), 150);

    assert.equal(clampMaxTiles(undefined), 14);
    assert.equal(clampMaxTiles(Number.NaN), 14);
    assert.equal(clampMaxTiles(1), 4);
    assert.equal(clampMaxTiles(12.6), 13);
    assert.equal(clampMaxTiles(50), 18);
  });
});
