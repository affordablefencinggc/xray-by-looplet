import { z } from "zod";

export const SITE_REPORT_LABEL = "Draft site record — not a verified progress or safety statement";

const text = z.string().trim().min(1);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Not a real calendar date.");
const positive = z.number().finite().positive().max(Number.MAX_SAFE_INTEGER);
// Hours carry at most two decimals so totals are exact in hundredths, never with floating-point drift.
const hundredths = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
const hours = z.number().finite().positive().max(24).refine(hundredths, "At most two decimals.");
const centi = (value: number) => Math.round(value * 100);

const attachmentSchema = z.object({
  attachmentId: text,
  fileName: text,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  // An attachment without a named author is rejected: the register row is about retaining who added it.
  authorName: text,
  capturedAt: z.string().datetime({ offset: true }),
}).strict();

const reportSchema = z.object({
  reportId: text,
  siteId: text,
  reportDate: calendarDate,
  author: z.object({ name: text, role: text }).strict(),
  createdAt: z.string().datetime({ offset: true }),
  labour: z.array(z.object({ trade: text, workers: z.number().int().positive().max(100000), hoursEach: hours }).strict()),
  plant: z.array(z.object({ item: text, hours }).strict()),
  // Supplied by the author or left out. Never filled in from a forecast.
  weather: z.object({ conditions: text, hoursLost: z.number().finite().min(0).max(24).refine(hundredths, "At most two decimals.").optional() }).strict().optional(),
  workRecords: z.array(z.object({ description: text, locationRef: text.optional() }).strict()),
  attachments: z.array(attachmentSchema),
}).strict();

export const dailySiteReportsInputSchema = z.object({ reports: z.array(reportSchema).min(1) }).strict();

export type DailySiteReportIssue =
  | { kind: "duplicate-report-id"; reportId: string }
  | { kind: "duplicate-site-date"; siteId: string; reportDate: string; reportIds: string[] }
  | { kind: "duplicate-attachment-id"; reportId: string; attachmentId: string }
  | { kind: "attachment-captured-outside-report-date"; reportId: string; attachmentId: string; capturedAt: string }
  | { kind: "report-without-content"; reportId: string };

/** Local calendar date of an ISO timestamp as written (its own offset), not converted to UTC. */
function writtenDate(iso: string): string {
  return iso.slice(0, 10);
}

/**
 * Checks daily site reports as supplied records: labour and plant totals, retained authors and
 * attachments, and the disagreements a supervisor would want flagged. Weather hours lost stay
 * null when the author did not state them. This does not verify that the work happened.
 */
export function checkDailySiteReports(input: unknown) {
  const parsed = dailySiteReportsInputSchema.parse(input);
  const issues: DailySiteReportIssue[] = [];

  const ids = new Set<string>();
  const bySiteDate = new Map<string, string[]>();
  const reports = parsed.reports.map((report) => {
    if (ids.has(report.reportId)) issues.push({ kind: "duplicate-report-id", reportId: report.reportId });
    ids.add(report.reportId);
    const key = `${report.siteId}\u0000${report.reportDate}`;
    bySiteDate.set(key, [...(bySiteDate.get(key) ?? []), report.reportId]);

    const attachmentIds = new Set<string>();
    for (const attachment of report.attachments) {
      if (attachmentIds.has(attachment.attachmentId)) {
        issues.push({ kind: "duplicate-attachment-id", reportId: report.reportId, attachmentId: attachment.attachmentId });
      }
      attachmentIds.add(attachment.attachmentId);
      if (writtenDate(attachment.capturedAt) !== report.reportDate) {
        issues.push({ kind: "attachment-captured-outside-report-date", reportId: report.reportId, attachmentId: attachment.attachmentId, capturedAt: attachment.capturedAt });
      }
    }
    if (report.labour.length + report.plant.length + report.workRecords.length === 0) {
      issues.push({ kind: "report-without-content", reportId: report.reportId });
    }

    return {
      reportId: report.reportId,
      siteId: report.siteId,
      reportDate: report.reportDate,
      authorName: report.author.name,
      labourHours: report.labour.reduce((sum, line) => sum + line.workers * centi(line.hoursEach), 0) / 100,
      plantHours: report.plant.reduce((sum, line) => sum + centi(line.hours), 0) / 100,
      hoursLost: report.weather?.hoursLost ?? null,
      attachmentCount: report.attachments.length,
    };
  });

  for (const [key, reportIds] of bySiteDate) {
    if (reportIds.length > 1) {
      const [siteId, reportDate] = key.split("\u0000");
      issues.push({ kind: "duplicate-site-date", siteId, reportDate, reportIds });
    }
  }

  return {
    status: "draft-unverified" as const,
    label: SITE_REPORT_LABEL,
    ruleset: "construction-daily-site-report-v1" as const,
    reports,
    consistent: issues.length === 0,
    issues,
  };
}
