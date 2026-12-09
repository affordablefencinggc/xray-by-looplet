import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeResourceCapacity,
  archiveCloseoutRecord,
  auditDeliverablesAtDay,
  calculateEvmAndSCurve,
  calculateProgrammeSchedule,
  issueScopeBaseline,
  mutateScopeInPlace,
  reconcileContractCommitments,
  reconcileProcurementSchedule,
  reconcileProgressClaimEvidence,
  registerMeetingDecision,
  reopenCloseoutRecord,
  resolveProjectDirectory,
  reviseIssuedScope,
  rollupWbsAndCostCodes,
  searchPermittedPortfolio,
  updateContactRecord,
  updateDeliverable,
  validateBriefTraceability,
  verifyScopeDigest,
} from "./programmeCommercial.ts";

test("J-01: updates mutable contact fields while preserving immutable contactId and propagating to directory", () => {
  const contacts = [
    {
      contactId: "CON-1",
      name: "Alice Smith",
      email: "alice@old.example",
      phone: "0400000001",
      company: "Acme",
    },
  ];
  const sites = [{ siteId: "SITE-1", address: "1 Main St", lotPlan: "Lot 1" }];
  const links = [
    { projectId: "PRJ-1", siteId: "SITE-1", contactId: "CON-1", role: "client" as const },
    { projectId: "PRJ-2", siteId: "SITE-99", contactId: "CON-1", role: "consultant" as const },
  ];

  const updated = updateContactRecord(contacts, "CON-1", {
    email: "alice@new.example",
    phone: "0499999999",
  });
  assert.equal(updated[0].contactId, "CON-1");
  assert.equal(updated[0].email, "alice@new.example");

  const dir = resolveProjectDirectory(links, sites, updated);
  assert.equal(dir.resolved.length, 1);
  assert.equal(dir.resolved[0].contact.email, "alice@new.example");
  assert.equal(dir.brokenLinks.length, 1);
  assert.match(dir.brokenLinks[0].reason, /SITE-99/);

  assert.throws(() => updateContactRecord(contacts, "CON-MISSING", { name: "X" }), /Unknown/);
  assert.throws(() => updateContactRecord(contacts, "CON-1", { email: "   " }), /non-empty/);
});

test("J-02: brief traceability separates valid linked rows from orphans", () => {
  const res = validateBriefTraceability(
    [
      { reqId: "R1", statement: "Fence 1.8m", ownerId: "P1", deliverableId: "D1", status: "verified" },
      { reqId: "R2", statement: "Missing owner", ownerId: " ", deliverableId: "D1", status: "open" },
      { reqId: "R3", statement: "Missing deliv", ownerId: "P1", deliverableId: "D99", status: "open" },
    ],
    ["P1"],
    ["D1"],
  );
  assert.equal(res.ok, false);
  assert.equal(res.matrix.length, 1);
  assert.equal(res.orphans.length, 2);
  assert.equal(res.orphans[0].missingOwner, true);
  assert.equal(res.orphans[1].missingDeliverable, true);
});

test("J-03: issued scope baseline is frozen and immutable; changes require new revision", () => {
  const rev1 = issueScopeBaseline({
    scopeId: "SCP-1",
    included: ["Fence"],
    exclusions: ["Asbestos"],
    assumptions: ["Level ground"],
  });
  assert.equal(rev1.frozen, true);
  assert.equal(Object.isFrozen(rev1), true);
  assert.equal(Object.isFrozen(rev1.included), true);
  assert.equal(verifyScopeDigest(rev1), true);

  const blocked = mutateScopeInPlace(rev1, { included: ["Changed"] });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.match(blocked.error, /immutable/i);

  const history = reviseIssuedScope(
    [rev1],
    ["Fence", "Gate"],
    ["Asbestos"],
    ["Level ground"],
    "Added sliding gate",
  );
  assert.equal(history.length, 2);
  assert.equal(history[0].digest, rev1.digest);
  assert.equal(history[1].revision, 2);
  assert.equal(verifyScopeDigest(history[1]), true);
  assert.throws(
    () => reviseIssuedScope(history, ["Fence"], [], [], "   "),
    /reason/i,
  );
});

