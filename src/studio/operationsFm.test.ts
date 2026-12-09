import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeMeterSeries,
  appendConditionAssessment,
  COBIE_SHEET_NAMES,
  decommissionInstalledAsset,
  evaluateAssetManualsAndWarranties,
  evaluateBmsFeedStatus,
  evaluatePracticalCompletion,
  evaluateSlaEscalation,
  exportCobieSpreadsheetPackage,
  forecastLifecycleRenewals,
  generatePreventiveWorkOrders,
  queryAssetRegister,
  reconcileSpaceOccupancy,
  reconcileSparePartsLedger,
  resolveScannedCode,
  transitionReactiveWorkOrder,
  type ConditionAssessment,
  type InstalledAsset,
  type LocationNode,
  type ManualWarrantyLink,
  type ReactiveWorkOrder,
  type ScannableWorkOrder,
} from "./operationsFm.ts";

const LOCATIONS: readonly LocationNode[] = [
  { spaceId: "SP-1", site: "North", building: "Bldg A", level: "L1", spaceName: "Plant", floorAreaM2: 50 },
  { spaceId: "SP-2", site: "North", building: "Bldg A", level: "L2", spaceName: "Office", floorAreaM2: 120 },
];

const ASSETS: readonly InstalledAsset[] = [
  { assetId: "A-1", tag: "AHU-1", name: "Air Handler 1", system: "HVAC", spaceId: "SP-1", qrCode: "QR-1", status: "active" },
  { assetId: "A-2", tag: "FIP-1", name: "Fire Panel 1", system: "Fire", spaceId: "SP-2", qrCode: "QR-2", status: "active" },
  { assetId: "A-3", tag: "PMP-OLD", name: "Old Pump", system: "Hydraulic", spaceId: "SP-1", qrCode: "QR-3", status: "retired" },
];

test("O-01: queryAssetRegister resolves hierarchy paths, combines filters, and rejects invalid inputs", () => {
  const res = queryAssetRegister(ASSETS, LOCATIONS, { assetId: " a-1 ", spaceId: "SP-1", system: "HVAC" });
  assert.equal(res.assets.length, 1);
  assert.equal(res.assets[0].assetId, "A-1");
  assert.equal(res.assets[0].locationPath, "North / Bldg A / L1 / Plant");

  assert.equal(queryAssetRegister(ASSETS, LOCATIONS, { spaceId: "SP-1" }).assets.length, 2);

  assert.throws(() => queryAssetRegister([...ASSETS, ASSETS[0]], LOCATIONS), /Duplicate assetId/);
  assert.throws(() => queryAssetRegister(ASSETS, [...LOCATIONS, LOCATIONS[0]]), /Duplicate spaceId/);
  assert.throws(
    () => queryAssetRegister([{ ...ASSETS[0], assetId: "A-9", qrCode: "  " }], LOCATIONS),
    /blank qrCode/,
  );
  assert.throws(
    () => queryAssetRegister([ASSETS[0], { ...ASSETS[1], qrCode: "QR-1" }], LOCATIONS),
    /Duplicate qrCode/,
  );
  assert.throws(
    () => queryAssetRegister([{ ...ASSETS[0], spaceId: "UNKNOWN" }], LOCATIONS),
    /unknown spaceId/,
  );
});

