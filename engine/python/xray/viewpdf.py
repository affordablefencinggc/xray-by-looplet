"""viewpdf.py — a vector PDF *view* of a CAD source.

A DXF has no pages, so the studio cannot show it, measure on it or point at the
evidence behind a quantity. This module draws the model space onto one PDF page
so the same viewer, measuring tools and evidence highlights that work on a
PDF plan work on CAD too.

The PDF is a view, never a source of numbers. Quantities keep coming from the
native file (exact block counts, the drawing's own dimension values); nothing
here measures anything. What the conversion adds is geometry the viewer needs:

  * an EXACT page scale. The converter picks a standard print ratio and knows
    the drawing unit, so it states real-world mm per PDF point rather than
    guessing. When the unit cannot be resolved the scale is null — the user
    calibrates by hand — never a silent assumption.
  * a handle -> box map. Evidence in a CAD takeoff is an entity handle (an
    INSERT chain, a LINE, a DIMENSION). The map says where on the page each
    top-level entity was drawn so the evidence can be ringed on the sheet.

Only pinned dependencies are used (ezdxf, pikepdf). Output is deterministic:
the same file produces the same bytes and the same map.
"""
from __future__ import annotations

import math
from pathlib import Path

SCHEMA = "xray.view-map/v1"
MM_PER_PT = 25.4 / 72.0

# mm per drawing unit, keyed by the unit names sources.dxf.resolve_units emits.
UNIT_MM = {
    "um": 0.001, "mm": 1.0, "cm": 10.0, "dm": 100.0, "m": 1000.0,
    "in": 25.4, "ft": 304.8, "yd": 914.4,
}

# Standard print ratios, ascending. Starts at 1:5 so one PDF point is never
# finer than 1 mm of real world (the viewer's supported scale range).
RATIOS = (5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000)
# Landscape paper in mm, ascending (a portrait sheet is the transpose).
PAPERS = (("A4", 297, 210), ("A3", 420, 297), ("A2", 594, 420), ("A1", 841, 594))
MARGIN_MM = 15.0
MAX_PAGE_PT = 14400.0   # PDF's practical page limit (200 in)
MAX_ENTITIES_BOXED = 200_000
MAX_LINEWORK_SEGMENTS = 150_000   # straight segments offered for snapping
# A dash is short and its gap is short. Pieces longer than this, or separated by
# more than this (page points), are separate drawn lines, never one dashed line.
DASH_MAX_PT = 24.0
# Fill hatches and images are not lines the drafter drew; they carry no snap points.
NO_LINEWORK_TYPES = frozenset({"HATCH", "IMAGE", "WIPEOUT", "MESH"})
TANGENT_BREAK_DEG = 0.5


class ViewError(ValueError):
    """The CAD file has nothing drawable, so no view can be made."""


