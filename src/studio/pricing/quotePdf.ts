import { breakdownRows, type ComposedEstimate } from "./estimateComposition.ts";
import { sealIssuedQuote, type SealInput } from "./quoteSeal.ts";
import { PDFDocument, rgb, type PDFPage } from "pdf-lib";
import { textKit, type TextKit } from "../architect/pdfFonts.ts";
import { priceBookLibrarySchema, resolveProjectTaxSetting, resolvePricedLine, type PriceBookLibrary } from "./priceBooks.ts";
import { quoteRecordSchema, quoteRate, quoteTaxLabel, type QuoteDraft } from "./quoteRecord.ts";
import { materialPriceCoverage, type BomPricingSource } from "./bomPricing.ts";
import { isTypedRateSupplier } from "./typedRate.ts";
import { staleQuoteProblem, type TakeoffQuantityOffer } from "./takeoffQuantities.ts";
export type { QuoteDraft } from "./quoteRecord.ts";

export type QuoteDraftDetails = {
  from: string;
  customer: string;
  abn?: string;
  licenceNumber?: string;
  siteAddress: string;
  reference: string;
  validDays: number;
  notes: string;
};
export type QuoteDraftLine = QuoteDraft["lines"][number];
export type QuoteRegister = { commitRevision: number; current: boolean; lines?: BomPricingSource["lines"] };

const toMinor = (amount: string, decimals: number): bigint => {
  const [w, f = ""] = amount.split(".");
  return BigInt(w + f.slice(0, decimals).padEnd(decimals, "0"));
};
const formatMinor = (minor: bigint, decimals: number): string => {
  const sign = minor < 0n ? "-" : "";
  const abs = minor < 0n ? -minor : minor;
  const text = abs.toString().padStart(decimals + 1, "0");
  return sign + (decimals ? `${text.slice(0, -decimals)}.${text.slice(-decimals)}` : text);
};
const calcExclusiveTax = (exMinor: bigint, percent: number): bigint => {
  if (percent <= 0) return 0n;
  const pScaled = BigInt(Math.round(percent * 1_000_000));
  const divisor = 100_000_000n;
  return (exMinor * pScaled + divisor / 2n) / divisor;
};
const splitInclusiveTax = (incMinor: bigint, percent: number): { exMinor: bigint; gstMinor: bigint } => {
  if (percent <= 0) return { exMinor: incMinor, gstMinor: 0n };
  const pScaled = BigInt(Math.round(percent * 1_000_000));
  const denom = 100_000_000n + pScaled;
  const exMinor = (incMinor * 100_000_000n + denom / 2n) / denom;
  return { exMinor, gstMinor: incMinor - exMinor };
};
const gstLabelSuffix = (taxLabel: string, fallbackPercent?: number): string => {
  if (/mixed/i.test(taxLabel)) return " (mixed rates)";
  const m = /(\d+(?:\.\d+)?)%/.exec(taxLabel);
  if (m) return ` (${m[1]}%)`;
  if (/gst-free/i.test(taxLabel)) return " (0%)";
  if (fallbackPercent !== undefined) return ` (${fallbackPercent}%)`;
  return "";
};

/**
 * Builds the reviewable draft from the saved worksheet only. Refuses while material-linked lines
 * are stale, so a draft can never show prices from an out-of-date register as current.
 */
