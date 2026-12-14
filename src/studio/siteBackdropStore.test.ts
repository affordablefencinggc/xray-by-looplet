import assert from "node:assert/strict";
import { test } from "node:test";
import { withFakeIndexedDb } from "./persistence/indexedDbFake.ts";
import { browserProjectRecordStores } from "./projectDataBrowser.ts";
import {
  DEFAULT_PHOTO_MATCH,
  SITE_BACKDROP_DB,
  computePhotoMatchAlignment,
  parseSiteBackdropConfig,
  prepareSitePhoto,
  readSiteBackdrop,
  saveSiteBackdrop,
  serializeSiteBackdropConfig,
  validSiteBoxes,
  type SiteBackdrop,
} from "./siteBackdropStore.ts";

function sample(): SiteBackdrop {
  return {
    photo: null, name: "@garden", yaw: 360, horizon: -20, light: "dusk", enabled: true,
    boxes: [{ kind: "paving", x: -340, y: 30, z: 190.5, length: 350, width: 225, height: 10, angle: Math.PI }],
    measurements: JSON.stringify([{ kind: "path", x1: -515, y1: 30, x2: -165, y2: 30, width: 225, height: 10 }]),
  };
}

test("preview and persistence apply the site engine limits, radians and above-ground bounds", () => {
  const box = { ...sample().boxes[0], x: 10000001, y: -10000001, length: 30000000, width: 20000000, z: 500000, height: 1000000 };
  assert.ok(validSiteBoxes([box]));
  for (const patch of [{ x: 10000002 }, { angle: Math.PI + .0001 }, { z: 499999 }, { z: 500001 },
    { length: 30000001 }, { width: 20000001 }, { height: 1000001 }, { extra: true }])
    assert.equal(validSiteBoxes([{ ...box, ...patch }]), false);
  assert.equal(validSiteBoxes(null), false);
  assert.equal(validSiteBoxes(Array(8193).fill(box)), false);
});

test("project ownership, snapshot isolation, replacement and explicit removal", async () => {
  await withFakeIndexedDb(async fake => {
    const original = sample();
    assert.equal(await readSiteBackdrop("one"), null);
    assert.equal(fake.commits, 0);
    const write = saveSiteBackdrop("one", original);
    original.boxes[0].length = 200;
    await write;
    assert.deepEqual(await readSiteBackdrop("one"), sample());
    assert.equal(await readSiteBackdrop("two"), null);
    await saveSiteBackdrop("two", { ...sample(), enabled: false, measurements: "", boxes: [] });
    await saveSiteBackdrop("one", { ...sample(), light: "night" });
    assert.equal((await readSiteBackdrop("one"))?.light, "night");
    await saveSiteBackdrop("one", null);
    assert.equal(await readSiteBackdrop("one"), null);
    assert.equal((await readSiteBackdrop("two"))?.enabled, false);
  });
});

test("invalid scope, invalid measurements, or oversized and non-finite geometry never replace a good row", async () => {
  await withFakeIndexedDb(async fake => {
    await saveSiteBackdrop("one", sample());
    const first = fake.commits;
    const box = sample().boxes[0];
    const bad = [
      { yaw: -1 }, { yaw: 361 }, { horizon: 20.1 }, { light: "rain" }, { measurements: "not JSON" },
      { measurements: " ".repeat(65537) }, { boxes: Array(8193).fill(box) }, { enabled: 1 },
      ...[{ kind: "unknown" }, { angle: 7 }, { x: -12000001 }, { width: Infinity }, { length: 0 }, { height: 2000001 }]
        .map(patch => ({ boxes: [{ ...box, ...patch }] })),
    ];
    for (const patch of bad) await assert.rejects(saveSiteBackdrop("one", { ...sample(), ...patch } as SiteBackdrop));
    await assert.rejects(saveSiteBackdrop(" ", null));
    await assert.rejects(readSiteBackdrop(""));
    assert.equal(fake.commits, first);
    assert.deepEqual(await readSiteBackdrop("one"), sample());
  });
});

