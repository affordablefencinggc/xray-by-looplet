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

/**
 * A dashed or dotted line is stored as many tiny strokes. The line the user drew
 * is the whole stretch, so consecutive pieces that continue in the same direction
 * are joined into one segment; a corner, or a piece that doubles back, starts a
 * new one. Dash ends are then not offered as snap points.
 */
export function joinCollinear(flat: ArrayLike<number>): number[] {
  const out: number[] = [];
  let sx = 0, sy = 0, ex = 0, ey = 0, open = false;
  const flush = () => { if (open) out.push(sx, sy, ex, ey); };
  for (let i = 0; i + 3 < flat.length; i += 4) {
    const ax = flat[i], ay = flat[i + 1], bx = flat[i + 2], by = flat[i + 3];
    if (open) {
      const dx = ex - sx, dy = ey - sy;
      const length = Math.hypot(dx, dy);
      if (length > 0) {
        const ahead = (bx - ex) * dx + (by - ey) * dy >= 0 && (ax - sx) * dx + (ay - sy) * dy >= 0;
        const offA = Math.abs((ax - sx) * dy - (ay - sy) * dx) / length;
        const offB = Math.abs((bx - sx) * dy - (by - sy) * dx) / length;
        if (ahead && offA < JOIN_TOLERANCE && offB < JOIN_TOLERANCE) { ex = bx; ey = by; continue; }
      }
      flush();
    }
    sx = ax; sy = ay; ex = bx; ey = by; open = true;
  }
  flush();
  return out;
}

export function lineworkFromOperatorList(
  list: PdfOperatorList,
  ops: PdfOpTable,
  draw: PdfDrawOps,
  viewportTransform: Matrix,
): Linework {
  const lines: number[] = [];
  const points: number[] = [];
  let truncated = false;
  let ctm: Matrix = IDENTITY;
  const stack: Matrix[] = [];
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
    if (fn !== ops.constructPath) continue;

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
    const pathLines: number[] = [];
    const segment = (x: number, y: number) => {
      const [ax, ay] = map(cx, cy);
      const [bx, by] = map(x, y);
      pathLines.push(ax, ay, bx, by);
    };
    for (let k = 0; k < data.length;) {
      const code = data[k];
      if (code === draw.moveTo) {
        cx = sx = data[k + 1]; cy = sy = data[k + 2]; open = true; k += 3;
      } else if (code === draw.lineTo) {
        if (open) segment(data[k + 1], data[k + 2]);
        cx = data[k + 1]; cy = data[k + 2]; k += 3;
      } else if (code === draw.curveTo) {
        if (open) points.push(...map(cx, cy), ...map(data[k + 5], data[k + 6]));
        cx = data[k + 5]; cy = data[k + 6]; k += 7;
      } else if (code === draw.quadraticCurveTo) {
        if (open) points.push(...map(cx, cy), ...map(data[k + 3], data[k + 4]));
        cx = data[k + 3]; cy = data[k + 4]; k += 5;
      } else if (code === draw.closePath) {
        if (open && (cx !== sx || cy !== sy)) segment(sx, sy);
        cx = sx; cy = sy; k += 1;
      } else {
        break; // an operator this build does not know: stop rather than misread coordinates
      }
    }
    if (closes && open && (cx !== sx || cy !== sy)) segment(sx, sy);
    for (const v of pathLines) lines.push(v);
    if (lines.length / 4 > 2_000_000) { truncated = true; break; }
  }
  // Dashes are usually separate paths, so join across the page in drawing order.
  return sanitizeLinework({ lines: joinCollinear(lines), points, truncated });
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

export async function extractPdfLinework(page: PdfPageLike, pdfjs: PdfJsLike): Promise<Linework> {
  const { ops, draw } = opTables(pdfjs);
  const viewport = page.getViewport({ scale: 1 });
  const transform = asMatrix(viewport.transform);
  if (!transform) return { lines: [], points: [], truncated: false };
  return lineworkFromOperatorList(await page.getOperatorList(), ops, draw, transform);
}