export function buildQuoteDraft(library: PriceBookLibrary, details: QuoteDraftDetails, register: QuoteRegister | null, now = new Date(), takeoffOffers: readonly TakeoffQuantityOffer[] | null = null): QuoteDraft {
  if (!library.worksheet.length) throw Error("Add priced lines before preparing a quote.");
  // A line priced from a takeoff item must still match that item: a changed takeoff never reaches a customer under the old figure.
  const staleTakeoff = staleQuoteProblem(library, takeoffOffers);
  if (staleTakeoff) throw Error(staleTakeoff);
  const linked = library.worksheet.filter(line => line.bom);
  if ((register && !register.current) || (linked.length && (!register || linked.some(line => line.bom!.commitRevision !== register.commitRevision))))
    throw Error("The materials changed after these prices. Rebuild the materials so the linked lines update, then prepare the quote.");
  const trimmed = {
    ...details,
    from: details.from.trim(),
    customer: details.customer.trim(),
    ...(details.abn?.trim() ? { abn: details.abn.trim() } : {}),
    ...(details.licenceNumber?.trim() ? { licenceNumber: details.licenceNumber.trim() } : {}),
    siteAddress: details.siteAddress.trim(),
    reference: details.reference.trim(),
    notes: details.notes.trim(),
  };
  if (!trimmed.from || !trimmed.customer || !trimmed.reference) throw Error("Enter your business name, the customer and a quote reference.");
  if (!Number.isInteger(trimmed.validDays) || trimmed.validDays < 1 || trimmed.validDays > 365) throw Error("Validity must be 1 to 365 days.");
  const projectTax = resolveProjectTaxSetting(library);
  const takeoffLinked = library.worksheet.filter(line => line.takeoff && !line.bom);
  const taxReviewIssues: string[] = [];
  const wasteNotes: string[] = [];

  type NormalizedLineInfo = {
    currency: string;
    decimals: number;
    rawMinor: bigint;
    taxBasis: "exclusive" | "inclusive" | "unspecified";
    effectivePercent: number | null;
    declaredPercent: number | null;
    exMinor: bigint | null;
    gstMinor: bigint | null;
    incMinor: bigint | null;
  };
  const lineInfos: NormalizedLineInfo[] = [];

  const lines = library.worksheet.map((line, index) => {
    const r = resolvePricedLine(library, line);
    const m = r.revision.metadata;
    const dec = m.amountDecimals;
    const rawMinor = toMinor(r.amount, dec);

    if (line.takeoff) {
      const offer = takeoffOffers?.find(o => o.itemId === line.takeoff!.itemId);
      const basisMatch = offer?.basis.match(/measured\s+([0-9.]+)\s+plus\s+([0-9.]+)%\s+allowance/i);
      const wastePct = line.takeoff.wastePercent && line.takeoff.wastePercent > 0
        ? line.takeoff.wastePercent
        : basisMatch && Number(basisMatch[2]) > 0
          ? Number(basisMatch[2])
          : 0;
      const measuredQty = line.takeoff.measuredQuantity ?? (basisMatch ? basisMatch[1] : undefined);
      if (wastePct > 0) {
        wasteNotes.push(
          `Includes ${wastePct}% waste from takeoff item ${line.takeoff.label}` +
            (measuredQty ? ` (measured ${measuredQty} ${line.takeoff.unit}, quoted ${line.quantity} ${line.takeoff.unit})` : ""),
        );
      }
    }

    if (m.taxBasis === "unspecified") {
      taxReviewIssues.push(
        `Line ${index + 1} (${r.row.description}): tax status is "not sure" (unspecified) — choose tax excluded, tax included, or GST-free.`,
      );
      lineInfos.push({
        currency: m.currency,
        decimals: dec,
        rawMinor,
        taxBasis: "unspecified",
        effectivePercent: null,
        declaredPercent: null,
        exMinor: null,
        gstMinor: null,
        incMinor: null,
      });
      return {
        description: r.row.description,
        stockCode: r.row.stockCode,
        quantity: line.quantity,
        unit: r.row.unit,
        rate: quoteRate(r.row.rate),
        amount: r.amount,
        currency: m.currency,
        source: line.bom ? `material register ${line.bom.commitRevision} (${line.bom.key})` : line.takeoff ? `takeoff item (${line.takeoff.label})` : "entered",
        taxLabel: quoteTaxLabel(m.taxBasis, m.taxPercent),
        taxBasis: m.taxBasis,
        taxPercent: null,
      };
    }

    const inheritsProjectTax = m.taxBasis === "exclusive" && (m.taxPercent === null || Boolean(line.assembly));
    const effectivePercent = inheritsProjectTax ? projectTax.taxPercent : (m.taxPercent ?? projectTax.taxPercent);
    let exMinor: bigint;
    let gstMinor: bigint;
    let incMinor: bigint;
    if (m.taxBasis === "exclusive") {
      exMinor = rawMinor;
      gstMinor = calcExclusiveTax(exMinor, effectivePercent);
      incMinor = exMinor + gstMinor;
    } else {
      incMinor = rawMinor;
      const split = splitInclusiveTax(incMinor, effectivePercent);
      exMinor = split.exMinor;
      gstMinor = split.gstMinor;
    }
    lineInfos.push({
      currency: m.currency,
      decimals: dec,
      rawMinor,
      taxBasis: m.taxBasis,
      effectivePercent,
      declaredPercent: inheritsProjectTax ? null : m.taxPercent,
      exMinor,
      gstMinor,
      incMinor,
    });
    const effectiveTaxLabel = !inheritsProjectTax && m.taxPercent !== null
      ? quoteTaxLabel(m.taxBasis, m.taxPercent)
      : quoteTaxLabel(m.taxBasis, effectivePercent);
    return {
      description: r.row.description,
      stockCode: r.row.stockCode,
      quantity: line.quantity,
      unit: r.row.unit,
      rate: quoteRate(r.row.rate),
      amount: r.amount,
      currency: m.currency,
      source: line.bom ? `material register ${line.bom.commitRevision} (${line.bom.key})` : line.takeoff ? `takeoff item (${line.takeoff.label})` : "entered",
      taxLabel: effectiveTaxLabel,
      taxBasis: m.taxBasis,
      taxPercent: effectivePercent,
      exGstAmount: formatMinor(exMinor, dec),
      gstAmount: formatMinor(gstMinor, dec),
      incGstAmount: formatMinor(incMinor, dec),
    };
  });

  // Normalize all lines per currency into ONE unified total (never split totals by tax treatment).
  const byCurrency = new Map<string, NormalizedLineInfo[]>();
  for (const info of lineInfos) {
    const arr = byCurrency.get(info.currency) ?? [];
    arr.push(info);
    byCurrency.set(info.currency, arr);
  }
  const totals = [...byCurrency.entries()].map(([currency, entries]) => {
    const dec = Math.max(...entries.map(e => e.decimals));
    const scale = (minor: bigint, fromDec: number) => minor * 10n ** BigInt(dec - fromDec);
    const hasUnspecified = entries.some(e => e.taxBasis === "unspecified");
    if (hasUnspecified) {
      const sumRaw = entries.reduce((s, e) => s + scale(e.rawMinor, e.decimals), 0n);
      return {
        currency,
        amount: formatMinor(sumRaw, dec),
        taxAmount: null,
        totalWithTax: null,
        taxLabel: "tax basis needs review (not sure)",
      };
    }

    const totalExMinor = entries.reduce((s, e) => s + scale(e.exMinor!, e.decimals), 0n);
    // Compute exclusive tax on the summed ex-GST base per rate (matches single-group rounding) + exact inclusive GST.
    const exclByRate = new Map<number, bigint>();
    let inclGstMinor = 0n;
    for (const e of entries) {
      if (e.taxBasis === "exclusive") {
        const rate = e.effectivePercent ?? 0;
        exclByRate.set(rate, (exclByRate.get(rate) ?? 0n) + scale(e.exMinor!, e.decimals));
      } else {
        inclGstMinor += scale(e.gstMinor!, e.decimals);
      }
    }
    let exclGstMinor = 0n;
    for (const [rate, sumEx] of exclByRate.entries()) {
      exclGstMinor += calcExclusiveTax(sumEx, rate);
    }
    const totalGstMinor = exclGstMinor + inclGstMinor;
    const totalIncMinor = totalExMinor + totalGstMinor;

    const allExclSameDeclared =
      entries.every(e => e.taxBasis === "exclusive" && e.declaredPercent !== null && e.declaredPercent === entries[0].declaredPercent);
    const nonZeroRates = [...new Set(entries.map(e => e.effectivePercent ?? 0).filter(r => r > 0))];
    const totalTaxLabel = allExclSameDeclared
      ? quoteTaxLabel("exclusive", entries[0].declaredPercent)
      : totalGstMinor === 0n && nonZeroRates.length === 0
        ? "GST-free (0%)"
        : nonZeroRates.length === 1
          ? `GST (${nonZeroRates[0]}%)`
          : "GST (mixed rates)";

    return {
      currency,
      amount: formatMinor(totalExMinor, dec),
      taxAmount: formatMinor(totalGstMinor, dec),
      totalWithTax: formatMinor(totalIncMinor, dec),
      taxLabel: totalTaxLabel,
    };
  });
  const books = [...new Set(library.worksheet.map(line => { const r = resolvePricedLine(library, line);
    // A rate the estimator typed has no supplier, file or hash worth showing a customer; say what it is.
    if (isTypedRateSupplier(r.revision.metadata.supplier)) return `${r.book.name.replace(/ #[0-9a-f]{6} \(/, " (")} revision ${line.bookRevision} · rate entered by the estimator, effective ${r.revision.metadata.effectiveDate}; not from a supplier price sheet`;
    return `${r.book.name} revision ${line.bookRevision} · ${r.revision.metadata.supplier} · effective ${r.revision.metadata.effectiveDate} · ${r.revision.source.fileName} SHA-256 ${r.revision.source.sha256.slice(0, 16)}…`; }))];
  const enteredCount = library.worksheet.length - linked.length - takeoffLinked.length;
  const qtyNotes: string[] = [];
  if (linked.length) qtyNotes.push(`Quantities for ${linked.length} line(s) from material register ${register!.commitRevision}${enteredCount ? "; other quantities entered by the estimator." : "."}`);
  else if (takeoffLinked.length) qtyNotes.push(`Quantities for ${takeoffLinked.length} line(s) linked from Takeoff items${enteredCount ? `; ${enteredCount} line(s) entered by the estimator.` : "."}`);
  else qtyNotes.push("All quantities entered by the estimator.");
  const provenance = [...books, ...qtyNotes, ...wasteNotes];
  const basis = [...new Map(library.worksheet.map(line => {
    const { book, revision } = resolvePricedLine(library, line);
    return [`${book.id}:${revision.revision}`, { id: book.id, name: book.name, revision: revision.revision, supplier: revision.metadata.supplier,
      effectiveDate: revision.metadata.effectiveDate, sourceReference: revision.metadata.sourceReference, fileName: revision.source.fileName, sha256: revision.source.sha256 }] as const;
  })).values()];
  return quoteRecordSchema.parse({ ...trimmed, preparedAt: now.toISOString(), lines, totals,
    taxMode: projectTax.taxMode, taxPercent: projectTax.taxPercent,
    ...(taxReviewIssues.length ? { taxReviewIssues } : {}),
    ...(wasteNotes.length ? { wasteNotes } : {}),
    provenance,
    ...(register?.lines ? { materialCoverage: { commitRevision: register.commitRevision, lines: materialPriceCoverage(library, { commitRevision: register.commitRevision, lines: register.lines }) } } : {}),
    pricingBasis: { libraryRevision: library.revision, materialRegisterRevision: linked.length ? register!.commitRevision : null, books: basis } });
}

