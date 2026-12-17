import { z } from "zod";
import { deliveryRecordSchema } from "../industries/deliveryRecord.ts";
import type { ComposedGroup } from "./estimateComposition.ts";

/** Structural copies of the frozen sets. Importing the library-derived types here would make the library type circular. */
export type FrozenAdjustments = { discountPercent: string; contingencyPercent: string; marginPercent: string; note: string; excludeZeroTaxFromAdjustments?: boolean };
export type FrozenEscalation = { id: string; label: string; percent: string; bookId: string | null; ratesDatedOnOrBefore: string; effectiveDate: string; source: string; reviewedBy: string; reviewedAt: string };
export type FrozenConversion = { id: string; from: string; to: string; rate: string; toDecimals: number; source: string; effectiveDate: string; reviewedBy: string; reviewedAt: string };

const decimal = z.string().regex(/^\d+(?:\.\d+)?$/);
const frozen = <T>() => z.custom<T>(value => typeof value === "object" && value !== null);
// Snapshotted with the lines, in their original order. An older issue must never acquire
// identities by matching its text or position against today's worksheet.
// A compact snapshot of a verified takeoff. The digest covers every contributing sheet,
// including those beyond the first twelve shown in the price comparison.
export const drawingEvidenceSchema = z.object({
  projectId: z.string().min(1).max(200),
  itemId: z.string().min(1).max(120),
  quantity: decimal,
  unit: z.enum(["m", "m2", "each"]),
  documentId: z.string().min(1).max(200),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  registered: z.boolean(),
  drawingId: z.string().min(1).max(200).nullable(),
  previous: z.object({
    documentId: z.string().min(1).max(200), sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  }).strict().nullable(),
  drawingNumber: z.string().max(80).nullable(),
  revisionLabel: z.string().max(80).nullable(),
  measurementSha256: z.string().regex(/^[a-f0-9]{64}$/),
  sheetCount: z.number().int().positive(),
  sheets: z.array(z.object({
    page: z.number().int().positive(), measured: decimal, count: z.number().int().positive(),
  }).strict()).min(1).max(12),
}).strict().refine(d => d.sheets.length === Math.min(d.sheetCount, 12)
  && d.sheets.every((s, i) => !i || d.sheets[i - 1].page < s.page)
  && (d.registered ? !!d.drawingId : !d.drawingId && !d.previous && d.drawingNumber === null && d.revisionLabel === null));
export type DrawingEvidence = z.infer<typeof drawingEvidenceSchema>;

