import { resolvePricedLine, type PriceBookLibrary } from "./priceBooks.ts";
import type { QuoteRegister } from "./quotePdf.ts";
import type { IssuedQuote } from "./quoteRecord.ts";
import { compareQuoteRevision } from "./quoteRevision.ts";
import { verifyIssuedQuote } from "./quoteSeal.ts";
import type { TakeoffQuantityOffer } from "./takeoffQuantities.ts";

export type DiffBucketItem = {
  key: string;
  description: string;
  stockCode: string;
  currency: string;
  beforeAmount: number;
  afterAmount: number;
  deltaAmount: number;
  beforeQuantity: string | null;
  afterQuantity: string | null;
  unit: string;
  reasons: string[];
};

export type ReconciledRevisionDiff = {
  blocked: false;
  reference: string;
  revALabel: string;
  approvedBy: string;
  sealedIntegrityOk: boolean;
  currency: string;
  revASubtotal: number;
  revBSubtotal: number;
  netDelta: number;
  additions: { count: number; total: number; items: DiffBucketItem[] };
  credits: { count: number; total: number; items: DiffBucketItem[] };
  adjustments: { count: number; netTotal: number; items: DiffBucketItem[] };
  unchangedCount: number;
  unchangedTotal: number;
  reconciledExact: boolean;
  warnings: string[];
};

export type ReconciledRevisionBlocked = {
  blocked: true;
  reason: string;
};

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
const parseMoney = (s: string | null | undefined): number => {
  if (!s) return 0;
  const cleaned = s.replace(/[^0-9.-]/g, "");
  const v = Number(cleaned);
  return Number.isFinite(v) ? v : 0;
};

/**
 * Builds an exact, reconciled Revision A -> B variation diff card comparing an immutable
 * sealed IssuedQuote (Rev A) against the live priced worksheet (Rev B).
 */
