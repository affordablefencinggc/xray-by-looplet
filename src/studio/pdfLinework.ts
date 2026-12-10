import { sanitizeLinework, type Linework } from "./linework.ts";

/**
 * The vector linework of one PDF page, in the page's source units (points, top
 * left origin, y down, rotation applied) so a snapped point is stored exactly
 * like any other measurement point on that page.
 *
 * Only stroked paths count: a filled shape, a clip or a glyph outline is not a
 * line the user drew, and offering it would fill the sheet with snap points. A
 * curve keeps its two true ends. A scanned page simply has no paths.
 */

export type Matrix = readonly [number, number, number, number, number, number];

/** The operator numbers of the pdf.js build in use; passed in so this stays pure. */
export type PdfOpTable = {
  save: number;
  restore: number;
  transform: number;
  constructPath: number;
  paintFormXObjectBegin: number;
  paintFormXObjectEnd: number;
  beginMarkedContent: number;
  beginMarkedContentProps: number;
  endMarkedContent: number;
  /** Paint operators that stroke the path (stroke, closeStroke, fillStroke, ...). */
  strokes: ReadonlySet<number>;
  /** Paint operators that stroke and close the path. */
  closesAndStrokes: ReadonlySet<number>;
};

export type PdfDrawOps = {
  moveTo: number;
  lineTo: number;
  curveTo: number;
  quadraticCurveTo: number;
  closePath: number;
};

/** Decides whether an optional-content group or membership dictionary is shown. */
export type OptionalContentVisibility = { isVisible(group: unknown): boolean };

export type PdfOperatorList = {
  fnArray: ArrayLike<number>;
  argsArray: ArrayLike<unknown>;
};

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** `first` applied, then `second` (PDF row-vector convention). */
export function multiply(first: Matrix, second: Matrix): Matrix {
  const [a1, b1, c1, d1, e1, f1] = first;
  const [a2, b2, c2, d2, e2, f2] = second;
  return [
    a1 * a2 + b1 * c2, a1 * b2 + b1 * d2,
    c1 * a2 + d1 * c2, c1 * b2 + d1 * d2,
    e1 * a2 + f1 * c2 + e2, e1 * b2 + f1 * d2 + f2,
  ];
}

function asMatrix(value: unknown): Matrix | null {
  if (!value || typeof value !== "object" || (value as ArrayLike<number>).length < 6) return null;
  const m = Array.from(value as ArrayLike<number>).slice(0, 6);
  return m.every(Number.isFinite) ? (m as unknown as Matrix) : null;
}

function pathData(value: unknown): ArrayLike<number> | null {
  if (!value || typeof value !== "object") return null;
  const list = value as ArrayLike<unknown>;
  // pdf.js wraps the typed array in a one element array.
  const first = list[0];
  if (first && typeof first === "object") return first as ArrayLike<number>;
  return list as ArrayLike<number>;
}

const MAX_OPERATORS = 6_000_000;
const JOIN_TOLERANCE = 0.02;
/** A dash and the gap after it are short. Longer pieces are separate drawn lines. */
export const DASH_MAX = 24;
const TANGENT_BREAK_DEG = 0.5;

/**
 * A dashed or dotted line is stored as many short strokes. The line the user drew
 * is the whole stretch, so consecutive pieces that are each short, separated by a
 * short gap, collinear and moving the same way are joined into one segment. A
 * corner, a long piece, a reversal or a real opening (two walls with a door between
 * them) starts a new one, so wall ends and openings stay snappable.
 */
export function joinCollinear(flat: ArrayLike<number>, maxDash = DASH_MAX): number[] {
  const out: number[] = [];
  let sx = 0, sy = 0, ex = 0, ey = 0, lastLen = 0, open = false;
  const flush = () => { if (open) out.push(sx, sy, ex, ey); };
  for (let i = 0; i + 3 < flat.length; i += 4) {
    const ax = flat[i], ay = flat[i + 1], bx = flat[i + 2], by = flat[i + 3];
    const piece = Math.hypot(bx - ax, by - ay);
    if (open) {
      const dx = ex - sx, dy = ey - sy;
      const length = Math.hypot(dx, dy);
      const gap = Math.hypot(ax - ex, ay - ey);
      if (length > 0 && piece <= maxDash && lastLen <= maxDash && gap <= maxDash) {
        const forward = (ax - ex) * dx + (ay - ey) * dy >= -1e-9 && (bx - ax) * dx + (by - ay) * dy > 0;
        const offA = Math.abs((ax - sx) * dy - (ay - sy) * dx) / length;
        const offB = Math.abs((bx - sx) * dy - (by - sy) * dx) / length;
        if (forward && offA < JOIN_TOLERANCE && offB < JOIN_TOLERANCE) { ex = bx; ey = by; lastLen = piece; continue; }
      }
      flush();
    }
    sx = ax; sy = ay; ex = bx; ey = by; lastLen = piece; open = true;
  }
  flush();
  return out;
}