test("late quota failure preserves the old backdrop and damaged or mis-scoped records never load", async () => {
  await withFakeIndexedDb(async fake => {
    await saveSiteBackdrop("one", sample());
    fake.full = true;
    await assert.rejects(saveSiteBackdrop("one", { ...sample(), name: "new" }), /storage is full/i);
    await assert.rejects(saveSiteBackdrop("one", null), /storage is full/i);
    fake.full = false;
    assert.deepEqual(await readSiteBackdrop("one"), sample());
    const [row] = fake.rows(SITE_BACKDROP_DB, "backdrops");
    fake.put(SITE_BACKDROP_DB, "backdrops", row.value, "wrong");
    await assert.rejects(readSiteBackdrop("wrong"));
    fake.put(SITE_BACKDROP_DB, "backdrops", { ...(row.value as object), value: { ...sample(), yaw: 24 } }, "one");
    await assert.rejects(readSiteBackdrop("one"));
    assert.equal(fake.commits, 1);
  });
});

test("permanent project deletion counts and removes only the selected backdrop", async () => {
  await withFakeIndexedDb(async () => {
    const store = browserProjectRecordStores().find(store => store.id === "site-backdrop")!;
    await saveSiteBackdrop("job", sample());
    await saveSiteBackdrop("job-2", sample());
    assert.equal(await store.count("job"), 1);
    assert.equal(await store.remove("job"), 1);
    assert.equal(await store.count("job"), 0);
    assert.equal(await readSiteBackdrop("job"), null);
    assert.deepEqual(await readSiteBackdrop("job-2"), sample());
  });
});

test("an earlier pending save cannot resurrect a later removal, and a failed write does not stall the queue", async () => {
  await withFakeIndexedDb(async fake => {
    const first = saveSiteBackdrop("job", sample());
    const clear = saveSiteBackdrop("job", null);
    await Promise.all([first, clear]);
    assert.equal(await readSiteBackdrop("job"), null);
    fake.failNext(1);
    const refused = assert.rejects(saveSiteBackdrop("job", sample()));
    const next = saveSiteBackdrop("job", { ...sample(), yaw: 115 });
    await Promise.all([refused, next]);
    assert.equal((await readSiteBackdrop("job"))?.yaw, 115);
  });
});

// A plausible IHDR is only a preflight hint. The real browser decoder must also succeed.
function png(width: number, height: number) {
  const bytes = new Uint8Array(33);
  bytes.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width); view.setUint32(20, height);
  return new File([bytes], "site.png", { type: "image/png" });
}

test("reject oversized rasters before decoding, and reject decoder failures or mismatched dimensions", async () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "createImageBitmap");
  let calls = 0, closed = 0;
  Object.defineProperty(globalThis, "createImageBitmap", { configurable: true, value: async () => {
    if (++calls === 1) throw Error("Invalid raster");
    return { width: 64, height: 64, close() { closed++; } };
  } });
  try {
    await assert.rejects(prepareSitePhoto(png(32768, 16384)));
    await assert.rejects(prepareSitePhoto(new File(["<svg/>"], "site.jpg", {type:"image/jpeg"})));
    assert.equal(calls, 0);
    await assert.rejects(prepareSitePhoto(png(128, 64)));
    await assert.rejects(prepareSitePhoto(png(128, 64)));
    assert.equal(calls, 2);
    assert.equal(closed, 1);
  } finally {
    if (prior) Object.defineProperty(globalThis, "createImageBitmap", prior);
    else Reflect.deleteProperty(globalThis, "createImageBitmap");
  }
});

