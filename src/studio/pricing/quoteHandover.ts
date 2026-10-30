import { zipSync, strToU8 } from "fflate";
import type { QuoteDraft } from "./quotePdf.ts";
import { quoteRate } from "./quoteRecord.ts";
import { tableCsv, type Table } from "../tabular.ts";
import { tableXlsx, XLSX_MIME } from "../tabularXlsx.ts";

/** Stable, documented shape for other apps and automations (import scripts, Zapier/Make, custom CRMs). */
export const QUOTE_HANDOVER_SCHEMA = "xray.quote-handover/v1" as const;

export type HandoverFile = { name: string; mime: string; bytes: Uint8Array };

const slug = (text: string) => text.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "quote";
export const handoverBaseName = (draft: QuoteDraft) => `${slug(draft.reference)}-${draft.issue ? "issued" : "draft"}-quote`;

export function quoteHandoverJson(draft: QuoteDraft): string {
  return JSON.stringify({
    schema: QUOTE_HANDOVER_SCHEMA,
    status: draft.issue ? "issued" : "draft-not-sent",
    issue: draft.issue ?? null, pricingBasis: draft.pricingBasis,
    materialCoverage: draft.materialCoverage ?? null,
    reference: draft.reference, preparedAt: draft.preparedAt, validDays: draft.validDays,
    from: draft.from, customer: draft.customer, siteAddress: draft.siteAddress, notes: draft.notes,
    lines: draft.lines.map(line => ({ description: line.description, stockCode: line.stockCode || null, quantity: line.quantity, unit: line.unit,
      unitRate: line.rate, amount: line.amount, currency: line.currency, quantitySource: line.source, taxBasis: line.taxLabel ?? null })),
    totals: draft.totals.map(total => ({ currency: total.currency, subtotal: total.amount, taxBasis: total.taxLabel, tax: total.taxAmount, total: total.totalWithTax })),
    provenance: draft.provenance,
    ...(draft.seal ? { seal: draft.seal } : {}),
  }, null, 2) + "\n";
}

/**
 * One row per line with the fields most quoting and accounting imports ask for. Column names are
 * plain so they can be mapped in the receiving app; no account codes or tax types are guessed.
 */
function decimalCell(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error("A quote export contains a non-finite decimal value.");
  return number;
}

export function quoteLinesTable(draft: QuoteDraft): Table {
  const columns: Table["columns"] = [
    { header: "ContactName", type: "text" }, { header: "Reference", type: "text" },
    { header: "Date", type: "text" }, { header: "ExpiryDate", type: "text" },
    { header: "ItemCode", type: "text" }, { header: "Description", type: "text" },
    { header: "Quantity", type: "number", unit: "in Unit column" }, { header: "Unit", type: "text" },
    { header: "UnitAmount", type: "number", unit: "Currency per Unit" }, { header: "LineAmount", type: "number", unit: "Currency" },
    { header: "Currency", type: "text" }, { header: "Tax", type: "text" }, { header: "QuantitySource", type: "text" },
    { header: "SiteAddress", type: "text" }, { header: "Status", type: "text" }, { header: "IssuedAt", type: "text" },
    { header: "PriceLibraryRevision", type: "integer" },
  ];
  const expiry = new Date(Date.parse(draft.preparedAt) + draft.validDays * 86_400_000).toISOString().slice(0, 10);
  const rows = draft.lines.map(line => [draft.customer, draft.reference, draft.preparedAt.slice(0, 10), expiry, line.stockCode, line.description, decimalCell(line.quantity), line.unit,
    decimalCell(quoteRate(line.rate)), decimalCell(line.amount), line.currency,
    line.taxLabel ?? (draft.totals.filter(total => total.currency === line.currency).length === 1 ? draft.totals.find(total => total.currency === line.currency)!.taxLabel : "Mixed tax basis; see quote totals"), line.source, draft.siteAddress, draft.issue ? "issued" : "draft-not-sent", draft.issue?.issuedAt ?? "", draft.pricingBasis.libraryRevision]);
  return { columns, rows };
}

