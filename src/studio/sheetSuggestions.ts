/**
 * D-11: a suggested sheet name read from the text printed on a PDF page. It is a suggestion only: nothing here renames a sheet, the person
 * accepts, edits or ignores it, and it is always shown as coming from the page text and not confirmed. Page text has no confidence score.
 * A page with no text layer (a scan) is read by the OCR bundled with the app, on this device: that suggestion says it came from OCR and
 * carries OCR's own confidence, and text OCR is unsure of is not offered. OCR text is only ever a suggested name; it is never added to the
 * page's text or read by the plan trace.
 */
export type PageTextItem = {
  str: string;
  height: number;
  x?: number;
  y?: number;
  width?: number;
  pageWidth?: number;
  pageHeight?: number;
};

export type SheetSuggestion =
  | { state: "suggested"; text: string; basis: "page text" }
  | { state: "suggested"; text: string; basis: "OCR"; confidence: number }
  | { state: "none"; reason: "no text found on this page" | "the page text has no usable title" | "OCR found no text on the page image" | "OCR found no text it is sure of" | "the page image could not be read by OCR" };

export type OcrLine = { text: string; confidence: number; height: number };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const usable = (s: string) => s.length >= 3 && s.length <= 80 && /[A-Za-z]/.test(s);

/** Standard architectural / engineering sheet numbers (e.g. A0.0, A1.2, A1.2.1, S-101, E01, WD-04, DA01). */
const SHEET_CODE_RE = /^(?:[A-Z]{1,3})[-.]?\d{1,3}(?:\.\d{1,2}){0,2}[A-Z]?$/;
const SHEET_CODE_IN_LINE_RE = /\b([A-Z]{1,3}[-.]?\d{1,3}(?:\.\d{1,2}){0,2}[A-Z]?)\b/;

/** Title-block field labels whose adjacent cell directly below holds the exact sheet number or drawing title. */
const DRAWING_NUMBER_LABEL_RE = /^(?:DRAWING\s+NUMBER|DRAWING\s+NO\.?|DWG\s+NUMBER|DWG\s+NO\.?|SHEET\s+NUMBER|SHEET\s+NO\.?)\s*:?$/i;
const DRAWING_TITLE_LABEL_RE = /^(?:DRAWING\s+TITLE|SHEET\s+TITLE|DRAWING\s+NAME|SHEET\s+NAME)\s*:?$/i;
const TITLE_BLOCK_HEADER_BOUNDARY_RE = /^(?:PROJECT|DRAWING|SHEET|DWG|REVISION|REV|ISSUE|SCALE|DATE|CLIENT|DRAWN|DESIGNED|CHECKED)\b/i;

/** Lot/DP/SP/title plan codes that appear in project addresses and should never be chosen as sheet names. */
const LOT_PLAN_CODE_RE = /^\(?\s*(?:SP|DP|RP|CP|LP|PS|P|LOT)\s*\d{3,}\s*\)?$/i;

/** Generic project/title-block boilerplate labels (never a drawing title by themselves). */
const BOILERPLATE_RE = /^(?:PROPOSED\s+)?(?:NEW\s+)?(?:DWELLING|RESIDENCE|HOUSE|DEVELOPMENT|PROJECT|CLIENT|ADDRESS|SCALE|DATE|DRAWN|CHECKED|APPROVED|REVISION|REV|ISSUE|JOB\s*NO|PROJECT\s*NO|SHEET\s*NO|DRAWING\s*NO|DRAWING\s*TITLE|SHEET\s*TITLE|DO\s+NOT\s+SCALE|ALL\s+DIMENSIONS|COPYRIGHT|FOR\s+CONSTRUCTION|PRELIMINARY|NOT\s+FOR\s+CONSTRUCTION|DEVELOPMENT\s+APPLICATION|BUILDING\s+APPROVAL|NORTH|LEGEND|NOTES?|STANDARD\s+SPECIFICATIONS?)\s*:?$/i;

