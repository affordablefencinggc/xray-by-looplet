import { advanceDelivery, assertDeliveryContentIntact, deliveryRecordSchema, DELIVERY_RECORD_SCHEMA } from "../industries/deliveryRecord.ts";
import { sha256Hex } from "../architect/designedScene.ts";
import { composeEstimate, verifyComposedGroup, COMPOSITION_ORDER } from "./estimateComposition.ts";
import { resolvePricedLine, type PriceBookLibrary } from "./priceBooks.ts";
import { syncBomPricedLines } from "./bomPricing.ts";
import { normalizeMaterialQuantity } from "./unitNormalization.ts";
import { takeoffLineState, type TakeoffQuantityOffer } from "./takeoffQuantities.ts";
import type { QuoteRegister } from "./quotePdf.ts";
import { drawingEvidenceSchema, quoteRate, quoteSealSchema, type IssuedQuote, type QuoteDraft, type QuoteLineSource } from "./quoteRecord.ts";

/**
 * E-13: seals an issued quote. Approval, explicit exclusions and a revision label are required. The seal records the ONE
 * composed total (escalation, conversion, discount, contingency, margin, then tax once) and the exact adjustment,
 * escalation and conversion sets it used. Everything except the delivery record is hashed; the record walks the shared
 * delivery states (saved draft, reviewed estimate, issued deliverable) and carries that hash, so one changed byte is detected.
 */
export type SealInput = { approvedBy: string; basis: string; exclusions: string[]; revisionLabel: string; targetCurrency: string | null; includeLineSources?: boolean };

function allowance(offer?: TakeoffQuantityOffer) {
  const match = offer?.basis.match(/measured\s+([0-9.]+)\s+plus\s+([0-9.]+)%\s+allowance/i);
  return match ? { measuredQuantity: match[1], wastePercent: Number(match[2]) } : {};
}

/** Recheck live evidence on both paths. A saved quantity alone cannot attest to a closed model. */
export function quoteSourceProblem(library: PriceBookLibrary, register: QuoteRegister | null, offers: readonly TakeoffQuantityOffer[] | null) {
  const materials = "Rebuild the material register and review mapped prices and quantities.";
  if (register && !register.current) return materials;
  if (library.worksheet.some(line => line.bom)) {
    if (!register?.lines || new Set(register.lines.map(line => line.key)).size !== register.lines.length) return materials;
    try {
      const synced = syncBomPricedLines(library, { commitRevision: register.commitRevision, lines: register.lines });
      if (synced.library.revision !== library.revision) return materials;
    } catch { return materials; }
  }
  const counts = new Map<string, number>();
  for (const offer of offers ?? []) counts.set(offer.itemId, (counts.get(offer.itemId) ?? 0) + 1);
  for (const line of library.worksheet) {
    const link = line.takeoff;
    if (!link) continue;
    if (!offers || counts.get(link.itemId) !== 1 || line.bom || Number(link.quantity) !== Number(line.quantity) ||
        takeoffLineState(link, offers)?.state !== "current")
      return "Reopen the source and update changed, missing or duplicate takeoff quantities.";
    const current = offers.find(offer => offer.itemId === link.itemId)!;
    if (current.drawingIssue) return current.drawingIssue;
    const evidence = current.drawing;
    if (evidence && (!drawingEvidenceSchema.safeParse(evidence).success || evidence.projectId !== library.jobId ||
        evidence.itemId !== link.itemId || evidence.unit !== current.unit || evidence.quantity !== current.quantity))
      return "Reopen this project's drawing and check the measured line.";
    const basis = allowance(current);
    if (/not countable yet/i.test(current.basis) ||
        (link.wastePercent !== undefined && link.wastePercent !== (basis.wastePercent ?? 0)) ||
        (link.measuredQuantity !== undefined && Number(link.measuredQuantity) !== Number(basis.measuredQuantity ?? current.quantity)))
      return "Check the measured quantity and waste allowance, then refresh the takeoff line.";
    const unitProblem = "Match the takeoff unit to the rate unit before pricing this line.";
    try {
      const supplierUnit = resolvePricedLine(library, line).row.unit;
      if (normalizeMaterialQuantity({ quantity: "1", materialUnit: link.unit, supplierUnit,
        normalization: { schema: "xray.unit-normalization/v1" }, rounding: "exact" }).exactQuantity !== "1") return unitProblem;
    } catch { return unitProblem; }
  }
  return null;
}

