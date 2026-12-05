import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustClosedTraverseBowditch,
  buildConstrainedTinSurface,
  calculateOrthophotoGsd,
  compareDeformationEpochs,
  exportStakeoutPoints,
  extractContoursAndSpotElevation,
  fitControlRegistration2D,
  importSurveyPointsCsv,
  ingestGnssTotalStationObs,
  normalizeBearingDeg,
  parseObsExchange,
  queryGisLayerFeatures,
  recordScanToModelObject,
  serializeObsExchange,
  shortestBearingDeltaDeg,
  solveCogoParcel,
  streamIndexPointCloud,
  transformHelmert2DAndGeoid,
  verifyStakeoutReadback,
} from "./geospatialSurvey.ts";

test("G-01: transformHelmert2DAndGeoid computes horizontal & vertical errors and enforces tolerance", () => {
  const pass = transformHelmert2DAndGeoid(
    { eastingM: 1000, northingM: 2000, ellipsoidalHeightM: 56.07 },
    {
      txM: 10,
      tyM: -20,
      scale: 1,
      rotationArcSec: 0,
      geoidUndulationM: 41.25,
      sourceCrs: "GDA2020",
      targetCrs: "Local+AHD",
      toleranceM: 0.02,
    },
    { expectedE: 1010.005, expectedN: 1980.005, expectedAHD: 14.82 },
  );
  assert.ok(Math.abs(pass.orthometricHeightM - 14.82) < 1e-9);
  assert.ok(Math.abs((pass.horizontalErrorM ?? 0) - Math.hypot(0.005, 0.005)) < 1e-9);
  assert.ok((pass.verticalErrorM ?? 1) < 1e-9);
  assert.equal(pass.withinTolerance, true);

  // Fails when vertical error alone exceeds tolerance even if horizontal error is zero
  const failVertical = transformHelmert2DAndGeoid(
    { eastingM: 1000, northingM: 2000, ellipsoidalHeightM: 56.12 },
    {
      txM: 10,
      tyM: -20,
      scale: 1,
      rotationArcSec: 0,
      geoidUndulationM: 41.25,
      sourceCrs: "GDA2020",
      targetCrs: "Local+AHD",
      toleranceM: 0.02,
    },
    { expectedE: 1010, expectedN: 1980, expectedAHD: 14.82 },
  );
  assert.equal(failVertical.horizontalErrorM, 0);
  assert.ok(Math.abs((failVertical.verticalErrorM ?? 0) - 0.05) < 1e-9);
  assert.equal(failVertical.withinTolerance, false);

  assert.throws(
    () =>
      transformHelmert2DAndGeoid(
        { eastingM: 0, northingM: 0, ellipsoidalHeightM: 0 },
        {
          txM: 0,
          tyM: 0,
          scale: 0,
          rotationArcSec: 0,
          geoidUndulationM: 0,
          sourceCrs: "A",
          targetCrs: "B",
          toleranceM: 0.01,
        },
      ),
    /scale/,
  );
  assert.throws(
    () =>
      transformHelmert2DAndGeoid(
        { eastingM: 0, northingM: 0, ellipsoidalHeightM: 0 },
        {
          txM: 0,
          tyM: 0,
          scale: 1,
          rotationArcSec: 0,
          geoidUndulationM: 0,
          sourceCrs: "A",
          targetCrs: "B",
          toleranceM: 0.01,
        },
        { expectedE: 0, expectedN: Number.NaN, expectedAHD: 0 },
      ),
    /expectedN/,
  );
});

test("G-02: importSurveyPointsCsv handles RFC-4180 quotes, header skip, unit conversion, and rejects blank coordinates", () => {
  const csv = [
    "PointId,E,N,Z,Code,Description",
    'P1,1000,2000,15000,BM,"Plaque, north ""A"" corner"',
    'P2,2500,3500,16250,PEG,"Timber peg, east"',
  ].join("\n");
  const res = importSurveyPointsCsv(csv, "mm");
  assert.equal(res.headerSkipped, true);
  assert.equal(res.declaredUnit, "mm");
  assert.equal(res.pointCount, 2);
  assert.equal(res.points[0].pointId, "P1");
  assert.equal(res.points[0].description, 'Plaque, north "A" corner');
  assert.equal(res.points[0].originalE, 1000);
  assert.equal(res.points[0].eastingM, 1);
  assert.equal(res.points[1].elevationM, 16.25);

  // Blank coordinate field must NOT coerce "" -> 0
  assert.throws(
    () => importSurveyPointsCsv("P1,,2000,15,BM,desc", "m"),
    /blank/,
  );
  assert.throws(
    () => importSurveyPointsCsv("P1,100,200,10,BM,a\nP1,101,200,10,BM,b", "m"),
    /Duplicate/,
  );
  assert.throws(
    () => importSurveyPointsCsv("P1,100,200,10,   ,a", "m"),
    /code/,
  );
});