/** Canonical drawing sheet title terms that strongly identify an actual sheet title rather than a project banner. */
const SHEET_TITLE_PATTERNS: readonly RegExp[] = [
  /\bCOVER\s*(?:PAGE|SHEET)\b/i,
  /\bTITLE\s*(?:PAGE|SHEET)\b/i,
  /\bDRAWING\s+(?:LIST|INDEX|REGISTER)\b/i,
  /\bGENERAL\s+NOTES?\b/i,
  /\b(?:EXISTING|PROPOSED|DEMOLITION|CONCEPT|OVERALL)\s+SITE\s+PLAN\b/i,
  /\bSITE\s+(?:PLAN|LAYOUT|ANALYSIS|WORKS|SET\s*OUT)\b/i,
  /\bDRIVEWAY\b/i,
  /\bCAR\s*PARK(?:ING)?\b/i,
  /\bSTORMWATER\b/i,
  /\bDRAINAGE\b/i,
  /\bHYDRAULIC(?:S)?\b/i,
  /\bROOF\s+(?:PLAN|FRAMING|LAYOUT)\b/i,
  /\b(?:GROUND|FIRST|SECOND|UPPER|LOWER|BASEMENT|MEZZANINE)?\s*FLOOR\s+PLAN\b/i,
  /\b(?:DOOR|WINDOW|FINISHES?|OPENING|WALL|LINTEL|BEAM|COLUMN|SCHEDULE)\b/i,
  /\b(?:NORTH|SOUTH|EAST|WEST|FRONT|REAR|SIDE|STREET)?\s*ELEVATIONS?\b/i,
  /\b(?:CROSS|LONGITUDINAL|BUILDING|WALL|TYPICAL)?\s*SECTIONS?\b/i,
  /\bPERSPECTIVES?\b/i,
  /\b3D\s+(?:VIEWS?|PERSPECTIVES?|RENDERS?)\b/i,
  /\b(?:CONSTRUCTION|ARCHITECTURAL|STRUCTURAL|ROOF|STAIR|WET\s+AREA)?\s*DETAILS?\b/i,
  /\b(?:SLAB|FOOTING|FOUNDATION|FRAMING|BRACING|TIE[\s-]?DOWN|TRUSS)\s*(?:PLAN|LAYOUT|DETAILS?)?\b/i,
  /\b(?:ELECTRICAL|LIGHTING|POWER|MECHANICAL|HVAC|PLUMBING|FIRE|LANDSCAPE|LANDSCAPING)\s*(?:PLAN|LAYOUT|SCHEMATIC|SERVICES?)?\b/i,
  /\b(?:SHADOW|SOLAR|OVERSHADOWING)\s*(?:DIAGRAMS?|STUDY|PLAN)?\b/i,
  /\b(?:KITCHEN|BATHROOM|LAUNDRY|JOINERY|INTERIOR)\s*(?:ELEVATIONS?|DETAILS?|PLAN)?\b/i,
];

/** Multi-sheet titles that legitimately recur across 2+ pages (e.g. "ELEVATIONS", "SECTIONS", "DETAILS"). */
const LEGIT_MULTI_SHEET_TITLE_RE = /\b(?:ELEVATIONS?|SECTIONS?|DETAILS?|PERSPECTIVES?|SCHEDULES?|FLOOR\s+PLAN|SITE\s+PLAN)\b/i;

type MergedLine = {
  text: string;
  height: number;
  x?: number;
  y?: number;
  pageWidth?: number;
  pageHeight?: number;
  inTitleBlock: boolean;
  index: number;
};

function isInTitleBlock(x?: number, y?: number, pageWidth?: number, pageHeight?: number): boolean {
  if (x === undefined || y === undefined || !pageWidth || !pageHeight) return false;
  // PDF coordinates are usually bottom-left origin (low y = bottom edge), while some extractors use top-left (high y = bottom edge).
  // Bottom 28%, right 32%, or top-right/bottom-right corner bands cover horizontal and vertical architectural title blocks.
  const bottomBand = y <= pageHeight * 0.28 || y >= pageHeight * 0.78;
  const rightBand = x >= pageWidth * 0.68;
  return bottomBand || rightBand;
}