test("Photo Match 3-point horizon/corner alignment and opacity persist per project and round-trip through JSON", async () => {
  const customPhotoMatch = {
    ...DEFAULT_PHOTO_MATCH,
    shadowOpacity: 0.64,
    opacity: 0.55,
    horizonY: 0.37,
    leftCorner: { x: 0.14, y: 0.72 },
    rightCorner: { x: 0.86, y: 0.62 },
    maskOldHouse: true,
    maskX: 0.2,
    maskY: 0.25,
    maskW: 0.45,
    maskH: 0.35,
    maskTone: "foliage" as const,
  };
  const aligned = computePhotoMatchAlignment(customPhotoMatch);
  assert.ok(Math.abs(aligned.horizonDeg - 5.2) < 1e-6);
  assert.ok(aligned.baselineRollDeg < 0, "right corner higher than left gives negative screen-Y slope");
  assert.ok(aligned.cornerSpan > 0.7);

  const entry: SiteBackdrop = {
    photo: null,
    name: "Street photo match",
    yaw: aligned.yawDeg,
    horizon: aligned.horizonDeg,
    light: "dusk",
    enabled: true,
    boxes: [],
    measurements: "",
    mode: "photo-match",
    photoMatch: customPhotoMatch,
  };

  // JSON serialization & backup round-trip preserves 3-point alignment & opacity
  const serialized = serializeSiteBackdropConfig(entry);
  const parsed = parseSiteBackdropConfig(serialized);
  assert.deepEqual(parsed.photoMatch, customPhotoMatch);
  assert.equal(parsed.mode, "photo-match");

  await withFakeIndexedDb(async () => {
    await saveSiteBackdrop("proj-pm-a", parsed);
    await saveSiteBackdrop("proj-pm-b", {
      ...parsed,
      photoMatch: { ...customPhotoMatch, opacity: 0.92, horizonY: 0.52 },
    });

    const loadedA = await readSiteBackdrop("proj-pm-a");
    const loadedB = await readSiteBackdrop("proj-pm-b");
    assert.deepEqual(loadedA?.photoMatch, customPhotoMatch);
    assert.equal(loadedB?.photoMatch?.opacity, 0.92);
    assert.equal(loadedB?.photoMatch?.horizonY, 0.52);

    // Reject invalid opacity or out-of-bounds alignment points
    for (const badPatch of [
      { opacity: -0.05 },
      { opacity: 1.05 },
      { horizonY: 1.2 },
      { leftCorner: { x: -0.1, y: 0.5 } },
      { rightCorner: { x: 0.5, y: 1.1 } },
    ]) {
      await assert.rejects(
        saveSiteBackdrop("proj-pm-a", {
          ...parsed,
          photoMatch: { ...customPhotoMatch, ...badPatch },
        } as SiteBackdrop),
      );
    }
    assert.deepEqual((await readSiteBackdrop("proj-pm-a"))?.photoMatch, customPhotoMatch);

    // MapSite tileRadiusM (40..150) & maxTiles (4..18) persist & enforce bounds
    const mapEntry: SiteBackdrop = {
      photo: null,
      name: "Google 3D site",
      yaw: 0,
      horizon: 0,
      light: "day",
      enabled: true,
      boxes: [],
      measurements: "",
      mode: "address-map",
      mapSite: {
        address: "10 Panorama Drive, Currumbin QLD",
        lat: -28.1332,
        lng: 153.4796,
        zoom: 19,
        rotationDeg: 0,
        clearOldHouse: true,
        padWidthM: 18,
        padDepthM: 22,
        padFinish: "turf",
        showNeighbours: true,
        neighbours: [],
        engine: "google-3d-tiles",
        tileRadiusM: 110,
        maxTiles: 16,
        elevationOffsetM: 0,
      },
    };
    await saveSiteBackdrop("proj-map-30", mapEntry);
    const loadedMap = await readSiteBackdrop("proj-map-30");
    assert.equal(loadedMap?.mapSite?.tileRadiusM, 110);
    assert.equal(loadedMap?.mapSite?.maxTiles, 16);
    await assert.rejects(
      saveSiteBackdrop("proj-map-30", {
        ...mapEntry,
        mapSite: { ...mapEntry.mapSite!, maxTiles: 22 },
      }),
    );
    await assert.rejects(
      saveSiteBackdrop("proj-map-30", {
        ...mapEntry,
        mapSite: { ...mapEntry.mapSite!, tileRadiusM: 155 },
      }),
    );
  });
});
