import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CHECK_YOUR_BLOCK_URL,
  analyseBoundarySides,
  buildCheckYourBlockUrl,
  buildPresetParcelElevation,
  buildTerrainContourSegments,
  classifyBoundarySlope,
  decodeTerrariumRgb,
  despikeElevations,
  fetchSiteParcelAndElevations,
  localMetresToLngLat,
  lookupQldParcelBoundary,
  sampleTerrainHeightAt,
} from "./siteParcelElevation.ts";
import { SAMPLE_AUSTRALIAN_SITES } from "./siteMapContext.ts";

describe("Slice 13: Property boundaries, Check Your Block link, and official DEM elevations", () => {
  it("builds safe read-only Check Your Block deep links with encoded addresses", () => {
    assert.equal(buildCheckYourBlockUrl(""), CHECK_YOUR_BLOCK_URL);
    assert.equal(
      buildCheckYourBlockUrl("10 Panorama Drive, Currumbin QLD"),
      "https://affordablefencinggoldcoast.com.au/check-your-block/?address=10+Panorama+Drive%2C+Currumbin+QLD",
    );
  });

  it("classifies boundary slope grades identically to Check Your Block (flat <=2.5°, raked <=8°, steep >8°)", () => {
    assert.equal(classifyBoundarySlope(0), "flat");
    assert.equal(classifyBoundarySlope(2.5), "flat");
    assert.equal(classifyBoundarySlope(2.6), "raked");
    assert.equal(classifyBoundarySlope(8.0), "raked");
    assert.equal(classifyBoundarySlope(8.1), "steep");
  });

  it("despikes lone LiDAR roof/tree artifacts while keeping real slopes intact", () => {
    const clean = despikeElevations([10.0, 10.2, 16.5, 10.6, 10.8]);
    assert.ok(clean[2]! < 11.0, `Expected spike removed, got ${clean[2]}`);
    assert.equal(clean[0], 10.0);
    assert.equal(clean[4], 10.8);
  });

  it("decodes AWS Terrarium RGB pixels accurately to metres above sea level", () => {
    // 0 m = 32768 => R=128, G=0, B=0
    assert.equal(decodeTerrariumRgb(128, 0, 0), 0);
    // 10.5 m => 32778.5 => R=128, G=10, B=128
    assert.equal(decodeTerrariumRgb(128, 10, 128), 10.5);
  });

  it("bilinearly samples terrain height and generates marching-squares 1 m contour segments", () => {
    const data = buildPresetParcelElevation({
      lotPlan: "11RP85864",
      registeredAreaM2: 486,
      parcelSource: "Test cadastre",
      elevationSource: "Test 1 m DEM",
      boundaryLocalM: [
        [-10, 10],
        [10, 10],
        [10, -10],
        [-10, -10],
      ],
      heightFn: (x, z) => 10 + x * 0.1 - z * 0.2, // 4 m fall in Z, 2 m in X across 20 m
    });
    assert.ok(Math.abs(sampleTerrainHeightAt(data, 0, 0) - 10) < 0.02);
    assert.ok(Math.abs(sampleTerrainHeightAt(data, 10, -10) - 13) < 0.05);
    assert.equal(data.sides.length, 4);
    assert.equal(data.sides[0]!.label, "A");
    assert.equal(data.sides[0]!.facesStreet, true);
    assert.equal(data.sides[0]!.lengthM, 20);
    assert.equal(data.sides[0]!.panels235, 9); // ceil(20 / 2.35)

    const contours = buildTerrainContourSegments(data, 1.0, 1.0);
    assert.ok(contours.levelsM.length >= 6, `Expected >= 6 contour levels, got ${contours.levelsM.length}`);
    assert.ok(contours.positions.length >= 24, "Expected marching-squares 3D line segments");
  });

  it("parses official QLD Address Register + Cadastre polygon + QldDem getSamples via mocked fetcher", async () => {
    const fakeRing: [number, number][] = [
      [153.4794, -28.1333],
      [153.4798, -28.1333],
      [153.4798, -28.1331],
      [153.4794, -28.1331],
      [153.4794, -28.1333],
    ];
    const mockFetch = async (url: string, init?: RequestInit) => {
      if (url.includes("MapServer/0/query")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            features: [
              {
                attributes: { lotplan: "11RP85864", address: "10 Panorama Drive Currumbin QLD" },
                geometry: { x: 153.4796, y: -28.1332 },
              },
            ],
          }),
        };
      }
      if (url.includes("MapServer/4/query")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            features: [
              {
                attributes: { lotplan: "11RP85864", lot_area: 486, parcel_typ: "Lot Type Parcel" },
                geometry: { rings: [fakeRing] },
              },
            ],
          }),
        };
      }
      if (url.includes("MapServer/10/query")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            features: [{ geometry: { paths: [[[153.4794, -28.13335], [153.4798, -28.13335]]] } }],
          }),
        };
      }
      if (url.includes("QldDem/ImageServer/getSamples")) {
        const body = new URLSearchParams(String(init?.body ?? ""));
        const geom = JSON.parse(body.get("geometry") ?? "{}") as { points: [number, number][] };
        return {
          ok: true,
          status: 200,
          json: async () => ({
            samples: geom.points.map(([pLng, pLat], idx) => ({
              locationId: idx,
              // Sloped hillside rising west & north
              value: 8.5 + (153.4796 - pLng) * 12000 + (pLat + 28.1332) * 18000,
            })),
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    const parcel = await lookupQldParcelBoundary({ address: "10 Panorama Drive, Currumbin QLD" }, mockFetch);
    assert.ok(parcel);
    assert.equal(parcel.lotPlan, "11RP85864");
    assert.equal(parcel.registeredAreaM2, 486);
    assert.equal(parcel.ringLngLat.length, 4);
    assert.equal(parcel.streetSideIndex, 0);

    const full = await fetchSiteParcelAndElevations(
      {
        address: "10 Panorama Drive, Currumbin QLD",
        lat: -28.1332,
        lng: 153.4796,
        padWidthM: 18,
        padDepthM: 22,
        gridSize: 7,
      },
      mockFetch,
    );
    assert.equal(full.parcelElevation.lotPlan, "11RP85864");
    assert.match(full.parcelElevation.elevationSource, /QLD Government DEM/);
    assert.equal(full.parcelElevation.gridElevationsM.length, 49);
    assert.equal(full.parcelElevation.sides.length, 4);
    assert.ok(
      full.parcelElevation.maxElevationM - full.parcelElevation.minElevationM > 2.0,
      "Expected real slope across the sampled lot",
    );
  });

  it("ships sloped Australian presets including Currumbin 10 Panorama Dr with full boundary & terrain data", () => {
    const currumbin = SAMPLE_AUSTRALIAN_SITES.find((s) => /Currumbin/i.test(s.label));
    assert.ok(currumbin, "Currumbin sloped preset must exist");
    assert.equal(currumbin.parcelElevation.lotPlan, "11RP85864");
    assert.equal(currumbin.parcelElevation.registeredAreaM2, 486);
    assert.equal(currumbin.parcelElevation.sides.length, 5);
    assert.ok(
      currumbin.parcelElevation.sides.some((s) => s.gradeClass === "raked" || s.gradeClass === "steep"),
      "Currumbin preset must show raked/steep sides",
    );
    const roundTrip = localMetresToLngLat(-28.1332, 153.4796, 0, 0);
    assert.deepEqual(roundTrip, [153.4796, -28.1332]);
    assert.ok(analyseBoundarySides(currumbin.parcelElevation.boundaryLocalM, currumbin.parcelElevation.cornerElevationsM, currumbin.parcelElevation).length === 5);
  });
});