/** Merge pdf.js text runs that lie on the same baseline (e.g. "EXISTING " + "SITE PLAN") into full lines. */
function mergePageLines(items: readonly PageTextItem[]): MergedLine[] {
  const hasCoords = items.some((item) => item.x !== undefined && item.y !== undefined);
  if (!hasCoords) {
    return items
      .map((item, index) => ({
        text: clean(item.str),
        height: item.height,
        inTitleBlock: false,
        index,
      }))
      .filter((item) => item.text.length > 0);
  }

  type RawItem = {
    text: string;
    height: number;
    x: number;
    y: number;
    width: number;
    pageWidth?: number;
    pageHeight?: number;
    index: number;
  };
  const valid: RawItem[] = [];
  items.forEach((item, index) => {
    const text = clean(item.str);
    if (!text) return;
    valid.push({
      text,
      height: Math.max(0.5, item.height || 0),
      x: item.x ?? 0,
      y: item.y ?? 0,
      width: item.width ?? text.length * Math.max(4, item.height || 8) * 0.55,
      pageWidth: item.pageWidth,
      pageHeight: item.pageHeight,
      index,
    });
  });

  // Group into horizontal lines with matching baseline y and similar height, then split wide column gaps (e.g. title block columns).
  const lines: MergedLine[] = [];
  const used = new Set<number>();
  for (let i = 0; i < valid.length; i++) {
    if (used.has(i)) continue;
    const seed = valid[i];
    const row: RawItem[] = [seed];
    used.add(i);
    const yTol = Math.max(2.0, seed.height * 0.45);
    for (let j = i + 1; j < valid.length; j++) {
      if (used.has(j)) continue;
      const cand = valid[j];
      if (Math.abs(cand.y - seed.y) <= yTol && Math.abs(cand.height - seed.height) <= Math.max(2.5, seed.height * 0.4)) {
        row.push(cand);
        used.add(j);
      }
    }
    row.sort((a, b) => a.x - b.x);
    let cluster: RawItem[] = [row[0]];
    const flush = (grp: RawItem[]) => {
      const joined = clean(grp.map((g) => g.text).join(" "));
      if (!joined) return;
      const avgH = grp.reduce((s, g) => s + g.height, 0) / grp.length;
      const first = grp[0];
      lines.push({
        text: joined,
        height: avgH,
        x: first.x,
        y: first.y,
        pageWidth: first.pageWidth,
        pageHeight: first.pageHeight,
        inTitleBlock: isInTitleBlock(first.x, first.y, first.pageWidth, first.pageHeight),
        index: first.index,
      });
    };
    for (let k = 1; k < row.length; k++) {
      const prev = cluster[cluster.length - 1];
      const curr = row[k];
      const gap = curr.x - (prev.x + prev.width);
      const isCodeBoundary = isLikelySheetCode(curr.text) || isLikelySheetCode(prev.text);
      const isTitleBlockColumnBoundary =
        gap > Math.max(8, prev.height * 1.35) &&
        TITLE_BLOCK_HEADER_BOUNDARY_RE.test(curr.text) &&
        isInTitleBlock(curr.x, curr.y, curr.pageWidth, curr.pageHeight);
      const maxGap = Math.max(18, prev.height * 2.2);
      if (isCodeBoundary || isTitleBlockColumnBoundary || gap > maxGap) {
        flush(cluster);
        cluster = [curr];
      } else {
        cluster.push(curr);
      }
    }
    flush(cluster);
  }
  lines.sort((a, b) => a.index - b.index);
  return lines;
}