/** Snapshot the current worksheet; subsequent rate, quantity and detail changes affect new drafts only. */
export function issueQuote(library: PriceBookLibrary, details: QuoteDraftDetails, register: QuoteRegister | null,
  now = new Date(), makeId = () => crypto.randomUUID(), seal?: SealInput, takeoffOffers: readonly TakeoffQuantityOffer[] | null = null): PriceBookLibrary {
  const draft = buildQuoteDraft(library, details, register, now, takeoffOffers);
  if (draft.taxReviewIssues?.length)
    throw Error("Resolve tax basis ('not sure') on all quote lines before issuing.");
  if (draft.materialCoverage?.lines.some(line => line.status === "unreviewed"))
    throw Error("Review every material: choose a rate or record a current no-rate reason before issuing.");
  if (library.issuedQuotes?.some(q => q.reference.toLowerCase() === draft.reference.toLowerCase()))
    throw Error("That reference is already issued. Enter a new quote reference for a revision.");
  const issued = { ...draft, issue: { id: makeId(), issuedAt: now.toISOString() } };
  return priceBookLibrarySchema.parse({ ...library, revision: library.revision + 1,
    issuedQuotes: [...(library.issuedQuotes ?? []), seal ? sealIssuedQuote(library, issued, seal, register, takeoffOffers) : issued] });
}

const PAGE = { width: 595.28, height: 841.89, margin: 48 };
/**
 * How far above the baseline of a line of text of this size to draw a rule that sits over it: the tallest capital of either face (0.72 em; Liberation Sans Bold is 0.688 em and Helvetica 0.718 em) plus
 * 3.5 pt, so the rule is clear of the letters. A rule 8 pt over an 11 pt bold line was 0.4 pt from its capitals, which the eye reads as touching (the test measures it from the font's own figures).
 */
