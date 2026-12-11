import type { PlanBinary } from "./documentContract.ts";
import { extractPdfLinework } from "./pdfLinework.ts";
import { parseImperialScale } from "./units.ts";

/** A scale ratio printed as text on a sheet, how many times it appears, and, for an imperial scale, how it was printed (U-11). */
export type FoundScale = Readonly<{ denominator: number; count: number; printed?: string }>;

/** An imperial architect's or engineer's scale as printed: 1/4" = 1'-0", 3/4"=1'-0", 1" = 20'-0", 1-1/2" = 1'-0". */
const IMPERIAL_SCALE = /(?<![\d/.])(?:\d+[ -]\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*"\s*=\s*\d+(?:\.\d+)?\s*'(?:\s*-?\s*\d+(?:\s+\d+\/\d+)?\s*")?/g;

/**
 * Scales written as text on a sheet: "SCALE 1:100 @ A3", "1 : 50", and imperial scales such as 1/4" = 1'-0" (read as 1:48). The denominator is kept
 * when it is between 2 and 100000; "1:1", times ("11:30"), decimals and longer ratios are not scales. The one printed most often comes first.
 */
export function printedScalesIn(text: string): FoundScale[] {
  const found = new Map<number, { count: number; printed?: string }>();
  const add = (denominator: number, printed?: string) => {
    if (!(denominator >= 2 && denominator <= 100000)) return;
    const entry = found.get(denominator) ?? { count: 0 };
    found.set(denominator, { count: entry.count + 1, printed: entry.printed ?? printed });
  };
  for (const match of text.matchAll(/(?<![\d.:/])1\s*:\s*(\d{1,6})(?![\d.:])/g)) add(Number(match[1]));
  // PDF text often uses typographic marks for feet and inches; they are read as ' and ".
  const plain = text.replace(/[\u2033\u201C\u201D]/g, '"').replace(/[\u2032\u2018\u2019]/g, "'");
  for (const match of plain.matchAll(IMPERIAL_SCALE)) { const ratio = parseImperialScale(match[0]); if (ratio !== null && Number.isInteger(ratio)) add(ratio, match[0].trim()); }
  return [...found].map(([denominator, entry]) => (entry.printed ? { denominator, count: entry.count, printed: entry.printed } : { denominator, count: entry.count }))
    .sort((a, b) => b.count - a.count || a.denominator - b.denominator);
}

const named = (item: FoundScale) => item.printed ? `${item.printed} (1:${item.denominator})` : `1:${item.denominator}`;

/** The sentence that says what was found, or that nothing was, so the person knows where the number in the field came from. */
export function printedScaleFoundNote(found: readonly FoundScale[], fieldFilled = true): string {
  if (!found.length) return "No scale text was found on this sheet. Type the ratio printed on the drawing.";
  const [first, ...others] = found;
  const list = found.map(named);
  // #259: with more than one printed scale nothing is put in the field, so the note must not say the field has a number.
  if (!fieldFilled)
    return `Scale text found on this sheet: ${list.join(", ")}. Nothing is in the field yet: pick the scale of the view you are about to measure, or type the ratio printed on the drawing.`;
  return others.length
    ? `Scale text found on this sheet: ${list.join(", ")}. The field has ${named(first!)}, the one printed most; check it against the drawing.`
    : `Scale text found on this sheet: ${named(first!)}. It is in the field; check it against the drawing, then apply it.`;
}

/** Reads the text of one sheet of a PDF drawing and returns the scales printed on it. Throws when the PDF cannot be read. */
export async function readSheetScales(binary: Pick<PlanBinary, "bytes" | "kind">, sheetIndex: number): Promise<FoundScale[]> {
  if (binary.kind !== "pdf") return [];
  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.mjs?url"),
  ]);
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({
    data: Uint8Array.from(binary.bytes),
    wasmUrl: new URL("/pdfjs/wasm/", location.href).href,
    standardFontDataUrl: new URL("/pdfjs/standard_fonts/", location.href).href,
  });
  try {
    const doc = await task.promise;
    if (sheetIndex < 0 || sheetIndex >= doc.numPages) return [];
    const page = await doc.getPage(sheetIndex + 1);
    const content = await page.getTextContent();
    const text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
    page.cleanup();
    return printedScalesIn(text);
  } finally {
    await task.destroy();
  }
}

export type PrintedDimensionText = Readonly<{
  text: string;
  mm: number;
  x: number;
  y: number;
  vertical: boolean;
}>;

export type PrintedScaleCrossCheck = Readonly<{
  status: "confirmed" | "warning";
  printedText: string;
  printedMm: number;
  measuredM: number;
  diffPercent: number;
  suggestedDenominator: number | null;
  message: string;
}>;

const STANDARD_SCALE_DENOMS = [10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 1000] as const;

/**
 * #208: Cross-checks a locked printed scale (`metresPerUnit`, where PDF units are 1/72 in points)
 * against a real dimension string and its vector dimension line on the same PDF sheet.
 */