test("G-03: adjustClosedTraverseBowditch closes traverse within 1e-9 m and computes precision ratio", () => {
  const res = adjustClosedTraverseBowditch(
    { e: 1000, n: 2000 },
    { e: 1000, n: 2000 },
    [
      { stationId: "A", bearingDeg: 0, distanceM: 100.04 },
      { stationId: "B", bearingDeg: 90, distanceM: 100 },
      { stationId: "C", bearingDeg: 180, distanceM: 100 },
      { stationId: "D", bearingDeg: 270, distanceM: 100 },
    ],
  );
  assert.ok(Math.abs(res.totalDistanceM - 400.04) < 1e-9);
  assert.ok(Math.abs(res.misclosureM - 0.04) < 1e-9);
  assert.ok(Math.abs(res.precisionRatio - 400.04 / 0.04) < 1e-6);
  assert.ok(res.closureErrorAfterAdjustmentM <= 1e-9);
  assert.ok(Math.abs(res.adjustedEnd.e - 1000) <= 1e-9);
  assert.ok(Math.abs(res.adjustedEnd.n - 2000) <= 1e-9);

  assert.throws(
    () =>
      adjustClosedTraverseBowditch(
        { e: 0, n: 0 },
        { e: 0, n: 0 },
        [{ stationId: "A", bearingDeg: 0, distanceM: 10 }],
      ),
    /at least 2/,
  );
  assert.throws(
    () =>
      adjustClosedTraverseBowditch(
        { e: 0, n: 0 },
        { e: 0, n: 0 },
        [
          { stationId: "A", bearingDeg: 360, distanceM: 10 },
          { stationId: "B", bearingDeg: 180, distanceM: 10 },
        ],
      ),
    /bearingDeg/,
  );
});

test("G-04: ingestGnssTotalStationObs validates instrument/fix pairs and round-trips through exchange", () => {
  const report = ingestGnssTotalStationObs(
    [
      { obsId: "G1", instrument: "GNSS", fixStatus: "RTK-Fixed", pdop: 1.4, hrmsM: 0.012, vrmsM: 0.02, ppm: 1, satellites: 15 },
      { obsId: "G2", instrument: "GNSS", fixStatus: "RTK-Float", pdop: 1.4, hrmsM: 0.012, vrmsM: 0.02, ppm: 1, satellites: 12 },
      { obsId: "T1", instrument: "TotalStation", fixStatus: "Prism-Lock", pdop: 1.0, hrmsM: 0.003, vrmsM: 0.004, ppm: 2, satellites: 0 },
    ],
    { maxPdop: 2.0, maxHrmsM: 0.02 },
  );
  assert.equal(report.acceptedCount, 2);
  assert.equal(report.rejectedCount, 1);
  assert.equal(report.observations[0].qualityAccepted, true);
  assert.equal(report.observations[1].qualityAccepted, false);
  assert.equal(report.observations[2].qualityAccepted, true);

  const wire = serializeObsExchange(report);
  const parsed = parseObsExchange(wire);
  assert.deepEqual(parsed, report);

  assert.throws(
    () =>
      ingestGnssTotalStationObs(
        [{ obsId: "BAD1", instrument: "GNSS", fixStatus: "Prism-Lock", pdop: 1, hrmsM: 0.01, vrmsM: 0.01, ppm: 1, satellites: 8 }],
        { maxPdop: 2, maxHrmsM: 0.02 },
      ),
    /mismatched instrument/,
  );
  assert.throws(
    () =>
      ingestGnssTotalStationObs(
        [{ obsId: "BAD2", instrument: "TotalStation", fixStatus: "RTK-Fixed", pdop: 1, hrmsM: 0.01, vrmsM: 0.01, ppm: 1, satellites: 0 }],
        { maxPdop: 2, maxHrmsM: 0.02 },
      ),
    /mismatched instrument/,
  );
  assert.throws(
    () =>
      ingestGnssTotalStationObs(
        [{ obsId: "BAD3", instrument: "GNSS", fixStatus: "RTK-Fixed", pdop: -0.1, hrmsM: 0.01, vrmsM: 0.01, ppm: 1, satellites: 10 }],
        { maxPdop: 2, maxHrmsM: 0.02 },
      ),
    /negative/,
  );
});