export function buildReconciledRevisionDiff(
  library: PriceBookLibrary,
  issued: IssuedQuote,
  register: QuoteRegister | null = null,
  offers: readonly TakeoffQuantityOffer[] | null = null,
): ReconciledRevisionDiff | ReconciledRevisionBlocked {
  const compared = compareQuoteRevision(library, issued, register, offers);
  if ("blocked" in compared) {
    return { blocked: true, reason: compared.blocked };
  }

  const sealCheck = verifyIssuedQuote(issued);
  const primaryCurrency =
    compared.groups[0]?.currency ??
    issued.lines[0]?.currency ??
    "AUD";

  // Sum line-level subtotals directly from Rev A issued lines and live Rev B worksheet lines.
  const revALines = issued.lines.filter((l) => l.currency === primaryCurrency);
  const revASubtotal = round2(revALines.reduce((acc, l) => acc + parseMoney(l.amount), 0));

  type SimpleLine = {
    id: string;
    matchKey: string;
    description: string;
    stockCode: string;
    currency: string;
    quantity: string;
    unit: string;
    amount: number;
  };

  const makeMatchKey = (stockCode: string, description: string, unit: string) =>
    `${(stockCode.trim() || description.trim()).toLowerCase()}::${unit.trim().toLowerCase()}`;

  const revBLines: SimpleLine[] = [];
  for (const wLine of library.worksheet) {
    try {
      const resolved = resolvePricedLine(library, wLine);
      if (resolved.revision.metadata.currency === primaryCurrency) {
        revBLines.push({
          id: wLine.id,
          matchKey: makeMatchKey(resolved.row.stockCode, resolved.row.description, resolved.row.unit),
          description: resolved.row.description,
          stockCode: resolved.row.stockCode,
          currency: resolved.revision.metadata.currency,
          quantity: wLine.quantity,
          unit: resolved.row.unit,
          amount: parseMoney(resolved.amount),
        });
      }
    } catch {
      // Unresolvable line already flagged in warnings
    }
  }
  const revBSubtotal = round2(revBLines.reduce((acc, l) => acc + l.amount, 0));

  const additions: DiffBucketItem[] = [];
  const credits: DiffBucketItem[] = [];
  const adjustments: DiffBucketItem[] = [];
  let unchangedCount = compared.unchanged;

  if (compared.changes !== null) {
    const rawAdded: DiffBucketItem[] = [];
    const rawRemoved: DiffBucketItem[] = [];
    for (const ch of compared.changes) {
      const refLine = (ch.after ?? ch.before)!.line;
      if (refLine.currency !== primaryCurrency) continue;
      const beforeAmt = ch.before ? parseMoney(ch.before.line.amount) : 0;
      const afterAmt = ch.after ? parseMoney(ch.after.line.amount) : 0;
      const deltaAmt = round2(afterAmt - beforeAmt);
      const item: DiffBucketItem = {
        key: ch.key,
        description: refLine.description,
        stockCode: refLine.stockCode,
        currency: refLine.currency,
        beforeAmount: beforeAmt,
        afterAmount: afterAmt,
        deltaAmount: deltaAmt,
        beforeQuantity: ch.before?.line.quantity ?? null,
        afterQuantity: ch.after?.line.quantity ?? null,
        unit: refLine.unit,
        reasons: [...ch.reasons],
      };
      if (!ch.before && ch.after) rawAdded.push(item);
      else if (ch.before && !ch.after) rawRemoved.push(item);
      else adjustments.push(item);
    }

    // Pair removed+added lines representing a re-entered/replaced line of the same item & unit into an adjustment
    const usedAddIdx = new Set<number>();
    for (const rem of rawRemoved) {
      const remKey = makeMatchKey(rem.stockCode, rem.description, rem.unit);
      const matchIdx = rawAdded.findIndex(
        (add, idx) => !usedAddIdx.has(idx) && makeMatchKey(add.stockCode, add.description, add.unit) === remKey,
      );
      if (matchIdx >= 0) {
        usedAddIdx.add(matchIdx);
        const add = rawAdded[matchIdx]!;
        const deltaAmt = round2(add.afterAmount - rem.beforeAmount);
        if (Math.abs(deltaAmt) < 0.005 && rem.beforeQuantity === add.afterQuantity) {
          unchangedCount += 1;
        } else {
          adjustments.push({
            key: `paired:${remKey}`,
            description: add.description,
            stockCode: add.stockCode,
            currency: add.currency,
            beforeAmount: rem.beforeAmount,
            afterAmount: add.afterAmount,
            deltaAmount: deltaAmt,
            beforeQuantity: rem.beforeQuantity,
            afterQuantity: add.afterQuantity,
            unit: add.unit,
            reasons: [
              ...(rem.beforeQuantity !== add.afterQuantity ? ["Quantity"] : []),
              ...(Math.abs(deltaAmt) >= 0.005 ? ["Amount"] : []),
            ],
          });
        }
      } else {
        credits.push(rem);
      }
    }
    rawAdded.forEach((add, idx) => {
      if (!usedAddIdx.has(idx)) additions.push(add);
    });
  } else {
    // Fallback exact line-level reconciliation when issued seal omitted lineSources
    const revAPool = revALines.map((l, idx) => ({
      id: `revA-${idx}`,
      matchKey: makeMatchKey(l.stockCode, l.description, l.unit),
      description: l.description,
      stockCode: l.stockCode,
      currency: l.currency,
      quantity: l.quantity,
      unit: l.unit,
      amount: parseMoney(l.amount),
    }));
    const usedB = new Set<number>();
    unchangedCount = 0;

    for (const a of revAPool) {
      const idxB = revBLines.findIndex((b, idx) => !usedB.has(idx) && b.matchKey === a.matchKey);
      if (idxB >= 0) {
        usedB.add(idxB);
        const b = revBLines[idxB]!;
        const deltaAmt = round2(b.amount - a.amount);
        if (Math.abs(deltaAmt) < 0.005 && Number(a.quantity) === Number(b.quantity)) {
          unchangedCount += 1;
        } else {
          const reasons: string[] = [];
          if (Number(a.quantity) !== Number(b.quantity)) reasons.push("Quantity");
          if (Math.abs(deltaAmt) >= 0.005 && !reasons.length) reasons.push("Rate / Amount");
          adjustments.push({
            key: `line:${a.matchKey}`,
            description: b.description,
            stockCode: b.stockCode,
            currency: b.currency,
            beforeAmount: a.amount,
            afterAmount: b.amount,
            deltaAmount: deltaAmt,
            beforeQuantity: a.quantity,
            afterQuantity: b.quantity,
            unit: b.unit,
            reasons,
          });
        }
      } else {
        credits.push({
          key: `credit:${a.id}`,
          description: a.description,
          stockCode: a.stockCode,
          currency: a.currency,
          beforeAmount: a.amount,
          afterAmount: 0,
          deltaAmount: -a.amount,
          beforeQuantity: a.quantity,
          afterQuantity: null,
          unit: a.unit,
          reasons: ["Removed"],
        });
      }
    }
    revBLines.forEach((b, idx) => {
      if (!usedB.has(idx)) {
        additions.push({
          key: `add:${b.id}`,
          description: b.description,
          stockCode: b.stockCode,
          currency: b.currency,
          beforeAmount: 0,
          afterAmount: b.amount,
          deltaAmount: b.amount,
          beforeQuantity: null,
          afterQuantity: b.quantity,
          unit: b.unit,
          reasons: ["Added"],
        });
      }
    });
  }

  const addTotal = round2(additions.reduce((s, i) => s + i.afterAmount, 0));
  const creditTotal = round2(credits.reduce((s, i) => s + i.beforeAmount, 0));
  const adjNetTotal = round2(adjustments.reduce((s, i) => s + i.deltaAmount, 0));
  const netDelta = round2(revBSubtotal - revASubtotal);
  const unchangedTotal = round2(
    revASubtotal - creditTotal - adjustments.reduce((s, i) => s + i.beforeAmount, 0),
  );
  const recomputedRevB = round2(revASubtotal + addTotal - creditTotal + adjNetTotal);
  const reconciledExact = Math.abs(recomputedRevB - revBSubtotal) <= 0.015;

  return {
    blocked: false,
    reference: issued.reference,
    revALabel: issued.seal?.revisionLabel ?? "Rev A",
    approvedBy: issued.seal?.approval.approvedBy ?? "Unrecorded",
    sealedIntegrityOk: sealCheck.ok,
    currency: primaryCurrency,
    revASubtotal,
    revBSubtotal,
    netDelta,
    additions: { count: additions.length, total: addTotal, items: additions },
    credits: { count: credits.length, total: creditTotal, items: credits },
    adjustments: { count: adjustments.length, netTotal: adjNetTotal, items: adjustments },
    unchangedCount,
    unchangedTotal: Math.max(0, unchangedTotal),
    reconciledExact,
    warnings: compared.warnings,
  };
}

