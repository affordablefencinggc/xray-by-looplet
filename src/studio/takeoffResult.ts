import { handleBox, type ViewMap } from "./cadViewMap.ts";

/**
 * Typed, defensive view of the engine's takeoff result.
 *
 * The engine emits plain JSON (`quantities`, `checks`, `review`, `entities`,
 * `document`). Nothing here measures or re-derives a number: it only reads what
 * the engine already proved and resolves the evidence ids each figure cites back
 * to a place on a source page.
 */

export type Tier = "reconciled" | "single-source" | "needs-human";

export type Allowance = { name: string; factor: number; source: string };
export type PurchaseLine = {
  stockLengthM: number;
  count: number;
  orderedM: number;
  offcutM: number;
  source: string;
};

export type EngineQuantity = {
  id: string;
  trade: string;
  item: string;
  qty: number;
  unit: string;
  formula: string;
  tier: Tier;
  notes: string;
  evidence: string[];
  orderQty: number | null;
  allowances: Allowance[];
  purchase: PurchaseLine[];
};

export type EngineCheck = {
  id: string;
  kind: string;
  status: string;
  detail: string;
  delta: number | null;
  evidence: string[];
};

export type EngineReviewItem = { ref: string; reason: string };

/** Where one cited piece of evidence sits: zero-based page, PDF-point box. */
export type EvidenceBox = {
  id: string;
  page: number;
  /** [x0, y0, x1, y1] in PDF points, top-left origin, y down. */
  bbox: [number, number, number, number];
  raw: string;
  type: string;
};

export type PageInfo = {
  n: number;
  scaleLabel: string | null;
  scaleVerified: boolean;
  structuredRatio: number | null;
};

export type TakeoffView = {
  quantities: EngineQuantity[];
  checks: EngineCheck[];
  review: EngineReviewItem[];
  pages: PageInfo[];
  coverageRatio: number | null;
  lowCoveragePages: number[];
  /** Entity lookup, used to resolve evidence ids. */
  entities: Map<string, EvidenceBox>;
  /** For a CAD source: the converted sheet, which resolves entity handles. */
  viewMap: ViewMap | null;
};

const TIERS: readonly Tier[] = ["reconciled", "single-source", "needs-human"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function parseQuantity(raw: unknown): EngineQuantity | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const qty = num(raw.qty);
  if (!id || qty === null) return null;
  const tier = TIERS.find((t) => t === raw.tier) ?? "needs-human";
  const allowances: Allowance[] = Array.isArray(raw.allowances)
    ? raw.allowances.flatMap((a) =>
        isRecord(a) ? [{ name: str(a.name), factor: num(a.factor) ?? 0, source: str(a.source) }] : [],
      )
    : [];
  const purchase: PurchaseLine[] = Array.isArray(raw.purchase)
    ? raw.purchase.flatMap((p) =>
        isRecord(p)
          ? [
              {
                stockLengthM: num(p.stock_length_m) ?? 0,
                count: num(p.count) ?? 0,
                orderedM: num(p.ordered_m) ?? 0,
                offcutM: num(p.offcut_m) ?? 0,
                source: str(p.source),
              },
            ]
          : [],
      )
    : [];
  return {
    id,
    trade: str(raw.trade, "general"),
    item: str(raw.item, id),
    qty,
    unit: str(raw.unit),
    formula: str(raw.formula),
    tier,
    notes: str(raw.notes),
    evidence: strArray(raw.evidence),
    orderQty: num(raw.order_qty),
    allowances,
    purchase,
  };
}

function parseCheck(raw: unknown): EngineCheck | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    kind: str(raw.kind),
    status: str(raw.status, "flag"),
    detail: str(raw.detail),
    delta: num(raw.delta),
    evidence: strArray(raw.evidence),
  };
}

function parseEntity(raw: unknown): EvidenceBox | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  const page = num(raw.page);
  const bbox = raw.bbox;
  if (!id || page === null || !Array.isArray(bbox) || bbox.length < 4) return null;
  const [x0, y0, x1, y1] = bbox.map((v) => num(v));
  if (x0 === null || y0 === null || x1 === null || y1 === null) return null;
  return {
    id,
    page,
    bbox: [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)],
    raw: str(raw.raw, String(raw.value ?? "")),
    type: str(raw.type),
  };
}