test("O-02: evaluateAssetManualsAndWarranties enforces UTC calendar dates, current flags, and warranty windows", () => {
  const links: readonly ManualWarrantyLink[] = [
    {
      assetId: "A-1",
      manualId: "M-1-OLD",
      manualRevision: "R1",
      warrantyStart: "2024-01-01",
      warrantyEnd: "2025-01-01",
      vendor: "VendorA",
      isCurrent: false,
    },
    {
      assetId: "A-1",
      manualId: "M-1-CUR",
      manualRevision: "R2",
      warrantyStart: "2025-01-01",
      warrantyEnd: "2026-12-20",
      vendor: "VendorA",
      isCurrent: true,
    },
    {
      assetId: "A-2",
      manualId: "M-2",
      manualRevision: "R1",
      warrantyStart: "2024-01-01",
      warrantyEnd: "2026-11-30",
      vendor: "VendorB",
    },
  ];

  const report = evaluateAssetManualsAndWarranties(ASSETS, links, "2026-12-06");
  const a1 = report.records.find((r) => r.assetId === "A-1")!;
  const a2 = report.records.find((r) => r.assetId === "A-2")!;
  assert.equal(a1.manualId, "M-1-CUR");
  assert.equal(a1.daysRemaining, 14);
  assert.equal(a1.warrantyStatus, "expiring-soon");
  assert.equal(a2.daysRemaining, -6);
  assert.equal(a2.warrantyStatus, "expired");

  const activeReport = evaluateAssetManualsAndWarranties(ASSETS, [links[1]], "2026-10-01");
  assert.equal(activeReport.records[0].warrantyStatus, "active");

  assert.throws(
    () =>
      evaluateAssetManualsAndWarranties(
        ASSETS,
        [{ ...links[1], warrantyEnd: "2026-02-30" }],
        "2026-12-06",
      ),
    /not a real calendar date/,
  );
  assert.throws(
    () =>
      evaluateAssetManualsAndWarranties(
        ASSETS,
        [{ ...links[1], warrantyStart: "2027-01-01", warrantyEnd: "2026-01-01" }],
        "2026-12-06",
      ),
    /warrantyEnd before warrantyStart/,
  );
  assert.throws(
    () =>
      evaluateAssetManualsAndWarranties(
        ASSETS,
        [links[1], { ...links[1], manualId: "M-DUP" }],
        "2026-12-06",
      ),
    /exactly one isCurrent: true/,
  );
});

test("O-03: evaluatePracticalCompletion keeps open defects visible and blocks readiness until verified-closed", () => {
  const openReport = evaluatePracticalCompletion(ASSETS, [
    { defectId: "D-1", assetId: "A-1", title: "Leak", severity: "critical", status: "open" },
    { defectId: "D-2", assetId: "A-2", title: "Label", severity: "minor", status: "rectified" },
    { defectId: "D-3", assetId: "A-2", title: "Paint", severity: "minor", status: "verified-closed" },
  ]);
  assert.equal(openReport.readyForPracticalCompletion, false);
  assert.equal(openReport.openDefects.length, 2);
  assert.equal(openReport.criticalOpenCount, 1);
  assert.equal(openReport.minorOpenCount, 1);

  const closedReport = evaluatePracticalCompletion(ASSETS, [
    { defectId: "D-1", assetId: "A-1", title: "Leak", severity: "critical", status: "verified-closed" },
  ]);
  assert.equal(closedReport.readyForPracticalCompletion, true);
  assert.equal(closedReport.openDefects.length, 0);

  assert.throws(
    () =>
      evaluatePracticalCompletion(ASSETS, [
        { defectId: "D-1", assetId: "A-1", title: "A", severity: "minor", status: "open" },
        { defectId: "D-1", assetId: "A-2", title: "B", severity: "minor", status: "open" },
      ]),
    /Duplicate defectId/,
  );
  assert.throws(
    () =>
      evaluatePracticalCompletion(ASSETS, [
        { defectId: "D-9", assetId: "MISSING", title: "A", severity: "minor", status: "open" },
      ]),
    /unknown assetId/,
  );
});

test("O-04: generatePreventiveWorkOrders emits deterministic due WOs and bounds total output", () => {
  const wos = generatePreventiveWorkOrders(
    [{ planId: "P1", assetId: "A-1", taskTitle: "Inspect", intervalDays: 30, firstDueDay: 10, horizonDay: 100 }],
    ["A-1"],
  );
  assert.deepEqual(
    wos.map((w) => [w.woId, w.dueDay]),
    [
      ["pm-P1-d10", 10],
      ["pm-P1-d40", 40],
      ["pm-P1-d70", 70],
      ["pm-P1-d100", 100],
    ],
  );

  assert.throws(
    () =>
      generatePreventiveWorkOrders(
        [{ planId: "P1", assetId: "A-1", taskTitle: "T", intervalDays: 1, firstDueDay: 0, horizonDay: 50000 }],
        ["A-1"],
        10000,
      ),
    /exceed maxGeneratedWos/,
  );
  assert.throws(
    () =>
      generatePreventiveWorkOrders(
        [{ planId: "P1", assetId: "A-1", taskTitle: "T", intervalDays: 0, firstDueDay: 0, horizonDay: 10 }],
        ["A-1"],
      ),
    /intervalDays/,
  );
});