export function crossCheckPrintedScale(
  dimTexts: readonly PrintedDimensionText[],
  lines: ArrayLike<number>,
  metresPerUnit: number,
  candidateScales: readonly FoundScale[] = [],
): PrintedScaleCrossCheck | null {
  if (!(metresPerUnit > 0) || !Number.isFinite(metresPerUnit) || dimTexts.length === 0 || lines.length < 4) {
    return null;
  }

  // Partition vector segments into clean horizontal and vertical lines (viewport points).
  type Seg = { x1: number; y1: number; x2: number; y2: number; len: number };
  const horiz: Seg[] = [];
  const vert: Seg[] = [];
  for (let i = 0; i + 3 < lines.length; i += 4) {
    const x1 = lines[i]!, y1 = lines[i + 1]!, x2 = lines[i + 2]!, y2 = lines[i + 3]!;
    const dx = Math.abs(x2 - x1);
    const dy = Math.abs(y2 - y1);
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 4) continue;
    if (dy <= 1.5 && dx >= 4) horiz.push({ x1, y1, x2, y2, len });
    else if (dx <= 1.5 && dy >= 4) vert.push({ x1, y1, x2, y2, len });
  }

  const clipSpanWithWitnessTicks = (seg: Seg, isHoriz: boolean): number => {
    const minEnd = isHoriz ? Math.min(seg.x1, seg.x2) : Math.min(seg.y1, seg.y2);
    const maxEnd = isHoriz ? Math.max(seg.x1, seg.x2) : Math.max(seg.y1, seg.y2);
    const linePos = isHoriz ? (seg.y1 + seg.y2) / 2 : (seg.x1 + seg.x2) / 2;
    const crossList = isHoriz ? vert : horiz;
    const ticks: number[] = [];
    for (const c of crossList) {
      if (c.len < 4) continue;
      const cMin = isHoriz ? Math.min(c.y1, c.y2) : Math.min(c.x1, c.x2);
      const cMax = isHoriz ? Math.max(c.y1, c.y2) : Math.max(c.x1, c.x2);
      if (cMin > linePos + 3 || cMax < linePos - 3) continue;
      const pos = isHoriz ? (c.x1 + c.x2) / 2 : (c.y1 + c.y2) / 2;
      if (pos >= minEnd - 2 && pos <= maxEnd + 2) ticks.push(pos);
    }
    if (ticks.length < 2) return seg.len;
    ticks.sort((a, b) => a - b);
    const leftTrim = ticks[0]! - minEnd;
    const rightTrim = maxEnd - ticks[ticks.length - 1]!;
    // Only apply witness clipping when the outermost ticks sit near the line ends (typical CAD overhang <= 18 pt).
    const start = leftTrim >= 0 && leftTrim <= 18 ? ticks[0]! : minEnd;
    const end = rightTrim >= 0 && rightTrim <= 18 ? ticks[ticks.length - 1]! : maxEnd;
    return end - start > 20 ? end - start : seg.len;
  };

  // Prefer larger overall dimensions (e.g. 14510, 8410) over small internal dimensions.
  const orderedDims = [...dimTexts]
    .filter((d) => d.mm >= 1000 && d.mm <= 60000)
    .sort((a, b) => b.mm - a.mm);

  const activeDenom = (metresPerUnit * 72) / 0.0254;
  const plausibleDenoms = [...new Set([
    Math.round(activeDenom),
    ...candidateScales.map((s) => s.denominator),
    ...STANDARD_SCALE_DENOMS,
  ])].filter((d) => d >= 5 && d <= 2000);

  let best: {
    dim: PrintedDimensionText;
    spanPt: number;
    measuredM: number;
    diffPct: number;
    matchedAnyScale: boolean;
    matchedActive: boolean;
    score: number;
  } | null = null;

  for (const dim of orderedDims) {
    const primary = dim.vertical ? vert : horiz;
    for (const seg of primary) {
      if (seg.len < 40) continue;
      const segMin = dim.vertical ? Math.min(seg.y1, seg.y2) : Math.min(seg.x1, seg.x2);
      const segMax = dim.vertical ? Math.max(seg.y1, seg.y2) : Math.max(seg.x1, seg.x2);
      const segPos = dim.vertical ? (seg.x1 + seg.x2) / 2 : (seg.y1 + seg.y2) / 2;
      const textAlong = dim.vertical ? dim.y : dim.x;
      const textPerp = dim.vertical ? dim.x : dim.y;
      const perpDist = Math.abs(segPos - textPerp);
      if (perpDist > 26) continue;
      if (textAlong < segMin || textAlong > segMax) continue;
      const mid = (segMin + segMax) / 2;
      const centerOffsetRatio = Math.abs(textAlong - mid) / seg.len;
      if (centerOffsetRatio > 0.35) continue;

      const spanPt = clipSpanWithWitnessTicks(seg, !dim.vertical);
      const printedM = dim.mm / 1000;
      const measuredM = spanPt * metresPerUnit;
      const diffPct = ((measuredM - printedM) / printedM) * 100;
      const matchedActive = Math.abs(diffPct) <= 4;

      // Does this vector line correspond to ANY realistic architectural scale on this drawing?
      const impliedDenom = printedM / (spanPt * (0.0254 / 72));
      const matchedAnyScale = plausibleDenoms.some((d) => Math.abs(impliedDenom - d) / d <= 0.04);
      if (!matchedActive && !matchedAnyScale) continue;

      // Prefer overall dimensions (larger printed mm), centred text, and witness-tight match.
      const score =
        dim.mm +
        (matchedActive ? 20000 : 10000) -
        perpDist * 40 -
        centerOffsetRatio * 5000;
      if (!best || score > best.score) {
        best = { dim, spanPt, measuredM, diffPct, matchedAnyScale, matchedActive, score };
      }
    }
  }

  if (!best) return null;

  const { dim, spanPt, measuredM, diffPct, matchedActive } = best;
  const printedM = dim.mm / 1000;
  if (matchedActive) {
    return {
      status: "confirmed",
      printedText: dim.text,
      printedMm: dim.mm,
      measuredM,
      diffPercent: diffPct,
      suggestedDenominator: null,
      message: `${dim.text} printed, ${measuredM.toFixed(1)} m measured: scale confirmed`,
    };
  }

  const impliedDenom = printedM / (spanPt * (0.0254 / 72));
  const pool = [...candidateScales.map((s) => s.denominator), ...STANDARD_SCALE_DENOMS];
  let suggestedDenominator: number | null = null;
  let bestDelta = Infinity;
  for (const denom of pool) {
    const delta = Math.abs(impliedDenom - denom) / denom;
    if (delta <= 0.05 && delta < bestDelta) {
      bestDelta = delta;
      suggestedDenominator = denom;
    }
  }
  const sign = diffPct >= 0 ? "+" : "−";
  const pctStr = `${sign}${Math.abs(diffPct).toFixed(0)}%`;
  const hint = suggestedDenominator
    ? ` — try 1:${suggestedDenominator} or calibrate two points on a known dimension.`
    : " — check the printed ratio or calibrate two points on a known dimension.";

  return {
    status: "warning",
    printedText: dim.text,
    printedMm: dim.mm,
    measuredM,
    diffPercent: diffPct,
    suggestedDenominator,
    message: `Scale warning: ${dim.text} printed, ${measuredM.toFixed(1)} m measured (${pctStr} off)${hint}`,
  };
}