export function formatClientVariationSummary(diff: ReconciledRevisionDiff): string {
  const money = (v: number) => `${diff.currency} ${Math.abs(v).toFixed(2)}`;
  const signed = (v: number) => `${v >= 0 ? "+" : "-"}${money(v)}`;
  const lines: string[] = [
    `Variation & Revision Diff — ${diff.reference} (${diff.revALabel} → Current Worksheet)`,
    `Sealed ${diff.revALabel} subtotal: ${money(diff.revASubtotal)} (integrity: ${diff.sealedIntegrityOk ? "VERIFIED" : "CHECK"})`,
    `Additions (${diff.additions.count}): +${money(diff.additions.total)}`,
    `Credits / removals (${diff.credits.count}): -${money(diff.credits.total)}`,
    `Quantity & rate adjustments (${diff.adjustments.count}): ${signed(diff.adjustments.netTotal)}`,
    `Current worksheet subtotal: ${money(diff.revBSubtotal)} (Net delta: ${signed(diff.netDelta)})`,
    `Reconciliation: ${diff.reconciledExact ? "EXACT TO THE CENT" : "REVIEW REQUIRED"}`,
  ];
  if (diff.additions.items.length) {
    lines.push("", "Additions:");
    for (const i of diff.additions.items) {
      lines.push(`  + ${i.description}: ${i.afterQuantity} ${i.unit} = +${money(i.afterAmount)} (${i.reasons.join(", ")})`);
    }
  }
  if (diff.credits.items.length) {
    lines.push("", "Credits / Removals:");
    for (const i of diff.credits.items) {
      lines.push(`  - ${i.description}: ${i.beforeQuantity} ${i.unit} = -${money(i.beforeAmount)} (${i.reasons.join(", ")})`);
    }
  }
  if (diff.adjustments.items.length) {
    lines.push("", "Quantity & Rate Changes:");
    for (const i of diff.adjustments.items) {
      lines.push(`  ~ ${i.description}: ${i.beforeQuantity} -> ${i.afterQuantity} ${i.unit} (${signed(i.deltaAmount)}) [${i.reasons.join(", ")}]`);
    }
  }
  return lines.join("\n");
}