test("G-05: solveCogoParcel normalizes [0,360) bearings, checks 0/360 wrap, and nulls unclosed/self-intersecting area", () => {
  assert.equal(normalizeBearingDeg(-1e-17), 0);
  assert.ok(shortestBearingDeltaDeg(359.999999999, 0.000000001) < 1e-7);

  const rect = solveCogoParcel({ e: 100, n: 200 }, [
    { bearingDeg: 0, distanceM: 30 },
    { bearingDeg: 90, distanceM: 40 },
    { bearingDeg: 180, distanceM: 30 },
    { bearingDeg: 270, distanceM: 40 },
  ]);
  assert.equal(rect.closed, true);
  assert.equal(rect.selfIntersecting, false);
  assert.ok(Math.abs((rect.areaM2 ?? 0) - 1200) < 1e-6);

  const openParcel = solveCogoParcel({ e: 0, n: 0 }, [
    { bearingDeg: 0, distanceM: 30 },
    { bearingDeg: 90, distanceM: 40 },
    { bearingDeg: 180, distanceM: 29.8 },
    { bearingDeg: 270, distanceM: 40 },
  ]);
  assert.equal(openParcel.closed, false);
  assert.equal(openParcel.areaM2, null);

  const bowtie = solveCogoParcel({ e: 0, n: 0 }, [
    { bearingDeg: 45, distanceM: Math.SQRT2 * 10 },
    { bearingDeg: 270, distanceM: 10 },
    { bearingDeg: 135, distanceM: Math.SQRT2 * 10 },
    { bearingDeg: 270, distanceM: 10 },
  ]);
  assert.equal(bowtie.closed, true);
  assert.equal(bowtie.selfIntersecting, true);
  assert.equal(bowtie.areaM2, null);
});

test("G-06: buildConstrainedTinSurface enforces boundary, holes, non-zero area, and required breaklines", () => {
  const vertices = [
    { x: 0, y: 0, z: 10 },
    { x: 10, y: 0, z: 10 },
    { x: 10, y: 10, z: 12 },
    { x: 0, y: 10, z: 11 },
    { x: 4, y: 4, z: 10.5 },
    { x: 6, y: 4, z: 10.7 },
    { x: 5, y: 6, z: 10.9 },
    { x: 15, y: 5, z: 12 }, // outside boundary
  ];
  const boundary = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];
  const hole = [
    { x: 3.5, y: 3.5 },
    { x: 6.5, y: 3.5 },
    { x: 6.5, y: 6.5 },
    { x: 3.5, y: 6.5 },
  ];
  const tris: [number, number, number][] = [
    [0, 1, 4],
    [1, 5, 4],
    [1, 2, 5],
    [2, 6, 5],
    [2, 3, 6],
    [3, 4, 6],
    [3, 0, 4],
    [4, 5, 6], // inside hole
    [1, 7, 2], // outside boundary
  ];

  const tin = buildConstrainedTinSurface(vertices, tris, boundary, [hole], [[0, 4]]);
  assert.equal(tin.keptTriangles.length, 7);
  assert.deepEqual(tin.rejectedOutsideOrHoleIndices, [7, 8]);
  assert.equal(tin.allBreaklinesPresent, true);

  const missing = buildConstrainedTinSurface(vertices, tris, boundary, [hole], [[0, 2]]);
  assert.equal(missing.allBreaklinesPresent, false);
  assert.deepEqual(missing.missingBreaklines, [[0, 2]]);
});