test("J-04: WBS & cost code rollup prevents non-leaf double-counting and rejects cycles/duplicates", () => {
  const nodes = [
    { code: "1", parentCode: null, label: "Root" },
    { code: "1.1", parentCode: "1", label: "Posts" },
    { code: "1.2", parentCode: "1", label: "Panels" },
  ];
  const tasks = [
    { taskId: "T1", wbsCode: "1.1", costCode: "CC-STEEL", quantity: 10, unit: "ea", unitRateCents: 5000 },
    { taskId: "T2", wbsCode: "1.2", costCode: "CC-PANEL", quantity: 20, unit: "m", unitRateCents: 12000 },
  ];
  const rollup = rollupWbsAndCostCodes(nodes, tasks);
  assert.equal(rollup.duplicateTaskCount, 0);
  assert.equal(rollup.grandTotalCents, 290000);
  const root = rollup.wbsTotals.find((n) => n.code === "1")!;
  assert.equal(root.isLeaf, false);
  assert.equal(root.directCents, 0);
  assert.equal(root.rolledUpCents, 290000);

  // Non-leaf assignment rejected to prevent double-counting
  assert.throws(
    () =>
      rollupWbsAndCostCodes(nodes, [
        ...tasks,
        { taskId: "T3", wbsCode: "1", costCode: "CC-STEEL", quantity: 1, unit: "ea", unitRateCents: 100 },
      ]),
    /non-leaf/i,
  );

  // Cycle rejected
  assert.throws(
    () =>
      rollupWbsAndCostCodes(
        [
          { code: "A", parentCode: "B", label: "A" },
          { code: "B", parentCode: "A", label: "B" },
        ],
        [],
      ),
    /Cycle/i,
  );
});

test("J-05: programme schedule computes FS/SS CPM critical path, cycles, and constraint/deadline conflicts", () => {
  const res = calculateProgrammeSchedule([
    { taskId: "A", label: "A", durationDays: 5, dependencies: [] },
    { taskId: "B", label: "B", durationDays: 6, dependencies: [{ predecessorId: "A", type: "FS", lagDays: 0 }] },
    { taskId: "C", label: "C", durationDays: 4, dependencies: [{ predecessorId: "A", type: "SS", lagDays: 2 }] },
    { taskId: "D", label: "D", durationDays: 3, dependencies: [{ predecessorId: "B", type: "FS", lagDays: 1 }, { predecessorId: "C", type: "FS", lagDays: 0 }], deadlineDay: 14 },
  ]);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  // A: 0..5, B: 5..11, C: 2..6, D: max(11+1, 6)=12..15 -> deadlineDay 14 violated by 1 day
  assert.equal(res.projectDurationDays, 15);
  assert.deepEqual(res.criticalPathIds, ["A", "B", "D"]);
  assert.equal(res.conflicts.length, 1);
  assert.equal(res.conflicts[0].kind, "deadline-conflict");

  const cycle = calculateProgrammeSchedule([
    { taskId: "X", label: "X", durationDays: 2, dependencies: [{ predecessorId: "Y", type: "FS" }] },
    { taskId: "Y", label: "Y", durationDays: 2, dependencies: [{ predecessorId: "X", type: "FS" }] },
  ]);
  assert.equal(cycle.ok, false);
  assert.equal(cycle.conflicts[0].kind, "cycle");

  const constraint = calculateProgrammeSchedule([
    { taskId: "A", label: "A", durationDays: 4, dependencies: [] },
    { taskId: "B", label: "B", durationDays: 2, dependencies: [{ predecessorId: "A", type: "FS" }], fixedStartDay: 2 },
  ]);
  assert.equal(constraint.ok, true);
  if (constraint.ok) {
    assert.equal(constraint.conflicts[0].kind, "constraint-conflict");
  }
});