function isLikelySheetCode(text: string): boolean {
  const trimmed = clean(text).toUpperCase();
  if (!SHEET_CODE_RE.test(trimmed)) return false;
  if (LOT_PLAN_CODE_RE.test(trimmed)) return false;
  // Reject scale strings / paper sizes / dates / common abbreviations / carpark labels like CP1
  if (/^(?:A[0-5]|B[0-5]|M\d+|N\d+|C\d+|H\d+|T\d+|F\d+|R\d+|D0?\d|W0?\d|CP\d+)$/.test(trimmed)) {
    // Allow architectural sheet codes with dot/dash like A0.0, A1.2.1, A-101, S-01, WD01; skip bare paper sizes A3/A4, door marks D01/W01, carpark CP1
    return /[.-]/.test(trimmed) || /^(?:A|S|E|M|H|C|L|WD|DA|BA)\d{2,3}$/.test(trimmed);
  }
  return true;
}

/** Extract the leading architectural sheet code from a formatted suggestion (e.g. "A1.4 — Proposed floor plan" -> "A1.4"). */
export function extractSheetCodeFromSuggestion(text: string): string | null {
  const trimmed = clean(text).toUpperCase();
  const lead = /^([A-Z]{1,3}[-.]?\d{1,3}(?:\.\d{1,2}){0,2}[A-Z]?)(?:\s*[—–\-:]|\s|$)/.exec(trimmed);
  if (lead && isLikelySheetCode(lead[1])) return lead[1];
  return null;
}

/**
 * Spatial label-anchored extraction inside the title block:
 * finds the cell directly below "DRAWING NUMBER" / "SHEET NO" and directly below "DRAWING TITLE" / "SHEET TITLE".
 * Handles both PDF bottom-left Y-up coordinates (pdf.js) and top-left Y-down coordinates.
 */
function extractLabelledTitleBlockFields(lines: readonly MergedLine[]): { code: string | null; title: string | null } {
  const coordLines = lines.filter((l) => l.x !== undefined && l.y !== undefined);
  if (!coordLines.length) return { code: null, title: null };

  const findBelow = (
    labelRe: RegExp,
    predicate: (candidate: MergedLine) => boolean,
    maxDx: number,
    maxDy: number,
  ): MergedLine | null => {
    const labels = coordLines.filter((l) => labelRe.test(l.text));
    if (!labels.length) return null;
    // Prefer labels inside the title block
    labels.sort((a, b) => Number(b.inTitleBlock) - Number(a.inTitleBlock) || a.index - b.index);
    for (const label of labels) {
      const lx = label.x!;
      const ly = label.y!;
      const candidates = coordLines
        .filter((cand) => {
          if (cand === label || !predicate(cand)) return false;
          const dx = Math.abs(cand.x! - lx);
          if (dx > maxDx) return false;
          const dy = Math.abs(cand.y! - ly);
          if (dy < 2 || dy > maxDy) return false;
          // In PDF bottom-left Y-up (low y = bottom), below means cand.y < label.y.
          // In top-left Y-down (high y = bottom), below means cand.y > label.y.
          // Distinguish by checking whether the label sits near the bottom half (y < pageHeight*0.5 -> bottom-left origin)
          // vs high y > pageHeight*0.5 -> top-left origin.
          if (label.pageHeight) {
            const pdfBottomLeft = ly < label.pageHeight * 0.5;
            if (pdfBottomLeft && cand.y! > ly + 1) return false;
            if (!pdfBottomLeft && cand.y! < ly - 1) return false;
          }
          return true;
        })
        .sort((a, b) => {
          const da = Math.abs(a.x! - lx) * 2 + Math.abs(a.y! - ly);
          const db = Math.abs(b.x! - lx) * 2 + Math.abs(b.y! - ly);
          return da - db;
        });
      if (candidates.length) return candidates[0];
    }
    return null;
  };

  const codeLine = findBelow(
    DRAWING_NUMBER_LABEL_RE,
    (cand) => isLikelySheetCode(cand.text),
    36,
    30,
  );
  const titleLine = findBelow(
    DRAWING_TITLE_LABEL_RE,
    (cand) => usable(cand.text) && !isLikelySheetCode(cand.text) && !BOILERPLATE_RE.test(cand.text.toUpperCase()) && !DRAWING_NUMBER_LABEL_RE.test(cand.text),
    48,
    36,
  );
  return {
    code: codeLine ? clean(codeLine.text).toUpperCase() : null,
    title: titleLine ? clean(titleLine.text) : null,
  };
}