test("G-07: extractContoursAndSpotElevation skips flat triangles, uses half-open intervals, and checks -1e-9 barycentric", () => {
  const vertices = [
    { x: 0, y: 0, z: 10 },
    { x: 10, y: 0, z: 10 },
    { x: 10, y: 10, z: 12 },
    { x: 0, y: 10, z: 10 },
  ];
  // Triangle 0 is tilted (z in [10, 12]); Triangle 1 is flat (z = 10 -> skipped for contours)
  const triangles: [number, number, number][] = [
    [0, 1, 2],
    [0, 2, 3], // Wait: vertex 2 has z=12 so let's add a truly flat triangle too
  ];
  const flatVerts = [...vertices, { x: 20, y: 0, z: 10 }, { x: 20, y: 10, z: 10 }];
  const flatTris: [number, number, number][] = [
    [0, 1, 2],
    [1, 4, 5], // completely flat z = 10
  ];

  const res = extractContoursAndSpotElevation(flatVerts, flatTris, 1.0, { x: 5, y: 0 }); // on edge 0-1
  assert.equal(res.spotElevation.onSurface, true);
  assert.ok(Math.abs((res.spotElevation.spotElevationM ?? 0) - 10) < 1e-9);
  assert.ok((res.spotElevation.planeResidualM ?? 1) < 1e-9);
  // Half-open interval emits z=10 (crossing edges (1,2) and (2,0) at z=10) and z=11 on tilted triangle;
  // z=12 peak is excluded by half-open upper bound, and flat triangle (1,4,5) at z=10 is skipped.
  assert.deepEqual(res.contourLevels, [10, 11]);
  assert.equal(res.contourSegments.length, 2);

  // Also check off-surface query
  const off = extractContoursAndSpotElevation(flatVerts, flatTris, 1.0, { x: -1, y: 5 });
  assert.equal(off.spotElevation.onSurface, false);
  assert.equal(off.spotElevation.spotElevationM, null);

  void triangles;
});

test("G-08: streamIndexPointCloud streams chunks, handles empty bounds null, and respects indexOnly", () => {
  const empty = streamIndexPointCloud([], { voxelSizeM: 1, chunkSize: 10, declaredAccuracyMm: 3 });
  assert.equal(empty.totalPoints, 0);
  assert.equal(empty.chunksProcessed, 0);
  assert.equal(empty.bounds, null);

  function* genPoints() {
    yield { x: 0.2, y: 0.3, z: 1.1 };
    yield { x: 0.8, y: 0.4, z: 1.9 };
    yield { x: 1.2, y: 0.4, z: 1.5 };
  }
  const indexed = streamIndexPointCloud(genPoints(), {
    voxelSizeM: 1,
    chunkSize: 2,
    declaredAccuracyMm: 4,
    indexOnly: true,
  });
  assert.equal(indexed.totalPoints, 3);
  assert.equal(indexed.chunksProcessed, 2);
  assert.equal(indexed.voxelCount, 2);
  assert.equal(indexed.retainedPoints.length, 0);
  assert.deepEqual(indexed.bounds, {
    min: { x: 0.2, y: 0.3, z: 1.1 },
    max: { x: 1.2, y: 0.4, z: 1.9 },
  });
});

test("G-09: fitControlRegistration2D excludes outliers, re-fits pass 2, and guards coincident or <2 inliers", () => {
  const reg = fitControlRegistration2D(
    [
      { id: "C1", src: { x: 0, y: 0 }, dst: { x: 100, y: 200 } },
      { id: "C2", src: { x: 100, y: 0 }, dst: { x: 200, y: 200 } },
      { id: "C3", src: { x: 100, y: 100 }, dst: { x: 200, y: 300 } },
      { id: "C4", src: { x: 0, y: 100 }, dst: { x: 100, y: 300 } },
      { id: "OUT", src: { x: 50, y: 50 }, dst: { x: 150.4, y: 250.3 } },
    ],
    0.15,
  );
  assert.deepEqual(reg.excludedOutlierIds, ["OUT"]);
  assert.equal(reg.inlierIds.length, 4);
  assert.ok(reg.rmseM < 1e-9);

  // Coincident source points guard
  assert.throws(
    () =>
      fitControlRegistration2D(
        [
          { id: "A", src: { x: 10, y: 10 }, dst: { x: 20, y: 20 } },
          { id: "B", src: { x: 10, y: 10 }, dst: { x: 21, y: 21 } },
        ],
        0.1,
      ),
    /coincident/,
  );

  // < 2 inliers remaining guard
  assert.throws(
    () =>
      fitControlRegistration2D(
        [
          { id: "A", src: { x: 0, y: 0 }, dst: { x: 0, y: 0 } },
          { id: "B", src: { x: 10, y: 0 }, dst: { x: 10, y: 0 } },
          { id: "C", src: { x: 0, y: 10 }, dst: { x: 5, y: 15 } },
        ],
        0.01,
      ),
    /fewer than 2 inliers/,
  );
});