/** Only bind a draft to the exact worksheet that produced it. Do not use this on historic issues. */
export function captureQuoteSources(library: PriceBookLibrary, draft: QuoteDraft, offers: readonly TakeoffQuantityOffer[] | null): QuoteLineSource[] {
  if (draft.seal || draft.pricingBasis.libraryRevision !== library.revision || draft.lines.length !== library.worksheet.length)
    throw Error("The worksheet changed. Review the current quote again.");
  const books = new Map(draft.pricingBasis.books.map(b => [b.id + ":" + b.revision, b]));
  return library.worksheet.map((line, index) => {
    const { row, amount, revision } = resolvePricedLine(library, line);
    const priced = draft.lines[index];
    const offer = line.takeoff && offers?.find(o => o.itemId === line.takeoff!.itemId);
    if (priced.rate !== quoteRate(row.rate) || priced.amount !== amount ||
        priced.quantity !== line.quantity || priced.unit !== row.unit || priced.currency !== revision.metadata.currency ||
        priced.stockCode !== row.stockCode || priced.description !== row.description ||
        books.get(line.bookId + ":" + line.bookRevision)?.sha256 !== revision.source.sha256 || (line.bom && line.takeoff))
      throw Error("A priced line no longer matches its source. Review the worksheet again.");
    const materialBasis = line.bom && (line.bom.normalization
      ? normalizeMaterialQuantity({ quantity: line.bom.bomQuantity, materialUnit: line.bom.unit, supplierUnit: row.unit,
          normalization: line.bom.normalization, rounding: line.bom.rounding }).basis
      : `${line.bom.bomQuantity} ${line.bom.unit} × ${line.bom.factor}${line.bom.rounding === "up" ? " rounded up" : ""}. Legacy factor without a dimensional basis.`);
    return {
      projectId: library.jobId, lineId: line.id, bookId: line.bookId, bookRevision: line.bookRevision, sourceLine: line.sourceLine,
      ...(revision.source.worksheet ? { worksheet: revision.source.worksheet } : {}),
      ...(line.bom ? { materialKey: line.bom.key, materialBasis } : {}),
      ...(line.takeoff ? { takeoffItemId: line.takeoff.itemId, ...allowance(offer), ...(offer?.drawing ? { drawing: drawingEvidenceSchema.parse(offer.drawing) } : {}) } : {}),
    };
  });
}

/** Key-sorted JSON, so the hash does not depend on property order. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

/** The exact content the hash covers: the whole quote with only the delivery record removed. */
export function sealContentJson(quote: IssuedQuote): string {
  const { seal, ...rest } = quote;
  if (!seal) throw Error("This quote has no seal.");
  const { delivery: _delivery, ...sealRest } = seal;
  return canonicalJson({ ...rest, seal: sealRest });
}

export function sealIssuedQuote(library: PriceBookLibrary, quote: QuoteDraft & { issue: NonNullable<QuoteDraft["issue"]> }, input: SealInput,
  register: QuoteRegister | null = null, offers: readonly TakeoffQuantityOffer[] | null = null): IssuedQuote {
  const approvedBy = input.approvedBy.trim(), revisionLabel = input.revisionLabel.trim(), exclusions = input.exclusions.map(line => line.trim()).filter(Boolean);
  if (!approvedBy) throw Error("Enter the name of the person approving this quote.");
  if (!revisionLabel) throw Error("Enter a revision label, for example Rev A.");
  if (!exclusions.length) throw Error("List at least one exclusion, or write None if the quote has no exclusions.");
  const problem = input.includeLineSources && quoteSourceProblem(library, register, offers);
  if (problem) throw Error(problem);
  const composed = composeEstimate(library, input.targetCurrency);
  const base = { revisionLabel, exclusions, approval: { approvedBy, approvedAt: quote.issue.issuedAt, basis: input.basis.trim() },
    ...(input.includeLineSources ? { lineSources: captureQuoteSources(library, quote, offers) } : {}),
    composed: { targetCurrency: composed.targetCurrency, order: [...COMPOSITION_ORDER], groups: composed.groups, unconverted: composed.unconverted },
    frozenSets: { adjustments: library.adjustments ?? null, escalations: structuredClone(library.escalations ?? []), conversions: structuredClone(library.conversions ?? []) } };
  const contentSha256 = sha256Hex(canonicalJson({ ...quote, seal: base }));
  let delivery = deliveryRecordSchema.parse({ format: DELIVERY_RECORD_SCHEMA, id: quote.issue.id, kind: "quote", projectId: library.jobId, state: "saved-draft",
    revision: (library.issuedQuotes?.length ?? 0) + 1, createdAt: quote.preparedAt, sourceBinding: null, contentSha256, status: "active" });
  delivery = advanceDelivery(delivery, "reviewed-estimate", { reviewedAt: quote.issue.issuedAt });
  delivery = advanceDelivery(delivery, "issued-deliverable", { issuedAt: quote.issue.issuedAt });
  return { ...quote, seal: quoteSealSchema.parse({ ...base, delivery }) } as IssuedQuote;
}

/** Recomputes the hash and re-derives the composed total. Never trusts a stored flag. */
export function verifyIssuedQuote(quote: IssuedQuote): { ok: boolean; problems: string[] } {
  if (!quote.seal) return { ok: false, problems: ["This quote was issued without approval and a content seal."] };
  const problems: string[] = [];
  try { assertDeliveryContentIntact(quote.seal.delivery, sealContentJson(quote), sha256Hex); } catch { problems.push("The sealed content no longer matches its hash."); }
  if (quote.seal.delivery.state !== "issued-deliverable" || quote.seal.delivery.status !== "active") problems.push("The delivery record is not an active issued deliverable.");
  if (quote.seal.delivery.id !== quote.issue.id) problems.push("The delivery record belongs to a different issue.");
  if (quote.seal.approval.approvedAt > quote.issue.issuedAt) problems.push("The approval postdates the issue.");
  if (!quote.seal.composed.groups.every(verifyComposedGroup)) problems.push("The composed total does not reconcile with its recorded steps.");
  return { ok: problems.length === 0, problems };
}