test("J-06: overdue deliverables remain assigned and visible", () => {
  const items = [
    { deliverableId: "D1", title: "GA Plan", ownerId: "eng-1", dueDay: 10, status: "in-progress" as const },
    { deliverableId: "D2", title: "Spec", ownerId: "eng-2", dueDay: 10, status: "submitted" as const },
  ];
  assert.throws(() => updateDeliverable(items, "D1", { ownerId: "  " }), /empty ownerId/i);

  const audit = auditDeliverablesAtDay(items, 14);
  assert.equal(audit.overdueCount, 1);
  assert.equal(audit.overdueList[0].deliverableId, "D1");
  assert.equal(audit.overdueList[0].ownerId, "eng-1");
  assert.equal(audit.overdueList[0].daysOverdue, 4);
});

test("J-07: sweep-line detects overlapping overallocation and permits abutting intervals", () => {
  const resources = [
    { resourceId: "R1", name: "Installer", kind: "person" as const, maxUnitsPerDay: 1 },
  ];
  // Touching at day 4: [1,4) and [4,7) should NOT overallocate
  const clean = analyzeResourceCapacity(resources, [
    { taskId: "T1", resourceId: "R1", startDay: 1, endDayExclusive: 4, unitsPerDay: 1 },
    { taskId: "T2", resourceId: "R1", startDay: 4, endDayExclusive: 7, unitsPerDay: 1 },
  ]);
  assert.equal(clean.ok, true);
  assert.equal(clean.overallocations.length, 0);

  // Overlapping on [3, 5)
  const over = analyzeResourceCapacity(resources, [
    { taskId: "T1", resourceId: "R1", startDay: 1, endDayExclusive: 5, unitsPerDay: 0.75 },
    { taskId: "T2", resourceId: "R1", startDay: 3, endDayExclusive: 7, unitsPerDay: 0.5 },
  ]);
  assert.equal(over.ok, false);
  assert.equal(over.overallocations.length, 1);
  assert.equal(over.overallocations[0].startDay, 3);
  assert.equal(over.overallocations[0].endDayExclusive, 5);
  assert.equal(over.overallocations[0].excessUnits, 0.25);
});

test("J-08: contract commitments exclude draft/cancelled POs and detect over-commitment", () => {
  const recon = reconcileContractCommitments("CTR-1", 500000, 100000, [
    { poId: "PO-1", supplier: "A", status: "committed", amountCents: 450000 },
    { poId: "PO-2", supplier: "B", status: "draft", amountCents: 300000 },
    { poId: "PO-3", supplier: "C", status: "cancelled", amountCents: 200000 },
  ]);
  assert.equal(recon.authorizedScopeCents, 600000);
  assert.equal(recon.committedCents, 450000);
  assert.equal(recon.remainingCents, 150000);
  assert.equal(recon.overCommitted, false);
  assert.equal(recon.excludedOrders.length, 2);
});

test("J-10: procurement schedule distinguishes on-track, late-to-order, and delivery-slippage", () => {
  const report = reconcileProcurementSchedule(
    [
      { itemId: "I1", description: "Posts", requiredOnSiteDay: 10, leadTimeDays: 5, orderStatus: "not-ordered", orderedDay: null },
      { itemId: "I2", description: "Gate", requiredOnSiteDay: 10, leadTimeDays: 5, orderStatus: "ordered", orderedDay: 7 },
      { itemId: "I3", description: "Screws", requiredOnSiteDay: 10, leadTimeDays: 5, orderStatus: "received", orderedDay: 8 },
    ],
    6,
  );
  assert.equal(report.lines[0].statusFlag, "late-to-order");
  assert.equal(report.lines[1].statusFlag, "delivery-slippage");
  assert.equal(report.lines[1].scheduleSlackDays, -2);
  assert.equal(report.lines[2].statusFlag, "on-track");

  assert.throws(
    () =>
      reconcileProcurementSchedule(
        [{ itemId: "BAD", description: "X", requiredOnSiteDay: 10, leadTimeDays: 5, orderStatus: "ordered", orderedDay: null }],
        1,
      ),
    /requires orderedDay/i,
  );
});

