/**
 * Drawing-set title block auditor (#181 & #182).
 *
 * 1. Reads area & site-coverage tables printed across every sheet of a PDF set
 *    (matching tabular rows by PDF Y-coordinate as well as inline text) and flags
 *    zero-area title blocks (e.g. "Total building area 0 m²") and cross-sheet
 *    disagreements (e.g. 0 m² on Sheet 3 vs 158.7 m² on Sheet 4).
 * 2. Detects the project's Australian state / territory or New Zealand jurisdiction
 *    from address + postcode lines (e.g. "CLAREMONT, TAS 7011") while ignoring
 *    multi-state drafting licence lines, so Checks proposes the right jurisdiction
 *    and asks the user to confirm.
 */
import { NCC_JURISDICTION_OPTIONS, type AuStateOrNz } from "./engineering/nccByState.ts";

export interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
}

export interface DrawingPageTextInput {
  page: number;
  sheetLabel?: string;
  text: string;
  items?: PositionedTextItem[];
}

export interface TitleBlockAreaEntry {
  page: number;
  sheetLabel: string;
  metricKey: "total-building-area" | "floor-area" | "deck-area" | "roof-area" | "site-area" | "site-coverage";
  metricLabel: string;
  value: number;
  unit: "m²" | "%";
  rawText: string;
}

export interface DrawingSetContradiction {
  id: string;
  severity: "warning" | "error";
  metricKey: TitleBlockAreaEntry["metricKey"] | "dimension-conflict";
  metricLabel: string;
  summary: string;
  detail: string;
  pages: number[];
}

export interface DetectedJurisdictionProposal {
  state: AuStateOrNz;
  label: string;
  evidence: string;
  matchCount: number;
}

export interface DrawingSetAuditResult {
  pageCount: number;
  areas: TitleBlockAreaEntry[];
  contradictions: DrawingSetContradiction[];
  proposedJurisdiction: DetectedJurisdictionProposal | null;
}

const AREA_LABEL_DEFS: ReadonlyArray<{
  key: TitleBlockAreaEntry["metricKey"];
  label: string;
  unit: "m²" | "%";
  labelRe: RegExp;
}> = [
  {
    key: "total-building-area",
    label: "Total building area",
    unit: "m²",
    labelRe: /^(?:total\s+building\s+area|total\s+floor\s+area|gross\s+floor\s+area|total\s+area)$/i,
  },
  {
    key: "floor-area",
    label: "Floor area",
    unit: "m²",
    labelRe: /^(?:floor\s+area|internal\s+floor\s+area|habitable\s+floor\s+area)$/i,
  },
  {
    key: "deck-area",
    label: "Deck area",
    unit: "m²",
    labelRe: /^(?:deck\s+area|verandah\s+area|alfresco\s+area|patio\s+area)$/i,
  },
  {
    key: "roof-area",
    label: "Roof area",
    unit: "m²",
    labelRe: /^(?:roof\s+area|total\s+roof\s+area|roof\s+plan\s+area)$/i,
  },
  {
    key: "site-area",
    label: "Site area",
    unit: "m²",
    labelRe: /^(?:site\s+area|lot\s+area|land\s+area)$/i,
  },
  {
    key: "site-coverage",
    label: "Total site coverage",
    unit: "%",
    labelRe: /^(?:total\s+site\s+coverage|site\s+coverage)$/i,
  },
];

const AREA_VALUE_RE = /^(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:m²|m2|sqm|sq\.?\s*m)$/i;
const PCT_VALUE_RE = /^(\d+(?:\.\d+)?)\s*%$/;

function parseNum(raw: string): number {
  return Number(raw.replace(/,/g, ""));
}