/* =========================================================================
 * Bidirectional 3D <-> Quote Traceability
 * ========================================================================= */

export type LinkedQuotedLine = {
  id: string;
  description: string;
  quantity: string;
  unit: string;
  rate: string;
  amount: string;
  currency: string;
  basis: string;
};

export type PartQuoteTraceSummary = {
  lines: LinkedQuotedLine[];
  totalExGst: number;
  currency: string;
};

const CATEGORY_TOKENS: Record<string, string[]> = {
  wall: ["wall", "brick", "stud", "cladding", "plaster", "masonry", "framing", "paint"],
  roof: ["roof", "truss", "batten", "fascia", "gutter", "valley", "eave", "colorbond", "metal"],
  slab: ["slab", "concrete", "floor", "deck", "driveway", "footing", "pier", "mesh"],
  door: ["door", "gate", "entry", "hinged", "sliding", "jamb"],
  window: ["window", "glazing", "curtain", "awning", "louvre", "glass"],
  stair: ["stair", "riser", "tread", "balustrade"],
  column: ["column", "post", "pier", "stump"],
  fence: ["fence", "paling", "colorbond", "post", "rail", "gate"],
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w.length >= 3);
}

/**
 * Resolves all priced worksheet lines linked to a clicked 3D building part by exact
 * BOM/takeoff ID match first, then architectural category/material semantic match.
 */
export function findQuotedLinesFor3dPart(
  library: PriceBookLibrary | null | undefined,
  part: { id: string; label: string; category: string; material: string },
): PartQuoteTraceSummary {
  if (!library || !library.worksheet.length) {
    return { lines: [], totalExGst: 0, currency: "AUD" };
  }
  const catLower = part.category.toLowerCase();
  const matLower = part.material.toLowerCase();
  const labelTokens = new Set([...tokenize(part.label), ...tokenize(part.material), ...(CATEGORY_TOKENS[catLower] ?? [catLower])]);

  const matched: LinkedQuotedLine[] = [];
  let currency = "AUD";

  for (const line of library.worksheet) {
    let resolved: ReturnType<typeof resolvePricedLine>;
    try {
      resolved = resolvePricedLine(library, line);
    } catch {
      continue;
    }
    const descLower = resolved.row.description.toLowerCase();
    const bomKeyLower = (line.bom?.key ?? "").toLowerCase();
    const takeoffLower = (line.takeoff?.label ?? "").toLowerCase();
    const asmLower = (line.assembly?.assemblyName ?? "").toLowerCase();
    const combined = `${descLower} ${bomKeyLower} ${takeoffLower} ${asmLower}`;

    const exactHit =
      (line.bom?.key && (line.bom.key === part.id || bomKeyLower.includes(matLower) || bomKeyLower.includes(catLower))) ||
      (line.takeoff?.itemId && line.takeoff.itemId.includes(part.id));

    let tokenHits = 0;
    for (const tok of labelTokens) {
      if (tok.length >= 4 && combined.includes(tok)) tokenHits += 1;
    }

    if (exactHit || tokenHits >= 1) {
      currency = resolved.revision.metadata.currency;
      const basis = line.assembly
        ? `Formula (${line.assembly.formula})`
        : line.bom
          ? `Material register (${line.bom.key})`
          : line.takeoff
            ? `Takeoff (${line.takeoff.label})`
            : `${resolved.book.name} rev ${line.bookRevision}`;
      matched.push({
        id: line.id,
        description: resolved.row.description,
        quantity: line.quantity,
        unit: resolved.row.unit,
        rate: String(resolved.row.rate ?? "0"),
        amount: resolved.amount,
        currency,
        basis,
      });
    }
  }

  const totalExGst = round2(matched.reduce((s, l) => s + parseMoney(l.amount), 0));
  return { lines: matched, totalExGst, currency };
}

