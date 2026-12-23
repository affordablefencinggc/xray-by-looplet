/**
 * Open Billable Timesheet Sync & Looplet CRM (+Tools -> Billable Hours) Handoff Contract.
 *
 * Designed for three workflows:
 * 1. Supervisor / Accounts Handoff (hours & 20-min proof ONLY — rates & $ amounts strictly omitted by default)
 * 2. External App Sync (Xero / MYOB / QuickBooks / Harvest / Zapier / n8n CSV & open JSON)
 * 3. Looplet CRM `+Tools` Integration (links directly to Looplet Customers, Invoices & Customer Documents)
 */
import { strToU8, zipSync } from "fflate";
import {
  XLSX_MIME,
  richWorkbookXlsx,
  type RichXlsxCell,
  type RichXlsxSheet,
} from "../tabularXlsx.ts";
import type { BillableSessionLog } from "./billableHoursStore.ts";

export { XLSX_MIME };

export const LOOPL_CRM_BILLABLE_SCHEMA = "looplet.crm-timesheet-handoff/v1" as const;
export const LOOPL_CRM_BILLABLE_STORAGE_KEY = "looplet.xray.latestBillableHandoff.v1";
export const LOOPL_CRM_BILLABLE_BROADCAST_CHANNEL = "looplet-xray-billable-bridge";

export const DEFAULT_LOOPL_CRM_ENDPOINTS = [
  { id: "prod", label: "Looplet CRM (Production)", url: "https://app.looplet.com.au" },
  { id: "local-main", label: "Looplet Local (5173)", url: "http://localhost:5173" },
  { id: "local-video", label: "Looplet Local (17834)", url: "http://localhost:17834" },
] as const;

export interface BillableHandoffOptions {
  /** Default false so staff can send verified hours + proof to superiors without rates or $ amounts. */
  includeRates?: boolean;
  /** Optional supervisor / accounts recipient name or email for the handoff header. */
  recipientLabel?: string;
  /** Optional free-form note for the supervisor / accounts / CRM import. */
  note?: string;
  /** Optional CRM target actions requested by the user on import. */
  crmTargets?: {
    linkToCustomer?: boolean;
    attachToInvoice?: boolean;
    fileProofInDocuments?: boolean;
  };
  batchId?: string;
  generatedAt?: string;
}

export interface LoopletCrmBillableProofRef {
  id: string;
  capturedAt: string;
  pane: string;
  mimeType: string;
  sha256: string;
  /** Relative path inside the portable ZIP (`proof/...`), or null if JSON-only without binary. */
  fileRef: string | null;
  note?: string;
}

export interface LoopletCrmBillableSessionItem {
  sessionId: string;
  projectId: string;
  projectName: string;
  customer: {
    name: string | null;
    email: string | null;
    loopletCustomerId: string | null;
  };
  linkage: {
    loopletInvoiceId: string | null;
    externalJobRef: string | null;
  };
  mode: "manual" | "autopilot";
  startedAt: string;
  endedAt: string;
  durationSec: number;
  hours: number;
  pausedSec: number;
  endReason: BillableSessionLog["endReason"];
  /** Present ONLY when `ratesIncluded === true` AND a positive hourlyRate was set. */
  hourlyRate?: number;
  currency?: string;
  amount?: number;
  proofShots: LoopletCrmBillableProofRef[];
}

export interface LoopletCrmBillableHandoffPayload {
  schema: typeof LOOPL_CRM_BILLABLE_SCHEMA;
  sourceApp: "xray-by-looplet";
  batchId: string;
  generatedAt: string;
  ratesIncluded: boolean;
  recipientLabel: string | null;
  note: string | null;
  crmTargets: {
    linkToCustomer: boolean;
    attachToInvoice: boolean;
    fileProofInDocuments: boolean;
  };
  summary: {
    sessionCount: number;
    projectCount: number;
    customerCount: number;
    totalDurationSec: number;
    totalHours: number;
    totalProofShots: number;
    /** Present ONLY when `ratesIncluded === true`. */
    totalAmount?: number;
    currency?: string;
    byCustomer: Array<{
      customerKey: string;
      customerName: string;
      loopletCustomerId: string | null;
      projectCount: number;
      sessionCount: number;
      totalHours: number;
      proofCount: number;
      totalAmount?: number;
    }>;
  };
  sessions: LoopletCrmBillableSessionItem[];
}