test("J-11: meeting decisions must link to valid document, revision, and follow-up owner", () => {
  const next = registerMeetingDecision(
    [],
    {
      decisionId: "MD-1",
      meetingRef: "PCG-1",
      summary: "Relocate pier",
      documentId: "DWG-A101",
      documentRevision: "Rev B",
      followUpOwnerId: "eng-1",
      dueDay: 10,
      status: "open",
    },
    ["DWG-A101"],
  );
  assert.equal(next.length, 1);

  assert.throws(
    () =>
      registerMeetingDecision(
        next,
        {
          decisionId: "MD-2",
          meetingRef: "PCG-1",
          summary: "Missing doc",
          documentId: "DWG-UNKNOWN",
          documentRevision: "Rev A",
          followUpOwnerId: "eng-1",
          dueDay: 10,
          status: "open",
        },
        ["DWG-A101"],
      ),
    /Unknown or empty documentId/i,
  );
});

test("J-12: progress claim evidence rejects unverified measurements and cumulative over-claims", () => {
  const measurements = [
    { measurementId: "M1", description: "Fence", unit: "m", approvedQty: 10, rateCents: 10000, approvalState: "approved" as const },
    { measurementId: "M2", description: "Draft", unit: "m", approvedQty: 10, rateCents: 10000, approvalState: "unverified" as const },
  ];

  const valid = reconcileProgressClaimEvidence(measurements, [
    { claimNumber: 1, periodEnd: "2026-12-01", measurementId: "M1", claimedQty: 6 },
    { claimNumber: 2, periodEnd: "2026-12-05", measurementId: "M1", claimedQty: 4 },
  ]);
  assert.equal(valid.totalClaimCents, 100000);
  assert.equal(valid.cumulativeByMeasurement["M1"], 10);

  // Cumulative over-claim across claims 1 + 2 = 11 > 10 rejected
  assert.throws(
    () =>
      reconcileProgressClaimEvidence(measurements, [
        { claimNumber: 1, periodEnd: "2026-12-01", measurementId: "M1", claimedQty: 6 },
        { claimNumber: 2, periodEnd: "2026-12-05", measurementId: "M1", claimedQty: 5 },
      ]),
    /exceeds approved quantity/i,
  );

  // Unverified measurement rejected
  assert.throws(
    () =>
      reconcileProgressClaimEvidence(measurements, [
        { claimNumber: 1, periodEnd: "2026-12-01", measurementId: "M2", claimedQty: 2 },
      ]),
    /unverified/i,
  );
});

test("J-13: portfolio search enforces userId permission before query and aggregate totals", () => {
  const jobs = [
    { jobId: "1", name: "Alpha Fence", client: "C1", budgetCents: 100000, permittedUsers: ["alice"] },
    { jobId: "2", name: "Beta Fence", client: "C2", budgetCents: 200000, permittedUsers: ["alice", "bob"] },
    { jobId: "3", name: "Gamma Secret", client: "C3", budgetCents: 999999, permittedUsers: ["bob"] },
  ];

  const emptyUser = searchPermittedPortfolio(jobs, "   ", "Fence");
  assert.equal(emptyUser.count, 0);
  assert.equal(emptyUser.totalBudgetCents, 0);

  const alice = searchPermittedPortfolio(jobs, "alice", "");
  assert.equal(alice.count, 2);
  assert.equal(alice.totalBudgetCents, 300000);

  const bob = searchPermittedPortfolio(jobs, "bob", "Gamma");
  assert.equal(bob.count, 1);
  assert.equal(bob.totalBudgetCents, 999999);
});