test("O-05: transitionReactiveWorkOrder enforces linear progression and stage-specific fields", () => {
  const wo0: ReactiveWorkOrder = {
    woId: "WO-1",
    assetId: "A-1",
    description: "Fan noise",
    state: "requested",
    history: [{ state: "requested", actor: "Requester" }],
  };

  assert.throws(() => transitionReactiveWorkOrder(wo0, "verified", "Sup"), /cannot transition directly/);
  assert.throws(() => transitionReactiveWorkOrder(wo0, "assigned", "   "), /Actor is required/);

  const wo1 = transitionReactiveWorkOrder(wo0, "assigned", "Dispatcher", "Tech Sam");
  assert.equal(wo1.state, "assigned");
  assert.equal(wo1.assignee, "Tech Sam");

  assert.throws(() => transitionReactiveWorkOrder(wo1, "completed", "Tech Sam", "Done"), /cannot transition directly/);

  const wo2 = transitionReactiveWorkOrder(wo1, "in-progress", "Tech Sam");
  assert.throws(() => transitionReactiveWorkOrder(wo2, "completed", "Tech Sam", "   "), /completion note is required/);

  const wo3 = transitionReactiveWorkOrder(wo2, "completed", "Tech Sam", "Replaced bearing");
  assert.equal(wo3.completionNote, "Replaced bearing");

  const wo4 = transitionReactiveWorkOrder(wo3, "verified", "Supervisor Lee");
  assert.equal(wo4.state, "verified");
  assert.equal(wo4.verifier, "Supervisor Lee");
  assert.equal(wo4.history.length, 5);
});

test("O-06: appendConditionAssessment validates score/date/evidence and maintains chronological sort", () => {
  const initial: readonly ConditionAssessment[] = [
    {
      inspectionId: "I-2",
      assetId: "A-1",
      method: "vibration",
      inspectedOn: "2026-06-15",
      score: 3,
      evidenceRef: "ref-2",
      inspector: "Bob",
    },
  ];
  const updated = appendConditionAssessment(
    initial,
    {
      inspectionId: "I-1",
      assetId: "A-1",
      method: "visual",
      inspectedOn: "2026-02-01",
      score: 5,
      evidenceRef: "ref-1",
      inspector: "Alice",
    },
    ["A-1"],
  );
  assert.deepEqual(updated.map((c) => c.inspectionId), ["I-1", "I-2"]);

  assert.throws(
    () => appendConditionAssessment(updated, { ...initial[0], inspectionId: "I-2" }, ["A-1"]),
    /Duplicate inspectionId/,
  );
  assert.throws(
    () =>
      appendConditionAssessment(
        updated,
        { ...initial[0], inspectionId: "I-3", score: 6 as 5 },
        ["A-1"],
      ),
    /score must be an integer/,
  );
});