/** Reads dimension strings and vector linework on one PDF sheet to cross-check a locked scale (#208). */
export async function verifySheetScaleAgainstDimensions(
  binary: Pick<PlanBinary, "bytes" | "kind">,
  sheetIndex: number,
  metresPerUnit: number,
  candidateScales: readonly FoundScale[] = [],
): Promise<PrintedScaleCrossCheck | null> {
  if (binary.kind !== "pdf" || !(metresPerUnit > 0)) return null;
  const [pdfjs, workerMod] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    typeof window !== "undefined"
      ? import("pdfjs-dist/legacy/build/pdf.worker.mjs?url").catch(() => null)
      : Promise.resolve(null),
  ]);
  if (workerMod && "default" in workerMod && typeof workerMod.default === "string") {
    pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
  }
  const task = pdfjs.getDocument({
    data: Uint8Array.from(binary.bytes),
    ...(typeof location !== "undefined"
      ? {
          wasmUrl: new URL("/pdfjs/wasm/", location.href).href,
          standardFontDataUrl: new URL("/pdfjs/standard_fonts/", location.href).href,
        }
      : { useWorkerFetch: false, isEvalSupported: false }),
  });
  try {
    const doc = await task.promise;
    if (sheetIndex < 0 || sheetIndex >= doc.numPages) return null;
    const page = await doc.getPage(sheetIndex + 1);
    const vp = page.getViewport({ scale: 1 });
    const [linework, content] = await Promise.all([
      extractPdfLinework(page, pdfjs),
      page.getTextContent(),
    ]);
    const dimTexts: PrintedDimensionText[] = [];
    for (const raw of content.items) {
      if (!("str" in raw) || typeof raw.str !== "string") continue;
      const trimmed = raw.str.trim();
      const match = trimmed.match(/^(\d{4,5})$/);
      if (!match) continue;
      const mm = Number(match[1]);
      if (!Number.isFinite(mm) || mm < 1000 || mm > 60000) continue;
      // Ignore years (1990–2039) that often appear in title blocks & dates.
      if (mm >= 1990 && mm <= 2039) continue;
      const tr = raw.transform as number[];
      const x = vp.transform[0]! * tr[4]! + vp.transform[2]! * tr[5]! + vp.transform[4]!;
      const y = vp.transform[1]! * tr[4]! + vp.transform[3]! * tr[5]! + vp.transform[5]!;
      const vertical = Math.abs(tr[1]!) > Math.abs(tr[0]!);
      dimTexts.push({ text: trimmed, mm, x, y, vertical });
    }
    page.cleanup();
    return crossCheckPrintedScale(dimTexts, linework.lines, metresPerUnit, candidateScales);
  } finally {
    await task.destroy();
  }
}
