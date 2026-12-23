import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import * as XLSX from "xlsx";
import {
  BILLABLE_IDLE_STOP_MS,
  BILLABLE_PROOF_INTERVAL_MS,
  DEFAULT_BILLABLE_SETTINGS,
  buildBillableCsv,
  computeElapsedMs,
  formatBillableDuration,
  useBillableHours,
} from "./billableHoursStore.ts";
import {
  LOOPL_CRM_BILLABLE_SCHEMA,
  buildBillableHandoffZip,
  buildBillableTimesheetXlsx,
  buildGoogleSheetsTsv,
  buildLoopletCrmBillableLaunchUrl,
  buildLoopletCrmBillablePayload,
  buildSupervisorHandoffSummary,
  buildSupervisorMailtoUrl,
  buildSyncTimesheetCsv,
  validateLoopletCrmEndpoint,
} from "./billableExportContract.ts";

describe("Billable Hours engine", () => {
  beforeEach(() => {
    useBillableHours.setState({
      settings: { ...DEFAULT_BILLABLE_SETTINGS },
      profiles: {},
      activeTimers: {},
      logs: [],
    });
  });

  it("auto-starts on first activity, pauses/resumes accurately, and stops after 15 minutes of inactivity without billing idle time", () => {
    const store = useBillableHours.getState();
    const t0 = 1_700_000_000_000;

    store.recordActivity("proj-1", "11 Nangana St", t0);
    assert.equal(useBillableHours.getState().activeTimers["proj-1"]?.status, "running");

    store.recordActivity("proj-1", "11 Nangana St", t0 + 5 * 60_000);
    store.pauseTimer("proj-1", t0 + 5 * 60_000);
    store.resumeTimer("proj-1", t0 + 7 * 60_000);
    store.recordActivity("proj-1", "11 Nangana St", t0 + 10 * 60_000);

    const active = useBillableHours.getState().activeTimers["proj-1"]!;
    assert.equal(computeElapsedMs(active, t0 + 10 * 60_000), 8 * 60_000);
    assert.equal(formatBillableDuration(computeElapsedMs(active, t0 + 10 * 60_000)), "00:08:00");

    const stopped = store.tickMaintenance(t0 + 10 * 60_000 + BILLABLE_IDLE_STOP_MS);
    assert.equal(stopped.length, 1);
    assert.equal(stopped[0]!.endReason, "idle-timeout");
    assert.equal(stopped[0]!.durationSec, 8 * 60);
    assert.equal(stopped[0]!.pausedSec, 2 * 60);
    assert.equal(useBillableHours.getState().activeTimers["proj-1"], undefined);
    assert.equal(useBillableHours.getState().logs.length, 1);
  });

  it("supports concurrent multi-project and multi-customer billing in Autopilot mode without stopping sibling timers", () => {
    const store = useBillableHours.getState();
    const t0 = 1_700_000_000_000;

    const idA = store.startConcurrentTimer(
      {
        projectId: "proj-a",
        projectName: "Tower Block A",
        customerName: "Meriton Group",
        loopletCustomerId: "cust_meriton",
        loopletInvoiceId: "inv_101",
        externalJobRef: "PO-7701",
        hourlyRate: 180,
      },
      t0,
    );
    const idB = store.startConcurrentTimer(
      {
        projectId: "proj-b",
        projectName: "11 Nangana St",
        customerName: "Knight Office",
        loopletCustomerId: "cust_knight",
        externalJobRef: "DD-2026-11",
        hourlyRate: 150,
      },
      t0 + 10_000,
    );

    const timers = useBillableHours.getState().activeTimers;
    assert.equal(timers[idA]?.status, "running");
    assert.equal(timers[idB]?.status, "running");
    assert.equal(timers[idA]?.customerName, "Meriton Group");
    assert.equal(timers[idB]?.customerName, "Knight Office");

    // Autopilot timers do NOT auto-stop on 15m human inactivity
    const stopped = store.tickMaintenance(t0 + BILLABLE_IDLE_STOP_MS + 60_000);
    assert.equal(stopped.length, 0);

    store.stopTimer(idA, "manual-stop", t0 + 3600_000);
    store.stopTimer(idB, "manual-stop", t0 + 1810_000);
    const logs = useBillableHours.getState().logs;
    assert.equal(logs.length, 2);
    assert.equal(logs.find((l) => l.projectId === "proj-a")?.durationSec, 3600);
    assert.equal(logs.find((l) => l.projectId === "proj-b")?.durationSec, 1800);
    assert.equal(logs.find((l) => l.projectId === "proj-a")?.loopletCustomerId, "cust_meriton");
    assert.equal(logs.find((l) => l.projectId === "proj-b")?.customerName, "Knight Office");
  });

  it("fires 20-minute embedded proof screenshot callback and exports formula-safe CSV", () => {
    const store = useBillableHours.getState();
    const t0 = 1_700_000_000_000;

    store.startTimer("proj-x", "=EVIL_FORMULA", "autopilot", t0);
    const dueProjects: string[] = [];
    store.tickMaintenance(t0 + BILLABLE_PROOF_INTERVAL_MS, (pid) => {
      dueProjects.push(pid);
      store.attachProofShot(
        pid,
        {
          id: "proof-1",
          capturedAt: new Date(t0 + BILLABLE_PROOF_INTERVAL_MS).toISOString(),
          pane: "sketch",
          mimeType: "image/jpeg",
          dataUrl: "data:image/jpeg;base64,/9j/4AAQ",
          sha256: "a".repeat(64),
        },
        t0 + BILLABLE_PROOF_INTERVAL_MS,
      );
    });

    assert.deepEqual(dueProjects, ["proj-x"]);
    const saved = store.stopTimer("proj-x", "manual-stop", t0 + BILLABLE_PROOF_INTERVAL_MS + 60_000);
    assert.equal(saved?.proofShots.length, 1);

    const csv = buildBillableCsv(useBillableHours.getState().logs);
    assert.match(csv, /'=EVIL_FORMULA/);
    assert.match(csv, /Proof Screenshots/);
    assert.doesNotMatch(csv, /Hourly Rate/);
  });

  it("omits hourly rates & $ amounts across JSON, CSV, Google Sheets TSV, Excel XLSX, Summary & ZIP by default (Supervisor Handoff)", () => {
    const store = useBillableHours.getState();
    const t0 = 1_700_000_000_000;

    store.startConcurrentTimer(
      {
        projectId: "p-1",
        projectName: "Crown Wharf A4",
        customerName: "Crown Dev Pty Ltd",
        customerEmail: "accounts@crowndev.example",
        loopletCustomerId: "cust_crown",
        loopletInvoiceId: "inv_900",
        externalJobRef: "CW-A4",
        hourlyRate: 220,
      },
      t0,
    );
    store.attachProofShot(
      "p-1",
      {
        id: "shot-1",
        capturedAt: new Date(t0 + 1200_000).toISOString(),
        pane: "model",
        mimeType: "image/jpeg",
        dataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
        sha256: "b".repeat(64),
        note: "20-minute automatic billable proof",
      },
      t0 + 1200_000,
    );
    store.stopTimer("p-1", "manual-stop", t0 + 7200_000);

    const logs = useBillableHours.getState().logs;

    // 1. JSON payload without rates
    const payload = buildLoopletCrmBillablePayload(logs, { batchId: "batch-test-1" });
    assert.equal(payload.schema, LOOPL_CRM_BILLABLE_SCHEMA);
    assert.equal(payload.ratesIncluded, false);
    assert.equal(payload.summary.totalHours, 2);
    assert.equal(payload.summary.totalAmount, undefined);
    assert.equal(payload.sessions[0]!.hourlyRate, undefined);
    assert.equal(payload.sessions[0]!.amount, undefined);

    // 2. CSV without rates
    const csv = buildSyncTimesheetCsv(logs);
    assert.doesNotMatch(csv, /Hourly Rate|Billable Amount|220|440/);
    assert.match(csv, /Crown Dev Pty Ltd/);

    // 3. Google Sheets TSV without rates (tab-delimited, formula-safe)
    const tsv = buildGoogleSheetsTsv(logs);
    const tsvLines = tsv.split("\n");
    assert.equal(tsvLines.length, 2);
    assert.equal(tsvLines[0]!.split("\t").includes("Hours"), true);
    assert.equal(tsvLines[0]!.split("\t").includes("Rate"), false);
    assert.doesNotMatch(tsv, /220|440/);

    // 4. Native 3-sheet Excel .xlsx without rates
    const xlsxBytes = buildBillableTimesheetXlsx(logs, { batchId: "batch-test-1" });
    assert.equal(xlsxBytes[0], 0x50); // 'P'
    assert.equal(xlsxBytes[1], 0x4b); // 'K'
    const wb = XLSX.read(xlsxBytes, { type: "array" });
    assert.deepEqual(wb.SheetNames, ["Summary", "Sessions", "Proof Register"]);
    const summaryRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets["Summary"]!);
    assert.equal(summaryRows[0]!["Customer"], "Crown Dev Pty Ltd");
    assert.equal(summaryRows[0]!["Billable Hours"], 2);
    assert.equal("Estimated Amount" in summaryRows[0]!, false);
    const proofRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets["Proof Register"]!);
    assert.equal(proofRows.length, 1);
    assert.equal(proofRows[0]!["SHA-256"], "b".repeat(64));

    // Frozen header pane XML check
    const xlsxZip = unzipSync(xlsxBytes);
    const sheet1Xml = strFromU8(xlsxZip["xl/worksheets/sheet1.xml"]!);
    assert.match(sheet1Xml, /ySplit="1"/);

    // 5. Supervisor plain-text & mailto without rates
    const summaryText = buildSupervisorHandoffSummary(payload);
    assert.match(summaryText, /Rates: Omitted/);
    assert.doesNotMatch(summaryText, /440/);
    const mailto = buildSupervisorMailtoUrl(payload, "boss@studio.com.au");
    assert.match(mailto, /^mailto:boss%40studio\.com\.au\?subject=/);

    // 6. Portable ZIP pack contains XLSX, CSV, JSON, summary & decoded JPEG proof
    const zipPack = buildBillableHandoffZip(logs, { batchId: "batch-test-1" });
    const unpacked = unzipSync(zipPack.bytes);
    assert.ok(unpacked["looplet-crm-timesheet.json"]);
    assert.ok(unpacked["timesheet.csv"]);
    assert.ok(unpacked["timesheet.xlsx"]);
    assert.ok(unpacked["supervisor-summary.txt"]);
    const proofFiles = Object.keys(unpacked).filter((k) => k.startsWith("proof/") && k.endsWith(".jpg"));
    assert.equal(proofFiles.length, 1);
    assert.ok(unpacked[proofFiles[0]!]!.byteLength > 4);
  });

  it("calculates accurate customer & grand totals in JSON, CSV, TSV and Excel formulas when includeRates is enabled", () => {
    const store = useBillableHours.getState();
    const t0 = 1_700_000_000_000;

    store.startConcurrentTimer(
      {
        projectId: "p-r1",
        projectName: "Drafting Package",
        customerName: "Studio North",
        loopletCustomerId: "cust_sn",
        loopletInvoiceId: "inv_77",
        hourlyRate: 165,
        currency: "AUD",
      },
      t0,
    );
    store.stopTimer("p-r1", "manual-stop", t0 + 5400_000); // 1.5 hrs * 165 = 247.50

    const logs = useBillableHours.getState().logs;
    const payload = buildLoopletCrmBillablePayload(logs, { includeRates: true, batchId: "b-rates" });
    assert.equal(payload.ratesIncluded, true);
    assert.equal(payload.summary.totalAmount, 247.5);
    assert.equal(payload.summary.byCustomer[0]!.totalAmount, 247.5);

    const xlsxBytes = buildBillableTimesheetXlsx(logs, { includeRates: true, batchId: "b-rates" });
    const wb = XLSX.read(xlsxBytes, { type: "array" });
    const sessionsSheet = wb.Sheets["Sessions"]!;
    assert.equal(sessionsSheet["R2"]?.v, 247.5);
    assert.equal(sessionsSheet["R2"]?.f, "ROUND(L2*P2,2)");
    assert.equal(sessionsSheet["R3"]?.f, "SUM(R2:R2)");

    const launchUrl = buildLoopletCrmBillableLaunchUrl("https://app.looplet.com.au", payload);
    assert.match(launchUrl, /tool=billable-hours/);
    assert.match(launchUrl, /source=xray/);
    assert.match(launchUrl, /batchId=b-rates/);
    assert.match(launchUrl, /ratesIncluded=1/);
    assert.match(launchUrl, /customerId=cust_sn/);
    assert.match(launchUrl, /invoiceId=inv_77/);

    assert.throws(() => validateLoopletCrmEndpoint("javascript:alert(1)"));
    assert.throws(() => validateLoopletCrmEndpoint("http://evil.example.com"));
    assert.equal(validateLoopletCrmEndpoint("http://localhost:5173/"), "http://localhost:5173");
  });
});
