import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CHECK_YOUR_BLOCK_URL,
  DEM_CACHE_DB,
  analyseBoundarySides,
  buildCheckYourBlockUrl,
  buildPresetParcelElevation,
  buildTerrainContourSegments,
  classifyBoundarySlope,
  decodeTerrariumRgb,
  despikeElevations,
  fetchAwsTerrariumElevations,
  fetchSiteParcelAndElevations,
  localMetresToLngLat,
  lookupQldParcelBoundary,
  sampleTerrainHeightAt,
  simplifyBoundaryLocalM,
} from "./siteParcelElevation.ts";
import { withFakeIndexedDb } from "./persistence/indexedDbFake.ts";
import { SAMPLE_AUSTRALIAN_SITES } from "./siteMapContext.ts";
import { createHipRoofGeometry } from "./siteScene.ts";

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
    assert.equal(roundTrip[0], 153.4796);
    assert.equal(roundTrip[1], -28.1332);
    assert.ok(analyseBoundarySides(currumbin.parcelElevation.boundaryLocalM, currumbin.parcelElevation.cornerElevationsM, currumbin.parcelElevation).length === 5);

    // Dense 32-vertex curved/collinear parcel simplifies down to <= 16 clean corners without collapsing the lot
    const denseRing: [number, number][] = [];
    for (let i = 0; i < 32; i++) {
      const side = Math.floor(i / 8);
      const t = (i % 8) / 8;
      if (side === 0) denseRing.push([-20 + t * 40, 20]);
      else if (side === 1) denseRing.push([20, 20 - t * 40]);
      else if (side === 2) denseRing.push([20 - t * 40, -20]);
      else denseRing.push([-20, -20 + t * 40]);
    }
    const simplified = simplifyBoundaryLocalM(denseRing, 0.55, 16);
    assert.ok(simplified.length >= 4 && simplified.length <= 16, `Expected simplified ring <= 16, got ${simplified.length}`);
  });

  it("Re-audit fix: createHipRoofGeometry keeps upward outward CCW normals on ALL roof slopes for both w>=d (Claremont) and d>w (Mermaid Beach)", () => {
    const cases: Array<{ label: string; w: number; d: number; ridgeH: number }> = [
      { label: "Mermaid Beach West neighbour (d > w)", w: 11.5, d: 12.7, ridgeH: 2.55 },
      { label: "Mermaid Beach East neighbour (d > w)", w: 12.5, d: 12.8, ridgeH: 2.35 },
      { label: "Claremont neighbour (w > d)", w: 13.4, d: 10.6, ridgeH: 2.8 },
      { label: "Square neighbour (w === d)", w: 10.0, d: 10.0, ridgeH: 2.4 },
    ];
    for (const c of cases) {
      const geo = createHipRoofGeometry(c.w, c.d, c.ridgeH);
      const pos = geo.getAttribute("position");
      const triCount = pos.count / 3;
      assert.equal(triCount, 8, `${c.label}: expected 6 upper slopes + 2 soffit triangles`);
      for (let t = 0; t < triCount; t++) {
        const i0 = t * 3;
        const ax = pos.getX(i0), ay = pos.getY(i0), az = pos.getZ(i0);
        const bx = pos.getX(i0 + 1), by = pos.getY(i0 + 1), bz = pos.getZ(i0 + 1);
        const cx = pos.getX(i0 + 2), cy = pos.getY(i0 + 2), cz = pos.getZ(i0 + 2);
        const abx = bx - ax, aby = by - ay, abz = bz - az;
        const acx = cx - ax, acy = cy - ay, acz = cz - az;
        const ny = abz * acx - abx * acz;
        const area2 = Math.hypot(
          aby * acz - abz * acy,
          ny,
          abx * acy - aby * acx,
        );
        assert.ok(area2 > 1e-4, `${c.label} tri ${t} must not be degenerate`);
        if (t < 6) {
          assert.ok(ny > 0, `${c.label} upper roof slope tri ${t} must face upward (ny > 0, got ${ny})`);
        } else {
          assert.ok(ny < 0, `${c.label} soffit underside tri ${t} must face downward (ny < 0, got ${ny})`);
        }
      }
      geo.dispose();
    }
  });

  it("caches fetched QLD DEM & parcel data in IndexedDB (xray-dem-cache), serves instant cache hits, and degrades cleanly offline", async () => {
    const fakeRing: [number, number][] = [
      [153.4794, -28.1333],
      [153.4798, -28.1333],
      [153.4798, -28.1331],
      [153.4794, -28.1331],
      [153.4794, -28.1333],
    ];
    let demNetworkCalls = 0;
    const onlineFetch = async (url: string, init?: RequestInit) => {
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
        demNetworkCalls += 1;
        const body = new URLSearchParams(String(init?.body ?? ""));
        const geom = JSON.parse(body.get("geometry") ?? "{}") as { points: [number, number][] };
        return {
          ok: true,
          status: 200,
          json: async () => ({
            samples: geom.points.map(([pLng, pLat], idx) => ({
              locationId: idx,
              value: 8.5 + (153.4796 - pLng) * 12000 + (pLat + 28.1332) * 18000,
            })),
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };
    const offlineFetch = async () => {
      throw new Error("Network offline");
    };

    await withFakeIndexedDb(async (fake) => {
      const progressEvents: string[] = [];
      const first = await fetchSiteParcelAndElevations(
        {
          address: "10 Panorama Drive, Currumbin QLD",
          lat: -28.1332,
          lng: 153.4796,
          padWidthM: 18,
          padDepthM: 22,
          gridSize: 7,
          onProgress: (s) => progressEvents.push(s),
        },
        onlineFetch,
      );
      assert.equal(first.fromCache, false);
      assert.equal(first.offlineFallback, false);
      assert.equal(demNetworkCalls, 1);
      assert.ok(progressEvents.length >= 2);
      assert.ok(fake.rows(DEM_CACHE_DB, "parcels").length >= 1, "parcel stored in xray-dem-cache");

      // Second call hits cache with zero network requests even if offline
      const cachedHit = await fetchSiteParcelAndElevations(
        {
          address: "10 Panorama Drive, Currumbin QLD",
          lat: -28.1332,
          lng: 153.4796,
          padWidthM: 18,
          padDepthM: 22,
          gridSize: 7,
        },
        offlineFetch,
      );
      assert.equal(cachedHit.fromCache, true);
      assert.equal(cachedHit.offlineFallback, false);
      assert.equal(demNetworkCalls, 1);
      assert.equal(cachedHit.parcelElevation.lotPlan, "11RP85864");

      // Explicit bypassCache while offline still recovers from cached DEM gracefully
      const offlineRecovered = await fetchSiteParcelAndElevations(
        {
          address: "10 Panorama Drive, Currumbin QLD",
          lat: -28.1332,
          lng: 153.4796,
          padWidthM: 18,
          padDepthM: 22,
          gridSize: 7,
          bypassCache: true,
        },
        offlineFetch,
      );
      assert.equal(offlineRecovered.fromCache, true);
      assert.equal(offlineRecovered.offlineFallback, true);
      assert.match(offlineRecovered.parcelElevation.elevationSource, /cached offline/);
    });

    // Empty cache + offline degrades cleanly to synthetic flat/graded terrain without throwing
    await withFakeIndexedDb(async () => {
      const fallback = await fetchSiteParcelAndElevations(
        {
          address: "99 Unknown Ridge Rd, Anywhere",
          lat: -33.85,
          lng: 151.21,
          padWidthM: 16,
          padDepthM: 20,
          gridSize: 7,
        },
        offlineFetch,
      );
      assert.equal(fallback.fromCache, false);
      assert.equal(fallback.offlineFallback, true);
      assert.equal(fallback.parcelElevation.lotPlan, "OFFLINE-EST");
      assert.equal(fallback.parcelElevation.gridElevationsM.length, 49);
      assert.equal(fallback.parcelElevation.sides.length, 4);
      assert.match(fallback.parcelElevation.elevationSource, /Offline synthetic fallback/);
    });

    // Cached Terrarium tile RGB bytes in xray-dem-cache decode without browser DOM Image
    await withFakeIndexedDb(async (fake) => {
      // Seed the database first via an open
      await fetchSiteParcelAndElevations(
        { address: "seed", lat: -33.85, lng: 151.21, padWidthM: 16, padDepthM: 20, gridSize: 7 },
        offlineFetch,
      );
      const zoom = 15;
      const lng = 151.21;
      const lat = -33.85;
      const n = 2 ** zoom;
      const latRad = (lat * Math.PI) / 180;
      const tx = Math.floor(((lng + 180) / 360) * n);
      const ty = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
      const rgb = new Uint8Array(256 * 256 * 3);
      for (let i = 0; i < 256 * 256; i++) {
        rgb[i * 3] = 128;
        rgb[i * 3 + 1] = 25; // 25 m
        rgb[i * 3 + 2] = 0;
      }
      fake.put(
        DEM_CACHE_DB,
        "tiles",
        { key: `tile:${zoom}/${tx}/${ty}`, rgb, savedAt: Date.now() },
        `tile:${zoom}/${tx}/${ty}`,
      );
      const heights = await fetchAwsTerrariumElevations([[lng, lat]], zoom);
      assert.deepEqual(heights, [25]);
    });
  });
});