const ruleOver = (size: number) => Math.ceil((size * 0.72 + 3.5) * 2) / 2;
const two = (n: number) => String(n).padStart(2, "0");
/** A tax label that already has a bracket ("tax included (10%)") is written without it where it sits inside one. */
const inBrackets = (label: string) => label.replace(" (", ", ").replace(")", "");
/** Format a numeric string with thousands separators for PDF readability without altering stored decimal precision. */
const formatMoney = (value: string): string => {
  const match = /^([+-]?)(\d+)(\.\d+)?$/.exec(value.trim());
  if (!match) return value;
  const [, sign, whole, frac = ""] = match;
  return `${sign}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${frac}`;
};
/** The reader's own calendar day for a stored UTC instant; the exact UTC instant stays in the record details at the end. */
const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
/**
 * The text broken into lines no wider than the column in the font it is drawn in. White space, a line break included, counts as one space; a word wider than the whole column (a long code or an
 * unbroken run of letters) is broken at the column edge instead of running off the page. What a font cannot draw is made printable by the kit (pdfFonts.ts), so a name with a macron prints as typed.
 */
const wrapText = (kit: TextKit, text: string, size: number, width: number): string[] => {
  const lines = kit.wrap(text.replace(/\s+/g, " ").trim(), size, width);
  return lines.length === 1 && lines[0] === "" ? [] : lines;
};

/**
 * The quote as a PDF. A sealed quote prints its frozen estimate breakdown. A draft (not issued) prints the composed estimate it is given,
 * through the same lines, so the review, the draft and the sealed quote show one total (chief, 2026-10-29). The estimate is ignored for a
 * sealed or issued quote; a draft printed without one, and a quote issued without a seal, print their line totals as before.
 */