/**
 * Finds the best matching 3D object ID in a SourceBuilding when the user clicks
 * "Show in 3D" from a quoted line's Source Evidence Drawer.
 */
export function findMatching3dPartId(
  objects: ReadonlyArray<{ id: string; label: string; category: string; material: string }>,
  query: { partId?: string; materialKey?: string; description?: string },
): string | null {
  if (!objects.length) return null;
  if (query.partId) {
    const exact = objects.find((o) => o.id === query.partId);
    if (exact) return exact.id;
  }
  const tokens = tokenize(`${query.materialKey ?? ""} ${query.description ?? ""}`);
  let bestId: string | null = null;
  let bestScore = 0;
  for (const obj of objects) {
    const hay = `${obj.id} ${obj.label} ${obj.category} ${obj.material}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 2;
    }
    for (const [cat, words] of Object.entries(CATEGORY_TOKENS)) {
      if (obj.category.toLowerCase() === cat && words.some((w) => tokens.includes(w))) score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = obj.id;
    }
  }
  return bestId;
}

export type QuoteTraceTo3dPayload = {
  projectId: string;
  lineId: string;
  description: string;
  materialKey?: string;
  partId?: string;
};

export type QuoteTraceToEstimatePayload = {
  projectId: string;
  lineId: string;
};

const TRACE_TO_3D_EVENT = "xray:quote-trace-to-3d";
const TRACE_TO_ESTIMATE_EVENT = "xray:quote-trace-to-estimate";

let pendingTraceTo3d: QuoteTraceTo3dPayload | null = null;
let pendingTraceToEstimate: QuoteTraceToEstimatePayload | null = null;

export function emitQuoteTraceTo3d(payload: QuoteTraceTo3dPayload): void {
  pendingTraceTo3d = payload;
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TRACE_TO_3D_EVENT, { detail: payload }));
}

export function hasPendingQuoteTraceTo3d(projectId: string): boolean {
  return Boolean(pendingTraceTo3d && pendingTraceTo3d.projectId === projectId);
}

export function consumePendingQuoteTraceTo3d(projectId: string): QuoteTraceTo3dPayload | null {
  if (pendingTraceTo3d && pendingTraceTo3d.projectId === projectId) {
    const out = pendingTraceTo3d;
    pendingTraceTo3d = null;
    return out;
  }
  return null;
}

export function subscribeQuoteTraceTo3d(onTrace: (payload: QuoteTraceTo3dPayload) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<QuoteTraceTo3dPayload>).detail;
    if (detail?.projectId && detail?.lineId) {
      pendingTraceTo3d = null;
      onTrace(detail);
    }
  };
  window.addEventListener(TRACE_TO_3D_EVENT, handler);
  return () => window.removeEventListener(TRACE_TO_3D_EVENT, handler);
}

export function emitQuoteTraceToEstimate(payload: QuoteTraceToEstimatePayload): void {
  pendingTraceToEstimate = payload;
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TRACE_TO_ESTIMATE_EVENT, { detail: payload }));
}

export function consumePendingQuoteTraceToEstimate(projectId: string): QuoteTraceToEstimatePayload | null {
  if (pendingTraceToEstimate && pendingTraceToEstimate.projectId === projectId) {
    const out = pendingTraceToEstimate;
    pendingTraceToEstimate = null;
    return out;
  }
  return null;
}

export function subscribeQuoteTraceToEstimate(onTrace: (payload: QuoteTraceToEstimatePayload) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<QuoteTraceToEstimatePayload>).detail;
    if (detail?.projectId && detail?.lineId) {
      pendingTraceToEstimate = null;
      onTrace(detail);
    }
  };
  window.addEventListener(TRACE_TO_ESTIMATE_EVENT, handler);
  return () => window.removeEventListener(TRACE_TO_ESTIMATE_EVENT, handler);
}