/** Extract tabular & inline title-block area readings from a single sheet. */
export function extractTitleBlockAreasForPage(page: DrawingPageTextInput): TitleBlockAreaEntry[] {
  const sheetLabel = page.sheetLabel || `Sheet ${page.page}`;
  const found: TitleBlockAreaEntry[] = [];
  const seenKeys = new Set<string>();

  // 1. Coordinate-aware row matching (handles Revit/AutoCAD title blocks that emit labels then values in separate runs)
  if (page.items && page.items.length > 0) {
    const cleanItems = page.items
      .map((it) => ({ ...it, str: it.str.trim() }))
      .filter((it) => it.str.length > 0);

    for (const labelItem of cleanItems) {
      const normalized = labelItem.str.replace(/[:|]+$/, "").replace(/\s+/g, " ").trim();
      const def = AREA_LABEL_DEFS.find((d) => d.labelRe.test(normalized));
      if (!def) continue;

      // Find nearest value cell on the same horizontal row to the right of the label
      let bestVal: { num: number; dist: number; raw: string } | null = null;
      for (const cand of cleanItems) {
        if (cand === labelItem) continue;
        if (Math.abs(cand.y - labelItem.y) > 7) continue;
        if (cand.x <= labelItem.x + 4 || cand.x - labelItem.x > 280) continue;
        const m = def.unit === "m²" ? cand.str.match(AREA_VALUE_RE) : cand.str.match(PCT_VALUE_RE);
        if (!m) continue;
        const num = parseNum(m[1]!);
        if (!Number.isFinite(num)) continue;
        const dist = cand.x - labelItem.x;
        if (!bestVal || dist < bestVal.dist) {
          bestVal = { num, dist, raw: `${normalized} ${cand.str}` };
        }
      }

      if (bestVal) {
        const dedupeKey = `${def.key}:${bestVal.num}`;
        if (!seenKeys.has(dedupeKey)) {
          seenKeys.add(dedupeKey);
          found.push({
            page: page.page,
            sheetLabel,
            metricKey: def.key,
            metricLabel: def.label,
            value: bestVal.num,
            unit: def.unit,
            rawText: bestVal.raw,
          });
        }
      }
    }
  }

  // 2. Inline text fallback (e.g. "Total building area: 0 m²" or "Floor area 122.0 m²")
  const inlinePatterns: ReadonlyArray<{
    key: TitleBlockAreaEntry["metricKey"];
    label: string;
    unit: "m²" | "%";
    re: RegExp;
  }> = [
    {
      key: "total-building-area",
      label: "Total building area",
      unit: "m²",
      re: /\b(?:total\s+building\s+area|total\s+floor\s+area|gross\s+floor\s+area|total\s+area)\s*[:=-]?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:m²|m2|sqm)\b/gi,
    },
    {
      key: "floor-area",
      label: "Floor area",
      unit: "m²",
      re: /\b(?:floor\s+area|internal\s+floor\s+area)\s*[:=-]?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:m²|m2|sqm)\b/gi,
    },
    {
      key: "deck-area",
      label: "Deck area",
      unit: "m²",
      re: /\b(?:deck\s+area|verandah\s+area)\s*[:=-]?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:m²|m2|sqm)\b/gi,
    },
    {
      key: "roof-area",
      label: "Roof area",
      unit: "m²",
      re: /\b(?:roof\s+area|total\s+roof\s+area)\s*[:=-]?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:m²|m2|sqm)\b/gi,
    },
    {
      key: "site-area",
      label: "Site area",
      unit: "m²",
      re: /\b(?:site\s+area|lot\s+area)\s*[:=-]?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:m²|m2|sqm)\b/gi,
    },
    {
      key: "site-coverage",
      label: "Total site coverage",
      unit: "%",
      re: /\b(?:total\s+site\s+coverage|site\s+coverage)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*%/gi,
    },
  ];

  for (const pat of inlinePatterns) {
    let m: RegExpExecArray | null;
    while ((m = pat.re.exec(page.text)) !== null) {
      const num = parseNum(m[1]!);
      if (!Number.isFinite(num)) continue;
      const dedupeKey = `${pat.key}:${num}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        found.push({
          page: page.page,
          sheetLabel,
          metricKey: pat.key,
          metricLabel: pat.label,
          value: num,
          unit: pat.unit,
          rawText: m[0].trim(),
        });
      }
    }
  }

  return found;
}

const AU_STATE_POSTCODE_RANGES: Record<Exclude<AuStateOrNz, "NZ">, Array<[number, number]>> = {
  NSW: [[1000, 2599], [2619, 2899], [2921, 2999]],
  ACT: [[200, 299], [2600, 2618], [2900, 2920]],
  VIC: [[3000, 3999], [8000, 8999]],
  QLD: [[4000, 4999], [9000, 9999]],
  SA: [[5000, 5999]],
  WA: [[6000, 6999]],
  TAS: [[7000, 7999]],
  NT: [[800, 999]],
};

function postcodeMatchesState(state: Exclude<AuStateOrNz, "NZ">, postcode: number): boolean {
  return AU_STATE_POSTCODE_RANGES[state].some(([lo, hi]) => postcode >= lo && postcode <= hi);
}

const FULL_STATE_NAMES: ReadonlyArray<{ state: AuStateOrNz; re: RegExp }> = [
  { state: "TAS", re: /\bTasmania\b/i },
  { state: "VIC", re: /\bVictoria\b/i },
  { state: "NSW", re: /\bNew\s+South\s+Wales\b/i },
  { state: "QLD", re: /\bQueensland\b/i },
  { state: "SA", re: /\bSouth\s+Australia\b/i },
  { state: "WA", re: /\bWestern\s+Australia\b/i },
  { state: "ACT", re: /\bAustralian\s+Capital\s+Territory\b/i },
  { state: "NT", re: /\bNorthern\s+Territory\b/i },
  { state: "NZ", re: /\bNew\s+Zealand\b/i },
];

/**
 * Detect Australian state/territory or New Zealand from address lines / drawing title blocks.
 * Prioritises `<STATE> <postcode>` (e.g. `CLAREMONT, TAS 7011`) and ignores drafting-firm licence numbers.
 */
export function detectJurisdictionFromTexts(texts: string[]): DetectedJurisdictionProposal | null {
  const scores = new Map<AuStateOrNz, { weight: number; count: number; evidence: string }>();

  const bump = (state: AuStateOrNz, weight: number, evidence: string) => {
    const cur = scores.get(state) ?? { weight: 0, count: 0, evidence };
    cur.weight += weight;
    cur.count += 1;
    if (!cur.evidence || evidence.length > cur.evidence.length) cur.evidence = evidence;
    scores.set(state, cur);
  };

  for (const raw of texts) {
    if (!raw) continue;
    // Strip drafting-firm multi-state licence strings such as "LICENCE NO: 15023031 (QLD), 035660588 (TAS)"
    const cleaned = raw.replace(/licen[cs]e\s*(?:no\.?|number)?\s*[:#]?[^\n\r]{0,90}/gi, " ");

    // Tier 1: Suburb/comma + AU state abbreviation + matching 4-digit postcode (strongest signal)
    const statePostcodeRe = /([A-Za-z][A-Za-z\s'-]{1,28}[,\s]+)?\b(NSW|ACT|VIC|QLD|SA|WA|TAS|NT)\s+(\d{4})\b/g;
    let m: RegExpExecArray | null;
    while ((m = statePostcodeRe.exec(cleaned)) !== null) {
      const code = m[2] as Exclude<AuStateOrNz, "NZ">;
      const pc = Number(m[3]);
      if (postcodeMatchesState(code, pc)) {
        const snippet = m[0].replace(/\s+/g, " ").trim();
        bump(code, 10, snippet);
      }
    }

    // Tier 2: Full state or country names
    for (const def of FULL_STATE_NAMES) {
      if (def.re.test(cleaned)) {
        const match = cleaned.match(def.re)?.[0] ?? def.state;
        bump(def.state, 3, match);
      }
    }
  }

  let best: { state: AuStateOrNz; weight: number; count: number; evidence: string } | null = null;
  for (const [state, info] of scores.entries()) {
    if (!best || info.weight > best.weight) {
      best = { state, ...info };
    }
  }
  if (!best) return null;
  const opt = NCC_JURISDICTION_OPTIONS.find((o) => o.code === best!.state);
  return {
    state: best.state,
    label: opt?.label ?? best.state,
    evidence: best.evidence,
    matchCount: best.count,
  };
}

/** Run full cross-sheet title-block area contradiction & jurisdiction audit. */
export function analyzeDrawingSetTitleBlocks(
  pages: DrawingPageTextInput[],
  extraTexts: string[] = [],
): DrawingSetAuditResult {
  const areas: TitleBlockAreaEntry[] = [];
  for (const page of pages) {
    areas.push(...extractTitleBlockAreasForPage(page));
  }

  const contradictions: DrawingSetContradiction[] = [];
  const byMetric = new Map<TitleBlockAreaEntry["metricKey"], TitleBlockAreaEntry[]>();
  for (const a of areas) {
    const list = byMetric.get(a.metricKey) ?? [];
    list.push(a);
    byMetric.set(a.metricKey, list);
  }

  for (const [metricKey, entries] of byMetric.entries()) {
    const label = entries[0]!.metricLabel;
    const unit = entries[0]!.unit;
    const zeros = entries.filter((e) => e.value === 0);
    const positives = entries.filter((e) => e.value > 0);

    // Flag any 0 m² / 0% printed title-block entry (especially when another sheet prints a real figure)
    if (zeros.length > 0) {
      const zeroSheets = zeros.map((z) => z.sheetLabel).join(", ");
      const posRef = positives[0];
      const pagesAffected = [...new Set([...zeros.map((z) => z.page), ...(posRef ? [posRef.page] : [])])];
      contradictions.push({
        id: `zero-${metricKey}-${zeros.map((z) => z.page).join("-")}`,
        severity: "error",
        metricKey,
        metricLabel: label,
        summary: posRef
          ? `${zeroSheets} prints "${label} 0 ${unit}", contradicting ${posRef.sheetLabel} (${posRef.value} ${unit}).`
          : `${zeroSheets} prints "${label} 0 ${unit}" in the title block — check whether the schedule is unpopulated.`,
        detail: posRef
          ? `Found 0 ${unit} on ${zeroSheets} vs ${posRef.value} ${unit} on ${posRef.sheetLabel}. Verify which sheet reflects the current issue before quoting.`
          : `Title block area is zero on ${zeroSheets}.`,
        pages: pagesAffected,
      });
    }

    // Flag conflicting positive figures (> 5% and > 1 unit difference) across sheets
    if (positives.length >= 2) {
      let minEntry = positives[0]!;
      let maxEntry = positives[0]!;
      for (const e of positives) {
        if (e.value < minEntry.value) minEntry = e;
        if (e.value > maxEntry.value) maxEntry = e;
      }
      const diff = maxEntry.value - minEntry.value;
      const rel = maxEntry.value > 0 ? diff / maxEntry.value : 0;
      if (diff > 1 && rel > 0.05) {
        contradictions.push({
          id: `mismatch-${metricKey}-${minEntry.page}-${maxEntry.page}`,
          severity: "warning",
          metricKey,
          metricLabel: label,
          summary: `${label} disagrees across sheets: ${minEntry.sheetLabel} prints ${minEntry.value} ${unit} vs ${maxEntry.sheetLabel} (${maxEntry.value} ${unit}).`,
          detail: `Difference of ${diff.toFixed(1)} ${unit} (${(rel * 100).toFixed(1)}%) between ${minEntry.sheetLabel} and ${maxEntry.sheetLabel}.`,
          pages: [minEntry.page, maxEntry.page],
        });
      }
    }
  }

  const proposedJurisdiction = detectJurisdictionFromTexts([
    ...pages.map((p) => p.text),
    ...extraTexts,
  ]);

  // Round 21 NEW CHECK: Flag dimension conflicts (within-sheet chain sum vs overall, and cross-sheet labelled feature conflicts).
  const dimConflicts = detectDimensionConflicts(pages);
  contradictions.push(...dimConflicts);

  return {
    pageCount: pages.length,
    areas,
    contradictions,
    proposedJurisdiction,
  };
}

interface DimToken {
  valueMm: number;
  raw: string;
  x: number;
  y: number;
}

function parseArchitecturalDimMm(raw: string): number | null {
  const s = raw.trim();
  // Match explicit millimetre integer strings like "3500", "3,500", "1,275", "90", "21413", "6230 mm"
  // (#247: single leading digit with a thousands comma, e.g. "1,275" / "3,680", is how real drawing sets print chains.)
  const mMm = s.match(/^(\d{1,3}(?:,\d{3})+|\d{2,6})(?:\s*mm)?$/i);
  if (mMm) {
    const num = Number(mMm[1]!.replace(/,/g, ""));
    // Ignore obvious calendar years (2020–2035) unless explicit "mm" suffix is present
    if (!/mm$/i.test(s) && num >= 2020 && num <= 2035) return null;
    if (Number.isFinite(num) && num >= 40 && num <= 150_000) return num;
  }
  return null;
}

/** Drawing number printed in the title block (e.g. "BA-2.0"), taken from the match nearest the bottom-right of the sheet. */
export function drawingNumberFromItems(items: readonly PositionedTextItem[] | undefined): string | null {
  if (!items || items.length === 0) return null;
  const re = /\b([A-Z]{1,4}-\d{1,3}\.\d{1,2})\b/;
  const maxX = Math.max(1, ...items.map((i) => i.x));
  const maxY = Math.max(1, ...items.map((i) => i.y));
  let best: { no: string; score: number } | null = null;
  for (const it of items) {
    const m = it.str.match(re);
    if (!m) continue;
    const score = it.x / maxX - it.y / maxY;
    if (!best || score > best.score) best = { no: m[1]!, score };
  }
  return best?.no ?? null;
}

/**
 * Round 21 NEW CHECK (part 1): Within-sheet collinear dimension chain vs parallel overall dimension conflict.
 * Example: chain 3,500 + 90 + 2,500 = 6,090 mm beside parallel overall 6,000 mm → flags 90 mm conflict.
 */
export function detectWithinSheetDimensionChainConflicts(page: DrawingPageTextInput): DrawingSetContradiction[] {
  if (!page.items || page.items.length < 4) return [];
  const sheetLabel = page.sheetLabel || `Sheet ${page.page}`;
  const tokens: DimToken[] = [];
  for (const item of page.items) {
    const val = parseArchitecturalDimMm(item.str);
    if (val !== null) tokens.push({ valueMm: val, raw: item.str.trim(), x: item.x, y: item.y });
  }
  if (tokens.length < 4) return [];

  const conflicts: DrawingSetContradiction[] = [];
  const seen = new Set<string>();

  const checkAxis = (axis: "horizontal" | "vertical") => {
    const perp = (t: DimToken) => (axis === "horizontal" ? t.y : t.x);
    const along = (t: DimToken) => (axis === "horizontal" ? t.x : t.y);
    // Cluster tokens into collinear tracks within ±10 pt along perpendicular axis
    const sorted = [...tokens].sort((a, b) => perp(a) - perp(b) || along(a) - along(b));
    const tracks: { center: number; items: DimToken[] }[] = [];
    for (const tok of sorted) {
      const last = tracks.at(-1);
      if (last && Math.abs(perp(tok) - last.center) <= 10) {
        last.items.push(tok);
        last.center = last.items.reduce((s, it) => s + perp(it), 0) / last.items.length;
      } else {
        tracks.push({ center: perp(tok), items: [tok] });
      }
    }
    for (const track of tracks) track.items.sort((a, b) => along(a) - along(b));

    // Compare each multi-element chain track against nearby parallel overall tracks (8–120 pt perpendicular offset)
    for (const chainTrack of tracks) {
      if (chainTrack.items.length < 2) continue;
      for (const overallTrack of tracks) {
        if (overallTrack === chainTrack) continue;
        const perpDist = Math.abs(overallTrack.center - chainTrack.center);
        if (perpDist < 8 || perpDist > 120) continue;
        for (const overall of overallTrack.items) {
          if (overall.valueMm < 1000) continue;
          // Test contiguous sub-chains of 2..8 items in chainTrack whose span encloses/aligns with `overall`
          const items = chainTrack.items;
          for (let i = 0; i < items.length; i++) {
            let sum = 0;
            for (let j = i; j < Math.min(items.length, i + 8); j++) {
              sum += items[j]!.valueMm;
              if (j - i + 1 < 2) continue;
              const minAlong = along(items[i]!);
              const maxAlong = along(items[j]!);
              // Overall label sits near the midpoint of the sub-chain (#247: real sheets put other dimensions on the same line,
              // so a label far from the middle of the run is not that run's overall figure).
              const midAlong = (minAlong + maxAlong) / 2;
              if (Math.abs(along(overall) - midAlong) > Math.max(30, 0.25 * (maxAlong - minAlong))) continue;
              // Require every sub-dimension to be strictly smaller than the overall
              if (items.slice(i, j + 1).some((it) => it.valueMm >= overall.valueMm)) continue;
              const diff = Math.abs(sum - overall.valueMm);
              const maxTol = Math.max(300, overall.valueMm * 0.05);
              if (diff >= 10 && diff <= maxTol) {
                const subList = items.slice(i, j + 1).map((it) => it.valueMm.toLocaleString("en-AU"));
                const key = `chain:${page.page}:${sum}:${overall.valueMm}:${subList.join("+")}`;
                if (!seen.has(key)) {
                  seen.add(key);
                  const sumFmt = sum.toLocaleString("en-AU");
                  const ovFmt = overall.valueMm.toLocaleString("en-AU");
                  const diffFmt = diff.toLocaleString("en-AU");
                  conflicts.push({
                    id: `dim-chain-${page.page}-${conflicts.length + 1}`,
                    severity: "warning",
                    metricKey: "dimension-conflict",
                    metricLabel: "Dimension chain conflict",
                    summary: `${sheetLabel}: dimension chain ${subList.join(" + ")} = ${sumFmt} mm conflicts with overall ${ovFmt} mm (${diffFmt} mm difference).`,
                    detail: `Sub-dimensions along the same ${axis} run add up to ${sumFmt} mm, disagreeing with the adjacent overall figure ${ovFmt} mm by ${diffFmt} mm. Confirm which figure governs before quoting or setting out.`,
                    pages: [page.page],
                  });
                }
              }
            }
          }
        }
      }
    }
  };

  checkAxis("horizontal");
  checkAxis("vertical");
  return conflicts;
}

const FEATURE_DIM_PATTERNS: ReadonlyArray<{ key: string; label: string; re: RegExp }> = [
  {
    key: "gate-frontage",
    label: "Gate frontage",
    re: /\b(?:gate\s+frontage|entry\s+gate\s+(?:frontage|width|opening)|driveway\s+gate(?:\s+opening|\s+width)?|front\s+gate\s+width)\b[^0-9]{0,24}(\d+(?:,\d{3})*(?:\.\d+)?)\s*(mm|m)?\b/gi,
  },
  {
    key: "overall-width",
    label: "Overall width",
    re: /\b(?:overall\s+(?:building\s+)?width|total\s+width)\b[^0-9]{0,20}(\d+(?:,\d{3})*(?:\.\d+)?)\s*(mm|m)?\b/gi,
  },
  {
    key: "overall-length",
    label: "Overall length",
    re: /\b(?:overall\s+(?:building\s+)?length|total\s+length|boundary\s+total)\b[^0-9]{0,20}(\d+(?:,\d{3})*(?:\.\d+)?)\s*(mm|m)?\b/gi,
  },
  {
    key: "ridge-height",
    label: "Ridge height",
    re: /\b(?:ridge\s+height|overall\s+height|max(?:imum)?\s+building\s+height)\b[^0-9]{0,20}(\d+(?:,\d{3})*(?:\.\d+)?)\s*(mm|m)?\b/gi,
  },
];

function toMillimetres(rawNum: string, rawUnit?: string): number | null {
  const num = Number(rawNum.replace(/,/g, ""));
  if (!Number.isFinite(num) || num <= 0) return null;
  const u = (rawUnit ?? "").toLowerCase();
  if (u === "m") return Math.round(num * 1000);
  if (u === "mm") return Math.round(num);
  // Heuristic when unit is omitted: decimals < 200 are metres (e.g. 6.23), integers >= 300 are millimetres (e.g. 6230)
  if (rawNum.includes(".") && num < 200) return Math.round(num * 1000);
  if (num >= 300 && num <= 200_000) return Math.round(num);
  return null;
}

/**
 * Round 21 NEW CHECK (part 2): Cross-sheet labelled dimension conflicts (e.g. Plan vs Elevation gate frontage 6,230 vs 6,050 mm).
 */
export function detectCrossSheetDimensionConflicts(pages: readonly DrawingPageTextInput[]): DrawingSetContradiction[] {
  if (pages.length < 2) return [];
  type Reading = { page: number; sheetLabel: string; valueMm: number; raw: string };
  const byFeature = new Map<string, { label: string; readings: Reading[] }>();

  for (const p of pages) {
    const sheetLabel = p.sheetLabel || `Sheet ${p.page}`;
    for (const def of FEATURE_DIM_PATTERNS) {
      def.re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = def.re.exec(p.text)) !== null) {
        const valueMm = toMillimetres(m[1]!, m[2]);
        if (valueMm === null) continue;
        let bucket = byFeature.get(def.key);
        if (!bucket) byFeature.set(def.key, (bucket = { label: def.label, readings: [] }));
        if (!bucket.readings.some((r) => r.page === p.page && r.valueMm === valueMm)) {
          bucket.readings.push({ page: p.page, sheetLabel, valueMm, raw: m[0].trim() });
        }
      }
    }
  }

  const conflicts: DrawingSetContradiction[] = [];
  for (const [featureKey, { label, readings }] of byFeature) {
    if (readings.length < 2) continue;
    const distinctPages = new Set(readings.map((r) => r.page));
    if (distinctPages.size < 2) continue;
    let minR = readings[0]!;
    let maxR = readings[0]!;
    for (const r of readings) {
      if (r.valueMm < minR.valueMm) minR = r;
      if (r.valueMm > maxR.valueMm) maxR = r;
    }
    const diff = maxR.valueMm - minR.valueMm;
    const rel = maxR.valueMm > 0 ? diff / maxR.valueMm : 0;
    if (minR.page !== maxR.page && diff >= 15 && rel <= 0.15) {
      conflicts.push({
        id: `dim-cross-${featureKey}-${minR.page}-${maxR.page}`,
        severity: "warning",
        metricKey: "dimension-conflict",
        metricLabel: `${label} conflict`,
        summary: `${label} disagrees across sheets: ${maxR.sheetLabel} prints ${maxR.valueMm.toLocaleString("en-AU")} mm vs ${minR.sheetLabel} (${minR.valueMm.toLocaleString("en-AU")} mm — ${diff.toLocaleString("en-AU")} mm difference).`,
        detail: `Cross-sheet discrepancy of ${diff.toLocaleString("en-AU")} mm between ${maxR.sheetLabel} ("${maxR.raw}") and ${minR.sheetLabel} ("${minR.raw}"). Confirm which view governs before ordering or fabricating.`,
        pages: [minR.page, maxR.page].sort((a, b) => a - b),
      });
    }
  }
  return conflicts;
}

/**
 * #247: Cross-sheet dimension CHAIN conflicts found by shared anchor values, with no reliance on text labels.
 *
 * A chain is a run of 3-7 consecutive dimension numbers on one dimension line (e.g. 1,275 · 3,680 · 1,275).
 * When two sheets carry chains of the same length that share at least one identical anchor value (3,680 is on both)
 * but whose neighbours differ (1,275 vs 1,185), the two sheets disagree about the same run.
 */
export function detectCrossSheetChainConflicts(pages: readonly DrawingPageTextInput[]): DrawingSetContradiction[] {
  if (pages.length < 2) return [];
  type Window = { page: number; sheetLabel: string; values: number[]; ids: string };
  const MIN_ANCHOR_MM = 600;
  const windowsByKey = new Map<string, Window[]>();
  const seenWindow = new Set<string>();

  for (const page of pages) {
    if (!page.items || page.items.length < 3) continue;
    const sheetLabel = page.sheetLabel || `Sheet ${page.page}`;
    const tokens: Array<DimToken & { id: string }> = [];
    page.items.slice(0, 1500).forEach((item, idx) => {
      const val = parseArchitecturalDimMm(item.str);
      if (val !== null) tokens.push({ valueMm: val, raw: item.str.trim(), x: item.x, y: item.y, id: `${page.page}:${idx}` });
    });
    if (tokens.length < 3) continue;

    for (const axis of ["horizontal", "vertical"] as const) {
      const perp = (t: DimToken) => (axis === "horizontal" ? t.y : t.x);
      const along = (t: DimToken) => (axis === "horizontal" ? t.x : t.y);
      const sorted = [...tokens].sort((a, b) => perp(a) - perp(b) || along(a) - along(b));
      const tracks: { center: number; items: typeof tokens }[] = [];
      for (const tok of sorted) {
        const last = tracks.at(-1);
        if (last && Math.abs(perp(tok) - last.center) <= 6) {
          last.items.push(tok);
          last.center = last.items.reduce((s, it) => s + perp(it), 0) / last.items.length;
        } else tracks.push({ center: perp(tok), items: [tok] });
      }
      for (const track of tracks) {
        if (track.items.length < 3) continue;
        track.items.sort((a, b) => along(a) - along(b));
        const items = track.items;
        for (let i = 0; i < items.length; i++) {
          for (let len = 3; len <= 7 && i + len <= items.length; len++) {
            const slice = items.slice(i, i + len);
            const values = slice.map((t) => t.valueMm);
            const total = values.reduce((s, v) => s + v, 0);
            if (total < 2000) continue;
            for (const reversed of [false, true]) {
              const v = reversed ? [...values].reverse() : values;
              const ids = slice.map((t) => t.id).sort().join(",");
              const wkey = `${reversed ? "r" : "f"}|${ids}`;
              if (seenWindow.has(wkey)) continue;
              seenWindow.add(wkey);
              const win: Window = { page: page.page, sheetLabel, values: v, ids };
              for (let k = 0; k < v.length; k++) {
                if (v[k]! < MIN_ANCHOR_MM) continue;
                const key = `${v.length}|${k}|${v[k]}`;
                const bucket = windowsByKey.get(key);
                if (bucket) bucket.push(win);
                else windowsByKey.set(key, [win]);
              }
            }
          }
        }
      }
    }
  }

  type Candidate = { a: Window; b: Window; sumA: number; sumB: number; diff: number; anchors: number[]; score: number };
  // A chain that appears with exactly the same values somewhere on the other sheet is corroborated, so a differing
  // chain that merely lines up with it by coincidence (e.g. mirrored left/right sides of one fence) is not a conflict.
  const exactByPage = new Map<number, Set<string>>();
  for (const bucket of windowsByKey.values()) {
    for (const w of bucket) {
      let s = exactByPage.get(w.page);
      if (!s) exactByPage.set(w.page, (s = new Set()));
      s.add(w.values.join(","));
    }
  }
  const best = new Map<string, Candidate>();
  for (const bucket of windowsByKey.values()) {
    if (bucket.length < 2) continue;
    for (let i = 0; i < bucket.length; i++) {
      for (let j = i + 1; j < bucket.length; j++) {
        const a = bucket[i]!;
        const b = bucket[j]!;
        if (a.page === b.page) continue;
        if (a.values.length !== b.values.length) continue;
        let equal = 0;
        let differing = 0;
        let ok = true;
        const anchors: number[] = [];
        for (let k = 0; k < a.values.length; k++) {
          const x = a.values[k]!;
          const y = b.values[k]!;
          if (x === y) {
            equal++;
            if (x >= MIN_ANCHOR_MM) anchors.push(x);
            continue;
          }
          const d = Math.abs(x - y);
          if (d < 15 || d > 0.2 * Math.max(x, y)) {
            ok = false;
            break;
          }
          differing++;
        }
        if (!ok || equal < 1 || differing < 1 || anchors.length < 1) continue;
        if (exactByPage.get(b.page)?.has(a.values.join(",")) || exactByPage.get(a.page)?.has(b.values.join(","))) continue;
        const sumA = a.values.reduce((s, v) => s + v, 0);
        const sumB = b.values.reduce((s, v) => s + v, 0);
        const diff = Math.abs(sumA - sumB);
        if (diff < 15 || diff > 0.08 * Math.max(sumA, sumB)) continue;
        const [lo, hi] = a.page < b.page ? [a, b] : [b, a];
        const key = `${lo.page}|${hi.page}|${Math.min(sumA, sumB)}|${Math.max(sumA, sumB)}`;
        const score = a.values.length * 1000 + diff;
        const prev = best.get(key);
        if (!prev || score > prev.score) best.set(key, { a: lo, b: hi, sumA: lo === a ? sumA : sumB, sumB: lo === a ? sumB : sumA, diff, anchors, score });
      }
    }
  }

  const fmt = (n: number) => n.toLocaleString("en-AU");
  const orient = (w: Window, anchors: number[]) => {
    // Present each chain left-to-right in the orientation where the first value is the smaller edge value when mirrored.
    const rev = [...w.values].reverse();
    const keep = w.values.join(",") <= rev.join(",") ? w.values : rev;
    return keep.map(fmt).join(" + ");
  };
  const out: DrawingSetContradiction[] = [];
  for (const c of best.values()) {
    const anchorText = [...new Set(c.anchors)].map(fmt).join(", ");
    out.push({
      id: `dim-chain-cross-${c.a.page}-${c.b.page}-${c.sumA}-${c.sumB}`,
      severity: "warning",
      metricKey: "dimension-conflict",
      metricLabel: "Cross-sheet dimension chain conflict",
      summary: `${c.a.sheetLabel} prints ${orient(c.a, c.anchors)} = ${fmt(c.sumA)} mm but ${c.b.sheetLabel} prints ${orient(c.b, c.anchors)} = ${fmt(c.sumB)} mm (${fmt(c.diff)} mm difference; shared ${anchorText} mm).`,
      detail: `Both sheets carry a dimension chain with the same ${fmt(c.anchors[0]!)} mm anchor, but the neighbouring dimensions differ, so the chain totals are ${fmt(c.sumA)} mm on ${c.a.sheetLabel} and ${fmt(c.sumB)} mm on ${c.b.sheetLabel}. Confirm which sheet governs before ordering or setting out.`,
      pages: [c.a.page, c.b.page],
    });
  }
  return out;
}

/** Combined within-sheet chain and cross-sheet labelled dimension conflict check. */
export function detectDimensionConflicts(pages: readonly DrawingPageTextInput[]): DrawingSetContradiction[] {
  const out: DrawingSetContradiction[] = [];
  for (const p of pages) out.push(...detectWithinSheetDimensionChainConflicts(p));
  out.push(...detectCrossSheetDimensionConflicts(pages));
  out.push(...detectCrossSheetChainConflicts(pages));
  return out;
}

const pdfAuditCache = new Map<string, DrawingSetAuditResult>();

/** Extract every page's positioned text from a loaded PDF and run the title-block audit (cached by SHA-256). */
export async function auditPdfTitleBlocks(
  bytes: Uint8Array,
  cacheKey?: string,
  extraTexts: string[] = [],
  sheetNames?: string[],
): Promise<DrawingSetAuditResult> {
  if (cacheKey) {
    const cached = pdfAuditCache.get(cacheKey);
    if (cached) return cached;
  }

  const [{ getDocument, GlobalWorkerOptions }, workerMod] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    typeof window !== "undefined"
      ? import("pdfjs-dist/legacy/build/pdf.worker.mjs?url").catch(() => null)
      : Promise.resolve(null),
  ]);
  if (workerMod && "default" in workerMod && typeof workerMod.default === "string") {
    GlobalWorkerOptions.workerSrc = workerMod.default;
  }

  const task = getDocument({
    data: Uint8Array.from(bytes),
    ...(typeof location !== "undefined"
      ? {
          wasmUrl: new URL("/pdfjs/wasm/", location.href).href,
          standardFontDataUrl: new URL("/pdfjs/standard_fonts/", location.href).href,
        }
      : {}),
  });

  try {
    const doc = await task.promise;
    const maxPages = Math.min(doc.numPages, 60);
    const pages: DrawingPageTextInput[] = [];
    for (let n = 1; n <= maxPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const items: PositionedTextItem[] = [];
      const textParts: string[] = [];
      for (const raw of content.items) {
        if (!("str" in raw)) continue;
        const s = raw.str;
        if (!s.trim()) continue;
        textParts.push(s);
        const tr = "transform" in raw && Array.isArray(raw.transform) ? raw.transform : [1, 0, 0, 1, 0, 0];
        items.push({ str: s, x: Number(tr[4] ?? 0), y: Number(tr[5] ?? 0) });
      }
      const customName = sheetNames?.[n - 1]?.trim();
      const drawingNo = drawingNumberFromItems(items);
      pages.push({
        page: n,
        sheetLabel: customName ? `Sheet ${n} (${customName})` : drawingNo ? `Sheet ${n} (${drawingNo})` : `Sheet ${n}`,
        text: textParts.join(" "),
        items,
      });
    }
    const result = analyzeDrawingSetTitleBlocks(pages, extraTexts);
    if (cacheKey) pdfAuditCache.set(cacheKey, result);
    return result;
  } finally {
    await task.destroy();
  }
}

export interface PdfExteriorRenderSpecs {
  jurisdictionState: AuStateOrNz | null;
  jurisdictionEvidence: string | null;
  roofForm: "skillion" | "gable" | "hip" | "flat" | null;
  roofPitchDeg: number | null;
  roofMaterial: string | null;
  wallCladding: string | null;
  postsAndDeck: string | null;
}

/**
 * Extract grounded exterior render facts (jurisdiction/climate, roof form & pitch,
 * roof material, external wall cladding, posts/columns & deck) from PDF drawing text.
 */
export function extractExteriorRenderSpecsFromTexts(pageTexts: readonly string[]): PdfExteriorRenderSpecs {
  const joined = pageTexts.join("\n").replace(/\s+/g, " ");
  const jurisdiction = detectJurisdictionFromTexts([...pageTexts]);

  // Roof pitch (handles "5° PITCH", "5o PITCH", "5 deg pitch", "ROOF SHEETING AT 5o PITCH")
  let roofPitchDeg: number | null = null;
  const pitchRe =
    /(?:roof\s+(?:sheeting\s+)?(?:at\s+)?|pitch\s*[:=]?\s*)(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?|o(?=\s*pitch))\s*(?:pitch)?|(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?|o)\s*pitch/gi;
  for (const m of joined.matchAll(pitchRe)) {
    const val = Number(m[1] ?? m[2]);
    if (Number.isFinite(val) && val >= 1 && val <= 60) {
      roofPitchDeg = val;
      break;
    }
  }

  let roofForm: PdfExteriorRenderSpecs["roofForm"] = null;
  if (/\b(?:skillion|mono[\s-]?pitch|single[\s-]?slope|lean[\s-]?to)\b/i.test(joined)) {
    roofForm = "skillion";
  } else if (roofPitchDeg !== null && roofPitchDeg <= 10 && !/\b(?:hip\s+roof|gable\s+roof)\b/i.test(joined)) {
    roofForm = "skillion";
  } else if (/\bgable\s+roof\b/i.test(joined)) {
    roofForm = "gable";
  } else if (/\bhip\s+roof\b/i.test(joined)) {
    roofForm = "hip";
  } else if (/\bflat\s+roof\b/i.test(joined)) {
    roofForm = "flat";
  }

  const roofMatParts: string[] = [];
  if (/\bcolou?rbond\b/i.test(joined)) {
    if (/custom\s*orb/i.test(joined)) roofMatParts.push("Colorbond Custom Orb corrugated metal roof sheeting");
    else if (/klip[\s-]?lok/i.test(joined)) roofMatParts.push("Colorbond Klip-Lok metal roof sheeting");
    else if (/trimdek/i.test(joined)) roofMatParts.push("Colorbond Trimdek metal roof sheeting");
    else roofMatParts.push("Colorbond metal roof sheeting");
  } else if (/\bmetal\s+roof(?:\s+sheeting)?\b/i.test(joined)) {
    roofMatParts.push("corrugated metal roof sheeting");
  }
  const roofFinish = joined.match(/\b(nightsky|monument|surfmist|woodland\s+grey|basalt|ironstone|shale\s+grey|windspray)\s+(?:finish|or\s+equivalent|colour)\b/i);
  if (roofFinish && roofMatParts.length > 0) {
    roofMatParts.push(`${roofFinish[1].replace(/\s+/g, " ").trim()} finish`);
  }
  const roofMaterial = roofMatParts.length > 0 ? roofMatParts.join(", ") : null;

  const wallParts: string[] = [];
  if (/james\s+hardie\s+scyon\s+axon\s*133/i.test(joined)) {
    wallParts.push("James Hardie Scyon Axon 133 smooth vertical fibre-cement external cladding");
  } else if (/scyon\s+axon/i.test(joined)) {
    wallParts.push("Scyon Axon vertical grooved fibre-cement external cladding");
  } else if (/weatherboard/i.test(joined)) {
    wallParts.push("horizontal weatherboard external cladding");
  } else if (/fibre[\s-]?cement\s+cladding|external\s+cladding/i.test(joined)) {
    wallParts.push("fibre-cement external cladding");
  } else if (/brick\s+veneer|face\s+brick/i.test(joined)) {
    wallParts.push("brick veneer external walls");
  }
  const wallColour = joined.match(/external\s+walls[\s\S]{0,160}?colour:\s*(?:optional\s+)?([a-z][a-z\s,/&-]{2,55}?)(?:\s+tbc|\s+roofing|\s+by\s+owner|$)/i);
  if (wallColour && wallParts.length > 0) {
    wallParts.push(`finish palette (${wallColour[1].trim()})`);
  }
  const wallCladding = wallParts.length > 0 ? wallParts.join(", ") : null;

  const trimParts: string[] = [];
  if (/\bsteel\s+column\b|\bsteel\s+post\b/i.test(joined)) {
    trimParts.push("exposed steel posts/columns supporting deck roof overhang");
  } else if (/\btimber\s+post\b|\bverandah\s+post\b/i.test(joined)) {
    trimParts.push("timber verandah posts");
  }
  if (/\bmerbau\b/i.test(joined)) {
    trimParts.push("pre-oiled Merbau timber decking");
  } else if (/\btimber\s+deck(?:ing)?\b|\bdecking\/landings\b/i.test(joined)) {
    trimParts.push("timber decking");
  }
  if (/stainless\s+steel\s+wire\s+and\s+steel\s+post/i.test(joined)) {
    trimParts.push("1 m stainless steel wire balustrade with steel posts");
  }
  if (/aluminium\s+frame[\s\S]{0,80}?monument\s+finish/i.test(joined)) {
    trimParts.push("Monument-finish aluminium window and door frames");
  }
  const postsAndDeck = trimParts.length > 0 ? trimParts.join(", ") : null;

  return {
    jurisdictionState: jurisdiction?.state ?? null,
    jurisdictionEvidence: jurisdiction?.evidence ?? null,
    roofForm,
    roofPitchDeg,
    roofMaterial,
    wallCladding,
    postsAndDeck,
  };
}

const pdfExteriorSpecsCache = new Map<string, PdfExteriorRenderSpecs>();

/** Read page texts from a PDF (cached by SHA-256) and extract grounded exterior render specs. */
export async function extractPdfRenderSpecs(
  bytes: Uint8Array,
  cacheKey?: string,
): Promise<PdfExteriorRenderSpecs | null> {
  if (bytes.length < 8 || bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46) {
    return null;
  }
  if (cacheKey) {
    const cached = pdfExteriorSpecsCache.get(cacheKey);
    if (cached) return cached;
  }
  const [{ getDocument, GlobalWorkerOptions }, workerMod] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    typeof window !== "undefined"
      ? import("pdfjs-dist/legacy/build/pdf.worker.mjs?url").catch(() => null)
      : Promise.resolve(null),
  ]);
  if (workerMod && "default" in workerMod && typeof workerMod.default === "string") {
    GlobalWorkerOptions.workerSrc = workerMod.default;
  }
  const task = getDocument({
    data: Uint8Array.from(bytes),
    ...(typeof location !== "undefined"
      ? {
          wasmUrl: new URL("/pdfjs/wasm/", location.href).href,
          standardFontDataUrl: new URL("/pdfjs/standard_fonts/", location.href).href,
        }
      : {}),
  });
  try {
    const doc = await task.promise;
    const maxPages = Math.min(doc.numPages, 30);
    const pageTexts: string[] = [];
    for (let n = 1; n <= maxPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const parts: string[] = [];
      for (const raw of content.items) {
        if ("str" in raw && typeof raw.str === "string" && raw.str.trim()) parts.push(raw.str);
      }
      pageTexts.push(parts.join("\n"));
    }
    const specs = extractExteriorRenderSpecsFromTexts(pageTexts);
    if (cacheKey) pdfExteriorSpecsCache.set(cacheKey, specs);
    return specs;
  } finally {
    await task.destroy();
  }
}

export interface PrintedAreaComparison {
  metricKey: "floor-area" | "deck-area" | "roof-area" | "total-building-area";
  metricLabel: string;
  measuredM2: number;
  printedM2: number;
  diffPercent: number;
  severity: "info" | "warning";
  sheetLabel: string;
  message: string;
}

/**
 * #209: Compares a measured area takeoff item (floor, deck, roof, or total building)
 * against the corresponding positive area printed on the PDF drawing set.
 */
export function compareMeasuredAreaToPrinted(
  itemName: string,
  measuredM2: number,
  areas: readonly TitleBlockAreaEntry[],
  preferredPage?: number,
): PrintedAreaComparison | null {
  if (!(measuredM2 > 0) || !Number.isFinite(measuredM2) || areas.length === 0) return null;
  const name = itemName.trim();
  if (!name) return null;

  let metricKey: PrintedAreaComparison["metricKey"] | null = null;
  if (/\b(deck|decking|verandah|veranda|alfresco|patio|porch|balcony)\b/i.test(name)) {
    metricKey = "deck-area";
  } else if (/\b(roof|roofing)\b/i.test(name)) {
    metricKey = "roof-area";
  } else if (/\b(total\s*(?:building|floor)?\s*area|building\s*(?:area|footprint)|gross\s*floor)\b/i.test(name)) {
    metricKey = "total-building-area";
  } else if (/\b(floor|living|internal|habitable|ground\s*floor|house|dwelling|slab)\b/i.test(name)) {
    metricKey = "floor-area";
  }
  if (!metricKey) return null;

  const candidates = areas.filter((entry) => entry.metricKey === metricKey && entry.unit === "m²" && entry.value > 0);
  if (candidates.length === 0) return null;

  const preferred = preferredPage !== undefined
    ? candidates.find((entry) => entry.page === preferredPage)
    : undefined;
  const chosen = preferred ?? [...candidates].sort((a, b) => b.value - a.value)[0]!;

  const diffPercent = ((measuredM2 - chosen.value) / chosen.value) * 100;
  const printedFmt = Number.isInteger(chosen.value)
    ? String(chosen.value)
    : Number(chosen.value.toFixed(2)).toString();
  const measuredFmt = measuredM2.toFixed(2);
  const absPct = Math.abs(diffPercent);
  const pctFmt = absPct < 0.05 ? "0%" : `${diffPercent > 0 ? "+" : "−"}${absPct.toFixed(1)}%`;

  return {
    metricKey,
    metricLabel: chosen.metricLabel,
    measuredM2,
    printedM2: chosen.value,
    diffPercent,
    severity: absPct > 10 ? "warning" : "info",
    sheetLabel: chosen.sheetLabel,
    message: `${measuredFmt} m² measured vs ${printedFmt} m² printed (${pctFmt})`,
  };
}
