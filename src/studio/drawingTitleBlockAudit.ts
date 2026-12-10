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
  metricKey: TitleBlockAreaEntry["metricKey"];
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

  return {
    pageCount: pages.length,
    areas,
    contradictions,
    proposedJurisdiction,
  };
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
      pages.push({
        page: n,
        sheetLabel: customName ? `Sheet ${n} (${customName})` : `Sheet ${n}`,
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