test("O-07: reconcileSparePartsLedger scales milli-units, refuses over-draw atomically, and conserves stock", () => {
  const report = reconcileSparePartsLedger(
    [{ partId: "P-OIL", name: "Compressor Oil", unit: "L", initialQty: 0.3, reorderThreshold: 0.15 }],
    [
      { txId: "T-1", partId: "P-OIL", workOrderId: "WO-1", qty: 0.1 },
      { txId: "T-2", partId: "P-OIL", workOrderId: "WO-1", qty: 0.5 }, // over-draw -> atomic refusal
      { txId: "T-3", partId: "P-OIL", workOrderId: "WO-1", qty: 0.1 },
    ],
    ["WO-1"],
  );

  assert.equal(report.allAccepted, false);
  assert.equal(report.acceptedTransactions.length, 2);
  assert.equal(report.refusedTransactions.length, 1);
  assert.equal(report.refusedTransactions[0].txId, "T-2");
  assert.equal(report.refusedTransactions[0].availableBalance, 0.2);
  assert.equal(report.parts[0].consumedQty, 0.2);
  assert.equal(report.parts[0].endingQty, 0.1);
  assert.equal(report.parts[0].reorderNeeded, true);

  assert.throws(
    () =>
      reconcileSparePartsLedger(
        [{ partId: "P-1", name: "X", unit: "ea", initialQty: 1, reorderThreshold: 0 }],
        [{ txId: "T-1", partId: "P-1", workOrderId: "WO-1", qty: 0.1234 }],
        ["WO-1"],
      ),
    /at most 3 fractional decimal places/,
  );
});

test("O-08: resolveScannedCode preserves retired assets and enforces guest/field-tech/supervisor redaction", () => {
  const manuals: readonly ManualWarrantyLink[] = [
    {
      assetId: "A-3",
      manualId: "OM-PMP",
      manualRevision: "R1",
      warrantyStart: "2020-01-01",
      warrantyEnd: "2022-01-01",
      vendor: "PumpCo",
    },
  ];
  const wos: readonly ScannableWorkOrder[] = [
    {
      woId: "WO-99",
      assetId: "A-3",
      description: "Decommission flush",
      state: "verified",
      costNote: "Secret cost $900",
      estimatedCostAud: 900,
    },
  ];

  const guest = resolveScannedCode("  QR-3 ", ASSETS, manuals, wos, "guest");
  assert.equal(guest.asset.status, "retired");
  assert.equal(guest.manuals.length, 0);
  assert.equal(guest.workOrders.length, 0);
  assert.equal(guest.costRestricted, true);
  assert.equal("qrCode" in guest.asset, false);

  const tech = resolveScannedCode("QR-3", ASSETS, manuals, wos, "field-tech");
  assert.equal(tech.manuals.length, 1);
  assert.equal(tech.workOrders.length, 1);
  assert.equal(tech.costRestricted, true);
  assert.equal("costNote" in tech.workOrders[0], false);
  assert.equal("estimatedCostAud" in tech.workOrders[0], false);

  const sup = resolveScannedCode("QR-3", ASSETS, manuals, wos, "supervisor");
  assert.equal(sup.costRestricted, false);
  assert.equal((sup.workOrders[0] as ScannableWorkOrder).costNote, "Secret cost $900");
});

test("O-09: reconcileSpaceOccupancy handles updates, zero maxCapacity without NaN/Infinity, and totals", () => {
  const report = reconcileSpaceOccupancy(
    [
      { spaceId: "S-1", name: "Office", floorAreaM2: 100, targetM2PerPerson: 10, assignedOccupants: 8 },
      { spaceId: "S-2", name: "Cupboard", floorAreaM2: 4, targetM2PerPerson: 10, assignedOccupants: 1 },
    ],
    [{ spaceId: "S-1", assignedOccupants: 12 }],
  );

  assert.equal(report.spaces[0].maxCapacity, 10);
  assert.equal(report.spaces[0].utilizationPct, 120);
  assert.equal(report.spaces[0].overCapacity, true);
  assert.equal(report.spaces[1].maxCapacity, 0);
  assert.equal(report.spaces[1].utilizationPct, null);
  assert.equal(report.spaces[1].overCapacity, true);
  assert.equal(report.totalFloorAreaM2, 104);
  assert.equal(report.totalAssignedOccupants, 13);

  assert.throws(
    () =>
      reconcileSpaceOccupancy(
        [{ spaceId: "S-1", name: "Office", floorAreaM2: 100, targetM2PerPerson: 10, assignedOccupants: 5 }],
        [{ spaceId: "NOPE", assignedOccupants: 1 }],
      ),
    /unknown spaceId/,
  );
});