export async function quoteDraftPdf(draft: QuoteDraft, estimate: ComposedEstimate | null = null): Promise<Uint8Array> {
  draft = quoteRecordSchema.parse(draft);
  const breakdown = draft.seal ? { heading: `Approved estimate - ${draft.seal.revisionLabel}`, groups: draft.seal.composed.groups, unconverted: draft.seal.composed.unconverted }
    : !draft.issue && estimate ? { heading: "Estimate - draft, not yet approved", groups: estimate.groups, unconverted: estimate.unconverted } : null;
  const issued = !!draft.issue, title = issued ? "Issued quote" : "Draft quote";
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${title} ${draft.reference}`); pdf.setAuthor(draft.from); pdf.setSubject(issued ? "Issued quote - frozen estimator record" : "Draft quote for review - not sent"); pdf.setCreator("X-Ray by Looplet");
  // The font subsets are named after the quote they belong to (see subsetTag in pdfFonts.ts).
  const key = `quote|${draft.reference}|${draft.issue?.id ?? "draft"}|${draft.preparedAt}`;
  const regular = await textKit(pdf, { key }), bold = await textKit(pdf, { bold: true, key });
  let page: PDFPage = pdf.addPage([PAGE.width, PAGE.height]), y = PAGE.height - PAGE.margin;
  const width = PAGE.width - PAGE.margin * 2, grey = rgb(0.35, 0.35, 0.35);
  const newPage = () => { page = pdf.addPage([PAGE.width, PAGE.height]); y = PAGE.height - PAGE.margin; };
  const ensure = (needed: number) => { if (y - needed < PAGE.margin + 30) newPage(); };
  const text = (value: string, x: number, size = 10, font = regular, color = rgb(0, 0, 0)) => font.draw(page, value, { x, y, size, color });
  const para = (value: string, size = 10, font = regular, color = rgb(0, 0, 0)) => { for (const line of wrapText(font, value, size, width)) { ensure(size + 4); text(line, PAGE.margin, size, font, color); y -= size + 4; } };

  text(issued ? "ISSUED QUOTE" : "DRAFT QUOTE", PAGE.margin, 20, bold); text(issued ? "Frozen issue record" : "For review - not sent to the customer", PAGE.margin + 175, 10, regular, rgb(0.7, 0.1, 0.1)); y -= 28;
  para(draft.from, 12, bold);
  if (draft.abn || draft.licenceNumber) {
    const creds = [draft.abn ? `ABN: ${draft.abn}` : "", draft.licenceNumber ? `Licence: ${draft.licenceNumber}` : ""].filter(Boolean).join("   ·   ");
    para(creds, 9, regular, grey);
  }
  y -= 6;
  for (const [label, value] of [["Customer", draft.customer], ["Site", draft.siteAddress || "Not recorded"], ["Reference", draft.reference],
    ["Prepared", localDay(draft.preparedAt)], ["Valid for", `${draft.validDays} days from the prepared date`]] as const) {
    ensure(14); text(`${label}:`, PAGE.margin, 10, bold); for (const [i, line] of wrapText(regular, value, 10, width - 80).entries()) { if (i) { y -= 14; ensure(14); } text(line, PAGE.margin + 80, 10); } y -= 14;
  }
  if (draft.issue) para(`Issued: ${localDay(draft.issue.issuedAt)}`);
  y -= 10;
  // #216: Whenever a quote includes tax-inclusive lines normalized into Subtotal (ex GST) / Subtotal (ex tax),
  // print every line's ex-tax amount in an "Amount (ex GST)" column so the visible line amounts ALWAYS add up
  // to the exact subtotal shown, while keeping pure tax-exclusive frozen/sealed PDFs byte-for-byte identical.
  const normalizeLineColumn =
    draft.lines.some((line) => line.taxBasis === "inclusive" && line.exGstAmount !== undefined) &&
    draft.totals.some((t) => t.taxAmount !== null && t.totalWithTax !== null);
  const allAud = draft.lines.length > 0 && draft.lines.every((l) => l.currency === "AUD");
  const cols = normalizeLineColumn
    ? [
        { x: PAGE.margin, w: 242, label: "Description" },
        { x: PAGE.margin + 248, w: 48, label: "Qty" },
        { x: PAGE.margin + 300, w: 35, label: "Unit" },
        { x: PAGE.margin + 340, w: 63, label: "Rate" },
        { x: PAGE.margin + 408, w: 91, label: allAud ? "Amount (ex GST)" : "Amount (ex tax)" },
      ]
    : [
        { x: PAGE.margin, w: 250, label: "Description" },
        { x: PAGE.margin + 255, w: 50, label: "Qty" },
        { x: PAGE.margin + 310, w: 35, label: "Unit" },
        { x: PAGE.margin + 350, w: 65, label: "Rate" },
        { x: PAGE.margin + 420, w: 79, label: "Amount" },
      ];
  const header = () => { ensure(22); for (const c of cols) text(c.label, c.x, 9, bold); y -= 6; page.drawLine({ start: { x: PAGE.margin, y }, end: { x: PAGE.margin + width, y }, thickness: 0.7, color: grey }); y -= 14; };
  header();
  for (const line of draft.lines) {
    const desc = wrapText(regular, line.stockCode ? `${line.description} (${line.stockCode})` : line.description, 9, cols[0].w);
    if (!normalizeLineColumn) {
      if (y - desc.length * 12 < PAGE.margin + 30) { newPage(); header(); }
      text(desc[0], cols[0].x, 9); text(line.quantity, cols[1].x, 9); text(line.unit, cols[2].x, 9); text(formatMoney(quoteRate(line.rate)), cols[3].x, 9); text(`${line.currency} ${formatMoney(line.amount)}`, cols[4].x, 9);
      for (const extra of desc.slice(1)) { y -= 12; text(extra, cols[0].x, 9); }
      if (line.source === "entered") y -= 16; else { y -= 12; text(line.source, cols[0].x, 7, regular, grey); y -= 13; }
      continue;
    }
    const shownAmount = line.exGstAmount ?? line.amount;
    const taxWord = line.currency === "AUD" ? "GST" : "tax";
    const taxDetail =
      line.taxBasis === "inclusive" && line.exGstAmount
        ? `Inc ${taxWord} ${line.currency} ${formatMoney(line.amount)} (${formatMoney(line.exGstAmount)} ex + ${formatMoney(line.gstAmount ?? "0.00")} ${taxWord})`
        : line.taxBasis === "exclusive" && line.taxPercent === 0
          ? `${taxWord === "GST" ? "GST-free" : "Tax-free"} (0%)`
          : null;
    const metaLine = [line.source !== "entered" ? line.source : null, taxDetail].filter(Boolean).join(" · ");
    const neededHeight = desc.length * 12 + (metaLine ? 14 : 4);
    if (y - neededHeight < PAGE.margin + 30) { newPage(); header(); }
    text(desc[0], cols[0].x, 9);
    text(line.quantity, cols[1].x, 9);
    text(line.unit, cols[2].x, 9);
    text(formatMoney(quoteRate(line.rate)), cols[3].x, 9);
    text(`${line.currency} ${formatMoney(shownAmount)}`, cols[4].x, 9);
    for (const extra of desc.slice(1)) { y -= 12; text(extra, cols[0].x, 9); }
    if (!metaLine) y -= 16; else { y -= 12; text(metaLine, cols[0].x, 7, regular, grey); y -= 13; }
  }
  // The rule over the totals. Under it comes the 10 pt Subtotal line of a quote printed with its line totals, or, with an estimate breakdown (a sealed
  // quote, or a draft given its composed estimate), the heading of that breakdown 8 pt lower than that, which leaves room already.
  const distinctBreakdownCurrencies = breakdown
    ? [...new Set(breakdown.groups.map(g => g.currency))]
    : [];
  const breakdownUsesUnifiedTaxSummary =
    !!breakdown &&
    (distinctBreakdownCurrencies.length < breakdown.groups.length ||
      breakdown.groups.some(
        // New estimates already include project GST. Keep their GST summary alongside older null-rate issues.
        g => g.components.some(c => c.usesProjectTax) || (g.taxBasis === "exclusive" && g.taxPercent === null) || g.taxBasis === "inclusive" || g.taxBasis === "unspecified",
      ));
  const totalsRule = !breakdown || breakdownUsesUnifiedTaxSummary ? ruleOver(10) : 8;
  y -= 4; ensure(20); page.drawLine({ start: { x: PAGE.margin, y: y + totalsRule }, end: { x: PAGE.margin + width, y: y + totalsRule }, thickness: 0.7, color: grey });

  let hasItemizedAdjustmentsInBreakdown = false;
  if (!breakdown) {
    for (const total of draft.totals) {
      const hasTax = total.taxAmount !== null && total.totalWithTax !== null;
      ensure(48);
      if (hasTax) {
        const subLabel = total.currency === "AUD" ? "Subtotal (ex GST)" : "Subtotal (ex tax)";
        const taxLineLabel = total.currency === "AUD" ? `GST${gstLabelSuffix(total.taxLabel, draft.taxPercent)}` : "Tax";
        const grandLabel = total.currency === "AUD" ? "Total (inc GST)" : "Total (inc tax)";
        text(subLabel, cols[3].x - 130, 10, bold); text(`${total.currency} ${formatMoney(total.amount)}`, cols[4].x, 10, bold); y -= 14;
        text(taxLineLabel, cols[3].x - 130, 10); text(`${total.currency} ${formatMoney(total.taxAmount!)}`, cols[4].x, 10); y -= 14;
        text(grandLabel, cols[3].x - 130, 11, bold); text(`${total.currency} ${formatMoney(total.totalWithTax!)}`, cols[4].x, 11, bold); y -= 16;
      } else {
        text(`${draft.totals.length > 1 ? "Subtotal" : "Total"} (${inBrackets(total.taxLabel)})`, cols[3].x - 130, 10, bold);
        text(`${total.currency} ${formatMoney(total.amount)}`, cols[4].x, 10, bold);
        y -= 14;
      }
    }
  } else if (breakdownUsesUnifiedTaxSummary) {
    // Normalize mixed-tax breakdown groups within each currency into ONE unified grand total (both draft & sealed/issued).
    para(breakdown.heading, 11, bold);
    if (distinctBreakdownCurrencies.length > 1) {
      para("Totals by currency. Different currencies without a reviewed conversion are shown separately.", 9, bold);
    }
    for (const currency of distinctBreakdownCurrencies) {
      const groupsForCurrency = breakdown.groups.filter(g => g.currency === currency);
      const maxDec = Math.max(2, ...groupsForCurrency.map(g => g.decimals));
      const scaleGroup = (minor: number, fromDec: number) => BigInt(minor) * 10n ** BigInt(maxDec - fromDec);
      const hasUnspecified = groupsForCurrency.some(g => g.taxBasis === "unspecified");

      let sumLinesEx = 0n;
      let sumPrelimsEx = 0n;
      let sumEscalationEx = 0n;
      let sumDiscountEx = 0n;
      let sumContingencyEx = 0n;
      let sumMarginEx = 0n;
      let sumEx = 0n;
      let sumGst = 0n;
      let sumInc = 0n;
      const nonZeroRates = new Set<number>();
      let discountPctLabel = "";
      let contingencyPctLabel = "";
      let marginPctLabel = "";
      let hasPassThroughExcluded = false;

      for (const g of groupsForCurrency) {
        const gPrelim = BigInt(g.preliminariesMinor ?? 0);
        const gMeasuredBase = BigInt(g.baseMinor) - gPrelim;
        const gEscalation = BigInt(g.convertedMinor) - BigInt(g.baseMinor);
        const gDiscount = BigInt(g.discountMinor);
        const gContingency = BigInt(g.contingencyMinor);
        const gMargin = BigInt(g.marginMinor);
        if (gDiscount > 0n && !discountPctLabel && g.discountPercent !== "0") discountPctLabel = g.discountPercent;
        if (gContingency > 0n && !contingencyPctLabel && g.contingencyPercent !== "0") contingencyPctLabel = g.contingencyPercent;
        if (gMargin > 0n && !marginPctLabel && g.marginPercent !== "0") marginPctLabel = g.marginPercent;
        if (g.taxBasis === "exclusive" && g.taxPercent === 0 && gDiscount === 0n && gContingency === 0n && gMargin === 0n && groupsForCurrency.some(o => o.discountMinor > 0 || o.contingencyMinor > 0 || o.marginMinor > 0)) {
          hasPassThroughExcluded = true;
        }

        if (g.taxBasis === "inclusive") {
          const rate = g.taxPercent ?? draft.taxPercent ?? 10;
          const incBase = scaleGroup(Number(gMeasuredBase), g.decimals);
          const incAfterPrelim = scaleGroup(g.baseMinor, g.decimals);
          const incAfterEsc = scaleGroup(g.convertedMinor, g.decimals);
          const incAfterDisc = scaleGroup(g.afterDiscountMinor, g.decimals);
          const incAfterCont = scaleGroup(g.afterContingencyMinor, g.decimals);
          const inc = scaleGroup(g.totalMinor, g.decimals);

          const sBase = splitInclusiveTax(incBase, rate).exMinor;
          const sAfterPrelim = splitInclusiveTax(incAfterPrelim, rate).exMinor;
          const sAfterEsc = splitInclusiveTax(incAfterEsc, rate).exMinor;
          const sAfterDisc = splitInclusiveTax(incAfterDisc, rate).exMinor;
          const sAfterCont = splitInclusiveTax(incAfterCont, rate).exMinor;
          const split = splitInclusiveTax(inc, rate);
          if (rate > 0 && split.gstMinor > 0n) nonZeroRates.add(rate);

          sumLinesEx += sBase;
          sumPrelimsEx += sAfterPrelim - sBase;
          sumEscalationEx += sAfterEsc - sAfterPrelim;
          sumDiscountEx += sAfterEsc - sAfterDisc;
          sumContingencyEx += sAfterCont - sAfterDisc;
          sumMarginEx += split.exMinor - sAfterCont;
          sumEx += split.exMinor;
          sumGst += split.gstMinor;
          sumInc += inc;
        } else if (g.taxBasis === "exclusive" && g.taxPercent === null) {
          const ex = scaleGroup(g.netMinor, g.decimals);
          const rate = draft.taxPercent ?? 10;
          const gst = calcExclusiveTax(ex, rate);
          if (rate > 0 && gst > 0n) nonZeroRates.add(rate);
          sumLinesEx += scaleGroup(Number(gMeasuredBase), g.decimals);
          sumPrelimsEx += scaleGroup(Number(gPrelim), g.decimals);
          sumEscalationEx += scaleGroup(Number(gEscalation), g.decimals);
          sumDiscountEx += scaleGroup(Number(gDiscount), g.decimals);
          sumContingencyEx += scaleGroup(Number(gContingency), g.decimals);
          sumMarginEx += scaleGroup(Number(gMargin), g.decimals);
          sumEx += ex;
          sumGst += gst;
          sumInc += ex + gst;
        } else {
          const ex = scaleGroup(g.netMinor, g.decimals);
          const gst = scaleGroup(g.taxMinor, g.decimals);
          const inc = scaleGroup(g.totalMinor, g.decimals);
          if (g.taxBasis === "exclusive" && (g.taxPercent ?? 0) > 0 && gst > 0n) {
            nonZeroRates.add(g.taxPercent!);
          }
          sumLinesEx += scaleGroup(Number(gMeasuredBase), g.decimals);
          sumPrelimsEx += scaleGroup(Number(gPrelim), g.decimals);
          sumEscalationEx += scaleGroup(Number(gEscalation), g.decimals);
          sumDiscountEx += scaleGroup(Number(gDiscount), g.decimals);
          sumContingencyEx += scaleGroup(Number(gContingency), g.decimals);
          sumMarginEx += scaleGroup(Number(gMargin), g.decimals);
          sumEx += ex;
          sumGst += gst;
          sumInc += inc;
        }
      }

      const hasAdjustmentsOrExtras =
        sumPrelimsEx !== 0n || sumEscalationEx !== 0n || sumDiscountEx !== 0n || sumContingencyEx !== 0n || sumMarginEx !== 0n;
      if (sumDiscountEx !== 0n || sumContingencyEx !== 0n || sumMarginEx !== 0n) {
        hasItemizedAdjustmentsInBreakdown = true;
      }

      if (hasAdjustmentsOrExtras) {
        const subX = PAGE.margin;
        const passNote = hasPassThroughExcluded ? " (excl. 0% pass-through)" : "";
        ensure(14);
        text(currency === "AUD" ? "Lines subtotal (ex GST)" : "Lines subtotal (ex tax)", subX, 9);
        text(`${currency} ${formatMoney(formatMinor(sumLinesEx, maxDec))}`, cols[4].x, 9);
        y -= 13;
        if (sumPrelimsEx !== 0n) {
          ensure(14);
          text("Preliminaries and site allowances", subX, 9);
          text(`${currency} +${formatMoney(formatMinor(sumPrelimsEx, maxDec))}`, cols[4].x, 9);
          y -= 13;
        }
        if (sumEscalationEx !== 0n) {
          ensure(14);
          text("Escalation", subX, 9);
          text(`${currency} +${formatMoney(formatMinor(sumEscalationEx, maxDec))}`, cols[4].x, 9);
          y -= 13;
        }
        if (sumDiscountEx !== 0n) {
          ensure(14);
          text(`Discount${discountPctLabel ? ` ${discountPctLabel}%` : ""}${passNote}`, subX, 9);
          text(`${currency} -${formatMoney(formatMinor(sumDiscountEx, maxDec))}`, cols[4].x, 9);
          y -= 13;
        }
        if (sumContingencyEx !== 0n) {
          ensure(14);
          text(`Contingency${contingencyPctLabel ? ` ${contingencyPctLabel}%` : ""}${passNote}`, subX, 9);
          text(`${currency} +${formatMoney(formatMinor(sumContingencyEx, maxDec))}`, cols[4].x, 9);
          y -= 13;
        }
        if (sumMarginEx !== 0n) {
          ensure(14);
          text(`Margin${marginPctLabel ? ` ${marginPctLabel}%` : ""}${passNote}`, subX, 9);
          text(`${currency} +${formatMoney(formatMinor(sumMarginEx, maxDec))}`, cols[4].x, 9);
          y -= 13;
        }
        y -= 2;
      }

      if (hasUnspecified) {
        const rawSub = groupsForCurrency.reduce((acc, g) => acc + scaleGroup(g.netMinor, g.decimals), 0n);
        ensure(48);
        text(currency === "AUD" ? "Subtotal (ex GST)" : "Subtotal (before tax)", cols[3].x - 130, 10, bold);
        text(`${currency} ${formatMoney(formatMinor(rawSub, maxDec))}`, cols[4].x, 10, bold);
        y -= 14;
        text(currency === "AUD" ? "GST (pending review)" : "Tax (pending review)", cols[3].x - 130, 10);
        text("TBC", cols[4].x, 10);
        y -= 14;
        text("Total (tax basis needs review)", cols[3].x - 130, 11, bold);
        text(`${currency} ${formatMoney(formatMinor(rawSub, maxDec))}`, cols[4].x, 11, bold);
        y -= 16;
      } else {
        const rateSuffix =
          sumGst === 0n && nonZeroRates.size === 0
            ? " (0%)"
            : nonZeroRates.size === 1
              ? ` (${[...nonZeroRates][0]}%)`
              : " (mixed rates)";
        ensure(48);
        text(currency === "AUD" ? "Subtotal (ex GST)" : "Subtotal (ex tax)", cols[3].x - 130, 10, bold);
        text(`${currency} ${formatMoney(formatMinor(sumEx, maxDec))}`, cols[4].x, 10, bold);
        y -= 14;
        text(currency === "AUD" ? `GST${rateSuffix}` : "Tax", cols[3].x - 130, 10);
        text(`${currency} ${formatMoney(formatMinor(sumGst, maxDec))}`, cols[4].x, 10);
        y -= 14;
        text(currency === "AUD" ? "Total (inc GST)" : "Total (inc tax)", cols[3].x - 130, 11, bold);
        text(`${currency} ${formatMoney(formatMinor(sumInc, maxDec))}`, cols[4].x, 11, bold);
        y -= 16;
      }
    }
    for (const line of breakdown.unconverted) para(`${line.currency} ${line.amount} is shown separately. ${line.reason}`, 9);
    if (draft.seal) {
      para("Exclusions", 10, bold);
      for (const line of draft.seal.exclusions) para(`- ${line}`, 9);
      para(`Approved by ${draft.seal.approval.approvedBy} on ${localDay(draft.seal.approval.approvedAt)}.${draft.seal.approval.basis ? " Basis: " + draft.seal.approval.basis : ""}`, 9);
    }
    y -= 6;
  }
  y -= 8;
  if (breakdown && !breakdownUsesUnifiedTaxSummary) {
    para(breakdown.heading, 11, bold);
    const severalGroups = breakdown.groups.length > 1;
    if (severalGroups) para("Totals by currency. Different currencies without a reviewed conversion are shown separately.", 9, bold);
    for (const group of breakdown.groups) {
      const { rows } = breakdownRows(group);
      // A factor that is nothing (0 percent, +0.00) adds no line to what a customer reads; the rows still add to the total without it.
      const shown = rows.filter((row, index) => index === 0 || !/^[+-]?0+(\.0+)?$/.test(row.amount));
      // E-15: a preliminary item is detail under its subtotal, indented, in its own currency when it was converted.
      // A label that does not fit left of the amount column wraps there, 13 pt a line, with the amount on its first line (w-editor, 2026-10-29: a long
      // preliminary label ran over its own amount and past the page edge). A label that fits is drawn exactly as before.
      for (const row of shown) {
        const label = row.label.replace(/^(Subtotal|Total) [A-Z]{3}$/, "$1"), x = PAGE.margin + (row.kind === "item" ? 12 : 0), room = cols[4].x - x - 8;
        const lines = regular.width(label, 9) <= room ? [label] : wrapText(regular, label, 9, room);
        ensure(14 + 13 * (lines.length - 1)); text(lines[0] ?? "", x, 9); text(`${row.currency ?? group.currency} ${formatMoney(row.amount)}`, cols[4].x, 9);
        for (const line of lines.slice(1)) { y -= 13; text(line, x, 9); }
        y -= 13;
      }
      // The rule over the 11 pt bold Total line sits ruleOver(11) above its baseline and the line is 4 pt lower than the last row, so the rule is clear of the capitals under it and of the row above.
      y -= 4; ensure(24); page.drawLine({ start: { x: PAGE.margin, y: y + ruleOver(11) }, end: { x: PAGE.margin + width, y: y + ruleOver(11) }, thickness: 0.7, color: grey });
      const showTaxNote = severalGroups || group.taxBasis === "unspecified" || (group.taxBasis === "exclusive" && group.taxPercent === null);
      text(`Total${showTaxNote ? ` (${inBrackets(quoteTaxLabel(group.taxBasis as "inclusive" | "exclusive" | "unspecified", group.taxPercent))})` : ""}`, PAGE.margin, 11, bold); text(`${group.currency} ${formatMoney(group.total)}`, cols[4].x, 11, bold); y -= 18;
    }
    for (const line of breakdown.unconverted) para(`${line.currency} ${line.amount} is shown separately. ${line.reason}`, 9);
    if (draft.seal) {
      para("Exclusions", 10, bold);
      for (const line of draft.seal.exclusions) para(`- ${line}`, 9);
      para(`Approved by ${draft.seal.approval.approvedBy} on ${localDay(draft.seal.approval.approvedAt)}.${draft.seal.approval.basis ? " Basis: " + draft.seal.approval.basis : ""}`, 9);
    }
    y -= 6;
  }
  if (draft.taxReviewIssues?.length) {
    para("Tax basis needs review (not sure)", 11, bold, rgb(0.7, 0.1, 0.1));
    for (const issue of draft.taxReviewIssues) para(`- ${issue}`, 9, regular, rgb(0.7, 0.1, 0.1));
    para("Resolve tax basis ('not sure') on all quote lines before issuing.", 9, bold, rgb(0.7, 0.1, 0.1));
    y -= 6;
  }
  const excluded = draft.materialCoverage?.lines.filter(line => line.status !== "priced") ?? [];
  if (excluded.length) {
    para("Materials without a separate price", 11, bold);
    for (const line of excluded) para(`${line.key} - ${line.description}: ${line.quantity} ${line.unit}. ${line.status === "unreviewed" ? "UNREVIEWED: " : line.status === "quoted-only" ? "Price on supplier quote, not included: " : "No rate: "}${line.reason}`, 9);
    y -= 6;
  }
  if (draft.notes) { para("Notes", 10, bold); para(draft.notes, 9); y -= 6; }
  para(issued ? "Basis of this issued quote" : "Basis of this draft", 10, bold);
  para(`Price library revision: ${draft.pricingBasis.libraryRevision}`, 8, regular, grey);
  for (const line of draft.provenance) para(`- ${line}`, 8, regular, grey);
  if (draft.wasteNotes?.length) {
    para(`- Waste allowance included: ${draft.wasteNotes.join("; ")}. ${hasItemizedAdjustmentsInBreakdown ? "Discount, contingency and margin adjustments are itemized in the estimate breakdown above; adjustments round conservatively to the cent (discount down; contingency and margin up), and GST rounds half-up on taxable lines only; no other unstated delivery, labour or site conditions are added." : "No delivery, labour, margin or site conditions are added unless listed above."} Quantities require site verification. This quote is not an engineering or compliance approval.`, 8, regular, grey);
  } else {
    para(hasItemizedAdjustmentsInBreakdown
      ? "- Discount, contingency and margin adjustments are itemized in the estimate breakdown above; adjustments round conservatively to the cent (discount down; contingency and margin up), and GST rounds half-up on taxable lines only; no other unstated waste, delivery, labour or site conditions are added. Quantities require site verification. This quote is not an engineering or compliance approval."
      : "- No waste, delivery, labour, margin or site conditions are added unless listed above. Quantities require site verification. This quote is not an engineering or compliance approval.", 8, regular, grey);
  }
  if (draft.issue || draft.seal) {
    y -= 6; para("Record details (for your files; not needed to read the quote)", 8, bold, grey);
    if (draft.issue) { para(`Issue ID: ${draft.issue.id}`, 7, regular, grey); para(`Issued at (UTC): ${draft.issue.issuedAt}`, 7, regular, grey); }
    if (draft.seal) {
      para("Order applied: " + draft.seal.composed.order.join(", then ") + ".", 7, regular, grey);
      para(`Content hash (SHA-256): ${draft.seal.delivery.contentSha256}`, 7, regular, grey);
      para("This seal shows the content has not changed since it was approved. It does not prove who approved it: integrity, not identity.", 7, regular, grey);
    }
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) => regular.draw(p, `${title} ${draft.reference} - page ${i + 1} of ${pages.length}`, { x: PAGE.margin, y: 24, size: 8, color: grey }));
  await regular.finish(); await bold.finish();
  return pdf.save();
}
