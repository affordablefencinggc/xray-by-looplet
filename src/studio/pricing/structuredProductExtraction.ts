/**
 * P-03 Structured product extraction & X-09 AI pricing research assistant proposal builder.
 * Extracts bounded SKU, specification, price basis, currency, and verbatim source excerpt
 * into an unapplied reviewable draft (never mutates a price book automatically; pairs with P-08).
 */

export interface ExtractedProductOffer {
  sku: string | null;
  productName: string;
  specification: string;
  unitPriceCents: number | null;
  currency: string;
  unit: string;
  priceBasis: "unit-rate" | "quoted-only" | "missing";
  taxBasis: "inc-gst" | "ex-gst" | "unspecified";
  sourceUrl: string;
  sourceDomain: string;
  retrievedAt: string;
  sourceExcerpt: string;
  confidence: "high" | "medium" | "low";
  reviewed: false;
}

export interface AssistantPricingProposal {
  proposalId: string;
  requestedItem: string;
  suggestedOffer: ExtractedProductOffer;
  requiresHumanReview: true;
  appliedToPriceBook: false;
  rationale: string;
}

const SKU_PATTERNS = [
  /\bSKU[:\s#-]*([A-Z0-9][A-Z0-9._/-]{2,24})\b/i,
  /\b(?:Item|Part|Code|Model)\s*(?:No\.?|#|:)\s*([A-Z0-9][A-Z0-9._/-]{2,24})\b/i,
];

const PRICE_PATTERN = /(?:(AUD|USD|NZD|GBP|EUR)\s*)?(\$|£|€)\s*([0-9]{1,6}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)(?:\s*(?:\/|per\s+)(m2|m²|lm|m|ea|each|sheet|panel|post|length|pack|box|kg|t))?/i;

export function extractStructuredProductFromSnippet(input: {
  url: string;
  title: string;
  snippet: string;
  retrievedAt: string;
  defaultCurrency?: string;
}): ExtractedProductOffer {
  const parsedUrl = new URL(input.url);
  const text = `${input.title}\n${input.snippet}`.trim();

  let sku: string | null = null;
  for (const re of SKU_PATTERNS) {
    const m = text.match(re);
    if (m?.[1]) {
      sku = m[1].trim();
      break;
    }
  }

  const quotedOnly = /\b(POA|price on application|call for price|quote only|request a quote)\b/i.test(text);
  const priceMatch = quotedOnly ? null : text.match(PRICE_PATTERN);
  let unitPriceCents: number | null = null;
  let currency = input.defaultCurrency ?? "AUD";
  let unit = "ea";
  let priceBasis: ExtractedProductOffer["priceBasis"] = quotedOnly ? "quoted-only" : "missing";

  if (priceMatch) {
    const numeric = Number(priceMatch[3].replaceAll(",", ""));
    if (Number.isFinite(numeric) && numeric > 0) {
      unitPriceCents = Math.round(numeric * 100);
      priceBasis = "unit-rate";
      if (priceMatch[1]) currency = priceMatch[1].toUpperCase();
      else if (priceMatch[2] === "£") currency = "GBP";
      else if (priceMatch[2] === "€") currency = "EUR";
      if (priceMatch[4]) unit = priceMatch[4].toLowerCase().replace("m²", "m2");
    }
  }

  const taxBasis: ExtractedProductOffer["taxBasis"] = /\b(inc\.?\s*gst|incl\.?\s*gst|gst\s*incl)/i.test(text)
    ? "inc-gst"
    : /\b(ex\.?\s*gst|excl\.?\s*gst|\+\s*gst)/i.test(text)
      ? "ex-gst"
      : "unspecified";

  const excerpt = input.snippet.replace(/\s+/g, " ").trim().slice(0, 280);
  const confidence: ExtractedProductOffer["confidence"] =
    priceBasis === "unit-rate" && sku ? "high" : priceBasis !== "missing" ? "medium" : "low";

  return {
    sku,
    productName: input.title.trim() || parsedUrl.hostname,
    specification: excerpt || input.title.trim(),
    unitPriceCents,
    currency,
    unit,
    priceBasis,
    taxBasis,
    sourceUrl: parsedUrl.toString(),
    sourceDomain: parsedUrl.hostname,
    retrievedAt: input.retrievedAt,
    sourceExcerpt: excerpt,
    confidence,
    reviewed: false,
  };
}

export function buildAssistantPricingProposal(input: {
  proposalId: string;
  requestedItem: string;
  offer: ExtractedProductOffer;
}): AssistantPricingProposal {
  if (!input.offer.sourceUrl || !input.offer.sourceExcerpt) {
    throw new Error("Assistant pricing proposal requires verifiable source URL and excerpt.");
  }
  const rateDesc =
    input.offer.priceBasis === "unit-rate" && input.offer.unitPriceCents !== null
      ? `${input.offer.currency} ${(input.offer.unitPriceCents / 100).toFixed(2)}/${input.offer.unit} (${input.offer.taxBasis})`
      : input.offer.priceBasis === "quoted-only"
        ? "Quoted only (POA — not coerced to $0.00)"
        : "Price missing in source snippet";
  return {
    proposalId: input.proposalId,
    requestedItem: input.requestedItem,
    suggestedOffer: { ...input.offer, reviewed: false },
    requiresHumanReview: true,
    appliedToPriceBook: false,
    rationale: `Candidate from ${input.offer.sourceDomain}: ${rateDesc}. Review before applying to any price book.`,
  };
}