function titleKeywordScore(text: string): number {
  let best = 0;
  for (const pattern of SHEET_TITLE_PATTERNS) {
    if (pattern.test(text)) best = Math.max(best, 55);
  }
  // Exact concise sheet title ("Floor plan", "Elevations", "Roof plan", "Schedule") scores higher than a long sentence mentioning "floor plan"
  if (best > 0 && text.split(/\s+/).length <= 6) best += 25;
  return best;
}

function extractSheetCodeFromLines(lines: readonly MergedLine[], repeatedSet: ReadonlySet<string>): string | null {
  const labelled = extractLabelledTitleBlockFields(lines);
  if (labelled.code) return labelled.code;
  const candidates: Array<{ code: string; score: number; index: number }> = [];
  for (const line of lines) {
    const norm = line.text.toUpperCase();
    if (repeatedSet.has(norm)) continue;
    // Direct standalone code line (e.g. "A0.0", "A1.1", "A1.2.1", "A2.2", "S-101")
    if (isLikelySheetCode(norm)) {
      let score = 40;
      if (line.inTitleBlock) score += 60;
      if (/^[A-Z]{1,2}\d+(?:\.\d+){1,2}$/.test(norm)) score += 30; // e.g. A0.0 .. A1.2.1 .. A2.2
      if (line.height >= 9.5) score += 10;
      candidates.push({ code: norm, score, index: line.index });
      continue;
    }
    // Prefixed label line: "SHEET NO: A1.1", "DWG NO. A2.2", "SHEET A0.1"
    const labeled = /^(?:SHEET|DWG|DRAWING)\s*(?:NO\.?|NUMBER|#)?\s*[:\-]?\s*([A-Z]{1,3}[-.]?\d{1,3}(?:\.\d{1,2}){0,2}[A-Z]?)$/i.exec(norm);
    if (labeled && isLikelySheetCode(labeled[1])) {
      candidates.push({ code: labeled[1].toUpperCase(), score: line.inTitleBlock ? 125 : 85, index: line.index });
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score || a.index - b.index);
  return candidates[0].code;
}

function formatSuggestedTitle(title: string, sheetCode: string | null): string {
  const cleanedTitle = clean(title).replace(/^(?:DRAWING\s+TITLE|SHEET\s+TITLE|TITLE)\s*[:\-]\s*/i, "").trim();
  if (!sheetCode) return cleanedTitle.slice(0, 120);
  const upperTitle = cleanedTitle.toUpperCase();
  if (upperTitle.startsWith(sheetCode) || new RegExp(`\\b${sheetCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(upperTitle)) {
    return cleanedTitle.slice(0, 120);
  }
  return `${sheetCode} — ${cleanedTitle}`.slice(0, 120);
}

/**
 * The largest usable printed text on a single page (backwards-compatible single-page entrypoint).
 * When coordinates or drawing-title signals exist on a multi-page set, call `suggestSheetNamesForDocument`.
 */
export function suggestSheetName(items: readonly PageTextItem[]): SheetSuggestion {
  const all = items.map((item) => ({ text: clean(item.str), height: item.height })).filter((item) => item.text);
  if (!all.length) return { state: "none", reason: "no text found on this page" };
  const candidates = all.filter((item) => usable(item.text));
  if (!candidates.length) return { state: "none", reason: "the page text has no usable title" };
  const biggest = Math.max(...candidates.map((item) => item.height));
  const pick = candidates.find((item) => Math.abs(item.height - biggest) < 0.01)!;
  return { state: "suggested", text: pick.text.slice(0, 120), basis: "page text" };
}

/**
 * Title-block-aware sheet name suggestion across all pages of a PDF set (Finding #9).
 *
 * 1. Merges split pdf.js text runs on the same baseline into full lines.
 * 2. Identifies repeated project header / client / lot-number strings that recur across >= 30% of pages
 *    (such as "PROPOSED NEW DWELLING", "NEW DWELLING", "(SP145328)") so boilerplate never beats the
 *    actual title-block sheet title.
 * 3. Prioritises canonical architectural drawing titles and title-block sheet numbers (A0.0–A2.2).
 */
export function suggestSheetNamesForDocument(pages: readonly (readonly PageTextItem[])[]): SheetSuggestion[] {
  if (pages.length <= 1) {
    return pages.map((items) => {
      const merged = mergePageLines(items);
      if (!merged.length) return { state: "none", reason: "no text found on this page" };
      const labelled = extractLabelledTitleBlockFields(merged);
      const sheetCode = labelled.code ?? extractSheetCodeFromLines(merged, new Set());
      if (labelled.title) {
        return { state: "suggested", text: formatSuggestedTitle(labelled.title, sheetCode), basis: "page text" };
      }
      const scored = scorePageCandidates(merged, new Set());
      if (!scored.length) return suggestSheetName(items);
      return { state: "suggested", text: formatSuggestedTitle(scored[0].line.text, sheetCode), basis: "page text" };
    });
  }

  const pageLines = pages.map((items) => mergePageLines(items));

  // Count how many distinct pages each normalized line appears on
  const pageFrequency = new Map<string, number>();
  for (const lines of pageLines) {
    const seenOnPage = new Set<string>();
    for (const line of lines) {
      const norm = line.text.toUpperCase();
      if (!seenOnPage.has(norm)) {
        seenOnPage.add(norm);
        pageFrequency.set(norm, (pageFrequency.get(norm) ?? 0) + 1);
      }
    }
  }

  // Repeated strings across >= 30% of pages (minimum 2 pages) are project boilerplate unless they are a legitimate multi-sheet title (like "ELEVATIONS")
  const repeatThreshold = Math.max(2, Math.ceil(pages.length * 0.3));
  const repeatedBoilerplate = new Set<string>();
  for (const [norm, count] of pageFrequency) {
    if (count >= repeatThreshold && !LEGIT_MULTI_SHEET_TITLE_RE.test(norm)) {
      repeatedBoilerplate.add(norm);
    }
  }

  return pageLines.map((lines, pageIdx) => {
    if (!lines.length) return { state: "none", reason: "no text found on this page" };
    const labelled = extractLabelledTitleBlockFields(lines);
    const sheetCode = labelled.code ?? extractSheetCodeFromLines(lines, repeatedBoilerplate);
    if (labelled.title && !repeatedBoilerplate.has(labelled.title.toUpperCase())) {
      return {
        state: "suggested",
        text: formatSuggestedTitle(labelled.title, sheetCode),
        basis: "page text",
      };
    }
    const scored = scorePageCandidates(lines, repeatedBoilerplate, pageFrequency, pages.length);
    if (!scored.length) {
      if (sheetCode) return { state: "suggested", text: sheetCode, basis: "page text" };
      return suggestSheetName(pages[pageIdx]);
    }
    return {
      state: "suggested",
      text: formatSuggestedTitle(scored[0].line.text, sheetCode),
      basis: "page text",
    };
  });
}

function scorePageCandidates(
  lines: readonly MergedLine[],
  repeatedBoilerplate: ReadonlySet<string>,
  pageFrequency?: ReadonlyMap<string, number>,
  totalPages = 1,
): Array<{ line: MergedLine; score: number }> {
  const usableLines = lines.filter((line) => usable(line.text) && !isLikelySheetCode(line.text));
  if (!usableLines.length) return [];
  const maxHeight = Math.max(...usableLines.map((l) => l.height), 1);

  const scored: Array<{ line: MergedLine; score: number }> = [];
  for (let i = 0; i < usableLines.length; i++) {
    const line = usableLines[i];
    const norm = line.text.toUpperCase();
    if (LOT_PLAN_CODE_RE.test(norm)) continue;
    if (/^(?:SCALE|1\s*:\s*\d+|A[0-4]\s+@|@?\s*A[0-4]\b)/i.test(norm)) continue;
    if (/^\d+\s*[A-Z]{2,}$/i.test(norm)) continue;

    let score = 0;
    const kwScore = titleKeywordScore(line.text);
    score += kwScore;

    // Penalise generic boilerplate & repeated project headers heavily
    if (BOILERPLATE_RE.test(norm)) score -= 90;
    if (repeatedBoilerplate.has(norm)) score -= 120;

    // Bonus for sitting in the title-block region (bottom / right strip)
    if (line.inTitleBlock) score += 28;

    // Bonus if the preceding line is a "DRAWING TITLE" / "SHEET TITLE" prompt
    const prev = i > 0 ? usableLines[i - 1] : null;
    if (prev && /^(?:DRAWING\s+TITLE|SHEET\s+TITLE|DRAWING|TITLE)\s*:?$/i.test(prev.text)) {
      score += 55;
    }

    // Bonus for page-specific uniqueness in multi-page sets
    if (pageFrequency && totalPages >= 2) {
      const freq = pageFrequency.get(norm) ?? 1;
      if (freq === 1) score += 24;
      else if (freq === 2 && LEGIT_MULTI_SHEET_TITLE_RE.test(norm)) score += 16;
      else if (freq >= Math.max(3, Math.ceil(totalPages * 0.4))) score -= 60;
    }

    // Penalise long narrative note sentences (> 7 words)
    const words = line.text.split(/\s+/).length;
    if (words > 7) score -= 35;

    // Font-size weight (capped so huge repeated project banners can't drown out real title-block titles)
    score += (line.height / maxHeight) * 20;

    // Also strip embedded leading sheet code from keyword check (e.g. "A1.1 FLOOR PLAN")
    const stripped = norm.replace(SHEET_CODE_IN_LINE_RE, "").trim();
    if (stripped !== norm && stripped.length >= 3 && titleKeywordScore(stripped) > kwScore) {
      score += 35;
    }

    scored.push({ line, score });
  }

  scored.sort((a, b) => b.score - a.score || b.line.height - a.line.height || a.line.index - b.line.index);
  return scored.filter((entry) => entry.score > -40);
}

/** A line OCR read with less confidence than this (0 to 100, tesseract's own measure) is not offered as a name. */
export const OCR_MIN_CONFIDENCE = 60;

/** The tallest usable line OCR is sure of, labelled as OCR with its confidence rounded to a whole percent. */
export function suggestSheetNameFromOcr(lines: readonly OcrLine[]): SheetSuggestion {
  const all = lines.map((line) => ({ ...line, text: clean(line.text) })).filter((line) => line.text);
  if (!all.length) return { state: "none", reason: "OCR found no text on the page image" };
  const sure = all.filter((line) => line.confidence >= OCR_MIN_CONFIDENCE && usable(line.text));
  if (!sure.length) return { state: "none", reason: "OCR found no text it is sure of" };
  const tallest = Math.max(...sure.map((line) => line.height));
  const pick = sure.find((line) => line.height === tallest)!;
  return { state: "suggested", text: pick.text.slice(0, 120), basis: "OCR", confidence: Math.round(pick.confidence) };
}

type OcrBlock = { paragraphs: { lines: { text: string; confidence: number; bbox: { y0: number; y1: number } }[] }[] };
/** tesseract's blocks flattened to lines, each with its height in image pixels. */
export function ocrLines(blocks: readonly OcrBlock[] | null | undefined): OcrLine[] {
  return (blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.map((line) => ({ text: clean(line.text), confidence: line.confidence, height: line.bbox.y1 - line.bbox.y0 }))));
}