function turnDeg(ax: number, ay: number, bx: number, by: number): number {
  const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)))) * 180) / Math.PI;
}

export function lineworkFromOperatorList(
  list: PdfOperatorList,
  ops: PdfOpTable,
  draw: PdfDrawOps,
  viewportTransform: Matrix,
  optionalContent: OptionalContentVisibility | null = null,
): Linework {
  const lines: number[] = [];
  const curveLines: number[] = [];
  const points: number[] = [];
  let truncated = false;
  let ctm: Matrix = IDENTITY;
  const stack: Matrix[] = [];
  // One entry per open marked-content section; content is hidden if any is hidden.
  const hidden: boolean[] = [];
  let hiddenDepth = 0;
  const total = Math.min(list.fnArray.length, MAX_OPERATORS);
  if (list.fnArray.length > MAX_OPERATORS) truncated = true;

  for (let i = 0; i < total; i += 1) {
    const fn = list.fnArray[i];
    if (fn === ops.save) { stack.push(ctm); continue; }
    if (fn === ops.restore) { ctm = stack.pop() ?? IDENTITY; continue; }
    if (fn === ops.transform) {
      const m = asMatrix(list.argsArray[i]);
      if (m) ctm = multiply(m, ctm);
      continue;
    }
    if (fn === ops.paintFormXObjectBegin) {
      stack.push(ctm);
      const args = list.argsArray[i] as unknown[] | null;
      const m = args ? asMatrix(args[0]) : null;
      if (m) ctm = multiply(m, ctm);
      continue;
    }
    if (fn === ops.paintFormXObjectEnd) { ctm = stack.pop() ?? IDENTITY; continue; }
    if (fn === ops.beginMarkedContent || fn === ops.beginMarkedContentProps) {
      let shown = true;
      if (fn === ops.beginMarkedContentProps && optionalContent) {
        const args = list.argsArray[i] as unknown[] | null;
        if (args && args[0] === "OC") {
          try { shown = optionalContent.isVisible(args[1]); } catch { shown = true; }
        }
      }
      hidden.push(!shown);
      if (!shown) hiddenDepth += 1;
      continue;
    }
    if (fn === ops.endMarkedContent) {
      if (hidden.pop()) hiddenDepth -= 1;
      continue;
    }
    if (fn !== ops.constructPath) continue;
    if (hiddenDepth > 0) continue; // a layer that is switched off is not on the sheet

    const args = list.argsArray[i] as unknown[] | null;
    if (!args || !ops.strokes.has(args[0] as number)) continue;
    const data = pathData(args[1]);
    if (!data) continue;
    const toPage = multiply(ctm, viewportTransform);
    const map = (x: number, y: number): [number, number] => [
      toPage[0] * x + toPage[2] * y + toPage[4],
      toPage[1] * x + toPage[3] * y + toPage[5],
    ];
    const closes = ops.closesAndStrokes.has(args[0] as number);

    let cx = 0, cy = 0, sx = 0, sy = 0, open = false;
    let tangent: [number, number] | null = null; // outgoing tangent of the previous curve piece
    const endRun = () => { if (tangent) { points.push(...map(cx, cy)); tangent = null; } };
    const pathLines: number[] = [];
    const segment = (x: number, y: number) => {
      const [ax, ay] = map(cx, cy);
      const [bx, by] = map(x, y);
      pathLines.push(ax, ay, bx, by);
    };
    for (let k = 0; k < data.length;) {
      const code = data[k];
      if (code === draw.moveTo) {
        endRun();
        cx = sx = data[k + 1]; cy = sy = data[k + 2]; open = true; k += 3;
      } else if (code === draw.lineTo) {
        endRun();
        if (open) segment(data[k + 1], data[k + 2]);
        cx = data[k + 1]; cy = data[k + 2]; k += 3;
      } else if (code === draw.curveTo || code === draw.quadraticCurveTo) {
        const cubic = code === draw.curveTo;
        const fx = data[k + 1], fy = data[k + 2];
        const lx = cubic ? data[k + 3] : data[k + 1], ly = cubic ? data[k + 4] : data[k + 2];
        const ex = cubic ? data[k + 5] : data[k + 3], ey = cubic ? data[k + 6] : data[k + 4];
        if (open) {
          // Only the true ends of a curve, and a joint where the direction really changes.
          if (!tangent || turnDeg(tangent[0], tangent[1], fx - cx, fy - cy) > TANGENT_BREAK_DEG) points.push(...map(cx, cy));
          tangent = [ex - lx, ey - ly];
          // #223: Flatten Bezier curves into dedicated curve-edge chords so circle/arc tools snap cleanly
          // to drawn circle and arc circumferences without adding false endpoint snaps along the curve.
          const CHORDS = 24;
          let [px, py] = map(cx, cy);
          for (let step = 1; step <= CHORDS; step += 1) {
            const t = step / CHORDS;
            const u = 1 - t;
            let qx: number, qy: number;
            if (cubic) {
              qx = u * u * u * cx + 3 * u * u * t * fx + 3 * u * t * t * lx + t * t * t * ex;
              qy = u * u * u * cy + 3 * u * u * t * fy + 3 * u * t * t * ly + t * t * t * ey;
            } else {
              qx = u * u * cx + 2 * u * t * fx + t * t * ex;
              qy = u * u * cy + 2 * u * t * fy + t * t * ey;
            }
            const [nx, ny] = map(qx, qy);
            if (curveLines.length / 4 < 2_000_000) curveLines.push(px, py, nx, ny);
            else truncated = true;
            px = nx;
            py = ny;
          }
        }
        cx = ex; cy = ey; k += cubic ? 7 : 5;
      } else if (code === draw.closePath) {
        endRun();
        if (open && (cx !== sx || cy !== sy)) segment(sx, sy);
        cx = sx; cy = sy; k += 1;
      } else {
        break; // an operator this build does not know: stop rather than misread coordinates
      }
    }
    endRun();
    if (closes && open && (cx !== sx || cy !== sy)) segment(sx, sy);
    for (const v of pathLines) lines.push(v);
    if (lines.length / 4 > 2_000_000) { truncated = true; break; }
  }
  // Dashes are usually separate paths, so join across the page in drawing order.
  return sanitizeLinework({ lines: joinCollinear(lines), points, curveLines, truncated });
}