test("J-14: closeout archive requires complete records, computes digest, and reopens with issue history intact", () => {
  const pkg = {
    projectId: "P1",
    projectName: "Harbour Fence",
    state: "active" as const,
    lessonsLearned: ["Verify rock depth early."],
    issueHistory: [
      { issueId: "I1", title: "Peg offset", resolution: "Re-pegged", closedOn: "2026-12-01" },
    ],
    archiveDigest: null,
  };

  const archived = archiveCloseoutRecord(pkg);
  assert.equal(archived.state, "archived");
  assert.ok(archived.archiveDigest && archived.archiveDigest.length === 64);

  const reopened = reopenCloseoutRecord(archived);
  assert.equal(reopened.state, "active");
  assert.deepEqual(reopened.issueHistory, pkg.issueHistory);
  assert.deepEqual(reopened.lessonsLearned, pkg.lessonsLearned);

  // Tampered archive rejected
  assert.throws(
    () =>
      reopenCloseoutRecord({
        ...archived,
        issueHistory: [],
      }),
    /digest mismatch/i,
  );

  // Blank lessons rejected
  assert.throws(
    () =>
      archiveCloseoutRecord({
        ...pkg,
        lessonsLearned: ["   "],
      }),
    /lesson learned/i,
  );
});

test("J-15: calculateEvmAndSCurve computes PV/EV/AC, CV/SV, SPI/CPI, EAC, cumulative S-curves, and fail-closed zero guards", () => {
  const periods = [
    { periodLabel: "M1", plannedValueCents: 100000, earnedValueCents: 90000, actualCostCents: 100000 },
    { periodLabel: "M2", plannedValueCents: 200000, earnedValueCents: 160000, actualCostCents: 200000 },
    { periodLabel: "M3", plannedValueCents: 300000, earnedValueCents: 250000, actualCostCents: 325000 },
    { periodLabel: "M4", plannedValueCents: 400000, earnedValueCents: 0, actualCostCents: 0 },
  ];

  // As-of M3 (index 2): PV=600k, EV=500k, AC=625k, BAC=1000k
  const m3 = calculateEvmAndSCurve(periods, { asOfPeriodIndex: 2 });
  assert.equal(m3.asOfPeriodLabel, "M3");
  assert.equal(m3.bacCents, 1000000);
  assert.equal(m3.pvCents, 600000);
  assert.equal(m3.evCents, 500000);
  assert.equal(m3.acCents, 625000);
  assert.equal(m3.cvCents, -125000);
  assert.equal(m3.svCents, -100000);
  assert.ok(m3.spi !== null && Math.abs(m3.spi - 500000 / 600000) < 1e-9);
  assert.ok(m3.cpi !== null && Math.abs(m3.cpi - 0.8) < 1e-9);
  assert.equal(m3.eacCents, 1250000); // BAC / 0.8 = 1,250,000
  assert.equal(m3.etcCents, 625000);
  assert.equal(m3.vacCents, -250000);
  assert.deepEqual(m3.pvCurve, [100000, 300000, 600000, 1000000]);
  assert.deepEqual(m3.evCurve, [90000, 250000, 500000]);
  assert.deepEqual(m3.acCurve, [100000, 300000, 625000]);

  // Fail-closed zero guards: PV=0, AC=0, EV=0 -> spi=null, cpi=null, eac=null (never NaN/Infinity)
  const zeroAll = calculateEvmAndSCurve([
    { periodLabel: "M1", plannedValueCents: 0, earnedValueCents: 0, actualCostCents: 0 },
  ]);
  assert.equal(zeroAll.spi, null);
  assert.equal(zeroAll.cpi, null);
  assert.equal(zeroAll.eacCents, null);
  assert.equal(zeroAll.etcCents, null);

  // Zero EV with positive AC -> cpi=0 -> eacCents=null (guards against division by zero)
  const zeroEv = calculateEvmAndSCurve([
    { periodLabel: "M1", plannedValueCents: 100000, earnedValueCents: 0, actualCostCents: 50000 },
  ]);
  assert.equal(zeroEv.spi, 0);
  assert.equal(zeroEv.cpi, 0);
  assert.equal(zeroEv.eacCents, null);

  // Validation guards
  assert.throws(() => calculateEvmAndSCurve([]), /at least one/i);
  assert.throws(
    () =>
      calculateEvmAndSCurve([
        { periodLabel: "M1", plannedValueCents: -100, earnedValueCents: 0, actualCostCents: 0 },
      ]),
    /non-negative/i,
  );
  assert.throws(
    () => calculateEvmAndSCurve(periods, { asOfPeriodIndex: 99 }),
    /asOfPeriodIndex/i,
  );
});