test("G-10: recordScanToModelObject preserves cloudId, bounds, and RMSE acceptance", () => {
  const rec = recordScanToModelObject({
    objectId: "PIPE-12",
    elementKind: "pipe",
    cloudId: "CLOUD-A",
    regionBounds: { min: { x: 1, y: 2, z: 3 }, max: { x: 4, y: 5, z: 6 } },
    pointSupportCount: 500,
    fitRmseMm: 3.5,
    maxAllowedRmseMm: 5.0,
  });
  assert.equal(rec.accepted, true);
  assert.equal(rec.cloudId, "CLOUD-A");
  assert.equal(rec.fitRmseMm, 3.5);
});

test("G-11: calculateOrthophotoGsd computes GSD and footprint width with GCP traceability", () => {
  const res = calculateOrthophotoGsd({
    sensorWidthMm: 13.2,
    imageWidthPx: 5472,
    focalLengthMm: 8.8,
    flightAltitudeAglM: 60,
    gcpIds: ["GCP1", "GCP2", "GCP3"],
    gcpRmseM: 0.015,
  });
  // (13.2 * 60 * 100) / (8.8 * 5472) = 79200 / 48153.6 = 1.6447368... cm/px
  assert.ok(Math.abs(res.gsdCmPerPx - 1.6447368421) < 1e-6);
  assert.ok(Math.abs(res.groundWidthM - 90.0) < 1e-6);
  assert.equal(res.gcpCount, 3);
});

test("G-12: queryGisLayerFeatures filters deterministically by layer, attribute, and bbox", () => {
  const features = [
    { id: "F1", layer: "utilities", attributes: { kind: "hydrant", size: 150 }, coord: { x: 10, y: 20 } },
    { id: "F2", layer: "utilities", attributes: { kind: "valve", size: 100 }, coord: { x: 15, y: 25 } },
    { id: "F3", layer: "cadastral", attributes: { kind: "hydrant", size: 150 }, coord: { x: 12, y: 22 } },
  ];
  const res = queryGisLayerFeatures(features, {
    layer: "utilities",
    attrKey: "kind",
    attrValue: "hydrant",
    bbox: { minX: 0, minY: 0, maxX: 20, maxY: 30 },
  });
  assert.equal(res.count, 1);
  assert.equal(res.features[0].id, "F1");
});

test("G-13: exportStakeoutPoints & verifyStakeoutReadback reject invalid delimiters and detect row/order/unit tampering", () => {
  const pts = [
    { id: "S1", e: 100.123456, n: 200.654321, z: 12.5, code: "SET" },
    { id: "S2", e: 110.0, n: 210.0, z: 12.75, code: "COR" },
  ];
  assert.throws(() => exportStakeoutPoints([{ ...pts[0], id: "S,1" }], "m"), /commas/);
  assert.throws(() => exportStakeoutPoints([{ ...pts[0], code: "#HDR" }], "m"), /leading '#'/);

  const exported = exportStakeoutPoints(pts, "m");
  const ok = verifyStakeoutReadback(exported, pts, "m");
  assert.equal(ok.verified, true);
  assert.equal(ok.pointCount, 2);

  // Order swap must fail parity
  const swapped = exportStakeoutPoints([pts[1], pts[0]], "m");
  assert.equal(verifyStakeoutReadback(swapped, pts, "m").verified, false);

  // Unit mismatch must fail
  assert.equal(verifyStakeoutReadback(exported, pts, "mm").verified, false);

  // Coordinate drift > 1e-6 must fail
  const drifted = exported.replace("100.123456", "100.123460");
  assert.equal(verifyStakeoutReadback(drifted, pts, "m").verified, false);
});

