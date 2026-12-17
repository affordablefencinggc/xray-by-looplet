import { z } from "zod";
import { issuedQuoteSchema, quoteRate } from "./quoteRecord.ts";
import { fencingStockRulesSchema } from "../fencingStockContract.ts";
import { normalizeMaterialQuantity } from "./unitNormalization.ts";
import { procurementIssues, procurementSchema } from "./procurement.ts";
import { tableCsv, type Table } from "../tabular.ts";
import {
  createModuleStorageAdapter,
  flushPendingModuleWrites,
  wrapModuleStorageIfBrowser,
} from "../persistence/moduleIdbCache.ts";

export const PRICE_CSV_LIMIT = 2 * 1024 * 1024;
export const PRICE_LIBRARY_LIMIT = 4 * 1024 * 1024;
const shortText = z.string().trim().min(1).max(200);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => {
  const parsed = new Date(`${v}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === v;
}, "Use a valid effective date.");
export const priceMetadataSchema = z.object({
  supplier: shortText,
  currency: z.string().regex(/^[A-Z]{3}$/, "Enter a three-letter currency code."),
  amountDecimals: z.number().int().min(0).max(4),
  taxBasis: z.enum(["exclusive", "inclusive", "unspecified"]),
  taxPercent: z.number().finite().min(0).max(100).nullable(),
  effectiveDate: date,
  sourceReference: z.string().trim().min(1).max(2000),
}).strict().refine(v => v.taxBasis !== "unspecified" || v.taxPercent === null, "Unknown tax basis cannot have an assumed tax percentage.");
export type PriceMetadata = z.infer<typeof priceMetadataSchema>;
const numericRate = z.number().finite().nonnegative().max(1e9).refine(v => Number(v.toFixed(6)) === v, "Rate supports up to six decimal places.");
export const QUOTED_ONLY_LABEL = "Quoted only";
const QUOTED_ONLY_PATTERN = /^(?:poa|p\.o\.a\.|quoted[- ]only|quote[- ]only|by quote|price on application|price on supplier quote)$/i;
export const isQuotedOnlyRateText = (value: string) => QUOTED_ONLY_PATTERN.test(value.trim());
export const priceRowSchema = z.object({
  sourceLine: z.number().int().positive(),
  stockCode: z.string().trim().max(100), description: z.string().trim().min(1).max(300),
  unit: z.string().max(40).refine(value => value.trim().length > 0, "Supplier unit is required."), rate: numericRate.nullable(),
  /** P-06: an imported or typed rate marked quoted-only carries no number and is never coerced to 0. Absent means a numeric rate. */
  pricingBasis: z.literal("quoted-only").optional(),
  /** P-05: the supplier's own words for pack size, stock or lead time, and delivery, kept as written. Absent means the supplier did not state it; nothing is inferred. */
  conditions: z.object({ pack: shortText.optional(), stock: shortText.optional(), delivery: shortText.optional() }).strict()
    .refine(v => v.pack !== undefined || v.stock !== undefined || v.delivery !== undefined, "Leave conditions out when the supplier states none.").optional(),
}).strict().superRefine((row, ctx) => {
  if (row.pricingBasis === "quoted-only") {
    if (row.rate !== null) ctx.addIssue({ code: "custom", message: "A quoted-only rate cannot carry a numeric amount." });
  } else if (row.rate === null) {
    ctx.addIssue({ code: "custom", message: "Rate needs a non-negative decimal, or mark the row quoted-only." });
  }
});
export type PriceRow = z.infer<typeof priceRowSchema>;
export const isQuotedOnlyRow = (row: Pick<PriceRow, "rate" | "pricingBasis">): boolean => row.pricingBasis === "quoted-only" || row.rate === null;
export type PriceConditions = NonNullable<PriceRow["conditions"]>;
export const PRICE_CONDITION_FIELDS = ["pack", "stock", "delivery"] as const;
const column = z.number().int().min(0).max(39);
export const priceMappingSchema = z.object({ stockCode: column.nullable(), description: column, unit: column, rate: column,
  /** P-05: optional condition columns. Absent or null means the sheet has no such column. */
  pack: column.nullable().optional(), stock: column.nullable().optional(), delivery: column.nullable().optional() }).strict()
  .refine(v => { const columns = Object.values(v).filter(n => typeof n === "number"); return new Set(columns).size === columns.length; }, "Map each field to a different column.");
export type PriceMapping = z.infer<typeof priceMappingSchema>;
export const priceImportSchema = z.object({
  metadata: priceMetadataSchema,
  source: z.object({ fileName: z.string().min(1).max(255), sha256: z.string().regex(/^[a-f0-9]{64}$/),
    sizeBytes: z.number().int().positive().max(PRICE_CSV_LIMIT), delimiter: z.enum([",", ";", "\t"]).optional(),
    kind: z.enum(["csv", "xlsx"]).optional(), worksheet: z.string().min(1).max(200).optional(), headerRow: z.number().int().min(1).max(100).optional(),
    headers: z.array(z.string().max(300)).min(1).max(40), mapping: priceMappingSchema }).strict().superRefine((source, ctx) => {
      if (source.kind === "xlsx") {
        if (!source.worksheet || source.headerRow === undefined || source.delimiter !== undefined) ctx.addIssue({ code: "custom", message: "Workbook provenance needs a worksheet and header row, with no CSV separator." });
      } else if (!source.delimiter || source.worksheet !== undefined) ctx.addIssue({ code: "custom", message: "CSV provenance needs a separator and no workbook sheet." });
    }),
  rows: z.array(priceRowSchema).min(1).max(5000),
}).strict().superRefine((v, ctx) => {
  for (const index of Object.values(v.source.mapping)) if (typeof index === "number" && index >= v.source.headers.length)
    ctx.addIssue({ code: "custom", message: "Mapped column is outside the source header." });
  const lines = new Set<number>(), codes = new Set<string>();
  for (const row of v.rows) {
    if (lines.has(row.sourceLine)) ctx.addIssue({ code: "custom", message: "Duplicate source line." });
    lines.add(row.sourceLine);
    const code = row.stockCode.toLocaleLowerCase();
    if (code && codes.has(code)) ctx.addIssue({ code: "custom", message: `Duplicate stock code: ${row.stockCode}. Distinguish supplier variants before importing.` });
    if (code) codes.add(code);
  }
});
export type PriceImport = z.infer<typeof priceImportSchema>;
const revisionSchema = z.object({ ...priceImportSchema.shape, revision: z.number().int().positive(), importedAt: z.string().datetime() }).strict()
  .superRefine((v, ctx) => { const parsed = priceImportSchema.safeParse({ metadata: v.metadata, source: v.source, rows: v.rows });
    if (!parsed.success) for (const issue of parsed.error.issues) ctx.addIssue({ code: "custom", message: issue.message }); });
const bomKey = z.string().trim().min(1).max(500);
const decimalFactor = z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,6})?$/, "Use a decimal factor with up to six decimal places.").refine(v => Number(v) > 0 && Number(v) <= 1e6, "Factor must be greater than zero.");
const packContentsSchema = z.object({ quantity: z.string().regex(/^(?:0|[1-9]\d{0,17})(?:\.\d{1,12})?$/).refine(value => /[1-9]/.test(value), "Pack contents must be greater than zero."), unit: z.string().trim().min(1).max(40) }).strict();
export const unitNormalizationSchema = z.object({ schema: z.literal("xray.unit-normalization/v1"),
  materialPackContents: packContentsSchema.optional(), ratePackContents: packContentsSchema.optional() }).strict();
const requireOneConversionBasis = <T extends { factor?: string; normalization?: unknown }>(value: T, ctx: z.RefinementCtx) => {
  if (Boolean(value.factor) === Boolean(value.normalization)) ctx.addIssue({ code: "custom", message: "Store either a legacy factor or an explicit dimensional normalization basis." });
};
/** Maps one material-register item (item code, or group key when uncoded) to a saved rate. */
export const bomMappingSchema = z.object({ key: bomKey, bookId: z.string().uuid(), bookRevision: z.number().int().positive(), sourceLine: z.number().int().positive(),
  factor: decimalFactor.optional(), normalization: unitNormalizationSchema.optional(), rounding: z.enum(["exact", "up"]) }).strict().superRefine(requireOneConversionBasis);
export type BomMapping = z.infer<typeof bomMappingSchema>;
export const bomNoRateSchema = z.object({ key: bomKey, commitRevision: z.number().int().positive(),
  description: z.string().min(1).max(500), quantity: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/), unit: z.string().min(1).max(20),
  reason: z.string().trim().min(1).max(1000), reviewedAt: z.string().datetime(),
  // P-06: "quoted-only" is a price the supplier gives only on a written quote, kept apart from a material with no price at all. Absent means no price.
  kind: z.literal("quoted-only").optional() }).strict();
/** A worksheet line whose quantity is derived from a committed material-register line. */
const bomLinkSchema = z.object({ key: bomKey, commitRevision: z.number().int().positive(), bomQuantity: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/), unit: z.string().min(1).max(20),
  factor: decimalFactor.optional(), normalization: unitNormalizationSchema.optional(), rounding: z.enum(["exact", "up"]) }).strict().superRefine(requireOneConversionBasis);
/** E-06: the most recent price-book apply, kept so it can be undone exactly. */
export const priceBookApplyUndoSchema = z.object({ bookId: z.string().uuid(), appliedRevision: z.number().int().positive(), appliedAt: z.string().datetime(),
  lines: z.array(z.object({ lineId: z.string().uuid(), previousRevision: z.number().int().positive(), previousSourceLine: z.number().int().positive(),
    appliedSourceLine: z.number().int().positive() }).strict()).min(1).max(5000) }).strict();
/** E-04: a reviewed currency conversion. Totals convert only through one of these; nothing is inferred. */
export const reviewedConversionSchema = z.object({ id: z.string().uuid(), from: z.string().regex(/^[A-Z]{3}$/), to: z.string().regex(/^[A-Z]{3}$/),
  rate: z.string().regex(/^(?:0|[1-9]\d{0,8})(?:\.\d{1,6})?$/, "Use a decimal rate with up to six decimal places.").refine(v => /[1-9]/.test(v), "Rate must be greater than zero."),
  toDecimals: z.number().int().min(0).max(4), source: z.string().trim().min(1).max(500), effectiveDate: date, reviewedBy: z.string().trim().min(1).max(200),
  reviewedAt: z.string().datetime() }).strict().refine(v => v.from !== v.to, "Choose two different currencies.");
/** E-10: user-supplied estimate adjustments applied to worksheet totals in a fixed order: discount, then contingency, then margin. */
const adjustmentPercent = (max: number) => z.string().regex(/^(?:0|[1-9]\d{0,3})(?:\.\d{1,6})?$/, "Enter a percentage with up to six decimal places.").refine(v => Number(v) <= max, "Percentage is above the allowed maximum.");
export const estimateAdjustmentsSchema = z.object({ discountPercent: adjustmentPercent(100), contingencyPercent: adjustmentPercent(1000), marginPercent: adjustmentPercent(1000),
  note: z.string().trim().max(500), excludeZeroTaxFromAdjustments: z.boolean().optional() }).strict();
/** Saved draft quote header details so business/customer/reference survive reload and v4 project backups. */
export const savedQuoteDetailsSchema = z.object({
  from: z.string().max(200),
  abn: z.string().max(40).optional(),
  licenceNumber: z.string().max(60).optional(),
  customer: z.string().max(200),
  siteAddress: z.string().max(300),
  reference: z.string().max(60),
  validDays: z.number().int().min(1).max(365),
  notes: z.string().max(2000),
}).strict();
export type SavedQuoteDetails = z.infer<typeof savedQuoteDetailsSchema>;
/** E-12: a reviewed escalation factor. It binds its source, effective date and reviewer; it only ever raises a rate. */
export const reviewedEscalationSchema = z.object({ id: z.string().uuid(), label: z.string().trim().min(1).max(120), percent: adjustmentPercent(1000),
  bookId: z.string().uuid().nullable(), ratesDatedOnOrBefore: date, effectiveDate: date, source: z.string().trim().min(1).max(500),
  reviewedBy: z.string().trim().min(1).max(200), reviewedAt: z.string().datetime() }).strict();
/** E-07: supplier quotes for ONE specification, compared on landed cost and stated exclusions. */
const comparisonRate = z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,6})?$/, "Enter a rate with up to six decimal places.");
const comparisonMoney = z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/, "Enter an amount in dollars and cents, zero or more.");
const comparisonQuantity = z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,6})?$/, "Enter a quantity with up to six decimal places.").refine(v => /[1-9]/.test(v), "Quantity must be greater than zero.");
export const comparisonQuoteSchema = z.object({ id: z.string().uuid(), supplier: z.string().trim().min(1).max(200), currency: z.string().regex(/^[A-Z]{3}$/),
  rate: comparisonRate, quotedQuantity: comparisonQuantity, quotedUnit: z.string().trim().min(1).max(40),
  charges: z.array(z.object({ label: z.string().trim().min(1).max(120), amount: comparisonMoney }).strict()).max(20),
  taxBasis: z.enum(["exclusive", "inclusive", "unspecified"]), taxPercent: z.number().finite().min(0).max(100).nullable(),
  exclusions: z.array(z.object({ text: z.string().trim().min(1).max(300), allowance: comparisonMoney.nullable() }).strict()).max(20),
  validUntil: date.nullable(), sourceReference: z.string().trim().min(1).max(2000) }).strict()
  .refine(v => v.taxBasis !== "unspecified" || v.taxPercent === null, "An unstated tax basis cannot have a tax percentage.");
export const supplierComparisonSchema = z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(120),
  specification: z.object({ description: z.string().trim().min(1).max(300), quantity: comparisonQuantity, unit: z.string().trim().min(1).max(40) }).strict(),
  createdAt: z.string().datetime(), quotes: z.array(comparisonQuoteSchema).max(20) }).strict();
/** E-14: append-only cost-control events against a sealed issued quote. A variation never edits the quote; each event cites its hash. */
const costMoney = z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/, "Enter an amount in dollars and cents.");
const variationMoney = z.string().regex(/^-?(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/, "Enter a signed amount in dollars and cents.").refine(v => /[1-9]/.test(v), "A variation cannot be zero.");
const costBase = { id: z.string().uuid(), quoteId: z.string().uuid(), quoteSha256: z.string().regex(/^[a-f0-9]{64}$/), currency: z.string().regex(/^[A-Z]{3}$/), at: z.string().datetime() };
export const costEventSchema = z.discriminatedUnion("type", [
  z.object({ ...costBase, type: z.literal("variation-proposed"), label: z.string().trim().min(1).max(200), amount: variationMoney, reason: z.string().trim().min(1).max(1000), source: z.string().trim().min(1).max(1000) }).strict(),
  z.object({ ...costBase, type: z.literal("variation-decided"), variationId: z.string().uuid(), decision: z.enum(["approved", "rejected"]), decidedBy: z.string().trim().min(1).max(200), source: z.string().trim().min(1).max(1000) }).strict(),
  z.object({ ...costBase, type: z.literal("cost-recorded"), label: z.string().trim().min(1).max(200), amount: costMoney, incurredOn: date, source: z.string().trim().min(1).max(1000) }).strict(),
  /** E-14: the estimator's typed estimate of the cost still to come, as of a date, with its basis and who made it. The latest one counts. */
  z.object({ ...costBase, type: z.literal("forecast-recorded"), estimateToComplete: costMoney, asOf: date, basis: z.string().trim().min(1).max(1000), forecastBy: z.string().trim().min(1).max(200) }).strict(),
]);
/** E-15: a preliminary or site allowance, typed by the estimator. Fixed amount, or weekly rate times weeks. Never defaulted. */
const prelimMoney = z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/, "Enter an amount in dollars and cents.");
const prelimWeeks = z.string().regex(/^(?:0|[1-9]\d{0,2})(?:\.\d{1,2})?$/, "Enter weeks with up to two decimal places.");
/** E-15: a percentage of the measured cost, up to two decimals, at most 100. */
const prelimPercent = z.string().regex(/^(?:0|[1-9]\d{0,2})(?:\.\d{1,2})?$/, "Enter a percentage with up to two decimal places.").refine(v => Number(v) <= 100, "A percentage of the measured cost is at most 100.");
export const preliminarySchema = z.object({ id: z.string().uuid(), label: z.string().trim().min(1).max(200), kind: z.enum(["fixed", "time-related", "percent-of-measured"]),
  currency: z.string().regex(/^[A-Z]{3}$/), taxBasis: z.enum(["exclusive", "inclusive"]), taxPercent: z.number().finite().min(0).max(100).nullable(),
  amount: prelimMoney.optional(), weeklyRate: prelimMoney.optional(), weeks: prelimWeeks.optional(), percent: prelimPercent.optional(),
  source: z.string().trim().min(1).max(1000), notInMeasuredRates: z.literal(true, { message: "Confirm this cost is not already inside a measured rate." }), addedAt: z.string().datetime() }).strict()
  .refine(v => v.kind === "fixed" ? v.amount !== undefined : v.kind === "time-related" ? v.weeklyRate !== undefined && v.weeks !== undefined : v.percent !== undefined,
    "A fixed item needs an amount; a time-related item needs a weekly rate and weeks; a percentage item needs its percentage.")
  .refine(v => v.taxBasis !== "exclusive" || v.taxPercent !== null, "A tax-excluded item needs its tax percentage.");
/** E-11: a tender alternate or option: extra priced lines and omitted base lines, evaluated in memory, never written into the worksheet. */
const scenarioDecisionSchema = z.object({ decision: z.enum(["accepted", "rejected"]), decidedBy: z.string().trim().min(1).max(200), source: z.string().trim().min(1).max(1000), at: z.string().datetime() }).strict();
export const scenarioSchema = z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(120), kind: z.enum(["alternate", "option"]),
  reason: z.string().trim().min(1).max(1000), source: z.string().trim().min(1).max(1000),
  adds: z.array(z.object({ bookId: z.string().uuid(), bookRevision: z.number().int().positive(), sourceLine: z.number().int().positive(),
    quantity: z.string().regex(/^\d{1,10}(?:\.\d{1,6})?$/).refine(v => Number(v) <= 1e9 && Number(v) > 0) }).strict()).max(200),
  omits: z.array(z.string().uuid()).max(200), createdAt: z.string().datetime(), decision: scenarioDecisionSchema.optional() }).strict();
/** Project-level tax setting (#96), defaulting to Australian GST 10%. */
export const projectTaxModeSchema = z.enum(["au-gst-10", "gst-free", "custom"]);
export type ProjectTaxMode = z.infer<typeof projectTaxModeSchema>;
export const DEFAULT_PROJECT_TAX_MODE: ProjectTaxMode = "au-gst-10";

/** Where a priced line's quantity came from in the takeoff, so a later change to that item can be seen (walk 37 L2, walk 42 L1). Optional: lines without it are as they always were. */
export const takeoffLinkSchema = z.object({ itemId: z.string().min(1).max(120), label: z.string().trim().min(1).max(300), unit: z.string().min(1).max(20),
  quantity: z.string().regex(/^\d{1,10}(?:\.\d{1,6})?$/),
  wastePercent: z.number().finite().min(0).max(1000).optional(),
  measuredQuantity: z.string().regex(/^\d{1,10}(?:\.\d{1,6})?$/).optional() }).strict();
export type TakeoffLink = z.infer<typeof takeoffLinkSchema>;
/** Provenance for an assembly-derived or template-applied worksheet line (transparent formula + override audit). */
export const assemblyLinkSchema = z.object({
  assemblyId: z.string().min(1).max(120),
  assemblyName: z.string().trim().min(1).max(200),
  lineKey: z.string().min(1).max(120),
  formula: z.string().min(1).max(500),
  basis: z.enum(["assembly-derived", "override"]),
  computedQuantity: z.string().regex(/^\d{1,10}(?:\.\d{1,6})?$/),
  inputSummary: z.string().max(400),
  overrideReason: z.string().max(400).optional(),
  templateRef: z.object({
    templateId: z.string().min(1).max(120),
    templateName: z.string().trim().min(1).max(200),
    version: z.number().int().positive(),
  }).strict().optional(),
}).strict();
export type AssemblyLink = z.infer<typeof assemblyLinkSchema>;
const worksheetLineSchema = z.object({ id: z.string().uuid(), bookId: z.string().uuid(), bookRevision: z.number().int().positive(),
  sourceLine: z.number().int().positive(), quantity: z.string().regex(/^\d{1,10}(?:\.\d{1,6})?$/).refine(v => Number(v) <= 1e9),
  addedAt: z.string().datetime(), bom: bomLinkSchema.optional(), takeoff: takeoffLinkSchema.optional(), assembly: assemblyLinkSchema.optional() }).strict();
/** E-06: a removal of a whole price book from the priced lines: each removed line exactly, and where it stood, so it can be put back;
 * and whether the removal archived the book, so undo can make it active again. */
export const priceBookRemovalUndoSchema = z.object({ bookId: z.string().uuid(), removedAt: z.string().datetime(),
  lines: z.array(z.object({ index: z.number().int().nonnegative(), line: worksheetLineSchema }).strict()).min(1).max(5000),
  archivedBook: z.literal(true).optional() }).strict();
export const priceBookLibrarySchema = z.object({
  schema: z.literal("xray.price-books/v1"), jobId: z.string().min(1).max(200), revision: z.number().int().nonnegative(),
  books: z.array(z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(120), archived: z.boolean(),
    revisions: z.array(revisionSchema).min(1).max(50) }).strict()).max(100),
  worksheet: z.array(worksheetLineSchema).max(5000),
  bomMappings: z.array(bomMappingSchema).max(500).optional(),
  lastApply: priceBookApplyUndoSchema.optional(),
  /** E-06: the one removal kept before the history existed. Still read and undone; the next removal moves it into `removals`. */
  lastRemoval: priceBookRemovalUndoSchema.optional(),
  /** E-06: the most recent removals, oldest first; undo takes the newest (priceBookApply.ts, PRICE_BOOK_REMOVAL_HISTORY). */
  removals: z.array(priceBookRemovalUndoSchema).min(1).max(10).optional(),
  conversions: z.array(reviewedConversionSchema).max(200).optional(),
  adjustments: estimateAdjustmentsSchema.optional(),
  escalations: z.array(reviewedEscalationSchema).max(200).optional(),
  comparisons: z.array(supplierComparisonSchema).max(50).optional(),
  costControl: z.array(costEventSchema).max(5000).optional(),
  preliminaries: z.array(preliminarySchema).max(200).optional(),
  scenarios: z.array(scenarioSchema).max(100).optional(),
  bomNoRates: z.array(bomNoRateSchema).max(500).optional(),
  fencingStockRules: fencingStockRulesSchema.optional(),
  issuedQuotes: z.array(issuedQuoteSchema).max(100).optional(),
  /** P-04 and the procurement rows: requested items and their matched supplier products (procurement.ts). */
  procurement: procurementSchema.optional(),
  /** #96: project-level tax mode (defaults to "au-gst-10" when omitted). */
  taxMode: projectTaxModeSchema.optional(),
  customTaxPercent: z.number().finite().min(0).max(100).optional(),
  /** Saved draft quote header details (business, customer, site, reference, validity, notes) carried in v4 project backups. */
  quoteDetails: savedQuoteDetailsSchema.optional(),
}).strict().superRefine((v, ctx) => {
  if (v.procurement) for (const message of procurementIssues(v.procurement, (bookId, bookRevision, sourceLine) =>
    v.books.find(b => b.id === bookId)?.revisions.find(r => r.revision === bookRevision)?.rows.find(row => row.sourceLine === sourceLine))) ctx.addIssue({ code: "custom", message });
  if (new Set(v.books.map(b => b.id)).size !== v.books.length) ctx.addIssue({ code: "custom", message: "Duplicate price book identity." });
  for (const book of v.books) if (book.revisions.some((r, i) => r.revision !== i + 1))
    ctx.addIssue({ code: "custom", message: "Price book revisions must be consecutive and preserved." });
  if (v.books.reduce((n, b) => n + b.revisions.reduce((s, r) => s + r.rows.length, 0), 0) > 25000)
    ctx.addIssue({ code: "custom", message: "This project library supports up to 25,000 rate records across all revisions." });
  if (new Set(v.worksheet.map(line => line.id)).size !== v.worksheet.length) ctx.addIssue({ code: "custom", message: "Duplicate priced line identity." });
  const findRate = (bookId: string, bookRevision: number, sourceLine: number) => v.books.find(b => b.id === bookId)?.revisions.find(r => r.revision === bookRevision)?.rows.find(row => row.sourceLine === sourceLine);
  for (const line of v.worksheet) {
    const row = findRate(line.bookId, line.bookRevision, line.sourceLine);
    if (!row) ctx.addIssue({ code: "custom", message: "A priced line references a missing source rate." });
    else if (isQuotedOnlyRow(row)) ctx.addIssue({ code: "custom", message: "A priced line cannot reference a quoted-only rate." });
  }
  const mappings = v.bomMappings ?? [];
  if (new Set(mappings.map(m => m.key)).size !== mappings.length) ctx.addIssue({ code: "custom", message: "Each material register item can be mapped to one rate." });
  for (const m of mappings) {
    const row = findRate(m.bookId, m.bookRevision, m.sourceLine);
    if (!row) ctx.addIssue({ code: "custom", message: `Material mapping ${m.key} references a missing source rate.` });
    else if (isQuotedOnlyRow(row)) ctx.addIssue({ code: "custom", message: `Material mapping ${m.key} cannot reference a quoted-only rate.` });
  }
  const noRates = v.bomNoRates ?? [];
  if (new Set(noRates.map(n => n.key)).size !== noRates.length || noRates.some(n => mappings.some(m => m.key === n.key)))
    ctx.addIssue({ code: "custom", message: "A material needs either one rate mapping or one no-rate reason." });
  const linked = v.worksheet.filter(line => line.bom).map(line => line.bom!.key);
  if (new Set(linked).size !== linked.length) ctx.addIssue({ code: "custom", message: "A material register item can price only one worksheet line." });
  const issues = v.issuedQuotes ?? [];
  if (new Set(issues.map(q => q.issue.id)).size !== issues.length || new Set(issues.map(q => q.reference.toLowerCase())).size !== issues.length)
    ctx.addIssue({ code: "custom", message: "Each issued quote needs its own identity and reference. Use a new reference for a revision." });
  if (new Set((v.preliminaries ?? []).map(p => p.id)).size !== (v.preliminaries ?? []).length) ctx.addIssue({ code: "custom", message: "Duplicate preliminary item identity." });
  for (const scenario of v.scenarios ?? []) for (const add of scenario.adds) {
    const row = findRate(add.bookId, add.bookRevision, add.sourceLine);
    if (!row) ctx.addIssue({ code: "custom", message: `Scenario ${scenario.name} references a missing source rate.` });
    else if (isQuotedOnlyRow(row)) ctx.addIssue({ code: "custom", message: `Scenario ${scenario.name} cannot reference a quoted-only rate.` });
  }
  if (new Set((v.scenarios ?? []).map(sc => sc.id)).size !== (v.scenarios ?? []).length) ctx.addIssue({ code: "custom", message: "Duplicate scenario identity." });
  const proposed = new Map<string, string>(), decided = new Set<string>();
  for (const event of v.costControl ?? []) {
    const quote = issues.find(q => q.issue.id === event.quoteId);
    if (!quote?.seal || quote.seal.delivery.contentSha256 !== event.quoteSha256) { ctx.addIssue({ code: "custom", message: "A cost-control event must cite a sealed issued quote and its exact hash." }); continue; }
    if (!quote.seal.composed.groups.some(g => g.currency === event.currency)) ctx.addIssue({ code: "custom", message: "A cost-control event must be in a currency of the quote's sealed total." });
    if (event.type === "variation-proposed") proposed.set(event.id, event.quoteId);
    if (event.type === "variation-decided") {
      if (proposed.get(event.variationId) !== event.quoteId) ctx.addIssue({ code: "custom", message: "A variation decision must follow its proposal on the same quote." });
      if (decided.has(event.variationId)) ctx.addIssue({ code: "custom", message: "A variation is decided once." });
      decided.add(event.variationId);
    }
  }
  if (new Set((v.costControl ?? []).map(e => e.id)).size !== (v.costControl ?? []).length) ctx.addIssue({ code: "custom", message: "Duplicate cost-control event identity." });
});
export type PriceBookLibrary = z.infer<typeof priceBookLibrarySchema>;
export type PriceBook = PriceBookLibrary["books"][number];
export function priceBookKey(jobId: string) { return `xray:price-books:v1:${encodeURIComponent(jobId)}`; }
export function emptyPriceBookLibrary(jobId: string): PriceBookLibrary { return priceBookLibrarySchema.parse({ schema: "xray.price-books/v1", jobId, revision: 0, books: [], worksheet: [] }); }
export function resolveProjectTaxSetting(library: Pick<PriceBookLibrary, "taxMode" | "customTaxPercent">): {
  taxMode: ProjectTaxMode;
  taxPercent: number;
  label: string;
} {
  const taxMode: ProjectTaxMode = library.taxMode ?? DEFAULT_PROJECT_TAX_MODE;
  if (taxMode === "gst-free") return { taxMode, taxPercent: 0, label: "GST-free (0%)" };
  if (taxMode === "custom") {
    const pct = library.customTaxPercent ?? 10;
    return { taxMode, taxPercent: pct, label: `Custom tax (${pct}%)` };
  }
  return { taxMode: "au-gst-10", taxPercent: 10, label: "AU GST (10%)" };
}
export function setProjectTaxSetting(
  library: PriceBookLibrary,
  taxMode: ProjectTaxMode,
  customTaxPercent?: number,
): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const { customTaxPercent: _prevCustom, ...rest } = current;
  void _prevCustom;
  const nextCustom = taxMode === "custom" ? (customTaxPercent ?? current.customTaxPercent ?? 10) : undefined;
  return priceBookLibrarySchema.parse({
    ...rest,
    revision: current.revision + 1,
    taxMode,
    ...(nextCustom !== undefined ? { customTaxPercent: nextCustom } : {}),
  });
}
export function parsePriceBookLibrary(raw: string, jobId: string): PriceBookLibrary {
  if (new TextEncoder().encode(raw).length > PRICE_LIBRARY_LIMIT) throw Error("Price book library exceeds 4 MB.");
  const value = priceBookLibrarySchema.parse(JSON.parse(raw));
  if (value.jobId !== jobId) throw Error("Price books belong to another project.");
  return value;
}
export function appendPriceBookRevision(library: PriceBookLibrary, incoming: PriceImport, name: string, bookId: string | null, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library), value = priceImportSchema.parse(incoming);
  const existing = current.books.find(b => b.id === bookId);
  if (bookId && !existing) throw Error("Price book no longer exists. Reload the library.");
  if (existing?.archived) throw Error("Restore the archived price book before adding a revision.");
  const revision = { ...value, revision: (existing?.revisions.length ?? 0) + 1, importedAt: now };
  const book = existing ? { ...existing, revisions: [...existing.revisions, revision] } : { id: makeId(), name, archived: false, revisions: [revision] };
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1,
    books: existing ? current.books.map(b => b.id === existing.id ? book : b) : [...current.books, book] });
}
export function editPriceBook(library: PriceBookLibrary, id: string, changes: { name?: string; archived?: boolean }): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  if (!current.books.some(b => b.id === id)) throw Error("Price book no longer exists.");
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, books: current.books.map(b => b.id === id ? { ...b, ...changes } : b) });
}
export type PriceBookSession = { value: PriceBookLibrary; raw: string | null; blocked: boolean; error: string | null };
type StoragePort = Pick<Storage, "getItem" | "setItem">;
export function readPriceBooks(storage: StoragePort, jobId: string): PriceBookSession {
  let raw: string | null = null;
  const targetStorage = wrapModuleStorageIfBrowser(storage, jobId);
  try { raw = targetStorage.getItem(priceBookKey(jobId)); return { value: raw === null ? emptyPriceBookLibrary(jobId) : parsePriceBookLibrary(raw, jobId), raw, blocked: false, error: null }; }
  catch { return { value: emptyPriceBookLibrary(jobId), raw, blocked: true, error: "Saved price books could not be read. They are preserved; saving is blocked. Reload after recovery." }; }
}
export function readBrowserPriceBooks(jobId: string): PriceBookSession {
  try {
    const ls = typeof localStorage === "undefined" ? null : localStorage;
    const adapter = createModuleStorageAdapter(ls, jobId);
    if (!adapter) throw Error("Price book storage is unavailable.");
    return readPriceBooks(adapter, jobId);
  }
  catch { return { value: emptyPriceBookLibrary(jobId), raw: null, blocked: true, error: "Price book storage is unavailable. Saving is blocked; existing data has not been changed." }; }
}
// Called inside the browser's cross-window Web Lock by savePriceBooks.
export function persistPriceBooks(storage: StoragePort, session: PriceBookSession, value: PriceBookLibrary): PriceBookSession {
  if (session.blocked) throw Error(session.error ?? "Price book saving is blocked.");
  const targetStorage = wrapModuleStorageIfBrowser(storage, session.value.jobId);
  const raw = JSON.stringify(value), parsed = parsePriceBookLibrary(raw, session.value.jobId);
  if (parsed.revision !== session.value.revision + 1) throw Error("Price book revision changed. Reload before saving.");
  for (const original of session.value.books) {
    const next = parsed.books.find(b => b.id === original.id);
    if (!next || JSON.stringify(next.revisions.slice(0, original.revisions.length)) !== JSON.stringify(original.revisions))
      throw Error("Saved source revisions cannot be removed or overwritten. Add a new revision instead.");
  }
  const originalQuotes = session.value.issuedQuotes ?? [];
  if (JSON.stringify((parsed.issuedQuotes ?? []).slice(0, originalQuotes.length)) !== JSON.stringify(originalQuotes))
    throw Error("Issued quotes cannot be removed or overwritten. Prepare a new quote reference for a revision.");
  const originalEvents = session.value.costControl ?? [];
  if (JSON.stringify((parsed.costControl ?? []).slice(0, originalEvents.length)) !== JSON.stringify(originalEvents))
    throw Error("Cost-control history cannot be removed or overwritten. Add a new event instead.");
  const withoutDecision = (sc: unknown) => JSON.stringify({ ...(sc as object), decision: undefined });
  for (const original of session.value.scenarios ?? []) {
    const next = (parsed.scenarios ?? []).find(sc => sc.id === original.id);
    if (original.decision ? JSON.stringify(next) !== JSON.stringify(original) : next && JSON.stringify(next) !== JSON.stringify(original) && withoutDecision(next) !== withoutDecision(original))
      throw Error("A decided scenario cannot be removed or changed. Add a new scenario instead.");
  }
  if (targetStorage.getItem(priceBookKey(parsed.jobId)) !== session.raw) throw Error("Price books changed in another window. Reload before saving; this import has not been applied.");
  const key = priceBookKey(parsed.jobId);
  targetStorage.setItem(key, raw);
  // B-02: "saved" is only reported after the bytes are read back. A dropped or altered write restores the previous copy.
  if (targetStorage.getItem(key) !== raw) {
    try { if (session.raw === null) (targetStorage as Partial<Pick<Storage, "removeItem">>).removeItem?.(key); else targetStorage.setItem(key, session.raw); } catch { /* the previous copy may already be intact */ }
    throw Error("Price books were not confirmed saved. Nothing was reported as saved and the previous saved copy was kept.");
  }
  return { value: parsed, raw, blocked: false, error: null };
}
export async function savePriceBooks(session: PriceBookSession, value: PriceBookLibrary): Promise<PriceBookSession> {
  if (!navigator.locks) throw Error("Safe price book saving is unavailable in this browser. Use the desktop app or a secure browser connection.");
  return navigator.locks.request(priceBookKey(value.jobId), async () => {
    const ls = typeof localStorage === "undefined" ? null : localStorage;
    const adapter = createModuleStorageAdapter(ls, value.jobId) ?? ls;
    if (!adapter) throw Error("Price book storage is unavailable.");
    const saved = persistPriceBooks(adapter, session, value);
    await flushPendingModuleWrites();
    return saved;
  });
}
export function priceBookError(error: unknown) { return error instanceof z.ZodError ? error.issues.map(i => i.message).join(" ") : error instanceof Error ? error.message : String(error); }

export type CsvTable = { headers: string[]; headerLine?: number; records: { cells: string[]; line: number; cellErrors?: Record<number, string>; numericValues?: Record<number, string> }[] };
export function parsePriceCsv(input: string, delimiter: "," | ";" | "\t" = ",", headerRow?: number): CsvTable {
  if (new TextEncoder().encode(input).length > PRICE_CSV_LIMIT) throw Error("Import a CSV up to 2 MB.");
  const text = input.replace(/^\uFEFF/, "");
  let cells: string[] = [], cell = "", quoted = false, closed = false, line = 1, startLine = 1;
  const records: CsvTable["records"] = [];
  const endCell = () => { if (cell.length > 4000) throw Error(`Line ${startLine}: a field exceeds 4,000 characters.`); cells.push(cell); cell = ""; closed = false; if (cells.length > 40) throw Error("CSV supports up to 40 columns."); };
  const endRow = () => { endCell(); if (cells.some(c => c.trim())) records.push({ cells, line: startLine }); cells = []; if (records.length > 5001) throw Error("Import up to 5,000 rates."); };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else { quoted = false; closed = true; } }
      else { cell += c; if (c === "\n" || (c === "\r" && text[i + 1] !== "\n")) line++; }
    } else if (c === delimiter) endCell();
    else if (c === "\r" || c === "\n") { if (c === "\r" && text[i + 1] === "\n") i++; endRow(); line++; startLine = line; }
    else if (closed) throw Error(`Line ${line}: unexpected text after a closing quote.`);
    else if (c === '"') { if (cell) throw Error(`Line ${line}: quote the entire field.`); quoted = true; }
    else cell += c;
  }
  if (quoted) throw Error(`Line ${startLine}: unclosed quoted field.`);
  if (cell || cells.length || closed) endRow();
  if (headerRow !== undefined && (!Number.isInteger(headerRow) || headerRow < 1 || headerRow > 100)) throw Error("Choose a header row from 1 to 100.");
  const headerIndex = headerRow === undefined ? 0 : records.findIndex(record => record.line === headerRow);
  if (headerIndex < 0) throw Error("Selected CSV header row is empty or inside a multiline field. Choose the line where the headings begin.");
  records.splice(0, headerIndex);
  const header = records.shift();
  if (!header || !records.length) throw Error("CSV needs a header and at least one rate.");
  if (header.cells.some(c => c.length > 300)) throw Error("Column headings must be at most 300 characters.");
  return { headers: header.cells, records, headerLine: header.line };
}
export function suggestPriceMapping(headers: string[]): PriceMapping {
  const normalized = headers.map(h => h.trim().toLowerCase());
  const find = (aliases: string[], fallback: number) => { const index = normalized.findIndex(h => aliases.includes(h)); return index < 0 ? fallback : index; };
  const code = find(["sku", "stock code", "code", "product code"], -1);
  const base: PriceMapping = { stockCode: code < 0 ? null : code, description: find(["description", "item", "product", "name"], 0),
    unit: find(["unit", "uom", "units"], Math.min(1, headers.length - 1)), rate: find(["rate", "price", "unit price", "unit rate"], Math.min(2, headers.length - 1)) };
  // P-05: a condition column is suggested only when its heading says so, and only when that column is not already used.
  const used = new Set(Object.values(base).filter(n => typeof n === "number"));
  const optional = (aliases: string[]) => { const index = find(aliases, -1); return index < 0 || used.has(index) ? null : (used.add(index), index); };
  const pack = optional(["pack", "pack size", "pack qty", "pack quantity", "sold in"]), stock = optional(["stock", "availability", "lead time", "stock status"]),
    delivery = optional(["delivery", "freight", "delivery terms", "delivery conditions"]);
  return { ...base, ...(pack !== null ? { pack } : {}), ...(stock !== null ? { stock } : {}), ...(delivery !== null ? { delivery } : {}) };
}
/** P-05: the conditions read from a row's mapped condition cells; blank cells are "not stated". */
function rowConditions(cells: string[], mapping: PriceMapping): PriceConditions | undefined {
  const entries = PRICE_CONDITION_FIELDS.flatMap(field => { const index = mapping[field]; const text = typeof index === "number" ? (cells[index] ?? "").trim() : ""; return text ? [[field, text] as const] : []; });
  return entries.length ? Object.fromEntries(entries) as PriceConditions : undefined;
}
/** P-05: one line for the price basis beyond tax, naming what the supplier did not state. */
export function priceConditionsText(conditions: PriceConditions | undefined): string {
  const part = (label: string, value: string | undefined) => `${label}: ${value ?? "not stated"}`;
  return [part("Pack", conditions?.pack), part("Stock", conditions?.stock), part("Delivery", conditions?.delivery)].join(" · ");
}
export function previewPriceRows(table: CsvTable, mapping: PriceMapping): { rows: PriceRow[]; errors: string[] } {
  const checked = priceMappingSchema.safeParse(mapping);
  if (!checked.success) return { rows: [], errors: checked.error.issues.map(i => i.message) };
  if (Object.values(mapping).some(i => typeof i === "number" && i >= table.headers.length)) return { rows: [], errors: ["Choose an existing source column for every required field."] };
  const rows: PriceRow[] = [], errors: string[] = [], codes = new Set<string>();
  for (const record of table.records) {
    try {
      if (record.cells.length !== table.headers.length) throw Error("Column count does not match the header.");
      const mappedError = Object.values(mapping).filter((n): n is number => typeof n === "number").map(n => record.cellErrors?.[n]).find(Boolean);
      if (mappedError) throw Error(mappedError);
      const rate = (record.numericValues?.[mapping.rate] ?? record.cells[mapping.rate]).trim();
      const quotedOnly = isQuotedOnlyRateText(rate);
      if (!quotedOnly && !/^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(rate)) throw Error("Rate needs a non-negative decimal (up to 6 decimal places), with no currency symbol or thousands separators, or POA / Quoted only.");
      const row = priceRowSchema.parse({ sourceLine: record.line, stockCode: mapping.stockCode === null ? "" : record.cells[mapping.stockCode],
        description: record.cells[mapping.description], unit: record.cells[mapping.unit], rate: quotedOnly ? null : Number(rate),
        ...(quotedOnly ? { pricingBasis: "quoted-only" as const } : {}),
        ...(rowConditions(record.cells, mapping) ? { conditions: rowConditions(record.cells, mapping) } : {}) });
      const code = row.stockCode.toLocaleLowerCase();
      if (code && codes.has(code)) throw Error(`Duplicate stock code ${row.stockCode}; distinguish variants before importing.`);
      if (code) codes.add(code);
      rows.push(row);
    } catch (error) { if (errors.length < 30) errors.push(`Line ${record.line}: ${priceBookError(error)}`); }
  }
  return { rows, errors };
}
export const priceCsvTemplate = () => "Stock code,Description,Unit,Rate\r\n";
// Decimal arithmetic, including half-up rounding, never uses binary floating point multiplication.
export function priceLineAmount(rate: number, quantity: string, decimals: number): string {
  numericRate.parse(rate);
  if (!/^\d{1,10}(?:\.\d{1,6})?$/.test(quantity) || Number(quantity) > 1e9) throw Error("Enter a quantity from 0 to 1,000,000,000 with up to 6 decimal places.");
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 4) throw Error("Choose an amount precision from 0 to 4 decimal places.");
  const scaled = (value: string) => { const [whole, fraction = ""] = value.split("."); return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, "0")); };
  const product = scaled(rate.toFixed(6)) * scaled(quantity);
  const divisor = 10n ** BigInt(12 - decimals), rounded = (product + divisor / 2n) / divisor;
  if (!decimals) return rounded.toString();
  const digits = rounded.toString().padStart(decimals + 1, "0"); return `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
}
export function addPricedLine(library: PriceBookLibrary, bookId: string, bookRevision: number, sourceLine: number, quantity: string, makeId = () => crypto.randomUUID(), now = new Date().toISOString(), takeoff?: TakeoffLink): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library), book = current.books.find(b => b.id === bookId), revision = book?.revisions.find(r => r.revision === bookRevision), row = revision?.rows.find(r => r.sourceLine === sourceLine);
  if (!book || book.archived || !revision || !row) throw Error("Choose an active saved source rate.");
  if (row.rate === null || isQuotedOnlyRow(row)) throw Error("This rate is quoted-only (price on supplier quote) and cannot be priced as a numeric line.");
  priceLineAmount(row.rate, quantity, revision.metadata.amountDecimals);
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1,
    worksheet: [...current.worksheet, { id: makeId(), bookId, bookRevision, sourceLine, quantity, addedAt: now, ...(takeoff ? { takeoff } : {}) }] });
}
export function removePricedLine(library: PriceBookLibrary, id: string): PriceBookLibrary {
  if (!library.worksheet.some(line => line.id === id)) throw Error("Priced line no longer exists.");
  return priceBookLibrarySchema.parse({ ...library, revision: library.revision + 1, worksheet: library.worksheet.filter(line => line.id !== id) });
}
export const STALE_RATE_DAYS = 90;
/** Whole calendar days since a rate's YYYY-MM-DD effective date (negative if future-dated). */
export function rateAgeDays(effectiveDate: string, now: Date = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) return null;
  const parsed = Date.parse(`${effectiveDate}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return null;
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.floor((todayUtc - parsed) / 86_400_000);
}
export function isRateStale(effectiveDate: string, now: Date = new Date(), thresholdDays = STALE_RATE_DAYS): boolean {
  const age = rateAgeDays(effectiveDate, now);
  return age !== null && age > thresholdDays;
}
export function resolvePricedLine(library: PriceBookLibrary, line: PriceBookLibrary["worksheet"][number]) {
  const book = library.books.find(b => b.id === line.bookId), revision = book?.revisions.find(r => r.revision === line.bookRevision), row = revision?.rows.find(r => r.sourceLine === line.sourceLine);
  if (!book || !revision || !row) throw Error("The priced line's source rate could not be found.");
  if (row.rate === null || isQuotedOnlyRow(row)) throw Error("The priced line references a quoted-only rate.");
  const numericRow = { ...row, rate: row.rate };
  return { book, revision, row: numericRow, outdated: book.revisions.length > line.bookRevision, amount: priceLineAmount(numericRow.rate, line.quantity, revision.metadata.amountDecimals) };
}
export function pricedWorksheetTotals(library: PriceBookLibrary) {
  const groups = new Map<string, { currency: string; taxBasis: PriceMetadata["taxBasis"]; taxPercent: number | null; decimals: number; count: number; minor: bigint }>();
  for (const line of library.worksheet) {
    const resolved = resolvePricedLine(library, line), m = resolved.revision.metadata;
    const key = JSON.stringify([m.currency, m.taxBasis, m.taxPercent, m.amountDecimals]);
    const group = groups.get(key) ?? { currency: m.currency, taxBasis: m.taxBasis, taxPercent: m.taxPercent, decimals: m.amountDecimals, count: 0, minor: 0n };
    group.minor += BigInt(resolved.amount.replace(".", "")); group.count++; groups.set(key, group);
  }
  return [...groups.values()].map(({ minor, ...group }) => {
    const digits = minor.toString().padStart(group.decimals + 1, "0");
    return { ...group, amount: group.decimals ? `${digits.slice(0, -group.decimals)}.${digits.slice(-group.decimals)}` : digits };
  });
}
function exportedNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : Number.NaN;
  if (!Number.isFinite(number)) throw new Error("The priced worksheet contains a value that is not a finite decimal number.");
  return number;
}

export function pricedWorksheetTable(library: PriceBookLibrary): Table {
  // P-05: supplier pack, stock and delivery words appear only when some priced line states them.
  const conditions = library.worksheet.some(line => resolvePricedLine(library, line).row.conditions);
  const columns: Table["columns"] = [
    { header: "Description", type: "text" }, { header: "Stock code", type: "text" },
    { header: "Quantity", type: "number", unit: "in Unit column" }, { header: "Unit", type: "text" },
    { header: "Unit rate", type: "number", unit: "Currency per Unit" }, { header: "Line amount", type: "number", unit: "Currency" },
    { header: "Currency", type: "text" }, { header: "Tax basis", type: "text" },
    { header: "Tax percent", type: "number", unit: "%" }, { header: "Amount decimals", type: "integer" },
    { header: "Supplier", type: "text" }, { header: "Effective date", type: "text" },
    { header: "Book", type: "text" }, { header: "Revision", type: "integer" },
    { header: "Newer revision available", type: "text" }, { header: "Source reference", type: "text" },
    { header: "Source file", type: "text" }, { header: "Source SHA-256", type: "text" },
    { header: "Source line", type: "integer" }, { header: "Project", type: "text" }, { header: "Added at", type: "text" },
    { header: "Source worksheet", type: "text" }, { header: "Header row", type: "integer" }, { header: "Quantity source", type: "text" },
    ...(conditions ? [{ header: "Pack size", type: "text" as const }, { header: "Stock or lead time", type: "text" as const }, { header: "Delivery", type: "text" as const }] : []),
  ];
  const numberColumns = new Set([2, 4, 5, 8, 9, 13, 18, 22]);
  const rows = library.worksheet.map(line => {
    const r = resolvePricedLine(library, line), m = r.revision.metadata;
    const values = [...pricedLineCells(library, line, r, m), ...(conditions ? PRICE_CONDITION_FIELDS.map(field => r.row.conditions?.[field] ?? "not stated") : [])];
    return values.map((value, index) => numberColumns.has(index) ? exportedNumber(value) : String(value ?? ""));
  });
  return { columns, rows };
}

export function setSavedQuoteDetails(library: PriceBookLibrary, details: SavedQuoteDetails): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const parsed = savedQuoteDetailsSchema.parse({
    from: details.from,
    ...(details.abn?.trim() ? { abn: details.abn.trim() } : {}),
    ...(details.licenceNumber?.trim() ? { licenceNumber: details.licenceNumber.trim() } : {}),
    customer: details.customer,
    siteAddress: details.siteAddress,
    reference: details.reference,
    validDays: details.validDays,
    notes: details.notes,
  });
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, quoteDetails: parsed });
}

export function pricedWorksheetCsv(library: PriceBookLibrary) {
  return tableCsv(pricedWorksheetTable(library));
}
function pricedLineCells(library: PriceBookLibrary, line: PriceBookLibrary["worksheet"][number], r: ReturnType<typeof resolvePricedLine>, m: ReturnType<typeof resolvePricedLine>["revision"]["metadata"]): unknown[] {
      return [r.row.description, r.row.stockCode, line.quantity, r.row.unit, quoteRate(r.row.rate), r.amount, m.currency, m.taxBasis, m.taxPercent, m.amountDecimals, m.supplier, m.effectiveDate,
        r.book.name, line.bookRevision, r.outdated ? "yes" : "no", m.sourceReference, r.revision.source.fileName, r.revision.source.sha256, line.sourceLine, library.jobId, line.addedAt, r.revision.source.worksheet ?? "", r.revision.source.headerRow ?? "",
        line.bom ? line.bom.normalization ? (() => {
          const basis = normalizeMaterialQuantity({ quantity: line.bom!.bomQuantity, materialUnit: line.bom!.unit, supplierUnit: r.row.unit,
            normalization: line.bom!.normalization!, rounding: line.bom!.rounding });
          return `material register ${line.bom!.commitRevision}: ${line.bom!.key}; ${basis.basis}`;
        })() : `material register ${line.bom.commitRevision}: ${line.bom.key} ${line.bom.bomQuantity} ${line.bom.unit} x ${line.bom.factor ?? "?"}${line.bom.rounding === "up" ? " rounded up" : ""} (legacy factor; dimensional basis not recorded)`
          : line.assembly
            ? line.assembly.basis === "override"
              ? `assembly override (${line.assembly.assemblyName}: ${line.assembly.formula} = ${line.assembly.computedQuantity}; ${line.assembly.overrideReason || "estimator override"})`
              : `assembly-derived (${line.assembly.assemblyName}: ${line.assembly.formula}; ${line.assembly.inputSummary})`
            : "entered"];
}
export function priceRevisionCsv(book: PriceBook, revisionNumber: number) {
  const r = book.revisions.find(v => v.revision === revisionNumber);
  if (!r) throw Error("Price book revision not found.");
  const cell = (v: unknown) => { let text = v === null ? "" : String(v); if (/^[\s]*[=+@'-]/.test(text)) text = `'${text}`; return `"${text.replaceAll('"', '""')}"`; };
  // P-05: condition columns are appended only when a row states one, so earlier exports keep their exact columns.
  const conditions = r.rows.some(row => row.conditions);
  return "\uFEFF" + [["Stock code", "Description", "Unit", "Rate", "Currency", "Tax basis", "Tax percent", "Supplier", "Effective date", "Source reference", "Source file", "Source SHA-256", "Source line", "Book", "Revision", "Imported at", "Source worksheet", "Header row",
    ...(conditions ? ["Pack size", "Stock or lead time", "Delivery"] : [])],
    ...r.rows.map(row => [row.stockCode, row.description, row.unit, row.rate === null ? QUOTED_ONLY_LABEL : quoteRate(row.rate), r.metadata.currency, r.metadata.taxBasis, r.metadata.taxPercent, r.metadata.supplier,
      r.metadata.effectiveDate, r.metadata.sourceReference, r.source.fileName, r.source.sha256, row.sourceLine, book.name, r.revision, r.importedAt, r.source.worksheet ?? "", r.source.headerRow ?? "",
      ...(conditions ? PRICE_CONDITION_FIELDS.map(field => row.conditions?.[field] ?? "not stated") : [])])].map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