export function validateLoopletCrmEndpoint(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Enter a valid Looplet CRM URL (https:// or http://localhost).");
  }
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
    throw new Error("Only https:// or local http://localhost Looplet endpoints are allowed.");
  }
  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
}

function sanitizeSlug(raw: string, fallback = "item"): string {
  const clean = raw
    .replaceAll("\\", "-")
    .replaceAll("/", "-")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^\.+/, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
  return clean || fallback;
}

function decodeDataUrlBytes(dataUrl: string): Uint8Array | null {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  const b64 = dataUrl.slice(comma + 1);
  try {
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(b64, "base64"));
    }
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function roundHours(sec: number): number {
  return Math.round((Math.max(0, sec) / 3600) * 10000) / 10000;
}

function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export function buildLoopletCrmBillablePayload(
  logs: readonly BillableSessionLog[],
  options: BillableHandoffOptions = {},
): LoopletCrmBillableHandoffPayload {
  const includeRates = Boolean(options.includeRates);
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const batchId =
    options.batchId ?? `xbh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const projectSet = new Set<string>();
  const customerMap = new Map<
    string,
    {
      customerKey: string;
      customerName: string;
      loopletCustomerId: string | null;
      projects: Set<string>;
      sessionCount: number;
      totalSec: number;
      proofCount: number;
      totalAmount: number;
      hasAmount: boolean;
    }
  >();

  let totalDurationSec = 0;
  let totalProofShots = 0;
  let totalAmount = 0;
  let anyAmount = false;
  let detectedCurrency: string | undefined;

  const sessions: LoopletCrmBillableSessionItem[] = logs.map((entry, sIdx) => {
    projectSet.add(entry.projectId);
    totalDurationSec += entry.durationSec;
    totalProofShots += entry.proofShots.length;

    const hours = roundHours(entry.durationSec);
    const customerName = entry.customerName?.trim() || null;
    const customerEmail = entry.customerEmail?.trim() || null;
    const loopletCustomerId = entry.loopletCustomerId?.trim() || null;
    const customerKey = loopletCustomerId || (customerName ? customerName.toLowerCase() : "unassigned");
    const displayCustomer = customerName || "Unassigned customer";

    let bucket = customerMap.get(customerKey);
    if (!bucket) {
      bucket = {
        customerKey,
        customerName: displayCustomer,
        loopletCustomerId,
        projects: new Set<string>(),
        sessionCount: 0,
        totalSec: 0,
        proofCount: 0,
        totalAmount: 0,
        hasAmount: false,
      };
      customerMap.set(customerKey, bucket);
    }
    bucket.projects.add(entry.projectId);
    bucket.sessionCount += 1;
    bucket.totalSec += entry.durationSec;
    bucket.proofCount += entry.proofShots.length;

    const item: LoopletCrmBillableSessionItem = {
      sessionId: entry.sessionId,
      projectId: entry.projectId,
      projectName: entry.projectName,
      customer: {
        name: customerName,
        email: customerEmail,
        loopletCustomerId,
      },
      linkage: {
        loopletInvoiceId: entry.loopletInvoiceId?.trim() || null,
        externalJobRef: entry.externalJobRef?.trim() || null,
      },
      mode: entry.mode,
      startedAt: entry.startedAt,
      endedAt: entry.endedAt,
      durationSec: entry.durationSec,
      hours,
      pausedSec: entry.pausedSec,
      endReason: entry.endReason,
      proofShots: entry.proofShots.map((shot, pIdx) => ({
        id: shot.id,
        capturedAt: shot.capturedAt,
        pane: shot.pane,
        mimeType: shot.mimeType,
        sha256: shot.sha256,
        fileRef: `proof/${String(sIdx + 1).padStart(2, "0")}-${sanitizeSlug(entry.sessionId)}-${String(pIdx + 1).padStart(2, "0")}.jpg`,
        ...(shot.note ? { note: shot.note } : {}),
      })),
    };

    if (includeRates && typeof entry.hourlyRate === "number" && Number.isFinite(entry.hourlyRate) && entry.hourlyRate > 0) {
      const amt = roundMoney((entry.durationSec / 3600) * entry.hourlyRate);
      item.hourlyRate = entry.hourlyRate;
      item.currency = entry.currency || "AUD";
      item.amount = amt;
      detectedCurrency = detectedCurrency ?? item.currency;
      totalAmount += amt;
      anyAmount = true;
      bucket.totalAmount += amt;
      bucket.hasAmount = true;
    }

    return item;
  });

  const byCustomer = Array.from(customerMap.values()).map((c) => ({
    customerKey: c.customerKey,
    customerName: c.customerName,
    loopletCustomerId: c.loopletCustomerId,
    projectCount: c.projects.size,
    sessionCount: c.sessionCount,
    totalHours: roundHours(c.totalSec),
    proofCount: c.proofCount,
    ...(includeRates && c.hasAmount ? { totalAmount: roundMoney(c.totalAmount) } : {}),
  }));

  return {
    schema: LOOPL_CRM_BILLABLE_SCHEMA,
    sourceApp: "xray-by-looplet",
    batchId,
    generatedAt,
    ratesIncluded: includeRates,
    recipientLabel: options.recipientLabel?.trim() || null,
    note: options.note?.trim() || null,
    crmTargets: {
      linkToCustomer: options.crmTargets?.linkToCustomer ?? true,
      attachToInvoice: options.crmTargets?.attachToInvoice ?? true,
      fileProofInDocuments: options.crmTargets?.fileProofInDocuments ?? true,
    },
    summary: {
      sessionCount: sessions.length,
      projectCount: projectSet.size,
      customerCount: byCustomer.length,
      totalDurationSec,
      totalHours: roundHours(totalDurationSec),
      totalProofShots,
      ...(includeRates && anyAmount ? { totalAmount: roundMoney(totalAmount), currency: detectedCurrency ?? "AUD" } : {}),
      byCustomer,
    },
    sessions,
  };
}

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/**
 * Formula-safe CSV export compatible with Xero, MYOB, QuickBooks, Harvest, Excel, and Looplet CRM.
 * When `includeRates` is false (default for Supervisor Handoff), NO rate or $ amount columns are emitted.
 */
export function buildSyncTimesheetCsv(
  logs: readonly BillableSessionLog[],
  options: { includeRates?: boolean } = {},
): string {
  const includeRates = Boolean(options.includeRates);
  const header = [
    "Date",
    "Customer",
    "Customer Email",
    "Looplet Customer ID",
    "Project Name",
    "Project ID",
    "External Job / PO Ref",
    "Looplet Invoice ID",
    "Mode",
    "Started At",
    "Ended At",
    "Billable Seconds",
    "Billable Hours",
    "Paused Seconds",
    "End Reason",
    "Proof Screenshots",
    "Proof SHA256s",
    ...(includeRates ? ["Hourly Rate", "Currency", "Billable Amount"] : []),
  ];

  const rows = logs.map((entry) => {
    const hours = roundHours(entry.durationSec);
    const dateStr = entry.startedAt.slice(0, 10);
    const shas = entry.proofShots.map((s) => s.sha256.slice(0, 12)).join(";");
    const rateCols = includeRates
      ? [
          entry.hourlyRate ?? "",
          entry.hourlyRate ? entry.currency || "AUD" : "",
          entry.hourlyRate ? roundMoney((entry.durationSec / 3600) * entry.hourlyRate).toFixed(2) : "",
        ]
      : [];
    return [
      dateStr,
      entry.customerName ?? "",
      entry.customerEmail ?? "",
      entry.loopletCustomerId ?? "",
      entry.projectName,
      entry.projectId,
      entry.externalJobRef ?? "",
      entry.loopletInvoiceId ?? "",
      entry.mode,
      entry.startedAt,
      entry.endedAt,
      entry.durationSec,
      hours.toFixed(4),
      entry.pausedSec,
      entry.endReason,
      entry.proofShots.length,
      shas,
      ...rateCols,
    ];
  });

  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

function tsvCell(v: unknown): string {
  const s = String(v ?? "").replace(/[\t\r\n]+/g, " ").trim();
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
}

/**
 * Tab-separated (TSV) export for 1-click Copy & Paste directly into Google Sheets,
 * Microsoft Excel, or Apple Numbers without any CSV import wizard.
 * Strictly omits hourly rates and $ amounts when `includeRates` is false.
 */
export function buildGoogleSheetsTsv(
  logs: readonly BillableSessionLog[],
  options: { includeRates?: boolean } = {},
): string {
  const includeRates = Boolean(options.includeRates);
  const header = [
    "Date",
    "Customer",
    "Project",
    "Job / PO Ref",
    "Looplet Customer ID",
    "Looplet Invoice ID",
    "Mode",
    "Start",
    "End",
    "Hours",
    "Proof Shots",
    ...(includeRates ? ["Rate", "Currency", "Amount"] : []),
  ];

  const rows = logs.map((entry) => {
    const hours = roundHours(entry.durationSec);
    const rateCols = includeRates
      ? [
          entry.hourlyRate ?? "",
          entry.hourlyRate ? entry.currency || "AUD" : "",
          entry.hourlyRate ? roundMoney((entry.durationSec / 3600) * entry.hourlyRate).toFixed(2) : "",
        ]
      : [];
    return [
      entry.startedAt.slice(0, 10),
      entry.customerName ?? "",
      entry.projectName,
      entry.externalJobRef ?? "",
      entry.loopletCustomerId ?? "",
      entry.loopletInvoiceId ?? "",
      entry.mode,
      entry.startedAt.slice(11, 16),
      entry.endedAt.slice(11, 16),
      hours.toFixed(2),
      entry.proofShots.length,
      ...rateCols,
    ];
  });

  return [header, ...rows].map((row) => row.map(tsvCell).join("\t")).join("\n");
}

/**
 * Native 3-sheet Excel (.xlsx) workbook for architects, draftsmen, QS, and accounts teams.
 * Opens cleanly in Microsoft Excel, Google Sheets, Apple Numbers, and LibreOffice Calc:
 * - Sheet 1: `Summary` — totals grouped by Customer with live `=SUM(...)` row
 * - Sheet 2: `Sessions` — full per-session register with hours (and optional rate/amount formulas)
 * - Sheet 3: `Proof Register` — every 20-minute embedded screenshot timestamp, pane, and SHA-256
 *
 * When `includeRates` is false (default), zero rate or $ columns are written anywhere in the workbook.
 */
export function buildBillableTimesheetXlsx(
  logs: readonly BillableSessionLog[],
  options: BillableHandoffOptions = {},
): Uint8Array {
  const payload = buildLoopletCrmBillablePayload(logs, options);
  const includeRates = payload.ratesIncluded;

  // Sheet 1: Summary by Customer
  const summaryHeaders = [
    "Customer",
    "Looplet Customer ID",
    "Projects",
    "Sessions",
    "Billable Hours",
    "Proof Screenshots",
    ...(includeRates ? ["Currency", "Estimated Amount"] : []),
  ];
  const summaryRows: RichXlsxCell[][] = payload.summary.byCustomer.map((c) => [
    c.customerName,
    c.loopletCustomerId ?? "",
    { value: c.projectCount, numFmt: "#,##0" },
    { value: c.sessionCount, numFmt: "#,##0" },
    { value: c.totalHours, numFmt: "#,##0.00" },
    { value: c.proofCount, numFmt: "#,##0" },
    ...(includeRates
      ? [
          payload.summary.currency ?? "AUD",
          c.totalAmount !== undefined ? { value: c.totalAmount, numFmt: "#,##0.00" } : null,
        ]
      : []),
  ]);
  if (summaryRows.length > 0) {
    const lastRow = summaryRows.length + 1;
    summaryRows.push([
      "TOTAL",
      "",
      { value: payload.summary.projectCount, numFmt: "#,##0" },
      { value: payload.summary.sessionCount, formula: `SUM(D2:D${lastRow})`, numFmt: "#,##0" },
      { value: payload.summary.totalHours, formula: `SUM(E2:E${lastRow})`, numFmt: "#,##0.00" },
      { value: payload.summary.totalProofShots, formula: `SUM(F2:F${lastRow})`, numFmt: "#,##0" },
      ...(includeRates
        ? [
            payload.summary.currency ?? "AUD",
            payload.summary.totalAmount !== undefined
              ? { value: payload.summary.totalAmount, formula: `SUM(H2:H${lastRow})`, numFmt: "#,##0.00" }
              : null,
          ]
        : []),
    ]);
  }

  // Sheet 2: Detailed Sessions
  const sessionHeaders = [
    "Date",
    "Customer",
    "Customer Email",
    "Looplet Customer ID",
    "Project Name",
    "Project ID",
    "Job / PO Ref",
    "Looplet Invoice ID",
    "Mode",
    "Started At",
    "Ended At",
    "Billable Hours",
    "Paused Mins",
    "End Reason",
    "Proof Shots",
    ...(includeRates ? ["Hourly Rate", "Currency", "Amount"] : []),
  ];
  const sessionRows: RichXlsxCell[][] = payload.sessions.map((s, idx) => {
    const r = idx + 2;
    return [
      s.startedAt.slice(0, 10),
      s.customer.name ?? "",
      s.customer.email ?? "",
      s.customer.loopletCustomerId ?? "",
      s.projectName,
      s.projectId,
      s.linkage.externalJobRef ?? "",
      s.linkage.loopletInvoiceId ?? "",
      s.mode,
      s.startedAt,
      s.endedAt,
      { value: s.hours, numFmt: "#,##0.00" },
      { value: Math.round((s.pausedSec / 60) * 10) / 10, numFmt: "#,##0.0" },
      s.endReason,
      { value: s.proofShots.length, numFmt: "#,##0" },
      ...(includeRates
        ? [
            s.hourlyRate !== undefined ? { value: s.hourlyRate, numFmt: "#,##0.00" } : null,
            s.currency ?? "",
            s.amount !== undefined
              ? { value: s.amount, formula: `ROUND(L${r}*P${r},2)`, numFmt: "#,##0.00" }
              : null,
          ]
        : []),
    ];
  });
  if (sessionRows.length > 0) {
    const lastRow = sessionRows.length + 1;
    sessionRows.push([
      "TOTAL",
      "",
      "",
      "",
      `${payload.summary.sessionCount} session(s)`,
      "",
      "",
      "",
      "",
      "",
      "",
      { value: payload.summary.totalHours, formula: `SUM(L2:L${lastRow})`, numFmt: "#,##0.00" },
      null,
      "",
      { value: payload.summary.totalProofShots, formula: `SUM(O2:O${lastRow})`, numFmt: "#,##0" },
      ...(includeRates
        ? [
            null,
            payload.summary.currency ?? "AUD",
            payload.summary.totalAmount !== undefined
              ? { value: payload.summary.totalAmount, formula: `SUM(R2:R${lastRow})`, numFmt: "#,##0.00" }
              : null,
          ]
        : []),
    ]);
  }

  // Sheet 3: 20-minute Proof Register
  const proofHeaders = [
    "Captured At",
    "Customer",
    "Project Name",
    "Session ID",
    "Workspace Pane",
    "Proof File Ref",
    "SHA-256",
    "Note",
  ];
  const proofRows: RichXlsxCell[][] = [];
  for (const s of payload.sessions) {
    for (const shot of s.proofShots) {
      proofRows.push([
        shot.capturedAt,
        s.customer.name ?? "",
        s.projectName,
        s.sessionId,
        shot.pane,
        shot.fileRef ?? "",
        shot.sha256,
        shot.note ?? "",
      ]);
    }
  }

  const sheets: RichXlsxSheet[] = [
    { name: "Summary", headers: summaryHeaders, rows: summaryRows },
    { name: "Sessions", headers: sessionHeaders, rows: sessionRows },
    { name: "Proof Register", headers: proofHeaders, rows: proofRows },
  ];

  const title = includeRates
    ? `X-Ray Billable Timesheet (${payload.batchId})`
    : `X-Ray Billable Hours - Supervisor Handoff (${payload.batchId})`;
  return richWorkbookXlsx(sheets, title);
}

/**
 * Plain-text handoff summary ready to paste into email/Teams/Slack for a supervisor or accounts team.
 * Strictly omits rates & dollar figures when `ratesIncluded` is false.
 */
export function buildSupervisorHandoffSummary(payload: LoopletCrmBillableHandoffPayload): string {
  const lines: string[] = [
    `X-Ray Billable Hours Handoff (${payload.batchId})`,
    `Generated: ${payload.generatedAt}`,
    `Totals: ${payload.summary.totalHours.toFixed(2)} hrs across ${payload.summary.sessionCount} session(s), ${payload.summary.projectCount} project(s), ${payload.summary.customerCount} customer(s) · ${payload.summary.totalProofShots} proof shot(s)`,
    payload.ratesIncluded && payload.summary.totalAmount !== undefined
      ? `Estimated total: ${payload.summary.currency ?? "AUD"} ${payload.summary.totalAmount.toFixed(2)}`
      : "Rates: Omitted (for supervisor / accounts pricing & invoicing)",
  ];
  if (payload.note) {
    lines.push(`Note: ${payload.note}`);
  }
  lines.push("", "Breakdown by Customer:");
  for (const c of payload.summary.byCustomer) {
    const ratePart =
      payload.ratesIncluded && c.totalAmount !== undefined
        ? ` · ${payload.summary.currency ?? "AUD"} ${c.totalAmount.toFixed(2)}`
        : "";
    lines.push(
      `- ${c.customerName}${c.loopletCustomerId ? ` [Looplet ID: ${c.loopletCustomerId}]` : ""}: ${c.totalHours.toFixed(2)} hrs (${c.sessionCount} session(s), ${c.projectCount} project(s), ${c.proofCount} proof)${ratePart}`,
    );
  }
  lines.push("", "Sessions:");
  for (const s of payload.sessions) {
    lines.push(
      `- ${s.startedAt.slice(0, 16).replace("T", " ")} | ${s.customer.name ?? "Unassigned"} | ${s.projectName} | ${s.hours.toFixed(2)} hrs (${s.mode}) | ${s.proofShots.length} proof`,
    );
  }
  return lines.join("\n");
}

export function buildSupervisorMailtoUrl(
  payload: LoopletCrmBillableHandoffPayload,
  recipientEmail = "",
): string {
  const subject = `X-Ray Timesheet Handoff — ${payload.summary.totalHours.toFixed(2)} hrs (${payload.summary.projectCount} project${payload.summary.projectCount === 1 ? "" : "s"})`;
  const body = buildSupervisorHandoffSummary(payload);
  return `mailto:${encodeURIComponent(recipientEmail.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Packages the billable timesheet batch into a portable ZIP for:
 * - Sending directly to a supervisor / accounts team (hours + proof, no rates by default)
 * - Importing into Looplet CRM (+Tools -> Billable Hours) to link Customer, Invoice & Documents
 * - Importing into Xero / MYOB / QuickBooks / external accounting apps
 */
export function buildBillableHandoffZip(
  logs: readonly BillableSessionLog[],
  options: BillableHandoffOptions = {},
): {
  bytes: Uint8Array;
  fileName: string;
  payload: LoopletCrmBillableHandoffPayload;
  includedFiles: string[];
} {
  const payload = buildLoopletCrmBillablePayload(logs, options);
  const files: Record<string, Uint8Array> = {};
  const includedFiles: string[] = [];

  files["looplet-crm-timesheet.json"] = strToU8(JSON.stringify(payload, null, 2));
  includedFiles.push("looplet-crm-timesheet.json");

  files["timesheet.csv"] = strToU8(buildSyncTimesheetCsv(logs, { includeRates: payload.ratesIncluded }));
  includedFiles.push("timesheet.csv");

  files["timesheet.xlsx"] = buildBillableTimesheetXlsx(logs, {
    ...options,
    batchId: payload.batchId,
    generatedAt: payload.generatedAt,
    includeRates: payload.ratesIncluded,
  });
  includedFiles.push("timesheet.xlsx");

  files["supervisor-summary.txt"] = strToU8(buildSupervisorHandoffSummary(payload));
  includedFiles.push("supervisor-summary.txt");

  logs.forEach((entry, sIdx) => {
    const sessionItem = payload.sessions[sIdx];
    entry.proofShots.forEach((shot, pIdx) => {
      const ref = sessionItem?.proofShots[pIdx]?.fileRef;
      if (!ref) return;
      const bin = decodeDataUrlBytes(shot.dataUrl);
      if (!bin || bin.byteLength === 0) return;
      files[ref] = bin;
      includedFiles.push(ref);
    });
  });

  const bytes = zipSync(files, { level: 0 });
  const modeTag = payload.ratesIncluded ? "with-rates" : "hours-only";
  const fileName = `xray-billable-${modeTag}-${sanitizeSlug(payload.batchId)}.zip`;
  return { bytes, fileName, payload, includedFiles };
}

export function buildLoopletCrmBillableLaunchUrl(
  endpoint: string,
  payload: LoopletCrmBillableHandoffPayload,
): string {
  const safeBase = validateLoopletCrmEndpoint(endpoint);
  const url = new URL(`${safeBase}/`);
  url.searchParams.set("tool", "billable-hours");
  url.searchParams.set("source", "xray");
  url.searchParams.set("batchId", payload.batchId);
  url.searchParams.set("sessions", String(payload.summary.sessionCount));
  url.searchParams.set("projects", String(payload.summary.projectCount));
  url.searchParams.set("customers", String(payload.summary.customerCount));
  url.searchParams.set("hours", payload.summary.totalHours.toFixed(2));
  url.searchParams.set("ratesIncluded", payload.ratesIncluded ? "1" : "0");

  const uniqueCustomerIds = Array.from(
    new Set(payload.sessions.map((s) => s.customer.loopletCustomerId).filter(Boolean)),
  );
  if (uniqueCustomerIds.length === 1) {
    url.searchParams.set("customerId", uniqueCustomerIds[0]!);
  }
  const uniqueInvoiceIds = Array.from(
    new Set(payload.sessions.map((s) => s.linkage.loopletInvoiceId).filter(Boolean)),
  );
  if (uniqueInvoiceIds.length === 1) {
    url.searchParams.set("invoiceId", uniqueInvoiceIds[0]!);
  }
  return url.toString();
}

/**
 * Publishes the handoff payload to same-origin storage + BroadcastChannel and returns the launch URL.
 */
export function publishLoopletCrmBillableHandoff(
  endpoint: string,
  logs: readonly BillableSessionLog[],
  options: BillableHandoffOptions = {},
): { launchUrl: string; payload: LoopletCrmBillableHandoffPayload } {
  const payload = buildLoopletCrmBillablePayload(logs, options);
  const launchUrl = buildLoopletCrmBillableLaunchUrl(endpoint, payload);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(LOOPL_CRM_BILLABLE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      /* ignore quota */
    }
  }
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const ch = new BroadcastChannel(LOOPL_CRM_BILLABLE_BROADCAST_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    } catch {
      /* ignore unsupported */
    }
  }
  return { launchUrl, payload };
}