const quoteLineSourceSchema = z.object({
  projectId: z.string().min(1).max(200),
  lineId: z.string().uuid(),
  bookId: z.string().uuid(),
  bookRevision: z.number().int().positive(),
  sourceLine: z.number().int().positive(),
  worksheet: z.string().optional(),
  materialKey: z.string().min(1).max(500).optional(),
  materialBasis: z.string().optional(),
  drawing: drawingEvidenceSchema.optional(),
  takeoffItemId: z.string().min(1).max(120).optional(),
  measuredQuantity: decimal.optional(),
  wastePercent: z.number().finite().min(0).max(1000).optional(),
}).strict();
export type QuoteLineSource = z.infer<typeof quoteLineSourceSchema>;
/** E-13: approval, exclusions, revision, the ONE composed total and the frozen sets, pinned by a content hash. The hash is verified by quoteSeal.ts. */
export const quoteSealSchema = z.object({
  lineSources: z.array(quoteLineSourceSchema).min(1).max(5000).optional(),
  revisionLabel: z.string().trim().min(1).max(40),
  exclusions: z.array(z.string().trim().min(1).max(300)).min(1).max(50),
  approval: z.object({ approvedBy: z.string().trim().min(1).max(200), approvedAt: z.string().datetime(), basis: z.string().trim().max(500) }).strict(),
  composed: z.object({ targetCurrency: z.string().nullable(), order: z.array(z.string()), groups: z.array(frozen<ComposedGroup>()).min(1),
    unconverted: z.array(z.object({ currency: z.string(), amount: z.string(), reason: z.string() }).strict()) }).strict(),
  frozenSets: z.object({ adjustments: frozen<FrozenAdjustments>().nullable(), escalations: z.array(frozen<FrozenEscalation>()), conversions: z.array(frozen<FrozenConversion>()) }).strict(),
  delivery: deliveryRecordSchema,
}).strict();
export type QuoteSeal = z.infer<typeof quoteSealSchema>;
export const quoteRecordSchema = z.object({
  from: z.string().trim().min(1).max(200), customer: z.string().trim().min(1).max(200),
  abn: z.string().trim().max(40).optional(),
  licenceNumber: z.string().trim().max(60).optional(),
  siteAddress: z.string().max(300), reference: z.string().trim().min(1).max(60),
  validDays: z.number().int().min(1).max(365), notes: z.string().max(2000), preparedAt: z.string().datetime(),
  lines: z.array(z.object({ description: z.string(), stockCode: z.string(), quantity: decimal, unit: z.string(),
    rate: decimal, amount: decimal, currency: z.string(), source: z.string(), taxLabel: z.string().optional(),
    taxBasis: z.enum(["exclusive", "inclusive", "unspecified"]).optional(),
    taxPercent: z.number().finite().min(0).max(100).nullable().optional(),
    exGstAmount: decimal.optional(), gstAmount: decimal.optional(), incGstAmount: decimal.optional() }).strict()).min(1).max(5000),
  totals: z.array(z.object({ currency: z.string(), taxLabel: z.string(), amount: decimal,
    taxAmount: decimal.nullable(), totalWithTax: decimal.nullable() }).strict()).min(1),
  taxMode: z.enum(["au-gst-10", "gst-free", "custom"]).optional(),
  taxPercent: z.number().finite().min(0).max(100).optional(),
  taxReviewIssues: z.array(z.string()).optional(),
  wasteNotes: z.array(z.string()).optional(),
  provenance: z.array(z.string()),
  materialCoverage: z.object({ commitRevision: z.number().int().positive(), lines: z.array(z.object({ key: z.string(), description: z.string(),
    quantity: decimal, unit: z.string(), status: z.enum(["priced", "no-rate", "quoted-only", "unreviewed"]), reason: z.string() }).strict()).max(5000) }).strict().optional(),
  pricingBasis: z.object({ libraryRevision: z.number().int().nonnegative(), materialRegisterRevision: z.number().int().positive().nullable(),
    books: z.array(z.object({ id: z.string().uuid(), name: z.string(), revision: z.number().int().positive(), supplier: z.string(),
      effectiveDate: z.string(), sourceReference: z.string(), fileName: z.string(), sha256: z.string().regex(/^[a-f0-9]{64}$/) }).strict()).min(1),
  }).strict(),
  issue: z.object({ id: z.string().uuid(), issuedAt: z.string().datetime() }).strict().optional(),
  seal: quoteSealSchema.optional(),
}).strict();
export type QuoteDraft = z.infer<typeof quoteRecordSchema>;
export const issuedQuoteSchema = quoteRecordSchema.required({ issue: true }).refine(
  quote => Date.parse(quote.issue.issuedAt) >= Date.parse(quote.preparedAt), "An issue cannot predate its quote.",
);
export type IssuedQuote = z.infer<typeof issuedQuoteSchema>;

/** Pad, never round, a supplier rate. Rates may carry up to six decimal places. */
export function quoteRate(value: string | number): string {
  const [whole, fraction = ""] = String(value).split(".");
  return `${whole}.${fraction.padEnd(2, "0")}`;
}

export function quoteTaxLabel(basis: "inclusive" | "exclusive" | "unspecified", percent: number | null): string {
  return basis === "inclusive" ? `tax included${percent !== null ? ` (${percent}%)` : ""}`
    : basis === "exclusive" ? (percent !== null ? `plus tax ${percent}%` : "tax not included") : "tax basis not stated";
}