def _luminance(r: float, g: float, b: float) -> float:
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _stroke_rgb(color: str) -> tuple[float, float, float]:
    """RGB for a '#rrggbb[aa]' colour, darkened if it would vanish on white.

    CAD colours are chosen for a black background: yellow and white are common
    and unreadable on the white page this view draws on.
    """
    c = color.lstrip("#")
    r, g, b = (int(c[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    if _luminance(r, g, b) > 0.7:
        r, g, b = r * 0.55, g * 0.55, b * 0.55
    return r, g, b


def _choose_page(width_mm: float, height_mm: float):
    """Smallest standard ratio, then smallest paper, that fits the drawing.

    Returns (ratio, page_w_mm, page_h_mm).
    """
    for ratio in RATIOS:
        need_w = width_mm / ratio + 2 * MARGIN_MM
        need_h = height_mm / ratio + 2 * MARGIN_MM
        for _name, pw, ph in PAPERS:
            for w, h in ((pw, ph), (ph, pw)):
                if need_w <= w and need_h <= h:
                    return ratio, float(w), float(h)
    ratio = RATIOS[-1]
    limit_mm = MAX_PAGE_PT * MM_PER_PT
    while (width_mm / ratio + 2 * MARGIN_MM > limit_mm
           or height_mm / ratio + 2 * MARGIN_MM > limit_mm):
        ratio *= 2
    return ratio, width_mm / ratio + 2 * MARGIN_MM, height_mm / ratio + 2 * MARGIN_MM


def _turn_deg(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Angle between two direction vectors, in degrees; 0 for a degenerate one."""
    la, lb = math.hypot(*a), math.hypot(*b)
    if la < 1e-12 or lb < 1e-12:
        return 0.0
    c = (a[0] * b[0] + a[1] * b[1]) / (la * lb)
    return math.degrees(math.acos(max(-1.0, min(1.0, c))))


class _PdfBackend:
    """An ezdxf drawing backend that writes PDF operators and records, per
    top-level entity, the page box its strokes cover."""

    def __init__(self, to_x, to_y, page_h_pt: float, flatten: float):
        self.ops: list[str] = []
        self.boxes: dict[str, list[float]] = {}
        self._tx, self._ty = to_x, to_y
        self._page_h = page_h_pt
        self._flatten = flatten
        self._stack: list[str | None] = []
        self._capture_lines = True
        # Snap geometry in page points, top-left origin (the same space as the
        # handle boxes): straight segments, and the ends of arcs and curves.
        self.lines: list[float] = []
        self.points: list[float] = []
        self.lines_truncated = False

    # -- BackendInterface (ezdxf calls these by name) --------------------------
    def configure(self, config): pass
    def set_background(self, color): pass
    def clear(self): self.ops.clear()
    def finalize(self): pass
    def draw_image(self, image_data, properties): pass

    def enter_entity(self, entity, properties):
        # Virtual children (an INSERT's contents, a DIMENSION's parts) have no
        # handle and nest inside their root, so the root owns every stroke.
        handle = None
        if not self._stack:
            handle = str(getattr(entity.dxf, "handle", "") or "") or None
            self._capture_lines = entity.dxftype() not in NO_LINEWORK_TYPES
        self._stack.append(handle)

    def exit_entity(self, entity):
        if self._stack:
            self._stack.pop()

    def draw_point(self, pos, properties):
        p = self._pt(pos)
        self.ops.append(f"{self._stroke(properties)} {p} m {p} l S")

    def draw_line(self, start, end, properties):
        self._segment(start, end)
        self.ops.append(f"{self._stroke(properties)} {self._pt(start)} m {self._pt(end)} l S")

    def draw_solid_lines(self, lines, properties):
        self._solid_run(lines)
        parts = [self._stroke(properties)]
        for a, b in lines:
            parts.append(f"{self._pt(a)} m {self._pt(b)} l S")
        self.ops.append(" ".join(parts))

    def draw_path(self, path, properties):
        self._record_path(path)
        body = self._path_ops(path)
        if body:
            self.ops.append(f"{self._stroke(properties)} {body} S")

    def draw_filled_paths(self, paths, properties):
        body = " ".join(filter(None, (self._path_ops(p, close=True) for p in paths)))
        if body:
            r, g, b = _stroke_rgb(properties.color)
            self.ops.append(f"{r:.3f} {g:.3f} {b:.3f} rg {body} f*")

    def draw_filled_polygon(self, points, properties):
        verts = list(points.vertices())
        if len(verts) < 2:
            return
        pts = [self._pt(v) for v in verts]
        r, g, b = _stroke_rgb(properties.color)
        self.ops.append(
            f"{r:.3f} {g:.3f} {b:.3f} rg {pts[0]} m "
            + " ".join(f"{p} l" for p in pts[1:]) + " h f")

    # -- helpers ---------------------------------------------------------------
    def _pt(self, v) -> str:
        x, y = self._tx(v.x), self._ty(v.y)
        self._touch(x, y)
        return f"{x:.3f} {y:.3f}"

    def _page(self, v) -> tuple[float, float]:
        return round(self._tx(v.x), 3), round(self._page_h - self._ty(v.y), 3)

    def _solid_run(self, lines) -> None:
        """A dashed linetype arrives as many short pieces. When consecutive pieces are
        short, collinear, moving the same way and separated by a short gap they are one
        dashed line and are joined; a corner, a long piece or a real opening starts a
        new segment. Dash ends are then not snap points."""
        if not self._capture_lines:
            return
        start = end = None
        last_len = 0.0
        for a, b in lines:
            ax, ay = self._tx(a.x), self._page_h - self._ty(a.y)
            bx, by = self._tx(b.x), self._page_h - self._ty(b.y)
            piece = math.hypot(bx - ax, by - ay)
            if start is not None:
                dx, dy = end[0] - start[0], end[1] - start[1]
                length = math.hypot(dx, dy)
                gap = math.hypot(ax - end[0], ay - end[1])
                if length > 0 and piece <= DASH_MAX_PT and last_len <= DASH_MAX_PT and gap <= DASH_MAX_PT:
                    forward = (ax - end[0]) * dx + (ay - end[1]) * dy >= -1e-9                         and (bx - ax) * dx + (by - ay) * dy > 0
                    off_a = abs((ax - start[0]) * dy - (ay - start[1]) * dx) / length
                    off_b = abs((bx - start[0]) * dy - (by - start[1]) * dx) / length
                    if forward and off_a < 0.02 and off_b < 0.02:
                        end = (bx, by)
                        last_len = piece
                        continue
                self._emit(start, end)
            start, end = (ax, ay), (bx, by)
            last_len = piece
        if start is not None:
            self._emit(start, end)

    def _emit(self, a, b) -> None:
        if len(self.lines) >= 4 * MAX_LINEWORK_SEGMENTS:
            self.lines_truncated = True
            return
        pa = (round(a[0], 3), round(a[1], 3))
        pb = (round(b[0], 3), round(b[1], 3))
        if pa != pb:
            self.lines.extend((*pa, *pb))

    def _segment(self, a, b) -> None:
        if len(self.lines) >= 4 * MAX_LINEWORK_SEGMENTS:
            self.lines_truncated = True
            return
        ax, ay = self._page(a)
        bx, by = self._page(b)
        if ax != bx or ay != by:
            self.lines.extend((ax, ay, bx, by))

    def _record_path(self, path) -> None:
        """Straight pieces become segments. A curve keeps its two true ends (and any
        joint where the tangent really changes, such as two arcs meeting at a vertex);
        the bezier pieces an arc is split into are not points of the drawing."""
        if not self._capture_lines:
            return
        from ezdxf.path import Command
        for sub in path.sub_paths():
            cursor = sub.start
            run_tangent = None          # outgoing tangent of the previous curve piece
            for cmd in sub.commands():
                if cmd.type == Command.LINE_TO:
                    if run_tangent is not None:
                        self._point(cursor)
                        run_tangent = None
                    self._segment(cursor, cmd.end)
                elif cmd.type in (Command.CURVE3_TO, Command.CURVE4_TO):
                    first = cmd.ctrl if cmd.type == Command.CURVE3_TO else cmd.ctrl1
                    last = cmd.ctrl if cmd.type == Command.CURVE3_TO else cmd.ctrl2
                    tan_in = (first.x - cursor.x, first.y - cursor.y)
                    if run_tangent is None:
                        self._point(cursor)
                    elif _turn_deg(run_tangent, tan_in) > TANGENT_BREAK_DEG:
                        self._point(cursor)
                    run_tangent = (cmd.end.x - last.x, cmd.end.y - last.y)
                else:
                    if run_tangent is not None:
                        self._point(cursor)
                        run_tangent = None
                cursor = cmd.end
            if run_tangent is not None:
                self._point(cursor)

    def _point(self, v) -> None:
        if len(self.points) >= 2 * MAX_LINEWORK_SEGMENTS:
            self.lines_truncated = True
            return
        self.points.extend(self._page(v))

    def _touch(self, x: float, y: float) -> None:
        handle = self._stack[0] if self._stack else None
        if handle is None:
            return
        # PDF is y-up; the viewer and the engine's boxes are top-left, y-down.
        ty = self._page_h - y
        box = self.boxes.get(handle)
        if box is None:
            if len(self.boxes) < MAX_ENTITIES_BOXED:
                self.boxes[handle] = [x, ty, x, ty]
            return
        if x < box[0]: box[0] = x
        if ty < box[1]: box[1] = ty
        if x > box[2]: box[2] = x
        if ty > box[3]: box[3] = ty

    @staticmethod
    def _stroke(props) -> str:
        r, g, b = _stroke_rgb(props.color)
        width_pt = max(float(props.lineweight or 0.25), 0.15) / MM_PER_PT
        return f"{r:.3f} {g:.3f} {b:.3f} RG {width_pt:.3f} w"

    def _path_ops(self, path, close: bool = False) -> str:
        out: list[str] = []
        for sub in path.sub_paths():
            pts = list(sub.flattening(self._flatten))
            if len(pts) < 2:
                continue
            out.append(f"{self._pt(pts[0])} m")
            out.extend(f"{self._pt(p)} l" for p in pts[1:])
            if close:
                out.append("h")
        return " ".join(out)


def convert_cad_to_view_pdf(src: str | Path, out_pdf: str | Path,
                            linework_out: dict | None = None) -> dict:
    """Write `out_pdf` (one page) for a DXF/DWG and return the view map.

    When `linework_out` is given it receives the drawing's snap geometry
    (`lines`, `points`, `truncated`) in the same page units as the map."""
    import pikepdf
    from ezdxf import bbox as ezbbox
    from ezdxf.addons.drawing import Frontend, RenderContext
    from ezdxf.addons.drawing.config import (
        BackgroundPolicy, ColorPolicy, Configuration,
    )

    from xray.sources.dxf import expand_inserts, open_cad_document, resolve_units

    p = Path(src)
    doc = open_cad_document(p)
    msp = doc.modelspace()

    extents = ezbbox.extents(msp, fast=True)
    if not extents.has_data:
        raise ViewError("the drawing has no geometry to draw")
    width = float(extents.size.x)
    height = float(extents.size.y)
    if not (width > 0 or height > 0) or width > 1e12 or height > 1e12:
        raise ViewError("the drawing extents are not usable")
    width = max(width, 1e-6)
    height = max(height, 1e-6)

    # The unit is resolved exactly as the takeoff does, so the view and the
    # quantities can never disagree about what a drawing unit is.
    all_blocks = {b.name: b for b in doc.blocks}
    named = {n: b for n, b in all_blocks.items() if not n.startswith("*")}
    symbols = expand_inserts(msp, all_blocks)
    units = resolve_units(doc, symbols, named)
    unit = units.get("resolved") or ""
    unit_mm = UNIT_MM.get(unit)

    if unit_mm:
        ratio, page_w_mm, page_h_mm = _choose_page(width * unit_mm, height * unit_mm)
        pt_per_unit = unit_mm / ratio / MM_PER_PT
        mm_per_pt: float | None = MM_PER_PT * ratio
        label: str | None = f"1:{ratio}"
    else:
        # No trustworthy unit: fit A3 landscape and state no scale at all.
        page_w_mm, page_h_mm = 420.0, 297.0
        fit = min((page_w_mm - 2 * MARGIN_MM) / width, (page_h_mm - 2 * MARGIN_MM) / height)
        pt_per_unit = fit / MM_PER_PT
        mm_per_pt = None
        ratio = None
        label = None

    page_w = page_w_mm / MM_PER_PT
    page_h = page_h_mm / MM_PER_PT
    ox = (page_w - width * pt_per_unit) / 2.0 - float(extents.extmin.x) * pt_per_unit
    oy = (page_h - height * pt_per_unit) / 2.0 - float(extents.extmin.y) * pt_per_unit

    backend = _PdfBackend(
        to_x=lambda x: x * pt_per_unit + ox,
        to_y=lambda y: y * pt_per_unit + oy,
        page_h_pt=page_h,
        flatten=max(width, height) / 20000.0,
    )
    config = Configuration(background_policy=BackgroundPolicy.WHITE,
                           color_policy=ColorPolicy.COLOR)
    import random
    random.seed(0x58524159)  # ezdxf jiggles hatch patterns with an unseeded random()
    Frontend(RenderContext(doc), backend, config=config).draw_layout(msp, finalize=True)
    if not backend.ops:
        raise ViewError("the drawing produced nothing visible")

    pdf = pikepdf.Pdf.new()
    stream = pdf.make_stream("\n".join(backend.ops).encode("ascii"))
    page = pikepdf.Dictionary(
        Type=pikepdf.Name.Page,
        MediaBox=[0, 0, round(page_w, 3), round(page_h, 3)],
        Contents=stream,
        Resources=pikepdf.Dictionary(),
    )
    pdf.pages.append(pikepdf.Page(page))
    pdf.save(str(out_pdf), static_id=True, deterministic_id=True)

    if linework_out is not None:
        linework_out.update(lines=backend.lines, points=backend.points,
                            truncated=backend.lines_truncated)
    handles = {h: [round(v, 2) for v in box] for h, box in sorted(backend.boxes.items())}
    return {
        "schema": SCHEMA,
        "kind": "cad",
        "source": p.name,
        "pages": [{
            "n": 1,
            "widthPt": round(page_w, 3),
            "heightPt": round(page_h, 3),
            "ratio": label,
            "mmPerPt": mm_per_pt,
            "unit": unit,
            "unitBasis": units.get("basis", ""),
            "unitVerified": bool(units.get("verified", False)),
            "unitMismatch": bool(units.get("mismatch", False)),
        }],
        "handles": handles,
    }