test("G-14: compareDeformationEpochs validates Date.parse, matches IDs, and classifies movement vs registration noise", () => {
  const res = compareDeformationEpochs(
    {
      timestampIso: "2026-11-01T00:00:00Z",
      regRmseM: 0.003,
      points: [
        { id: "P1", p: { x: 10, y: 20, z: 5 } },
        { id: "P2", p: { x: 30, y: 40, z: 5 } },
      ],
    },
    {
      timestampIso: "2026-11-15T00:00:00Z",
      regRmseM: 0.004,
      points: [
        { id: "P2", p: { x: 30.02, y: 40, z: 5 } }, // 20 mm > 2 * 5 mm threshold
        { id: "P1", p: { x: 10.004, y: 20, z: 5 } }, // 4 mm <= 10 mm threshold
      ],
    },
    2.0,
  );
  assert.ok(Math.abs(res.combinedRegUncertaintyM - 0.005) < 1e-9);
  assert.ok(Math.abs(res.significanceThresholdM - 0.01) < 1e-9);
  assert.equal(res.measurableMovementCount, 1);
  assert.equal(res.noiseCount, 1);
  assert.equal(res.comparisons[0].classification, "within-registration-noise");
  assert.equal(res.comparisons[1].classification, "measurable-movement");

  assert.throws(
    () =>
      compareDeformationEpochs(
        { timestampIso: "not-a-date", regRmseM: 0.003, points: [{ id: "P1", p: { x: 0, y: 0, z: 0 } }] },
        { timestampIso: "2026-11-15T00:00:00Z", regRmseM: 0.003, points: [{ id: "P1", p: { x: 0, y: 0, z: 0 } }] },
      ),
    /ISO timestamps/,
  );
  assert.throws(
    () =>
      compareDeformationEpochs(
        { timestampIso: "2026-11-15T00:00:00Z", regRmseM: 0.003, points: [{ id: "P1", p: { x: 0, y: 0, z: 0 } }] },
        { timestampIso: "2026-11-01T00:00:00Z", regRmseM: 0.003, points: [{ id: "P1", p: { x: 0, y: 0, z: 0 } }] },
      ),
    /strictly later/,
  );
  assert.throws(
    () =>
      compareDeformationEpochs(
        { timestampIso: "2026-11-01T00:00:00Z", regRmseM: 0.003, points: [{ id: "P1", p: { x: 0, y: 0, z: 0 } }] },
        { timestampIso: "2026-11-15T00:00:00Z", regRmseM: 0.003, points: [{ id: "P2", p: { x: 0, y: 0, z: 0 } }] },
      ),
    /no matching point/,
  );
});

test("G-07 regression: contour touching a single minimum vertex must not emit zero-length segment", () => {
  const res = extractContoursAndSpotElevation(
    [
      { x: 0, y: 0, z: 10 },
      { x: 10, y: 0, z: 11 },
      { x: 0, y: 10, z: 12 },
    ],
    [[0, 1, 2]],
    1.0,
    { x: 1, y: 1 },
  );
  for (const seg of res.contourSegments) {
    const segLen = Math.hypot(seg.end.x - seg.start.x, seg.end.y - seg.start.y);
    assert.ok(
      segLen > 1e-9,
      `Expected positive-length contour segment at z=${seg.zLevel}, got length ${segLen}`,
    );
  }
});

test("G-05 regression: solveCogoParcel supports short courses on projected MGA2020 coordinates", () => {
  const parcel = solveCogoParcel({ e: 500000, n: 7000000 }, [
    { bearingDeg: 17.3, distanceM: 1.0 },
    { bearingDeg: 107.3, distanceM: 1.0 },
    { bearingDeg: 197.3, distanceM: 1.0 },
    { bearingDeg: 287.3, distanceM: 1.0 },
  ]);
  assert.equal(parcel.closed, true);
  assert.equal(parcel.selfIntersecting, false);
  assert.ok(Math.abs((parcel.areaM2 ?? 0) - 1.0) < 1e-4);
});

test("G-03 regression: adjustClosedTraverseBowditch closes multi-leg traverse on projected MGA2020 coordinates", () => {
  const legs = Array.from({ length: 40 }, (_, i) => ({
    stationId: `S${i}`,
    bearingDeg: (13 + i * 37.12345) % 360,
    distanceM: 10 + ((7 + i * 19.73) % 250),
  }));
  const res = adjustClosedTraverseBowditch(
    { e: 500000, n: 7000000 },
    { e: 500000, n: 7000000 },
    legs,
  );
  assert.ok(res.closureErrorAfterAdjustmentM <= 1e-6);
});

test("G-04 regression: parseObsExchange rejects non-numeric/non-string coerced JSON fields", () => {
  const malformedPayload = JSON.stringify({
    schema: "xray-gnss-ts-exchange-v1",
    limits: { maxPdop: true, maxHrmsM: "0.02" },
    observations: [
      {
        obsId: 123,
        instrument: "GNSS",
        fixStatus: "RTK-Fixed",
        pdop: null,
        hrmsM: "",
        vrmsM: false,
        ppm: null,
        satellites: false,
        qualityAccepted: true,
      },
    ],
  });
  assert.throws(() => parseObsExchange(malformedPayload));
});