test("O-10: analyzeMeterSeries handles empty series, detects gaps, and checks calibration expiry", () => {
  const cfg = {
    meterId: "M-1",
    unit: "kWh",
    expectedIntervalMin: 15,
    calibratedOn: "2026-01-01",
    calibrationValidDays: 180,
  };

  const empty = analyzeMeterSeries(cfg, [], "2026-06-01");
  assert.equal(empty.count, 0);
  assert.equal(empty.averageValue, null);
  assert.equal(empty.gaps.length, 0);
  assert.equal(empty.calibrationExpired, false);

  const t0 = Date.UTC(2026, 6, 10, 0, 0, 0);
  const series = analyzeMeterSeries(
    cfg,
    [
      { timestampMs: t0, value: 10, unit: "kWh" },
      { timestampMs: t0 + 15 * 60_000, value: 20, unit: "kWh" },
      { timestampMs: t0 + 60 * 60_000, value: 30, unit: "kWh" },
    ],
    "2026-07-10",
  );
  assert.equal(series.count, 3);
  assert.equal(series.averageValue, 20);
  assert.equal(series.gaps.length, 1);
  assert.equal(series.gaps[0].actualIntervalMin, 45);
  assert.equal(series.calibrationExpired, true);

  assert.throws(
    () => analyzeMeterSeries(cfg, [{ timestampMs: t0, value: 10, unit: "L" }], "2026-07-10"),
    /unit mismatch/,
  );
});

test("O-11: evaluateBmsFeedStatus distinguishes current, stale, future-timestamp, and disconnected feeds", () => {
  const now = 1_000_000;
  const res = evaluateBmsFeedStatus(
    [
      { pointId: "F-1", label: "SAT", value: 15, unit: "C", connected: true, lastReadingMs: now - 1000, maxAgeMs: 5000 },
      { pointId: "F-2", label: "RAT", value: 22, unit: "C", connected: true, lastReadingMs: now - 6000, maxAgeMs: 5000 },
      { pointId: "F-3", label: "Future", value: 10, unit: "C", connected: true, lastReadingMs: now + 100, maxAgeMs: 5000 },
      { pointId: "F-4", label: "Offline", value: 0, unit: "C", connected: false, lastReadingMs: now - 100, maxAgeMs: 5000 },
    ],
    now,
  );
  assert.equal(res.currentCount, 1);
  assert.equal(res.staleCount, 2);
  assert.equal(res.disconnectedCount, 1);
  assert.equal(res.feeds.every((f) => (f.status === "current") === f.isCurrent), true);

  assert.throws(
    () =>
      evaluateBmsFeedStatus(
        [{ pointId: "F-5", label: "Bad", value: Number.NaN, unit: "C", connected: true, lastReadingMs: now, maxAgeMs: 5000 }],
        now,
      ),
    /value must be finite/,
  );
});

test("O-12: evaluateSlaEscalation computes O(1) Mon-Fri 08:00-17:00 UTC business hours and escalations", () => {
  const policies = { C1: { P1Hours: 4, P2Hours: 16, P3Hours: 40 } };
  // 2026-12-04 is Friday. 15:00Z Fri -> 11:00Z Mon (2026-12-07) = 2h Fri + 3h Mon = 5h
  const res = evaluateSlaEscalation(
    [
      {
        ticketId: "T-P1",
        contractId: "C1",
        priority: "P1",
        openedIso: "2026-12-04T15:00:00Z",
        evaluatedIso: "2026-12-07T11:00:00Z",
      },
      {
        ticketId: "T-P2",
        contractId: "C1",
        priority: "P2",
        openedIso: "2026-12-04T15:00:00Z",
        evaluatedIso: "2026-12-07T11:00:00Z",
      },
    ],
    policies,
  );
  assert.equal(res.tickets[0].elapsedBusinessHours, 5);
  assert.equal(res.tickets[0].escalated, true);
  assert.equal(res.tickets[0].overdueHours, 1);
  assert.equal(res.tickets[1].escalated, false);
  assert.equal(res.escalatedCount, 1);

  // Multi-week span O(1) check: Mon 08:00Z to Mon +14 days 08:00Z = 10 business days * 9h = 90h
  const longSpan = evaluateSlaEscalation(
    [
      {
        ticketId: "T-LONG",
        contractId: "C1",
        priority: "P3",
        openedIso: "2026-12-07T08:00:00Z",
        evaluatedIso: "2026-12-21T08:00:00Z",
      },
    ],
    policies,
  );
  assert.equal(longSpan.tickets[0].elapsedBusinessHours, 90);
  assert.equal(longSpan.tickets[0].overdueHours, 50);
});

