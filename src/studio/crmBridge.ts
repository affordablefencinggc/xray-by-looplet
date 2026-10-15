/**
 * X-Ray by Looplet — Looplet CRM Direct Push & Two-Way Sync Bridge
 * Stages takeoff quantities directly into Looplet CRM Quote Composer format
 * and manages sync queue with remote Cloudflare/Supabase backend.
 */

import { sheetScale } from "./scale.ts";
import type { Markup, Trade } from "./store";
import type { EngineQuantity, Tier } from "./takeoffResult.ts";

export interface LoopletQuoteLine {
  id: string;
  name: string;
  description: string;
  quantity: number;
  unit: string;
  /** Always 0 from X-Ray: a takeoff measures quantities, it does not price them. */
  unit_price: number;
  total_price: number;
  /** True while unit_price is the placeholder 0 — the quote composer must price it. */
  needs_price: boolean;
  /** One-based sheet a manual quantity was measured on; null for whole-document engine quantities. */
  sheet: number | null;
  /** Manual lines only. False when the sheet's scale was never set, so the quantity is in drawing units, not metres. */
  scale_confirmed?: boolean;
  /** Engine lines only: the engine's confidence tier for this figure. */
  tier?: Tier;
  /** Engine lines only: true when a person must confirm the figure before ordering. */
  review_required?: boolean;
  /** Engine lines only: how the engine derived the figure. */
  basis?: string;
  /** Engine lines only: quantity after the engine's waste and lap allowances. */
  order_quantity?: number;
  trade?: string;
  source: string;
  tax_rate: number;
}

export interface StagedQuote {
  planName: string | null;
  /** One-based sheet that was open when the quote was staged. */
  sheet: number;
  /** Metres per drawing unit on that sheet; null when it was never set. */
  scaleM: number | null;
  scaleBySheet?: Record<number, number>;
  timestamp: string;
  lines: LoopletQuoteLine[];
  subtotal: number;
  tax: number;
  total: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const GROUPS = [
  { key: "length", kinds: ["length", "sketch"], name: "Measured length", unit: "lm", source: "xray_manual_length" },
  { key: "area", kinds: ["area"], name: "Measured area", unit: "m²", source: "xray_manual_area" },
  { key: "count", kinds: ["count"], name: "Counted items", unit: "ea", source: "xray_manual_count" },
] as const;

/**
 * Stage manual markups as quote lines: one line per sheet and measurement kind,
 * so a quantity is never attributed to a sheet it was not measured on and
 * sheets with different scales are never summed together. No prices are
 * invented — every line carries unit_price 0 and needs_price, and the Looplet
 * quote composer prices it from the price book.
 */
export function buildLoopletQuoteLines(
  markups: Markup[],
  _trades: Trade[],
  planName: string | null,
  sheet: number,
  scaleBySheet: Record<number, number> = {},
  engineQuantities: EngineQuantity[] = [],
): StagedQuote {
  const lines: LoopletQuoteLine[] = [];
  const sheets = [...new Set(markups.map((m) => m.sheet))].sort((a, b) => a - b);

  for (const s of sheets) {
    const sheetScaleM = sheetScale(scaleBySheet, s);
    for (const group of GROUPS) {
      const members = markups.filter((m) => m.sheet === s && (group.kinds as readonly string[]).includes(m.kind));
      const quantity = members.reduce((acc, m) => acc + m.value, 0);
      if (members.length === 0 || quantity <= 0) continue;
      // A count is scale-independent; lengths and areas are only metres with a set scale.
      const scaleConfirmed = group.key === "count" || sheetScaleM !== null;
      lines.push({
        id: `line-${group.key}-s${s + 1}`,
        name: group.name,
        description:
          `${members.length} manual markup${members.length === 1 ? "" : "s"} on sheet ${s + 1} of ${planName || "plan"}` +
          (scaleConfirmed ? "" : " — scale not set, value is in drawing units"),
        quantity: group.key === "count" ? Math.round(quantity) : round2(quantity),
        unit: group.unit,
        unit_price: 0,
        total_price: 0,
        needs_price: true,
        sheet: s + 1,
        scale_confirmed: scaleConfirmed,
        source: group.source,
        tax_rate: 0.1,
      });
    }
  }

  // Engine quantities are measured by the deterministic engine, not by hand.
  // They carry the engine's own confidence tier so the composer can see which
  // figures still need a person before they are ordered.
  for (const q of engineQuantities) {
    lines.push({
      id: `engine-${q.id}`,
      name: `${q.trade}: ${q.item}`,
      description: q.notes || q.formula || q.item,
      quantity: q.unit === "ea" ? Math.round(q.qty) : round2(q.qty),
      unit: q.unit === "m2" ? "m²" : q.unit === "m3" ? "m³" : q.unit,
      unit_price: 0,
      total_price: 0,
      needs_price: true,
      sheet: null,
      tier: q.tier,
      review_required: q.tier === "needs-human",
      basis: q.formula,
      ...(q.orderQty !== null ? { order_quantity: q.unit === "ea" ? Math.round(q.orderQty) : round2(q.orderQty) } : {}),
      source: "xray_engine",
      tax_rate: 0.1,
    });
  }

  const subtotal = round2(lines.reduce((acc, l) => acc + l.total_price, 0));
  const tax = round2(subtotal * 0.1);

  return {
    planName,
    sheet: sheet + 1,
    scaleM: sheetScale(scaleBySheet, sheet),
    scaleBySheet,
    timestamp: new Date().toISOString(),
    lines,
    subtotal,
    tax,
    total: round2(subtotal + tax),
  };
}

/**
 * Stage quote directly to local storage and open Looplet Quote Composer handoff
 */
export function pushToLoopletCrm(staged: StagedQuote): { success: boolean; url: string } {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("looplet_staged_quote", JSON.stringify(staged));
      localStorage.setItem("looplet_quote_lines", JSON.stringify(staged.lines));
    }
  } catch (e) {
    console.warn("localStorage quota exceeded, skipping local cache", e);
  }

  // Target Looplet CRM composer endpoint
  const targetOrigin =
    typeof window !== "undefined" && window.location.hostname === "localhost"
      ? "http://localhost:5173"
      : "https://connect.looplet.com.au";

  const url = `${targetOrigin}/quotes/composer?source=xray&ref=${encodeURIComponent(staged.planName || "Takeoff")}`;
  return { success: true, url };
}