export function quoteLinesCsv(draft: QuoteDraft): string {
  return tableCsv(quoteLinesTable(draft));
}

export function quoteHandoverFiles(draft: QuoteDraft, pdf: Uint8Array): HandoverFile[] {
  const base = handoverBaseName(draft);
  return [
    { name: `${base}.pdf`, mime: "application/pdf", bytes: pdf },
    { name: `${base}-lines.csv`, mime: "text/csv", bytes: strToU8(quoteLinesCsv(draft)) },
    { name: `${base}-lines.xlsx`, mime: XLSX_MIME, bytes: tableXlsx([{ name: "Quote lines", table: quoteLinesTable(draft) }]) },
    { name: `${base}.json`, mime: "application/json", bytes: strToU8(quoteHandoverJson(draft)) },
    ...(draft.materialCoverage ? [{ name: `${base}-material-coverage.csv`, mime: "text/csv", bytes: strToU8(materialCoverageCsv(draft)) }] : []),
    ...(draft.materialCoverage ? [{ name: `${base}-material-coverage.xlsx`, mime: XLSX_MIME, bytes: tableXlsx([{ name: "Material coverage", table: materialCoverageTable(draft) }]) }] : []),
  ];
}

export function materialCoverageTable(draft: QuoteDraft): Table {
  return {
    columns: [
      { header: "Reference", type: "text" }, { header: "RegisterRevision", type: "integer" },
      { header: "Material", type: "text" }, { header: "Description", type: "text" },
      { header: "Quantity", type: "number", unit: "in Unit column" }, { header: "Unit", type: "text" },
      { header: "Status", type: "text" }, { header: "Reason", type: "text" },
    ],
    rows: (draft.materialCoverage?.lines ?? []).map(line => [draft.reference, draft.materialCoverage!.commitRevision, line.key, line.description, decimalCell(line.quantity), line.unit, line.status, line.reason]),
  };
}

export function materialCoverageCsv(draft: QuoteDraft): string {
  return tableCsv(materialCoverageTable(draft));
}

export function quoteHandoverZip(draft: QuoteDraft, files: HandoverFile[]): HandoverFile {
  const entries = Object.fromEntries(files.map(file => [file.name, file.bytes]));
  return { name: `${handoverBaseName(draft)}-handover.zip`, mime: "application/zip", bytes: zipSync(entries, { level: 6, mtime: new Date(draft.preparedAt) }) };
}

function quoteEmailParts(draft: QuoteDraft, savedLocation: string | null) {
  const total = draft.totals.map(t => `${t.currency} ${t.totalWithTax ?? t.amount}${t.totalWithTax ? "" : ` (${t.taxLabel})`}`).join(", ");
  const body = [`Hi ${draft.customer},`, "", `Please find attached our quote ${draft.reference} for ${draft.siteAddress || "the site"}.`, `Total: ${total}. Valid for ${draft.validDays} days.`, "",
    savedLocation ? `(Attach: ${savedLocation})` : `(Attach the PDF ${handoverBaseName(draft)}.pdf before sending.)`, "", draft.from].join("\n");
  return { subject: `Quote ${draft.reference} - ${draft.from}`, body };
}

/** Opens the user's mail app with the quote summary; the PDF is attached by the user from where it was saved. */
export function quoteEmailLink(draft: QuoteDraft, savedLocation: string | null): string {
  const { subject, body } = quoteEmailParts(draft, savedLocation);
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export const GMAIL_COMPOSE_PREFIX = "https://mail.google.com/mail/?view=cm&fs=1";
/** Gmail's own compose page in the browser, prefilled. Works without a Windows default mail app. */
export function quoteGmailLink(draft: QuoteDraft, savedLocation: string | null): string {
  const { subject, body } = quoteEmailParts(draft, savedLocation);
  return `${GMAIL_COMPOSE_PREFIX}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