test("O-13: forecastLifecycleRenewals retains condition/escalation assumptions and calculates renewal budgets", () => {
  const forecast = forecastLifecycleRenewals(
    [
      {
        assetId: "A-1",
        name: "AHU-1",
        conditionScore: 3,
        remainingLifeYears: 2,
        baseReplacementAud: 10000,
        escalationPctPerYr: 10,
      },
      {
        assetId: "A-2",
        name: "FIP-1",
        conditionScore: 5,
        remainingLifeYears: 0,
        baseReplacementAud: 5000,
        escalationPctPerYr: 4,
      },
    ],
    2026,
  );
  assert.equal(forecast.rows[0].renewalYear, 2028);
  assert.equal(forecast.rows[0].escalatedCostAud, 12100);
  assert.equal(forecast.rows[0].conditionScore, 3);
  assert.equal(forecast.rows[0].escalationPctPerYr, 10);
  assert.equal(forecast.rows[1].renewalYear, 2026);
  assert.equal(forecast.rows[1].escalatedCostAud, 5000);
  assert.equal(forecast.totalForecastAud, 17100);
});

test("O-14: decommissionInstalledAsset retires active asset, records disposal, and preserves history count", () => {
  const result = decommissionInstalledAsset(
    ASSETS[0],
    { retiredOn: "2026-12-06", method: "recycle", manifestRef: "MAN-778" },
    12,
  );
  assert.equal(result.asset.status, "retired");
  assert.equal(result.disposalRecord.manifestRef, "MAN-778");
  assert.equal(result.preservedHistoryCount, 12);

  assert.throws(
    () =>
      decommissionInstalledAsset(
        result.asset,
        { retiredOn: "2026-12-07", method: "recycle", manifestRef: "MAN-779" },
        12,
      ),
    /already retired/,
  );
  assert.throws(
    () =>
      decommissionInstalledAsset(
        ASSETS[0],
        { retiredOn: "2026-12-06", method: "landfill", manifestRef: "   " },
        0,
      ),
    /manifestRef/,
  );
});