/** Parse the engine result, or null when there is no takeoff to show. */
export function parseTakeoff(takeoff: unknown, viewMap: ViewMap | null = null): TakeoffView | null {
  if (!isRecord(takeoff)) return null;
  const list = (key: string): unknown[] => (Array.isArray(takeoff[key]) ? (takeoff[key] as unknown[]) : []);

  const quantities = list("quantities").flatMap((q) => {
    const parsed = parseQuantity(q);
    return parsed ? [parsed] : [];
  });
  const checks = list("checks").flatMap((c) => {
    const parsed = parseCheck(c);
    return parsed ? [parsed] : [];
  });
  const review = list("review").flatMap((r) =>
    isRecord(r) && str(r.reason) ? [{ ref: str(r.ref), reason: str(r.reason) }] : [],
  );
  const entities = new Map<string, EvidenceBox>();
  for (const e of list("entities")) {
    const parsed = parseEntity(e);
    if (parsed) entities.set(parsed.id, parsed);
  }

  const doc = isRecord(takeoff.document) ? takeoff.document : {};
  const coverage = isRecord(doc.coverage) ? doc.coverage : {};
  const pages: PageInfo[] = Array.isArray(doc.pages)
    ? doc.pages.flatMap((p) => {
        if (!isRecord(p)) return [];
        const n = num(p.n);
        if (n === null) return [];
        const scale = isRecord(p.scale) ? p.scale : {};
        const cov = isRecord(p.coverage) ? p.coverage : {};
        return [
          {
            n,
            scaleLabel: typeof scale.value === "string" ? scale.value : null,
            scaleVerified: scale.verified === true,
            structuredRatio: num(cov.structuredRatio),
          },
        ];
      })
    : [];

  if (quantities.length === 0 && checks.length === 0 && review.length === 0 && entities.size === 0) {
    return null;
  }
  return {
    quantities,
    checks,
    review,
    pages,
    coverageRatio: num(coverage.overallRatio),
    lowCoveragePages: Array.isArray(coverage.lowPages)
      ? coverage.lowPages.filter((n): n is number => typeof n === "number")
      : [],
    entities,
    viewMap,
  };
}

/**
 * Resolve evidence ids to page boxes. An id may name a check rather than an
 * entity (a quantity confirmed by a check cites it), so those are followed one
 * level further. A CAD handle resolves through the converted sheet's map. Cycles
 * and unknown ids are skipped, never invented.
 */
export function resolveEvidence(view: TakeoffView, ids: string[]): EvidenceBox[] {
  const checkById = new Map(view.checks.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const out: EvidenceBox[] = [];
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const entity = view.entities.get(id);
    if (entity) {
      out.push(entity);
      return;
    }
    const box = view.viewMap ? handleBox(view.viewMap, id) : null;
    if (box) {
      out.push({ id, page: 0, bbox: box, raw: id, type: "CAD" });
      return;
    }
    const check = checkById.get(id);
    if (check) for (const inner of check.evidence) visit(inner);
  };
  for (const id of ids) visit(id);
  return out;
}

/** Distinct zero-based pages a set of evidence boxes touches, ascending. */
export function evidencePages(boxes: EvidenceBox[]): number[] {
  return [...new Set(boxes.map((b) => b.page))].sort((a, b) => a - b);
}

export type TakeoffSummary = {
  quantities: number;
  byTier: Record<Tier, number>;
  checksPassed: number;
  checksFlagged: number;
  reviewItems: number;
};

export function summarizeTakeoff(view: TakeoffView): TakeoffSummary {
  const byTier: Record<Tier, number> = { reconciled: 0, "single-source": 0, "needs-human": 0 };
  for (const q of view.quantities) byTier[q.tier] += 1;
  return {
    quantities: view.quantities.length,
    byTier,
    checksPassed: view.checks.filter((c) => c.status === "pass").length,
    checksFlagged: view.checks.filter((c) => c.status !== "pass").length,
    reviewItems: view.review.length,
  };
}

/** Group quantities by trade, preserving the engine's emit order. */
export function groupByTrade(quantities: EngineQuantity[]): { trade: string; items: EngineQuantity[] }[] {
  const groups = new Map<string, EngineQuantity[]>();
  for (const q of quantities) {
    const list = groups.get(q.trade);
    if (list) list.push(q);
    else groups.set(q.trade, [q]);
  }
  return [...groups].map(([trade, items]) => ({ trade, items }));
}

export const TIER_LABEL: Record<Tier, string> = {
  reconciled: "Reconciled",
  "single-source": "Single source",
  "needs-human": "Needs review",
};

/** Display unit: the engine writes area as `m2`. */
export function displayUnit(unit: string): string {
  return unit === "m2" ? "m²" : unit === "m3" ? "m³" : unit;
}