/** The pdf.js namespace members this module needs (kept loose so tests can
 * pass the real module and a fake alike). */
export type PdfJsLike = {
  OPS: Record<string, number>;
  /** Not exported by every pdf.js build; the codes below are its stable values. */
  DrawOPS?: Record<string, number>;
};

export const DEFAULT_DRAW_OPS: PdfDrawOps = { moveTo: 0, lineTo: 1, curveTo: 2, quadraticCurveTo: 3, closePath: 4 };

export function opTables(pdfjs: PdfJsLike): { ops: PdfOpTable; draw: PdfDrawOps } {
  const o = pdfjs.OPS, d = pdfjs.DrawOPS ?? DEFAULT_DRAW_OPS;
  return {
    ops: {
      save: o.save, restore: o.restore, transform: o.transform, constructPath: o.constructPath,
      paintFormXObjectBegin: o.paintFormXObjectBegin, paintFormXObjectEnd: o.paintFormXObjectEnd,
      beginMarkedContent: o.beginMarkedContent, beginMarkedContentProps: o.beginMarkedContentProps, endMarkedContent: o.endMarkedContent,
      strokes: new Set([o.stroke, o.closeStroke, o.fillStroke, o.eoFillStroke, o.closeFillStroke, o.closeEOFillStroke]),
      closesAndStrokes: new Set([o.closeStroke, o.closeFillStroke, o.closeEOFillStroke]),
    },
    draw: { moveTo: d.moveTo, lineTo: d.lineTo, curveTo: d.curveTo, quadraticCurveTo: d.quadraticCurveTo, closePath: d.closePath },
  };
}

export type PdfPageLike = {
  getViewport(options: { scale: number }): { transform: number[] };
  getOperatorList(): Promise<PdfOperatorList>;
};

export async function extractPdfLinework(
  page: PdfPageLike,
  pdfjs: PdfJsLike,
  optionalContent: OptionalContentVisibility | null = null,
): Promise<Linework> {
  const { ops, draw } = opTables(pdfjs);
  const viewport = page.getViewport({ scale: 1 });
  const transform = asMatrix(viewport.transform);
  if (!transform) return { lines: [], points: [], truncated: false };
  return lineworkFromOperatorList(await page.getOperatorList(), ops, draw, transform, optionalContent);
}