test("O-15: exportCobieSpreadsheetPackage produces valid 10-sheet COBie v2.4 SpreadsheetML and CSV bundle with XML/CSV escaping", () => {
  const pkg = exportCobieSpreadsheetPackage({
    facilityName: "Block A & Plant",
    siteName: "North <Campus>",
    projectName: 'X-Ray "FM" Handover',
    createdBy: "fm@xray.example",
    createdOnIso: "2026-12-06T00:00:00Z",
    locations: LOCATIONS,
    assets: ASSETS,
    manuals: [
      {
        assetId: "A-1",
        manualId: "OM-AHU-1",
        manualRevision: "Rev B",
        warrantyStart: "2025-01-01",
        warrantyEnd: "2027-01-01",
        vendor: "Temperzone & Co",
        isCurrent: true,
      },
    ],
    pmPlans: [
      {
        planId: "PM-AHU-Q",
        assetId: "A-1",
        taskTitle: "Filter check, coil wash & belt inspect",
        intervalDays: 90,
        firstDueDay: 0,
        horizonDay: 360,
      },
    ],
    spares: [
      {
        partId: "PART-1",
        name: 'Filter "F7", 592x592',
        unit: "ea",
        initialQty: 12,
        reorderThreshold: 4,
      },
    ],
  });

  assert.equal(pkg.version, "COBie v2.4");
  assert.deepEqual(pkg.sheetNames, COBIE_SHEET_NAMES);
  assert.equal(pkg.sheetNames.length, 10);
  assert.equal(pkg.sheetCounts.Facility, 1);
  assert.equal(pkg.sheetCounts.Floor, 2);
  assert.equal(pkg.sheetCounts.Space, 2);
  assert.equal(pkg.sheetCounts.Zone, 2);
  assert.equal(pkg.sheetCounts.Type, 3);
  assert.equal(pkg.sheetCounts.Component, 3);
  assert.equal(pkg.sheetCounts.System, 3);
  assert.equal(pkg.sheetCounts.Document, 1);
  assert.equal(pkg.sheetCounts.Spare, 1);
  assert.equal(pkg.sheetCounts.Job, 1);

  // Verify SpreadsheetML contains all 10 Worksheet tabs and proper XML escaping
  assert.match(pkg.spreadsheetMlXml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(pkg.spreadsheetMlXml, /<\?mso-application progid="Excel\.Sheet"\?>/);
  for (const sheet of COBIE_SHEET_NAMES) {
    assert.ok(
      pkg.spreadsheetMlXml.includes(`<Worksheet ss:Name="${sheet}">`),
      `Missing Worksheet tab ${sheet}`,
    );
    assert.ok(pkg.csvSheets[sheet].length > 0, `Missing CSV content for ${sheet}`);
    assert.ok(pkg.combinedCsvBundle.includes(`=== COBie Sheet: ${sheet}`), `Missing combined CSV section ${sheet}`);
  }
  assert.ok(pkg.spreadsheetMlXml.includes("Block A &amp; Plant"));
  assert.ok(pkg.spreadsheetMlXml.includes("North &lt;Campus&gt;"));
  assert.ok(pkg.spreadsheetMlXml.includes("X-Ray &quot;FM&quot; Handover"));

  // Verify CSV escaping for commas & quotes in Spare and Job sheets
  assert.ok(pkg.csvSheets.Spare.includes('"Filter ""F7"", 592x592"'));
  assert.ok(pkg.csvSheets.Job.includes('"Filter check, coil wash & belt inspect (Asset A-1)"'));

  // Fail-closed validation on unknown spaceId
  assert.throws(
    () =>
      exportCobieSpreadsheetPackage({
        facilityName: "F1",
        siteName: "S1",
        projectName: "P1",
        createdBy: "u@x.example",
        createdOnIso: "2026-12-06",
        locations: LOCATIONS,
        assets: [{ ...ASSETS[0], spaceId: "MISSING-SP" }],
      }),
    /unknown spaceId/i,
  );
});

test("O-15: exportCobieSpreadsheetPackage neutralizes CSV formula triggers (=, +, -, @) per I-09", () => {
  const pkg = exportCobieSpreadsheetPackage({
    facilityName: "=CMD('calc')",
    siteName: "+1+1",
    projectName: "-2+3",
    createdBy: "@SUM(1,1)",
    createdOnIso: "2026-12-06T00:00:00Z",
    locations: LOCATIONS,
    assets: [
      {
        ...ASSETS[0],
        name: '=HYPERLINK("http://evil","click")',
      },
    ],
  });

  const facilityDataRow = pkg.csvSheets.Facility.split("\r\n")[1];
  const componentDataRow = pkg.csvSheets.Component.split("\r\n")[1];
  assert.ok(facilityDataRow.includes("'=CMD('calc')"), `Expected neutralized '=' trigger in: ${facilityDataRow}`);
  assert.ok(facilityDataRow.includes("'+1+1"), `Expected neutralized '+' trigger in: ${facilityDataRow}`);
  assert.ok(facilityDataRow.includes("'-2+3"), `Expected neutralized '-' trigger in: ${facilityDataRow}`);
  assert.ok(facilityDataRow.includes("'@SUM(1,1)"), `Expected neutralized '@' trigger in: ${facilityDataRow}`);
  assert.ok(
    componentDataRow.includes("'=HYPERLINK("),
    `Expected neutralized '=HYPERLINK' trigger in: ${componentDataRow}`,
  );
});
