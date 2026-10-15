/**
 * The PDF "view" the engine draws for a CAD source (engine viewpdf.py).
 *
 * A DXF has no pages, so the engine draws its model space onto one PDF sheet
 * and hands back this map: the sheet's exact scale and, for every top-level
 * entity, the box it was drawn in. The studio uses it to show and measure the
 * sheet and to ring the entities a quantity cites.
 *
 * Boxes are PDF points, top-left origin, y down — the viewer's own space.
 */

export type ViewPage = {
  n: number;
  widthPt: number;
  heightPt: number;
  /** Print ratio the converter chose, e.g. "1:20"; null when no unit is known. */
  ratio: string | null;
  /** Real-world millimetres per PDF point; null when the drawing unit is unknown. */
  mmPerPt: number | null;
  unit: string;
  unitBasis: string;
  unitVerified: boolean;
  unitMismatch: boolean;
};

export type ViewMap = {
  kind: string;
  source: string;
  pages: ViewPage[];
  /** CAD entity handle -> [x0, y0, x1, y1] on page 1. */
  handles: Record<string, [number, number, number, number]>;
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function finite(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function parseViewMap(raw: unknown): ViewMap | null {
  if (!isRecord(raw) || raw.schema !== "xray.view-map/v1") return null;
  const pages: ViewPage[] = Array.isArray(raw.pages)
    ? raw.pages.flatMap((p) => {
        if (!isRecord(p)) return [];
        const n = finite(p.n);
        const widthPt = finite(p.widthPt);
        const heightPt = finite(p.heightPt);
        if (n === null || widthPt === null || heightPt === null) return [];
        const mmPerPt = finite(p.mmPerPt);
        return [
          {
            n,
            widthPt,
            heightPt,
            ratio: typeof p.ratio === "string" ? p.ratio : null,
            mmPerPt: mmPerPt !== null && mmPerPt > 0 ? mmPerPt : null,
            unit: typeof p.unit === "string" ? p.unit : "",
            unitBasis: typeof p.unitBasis === "string" ? p.unitBasis : "",
            unitVerified: p.unitVerified === true,
            unitMismatch: p.unitMismatch === true,
          },
        ];
      })
    : [];
  if (pages.length === 0) return null;
  const handles: ViewMap["handles"] = {};
  if (isRecord(raw.handles)) {
    for (const [id, box] of Object.entries(raw.handles)) {
      if (!Array.isArray(box) || box.length < 4) continue;
      const [x0, y0, x1, y1] = box.map(finite);
      if (x0 === null || y0 === null || x1 === null || y1 === null) continue;
      handles[id] = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
    }
  }
  return {
    kind: typeof raw.kind === "string" ? raw.kind : "cad",
    source: typeof raw.source === "string" ? raw.source : "",
    pages,
    handles,
  };
}

/**
 * Box for a cited CAD id. A nested placement is an INSERT chain ("9B/AC") and
 * the sheet only boxes top-level entities, so a chain falls back to its root.
 */
export function handleBox(map: ViewMap, id: string): [number, number, number, number] | null {
  const direct = map.handles[id];
  if (direct) return direct;
  const root = id.split("/")[0];
  return root && root !== id ? (map.handles[root] ?? null) : null;
}
