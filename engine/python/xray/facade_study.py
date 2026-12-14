"""Build an inferred street-elevation study, independent of the PDF and estimating engines.

Run with PYTHONPATH=engine/python and python -m xray.facade_study --out ridge.json.
All coordinates are illustrative metres. The front faces +Z, with Y up. The
datum is the entry landing. Nothing here establishes real dimensions or loads.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from dataclasses import asdict, dataclass
from pathlib import Path

from .source_building import BuildingError, SCHEMA, triangulate, validate_scene
from .study_landscape import MATERIALS as SITE_MATERIALS, build_landscape, grade

KIND = "xray.facade-study/v1"
NOTE = "Authored exterior study. Inferred, uncalibrated, display only."
MATERIALS = {
    "lime": {"color": "#eee5da", "roughness": .84},
    "opal": {"color": "#ffdfa4", "roughness": .55},
    "lining": {"color": "#79684d", "roughness": .95},
    "brick": {"color": "#c89988", "roughness": .78},
    "oak": {"color": "#82451f", "roughness": .63},
    "soffit": {"color": "#b8844d", "roughness": .66},
    "concrete": {"color": "#dbd5cb", "roughness": .89},
    "steel": {"color": "#242421", "roughness": .46, "metalness": .32},
    "bronze": {"color": "#504135", "roughness": .56, "metalness": .25},
    "frame": {"color": "#24211c", "roughness": .4, "metalness": .36},
    "glass": {"color": "#213338", "roughness": .04, "opacity": .68},
    "shadow": {"color": "#191817", "roughness": .97},
    **SITE_MATERIALS,
}


@dataclass(frozen=True)
class Study:
    """Independent design controls, bounded to keep the corner and entry clear."""
    depth: float = 9
    corner_radius: float = 1.32
    fin_pitch: float = .145
    slope: float = .168
    seed: int = 42
    backdrop: str = "garden"
    clump_spread: float = 1.0
    overhang: float = 1.0
    seed_density: float = 1.0

    def __post_init__(self):
        for name, low, high in (("depth", 6, 12), ("corner_radius", .45, 1.8),
                                ("fin_pitch", .085, .28), ("slope", 0, .2),
                                ("clump_spread", .6, 1.5), ("overhang", .5, 1.5),
                                ("seed_density", 0., 1.5)):
            n = getattr(self, name)
            if type(n) not in (float, int) or not low <= n <= high:
                raise BuildingError(f"{name} must be between {low} and {high}")
        if type(self.seed) is not int or self.backdrop not in ("garden", "street", "none"):
            raise BuildingError("Expected integer seed and garden, street or none")


class Solid:
    """One logical part can batch many outward-wound solids, e.g. a bank of fins."""
    def __init__(self):
        self.points = []
        self.faces = []

    def sweep(self, profile, vector):
        # Ring order gives the normal of the end cap. Each edge has a matching side.
        base = len(self.points)
        n = len(profile)
        self.points.extend(profile)
        self.points.extend(tuple(a+b for a, b in zip(p, vector)) for p in profile)
        # The side profile may be curved in plan, but is always horizontal here.
        cap = [0, 1, 2, 0, 2, 3] if n == 4 else triangulate([(x, z) for x, _, z in profile])
        for i in range(0, len(cap), 3):
            a, b, c = (base+k for k in cap[i:i+3])
            self.faces.extend((a, c, b, a+n, b+n, c+n))
        for i in range(n):
            a, b = base+i, base+(i+1) % n
            self.faces.extend((a, b, b+n, a, b+n, a+n))
        return self

    def slab(self, ring, lo, hi):
        # Clockwise in XZ is up in the viewer. The entry hood and balcony
        # are authored in opposite directions but require the same winding.
        area = sum(a*d-b*c for (a,b), (c,d) in zip(ring, ring[1:]+ring[:1]))
        if area > 0:
            ring = ring[::-1]
        return self.sweep([(x, lo, z) for x, z in ring], (0, hi-lo, 0))

    def box(self, left, right, lo, hi, back, front):
        if not (left < right and lo < hi and back < front):
            raise BuildingError("Part has no thickness")
        return self.slab([(left, back), (left, front), (right, front), (right, back)], lo, hi)

    def rail(self, a, b, thickness):
        # Rectangular swept handrail, including the rake above the stair.
        x, y, z = a
        dx, dy, dz = (t-s for s, t in zip(a, b))
        r = thickness/2
        length = math.hypot(dx, dz)
        u, v = -dz*r/length, dx*r/length
        return self.sweep([(x-u, y-r, z-v), (x-u, y+r, z-v),
                           (x+u, y+r, z+v), (x+u, y-r, z+v)], (dx, dy, dz))


def arc(cx, cz, r, start, end, segments=32):
    return [(cx + r*math.cos(a), cz + r*math.sin(a))
            for a in (start+(end-start)*i/segments for i in range(segments+1))]


def outline(left, right, back, front, r, other=.34):
    return [(left, back), *arc(left+r, front-r, r, math.pi, math.pi/2),
            *arc(right-other, front-other, other, math.pi/2, 0, 12), (right, back)]


class Elevation:
    def __init__(self, spec):
        self.spec = spec
        self.objects = []
        self.windows = 0
        self.offset = 0

    def add(self, key, category, label, vertices, indices, material, level="ground"):
        # This sheet is an authored diagram, never a fabricated source drawing.
        # Project extents onto its elevation for the object's inferred region.
        positions = [round(v + (self.offset if i == 2 else 0), 5) for p in vertices for i, v in enumerate(p)]
        xs, ys = positions[0::3], positions[1::3]
        region = [max(0, 594+min(xs)*24-1), max(0, 550-max(ys)*24-1),
                  min(1191, 594+max(xs)*24+1), min(842, 550-min(ys)*24+1)]
        self.objects.append(dict(
            id=key, label=label, category=category, level=level, material=material,
            positions=positions, indices=indices, evidenceState="inferred", note=NOTE,
            sourceRefs=[dict(page=1, region=[round(v, 3) for v in region],
                             evidenceState="inferred", note=NOTE)]))

    def part(self, key, kind, material, shape, level="ground"):
        # Compress the upper storey around the deck datum. All components,
        # including lining, parapet and glazing, meet along the same planes.
        if level in ("upper", "roof"):
            shape.points = [(x, y - .085 * max(0, y-2.56), z) for x, y, z in shape.points]
        self.add(key, kind, key.replace("-", " ").capitalize(), shape.points,
                 shape.faces, material, level)

    def box(self, key, kind, mat, *dims, level="ground"):
        self.part(key, kind, mat, Solid().box(*dims), level)

    def fins(self, key, mat, left, right, lo, hi, z, depth, width, pitch, level="upper"):
        shape = Solid()
        count = max(2, round((right-left-width)/pitch)+1)
        for i in range(count):
            x = left + (right-left-width)*i/(count-1)
            shape.box(x, x+width, lo, hi, z, z+depth)
        self.part(key, "trim", mat, shape, level)

    def wall(self, key, left, right, bottom, top, material, level, openings, front=0):
        """Build masonry around true apertures. Glazing is inside each reveal."""
        self.offset = front
        x = left
        piers = Solid()
        for name, a, b, sill, head, panels in openings:
            if not (x <= a < b <= right and bottom <= sill < head <= top):
                raise BuildingError("Opening overlaps a pier or exceeds its wall")
            if x < a:
                piers.box(x, a, bottom, top, -.28, 0)
            if sill > bottom:
                piers.box(a, b, bottom, sill, -.28, 0)
            if head < top:
                piers.box(a, b, head, top, -.28, 0)
            x = b
            if not panels:
                self.box(name, "door", "oak", a, b, sill, head, -.17, -.105)
                self.fins("entry-flutes", "oak", a+.01, b-.01, sill, head, -.105,
                          .037, .059, .072, level)
                self.box("entry-pull", "trim", "steel", a+.095, a+.117, .65, 1.36, -.08, -.015)
                continue
            self.windows += 1
            self.box(name+"-sill", "trim", "bronze", a-.03, b+.03, sill-.036, sill,
                     -.07, .055, level=level)
            frame = Solid()
            t = .052
            for y in (sill, head-t):
                frame.box(a, b, y, y+t, -.19, -.065)
            for i in range(panels+1):
                jamb = a+(b-a-t)*i/panels
                frame.box(jamb, jamb+t, sill+t, head-t, -.19, -.065)
            if name in ("terrace", "west-suite", "east-suite"):
                frame.box(a+t, b-t, 3.29, 3.36, -.126, -.044)
            self.part(name+"-reveal", "trim", "frame", frame, level)
            self.box(name, "window", "glass", a+t, b-t, sill+t, head-t, -.148, -.134, level=level)
            # Behind the pane, folded fabric at alternating jambs gives the
            # recess real depth and parallax. Keep the view through the centre.
            if name != "clerestory":
                folds = Solid()
                for j in range(1 + int((b-a)*4)):
                    start = a+.058+j*.052 if a < 0 else b-.099-j*.052
                    folds.box(start, start+.041, sill, head, -.57, -.46+.028*math.cos(j*2.3))
                self.part(name+"-drape", "fixture", "lining", folds, level)
            else:
                self.box("pendant-cord", "fixture", "steel", 6.68, 6.692, 4.59, head, -.52, -.51, level=level)
                shade = [(6.686+.25*math.cos(t*math.pi/24), -.51+.25*math.sin(t*math.pi/24)) for t in range(48)]
                self.part("pendant", "fixture", "opal", Solid().slab(shade, 4.36, 4.60), level)
            self.box(name+"-return", "fixture", "shadow", a-.03, b+.03, sill, head, -.82, -.79, level=level)
        if x < right:
            piers.box(x, right, bottom, top, -.28, 0)
        self.part(key, "wall", material, piers, level)
        self.offset = 0

    def shell(self):
        d = self.spec.depth
        r = self.spec.corner_radius
        for level, bottom, top, mat in [("ground", -3.15, 2.16, "brick"), ("upper", 2.56, 5.25, "lime")]:
            # The two western walls sit behind the projecting band. Leave
            # the corner exposed so the curved soffit can be read from below.
            west = -8.53 if level == "upper" else -8.68
            for side, x in (("west", west), ("east", 9.77)):
                return_z = -.28 if side == "east" else (-2.15 if level == "upper" else -1.35)
                self.box(level+"-"+side, "wall", mat, x, x+.23, bottom, top, -d+.23, return_z, level=level)
            self.box(level+"-rear", "wall", mat, west, 10, bottom, top, -d, -d+.23, level=level)
        self.box("entry-floor", "slab", "concrete", -8.45, 9.77, -.19, 0, -d+.23, -.28)
        self.wall("west-recess", -8.68, -7.16, -3.15, 2.16, "brick", "ground", [
            ("porch-light", -8.61, -7.23, .14, 2.09, 2)], front=-1.07)
        self.box("porch-return", "wall", "brick", -7.35, -7.16, -3.15, 2.16, -1.07, 0)
        self.wall("garden-masonry", -7.16, 4.15, -3.15, 2.16, "brick", "ground", [
            ("entrance", -3.39, -2.10, 0, 2.12, 0),
            ("living-west", -.55, .62, .49, 2.13, 1),
            ("living-east", 1.14, 1.94, .49, 2.13, 1),
            ("study", 3.10, 4.02, .49, 2.13, 1)])
        self.wall("garden-render", 4.15, 10, -3.15, 2.16, "lime", "ground", [
            ("library", 4.65, 6.36, .89, 1.82, 2)])
        self.wall("terrace-recess", -8.53, -5.09, 2.56, 5.25, "shadow", "upper", [
            ("terrace", -8.39, -5.18, 2.56, 5.20, 3)], front=-1.87)
        self.box("terrace-jamb", "wall", "bronze", -5.09, -4.92, 2.56, 5.25, -2.15, -.28, level="upper")
        self.wall("west-facade", -5.09, -.14, 2.56, 5.25, "lime", "upper", [
            ("west-suite", -1.96, -.20, 2.97, 5.19, 2)])
        self.wall("east-facade", -.14, 8, 2.56, 5.25, "lime", "upper", [
            ("east-suite", 2.42, 4.26, 2.97, 5.19, 2),
            ("clerestory", 5.64, 7.40, 4.12, 4.88, 2)], front=1.01)
        for name, x in (("west", -.14), ("east", 7.84)):
            self.box(name+"-cheek", "wall", "lime", x, x+.16, 2.56, 5.21, -.28, .73, level="upper")
        self.wall("upper-screened", 8, 10, 2.56, 5.25, "lime", "upper", [
            ("stairwell", 8.13, 9.86, 2.62, 4.87, 2)])
        # The deep terrace wraps back to the west. Its parapet follows the same
        # curve as the slab, leaving the actual walking surface clear behind it.
        slab = outline(-10.04, 10.04, -d, 1.01, r)
        roof = outline(-10.14, 10.14, -d-.24, 1.13, r+.1)
        self.part("terrace-deck", "slab", "lime", Solid().slab(slab, 2.16, 2.56), "upper")
        self.part("terrace-lining", "trim", "soffit", Solid().slab(slab, 2.13, 2.16), "upper")
        self.part("roof-band", "roof", "lime", Solid().slab(roof, 5.25, 5.95), "roof")
        self.part("roof-soffit", "trim", "soffit", Solid().slab(roof, 5.21, 5.25), "roof")
        self.part("coping", "roof-trim", "bronze", Solid().slab(roof, 5.95, 5.978), "roof")
        def edge(inset):
            return [(-10.04+inset, -d+inset), *arc(-10.04+r, 1.01-r, r-inset, math.pi, math.pi/2),
                    (-.14, 1.01-inset)]
        self.part("balcony-upstand", "wall", "lime",
                  Solid().slab(edge(0)+edge(.16)[::-1], 2.56, 2.96), "upper")
        path = edge(.08)[:-1] + [(-5.12, .93)]
        rail = Solid()
        for a, b in zip(path, path[1:]):
            rail.rail((a[0], 3.54, a[1]), (b[0], 3.54, b[1]), .032)
        rail.rail((-9.96, 3.54, -d+.08), (-8.53, 3.54, -d+.08), .032)
        self.box("balcony-end", "wall", "lime", -9.88, -8.53, 2.56, 2.96, -d, -d+.16, level="upper")
        self.fins("balcony-end-pickets", "steel", -9.91, -8.54, 2.96, 3.54, -d+.065, .022, .022, .104)
        self.part("balcony-handrail", "trim", "steel", rail, "upper")
        bars = Solid()
        distance = 0.
        for a, b in zip(path, path[1:]):
            length = math.dist(a, b)
            while distance < length:
                x, z = (s+(t-s)*distance/length for s, t in zip(a, b))
                bars.box(x-.011, x+.011, 2.96, 3.54, z-.011, z+.011)
                distance += .104
            distance -= length
        self.part("balcony-pickets", "trim", "steel", bars, "upper")
        # The end screen returns around the opening so viewed obliquely
        # the fins have a dark, recessed backing instead of open daylight.
        self.box("terrace-pier", "trim", "bronze", -8.34, -7.12, 2.56, 5.20, -1.84, -.46, level="upper")
        self.box("balcony-post", "column", "steel", -8.66, -8.6, 2.56, 5.21, .76, .82, level="upper")

    def screens(self):
        pitch = self.spec.fin_pitch
        for key, a, b in [("west", -2.06, -.13), ("east", 2.32, 4.35)]:
            self.offset = 1.01 if key == "east" else 0
            self.fins(key+"-sun-fins", "steel", a, b, 2.99, 5.175, .082, .34, .039, pitch)
            for name, y in (("head", 5.175), ("sill", 2.95)):
                self.box(key+"-hood-"+name, "trim", "bronze", a, b, y, y+.035, 0, .445, level="upper")
        for key, a, b in [("west", -5.09, -2.06), ("east", 4.35, 5.34)]:
            self.offset = 1.01 if key == "east" else 0
            self.box(key+"-backing", "trim", "shadow", a, b, 2.96, 5.21, 0, .22, level="upper")
            self.fins(key+"-cladding", "bronze", a, b, 2.96, 5.21, .22, .075, .053, .063)
        self.offset = 0
        self.fins("terrace-screen", "steel", -8.21, -6.87, 2.96, 5.21, .51, .22, .052, pitch)
        self.fins("tower-screen", "steel", 8, 9.98, 2.56, 4.93, .12, .30, .051, pitch*.72)
        self.fins("porch-screen", "steel", -8.8, -7.19, .15, 2.13, .03, .19, .047, pitch, "ground")
        self.fins("living-panel", "bronze", .62, 1.14, .49, 2.13, 0, .043, .039, .046, "ground")
        self.fins("east-fence", "steel", 10, 14, -.07, 3.42, -1.3, .15, .06, .084, "ground")
        self.box("fence-backing", "fence", "shadow", 10, 14, -.07, 3.40, -1.35, -1.3)
        self.box("wall-lamp", "fixture", "bronze", 7.36, 7.43, 5, 5.07, 1.01, 1.28, level="upper")

    def letterbox(self):
        # A half-round rendered post on the downhill side of the drive.
        base = grade(-10.98, 3.1, self.spec.slope)
        post = Solid()
        for i in range(32):
            dx = (i-15.5)*.024
            height = .79+math.sqrt(.39**2-dx**2)
            post.box(-10.992+dx, -10.968+dx, base-.15, base+height, 2.75, 3.1)
        self.part("site-letterbox", "fixture", "lime", post)
        self.box("site-slot", "trim", "steel", -11.20, -10.8, base+.78, base+.85, 3.1, 3.126)

    def entry(self):
        def hood(radius):
            return [(-2.78+radius, .02),
                    *arc(-2.78, .94, radius, 0, math.pi, 48),
                    (-2.78-radius, .02)]
        for key, mat, low, high, radius in (("canopy", "bronze", 2.12, 2.35, 1.02),
                                           ("canopy-lining", "soffit", 2.09, 2.12, .99)):
            self.part(key, "trim", mat, Solid().slab(hood(radius), low, high))
        self.box("entry-lintel", "trim", "shadow", -3.39, -2.10, 2.036, 2.105, -.104, .02)
        self.box("entry-stop", "trim", "bronze", -3.39, -3.345, 0, 2.04, -.104, .02)
        self.box("entry-hinge", "trim", "bronze", -2.145, -2.1, 0, 2.04, -.104, .02)
        self.box("threshold", "trim", "concrete", -3.66, -2.08, -.055, .01, 0, 1.54)
        self.box("landing", "slab", "brick", -3.64, -2.08, -2, -.055, 0, 1.52)
        # Full-height brick cheek pier closes the right side of the entry porch under the canopy.
        self.box("entry-pier", "wall", "brick", -2.08, -1.84, -2, 2.09, 0, 1.52)
        start, end = -6.5, -3.64
        run = end-start
        rise = -grade(start, 1.52, self.spec.slope)
        count = math.ceil(rise/.177)
        step, riser = run/count, rise/count
        for i in range(count):
            a = start + step*i
            self.box(f"tread-{i+1:02}", "stair", "concrete", a, a+step, -rise-.23,
                     -rise+(i+1)*riser, .09, 1.52)
        self.part("stair-rail", "trim", "steel",
                  Solid().rail((start, .99-rise+riser, 1.49), (end-step, .99, 1.49), .032)
                  .rail((end-step, .99, 1.49), (-2.08, .99, 1.49), .032))
        for i in range(2*count):
            x = start+i*step/2
            y = -rise+(i//2+1)*riser
            self.box(f"stair-picket-{i+1:02}", "trim", "steel", x-.011, x+.011, y,
                     min(.99, y+.99+(i%2)*riser/2), 1.48, 1.50)
        # Continue matching steel balusters across the full entry landing into the right brick pier.
        self.fins("landing-pickets", "steel", end-.011, -2.08, .01, .99, 1.48, .02, .022, .12, "ground")
        sill = grade(-8.75, 1.65, self.spec.slope)
        # Concentric returns keep the perforations open around the bend.
        cx, cz = -7.83, .87
        self.part("garage", "wall", "shadow", Solid().slab(
            outline(-10.48, cx+.60, 0, cz+.60, .06, .60), sill-.13, -.26))
        self.fins("garage-battens", "bronze", -10.39, -9.06, sill, -.26, 1.47, .105, .062, .072, "ground")
        self.box("garage-pier", "wall", "brick", -10.48, -10.375, sill-.13, -.26, 1.47, 1.61)
        start = -9.04
        radius = .75
        bend = cx - start
        end = bend + radius*math.pi/2
        length = end + cz

        def edge(distance, inset):
            r = radius - inset
            if distance <= bend:
                return start+distance, cz+r
            if distance >= end:
                return cx+r, cz-(distance-end)
            angle = (distance-bend)/radius
            return cx+r*math.sin(angle), cz+r*math.cos(angle)

        def strip(a, b):
            # Exclude near-duplicates that collapse at export precision.
            samples = [a, *(d for d in turns if a+.001 < d < b-.001), b]
            return ([edge(d, 0) for d in samples] +
                    [edge(d, .105) for d in reversed(samples)])

        turns = [bend + (end-bend)*i/22 for i in range(23)]
        course = strip(0, length)
        n = max(2, round((-.26-sill)/.161))
        h = (-.26-sill)/n
        cells = round(length/.215)
        pitch = length/cells
        for i in range(n):
            bottom = sill+i*h
            joint = bottom+h*.42
            row = Solid().slab(course, bottom, joint)
            for j in range(cells+1):
                a = max(0, (j-.255)*pitch)
                b = min(length, (j+.255)*pitch)
                row.slab(strip(a, b), joint, bottom+h)
            self.part(f"breeze-course-{i+1:02}", "trim", "brick", row)
        self.box("planter-shadow", "trim", "shadow", -10.375, -9.04, -.30, -.26, 1.58, 1.60)
        self.part("planter", "wall", "lime",
                  Solid().slab(outline(-10.57, -6.98, -.12, 1.72, .45, .85), -.26, .43))


def build_study(spec=Study()):
    facade = Elevation(spec)
    facade.shell()
    facade.screens()
    facade.entry()
    if spec.backdrop != "none":
        facade.letterbox()
        build_landscape(
            facade.add, slope=spec.slope, seed=spec.seed, depth=spec.depth,
            garden=spec.backdrop == "garden", clump_spread=spec.clump_spread,
            overhang=spec.overhang, seed_density=spec.seed_density,
        )
    objects = facade.objects
    axes = [[f(obj["positions"][i::3]) for obj in objects] for f in (min, max) for i in range(3)]
    bounds = {"min": [min(v) for v in axes[:3]], "max": [max(v) for v in axes[3:]]}
    digest = hashlib.sha256(json.dumps([KIND, asdict(spec), objects], sort_keys=True,
                                       separators=(",", ":"), allow_nan=False).encode()).hexdigest()
    scene = dict(
        schema=SCHEMA, units="m", coordinateSystem="X right, Y up, Z toward street",
        source=dict(name="Authored elevation (synthetic geometry digest)", sha256=digest, pageCount=1),
        sourceSheets=[dict(page=1, title="Inferred street elevation", width=1191, height=842, role="concept")],
        diagnostics=dict(kind=KIND, parameters=asdict(spec)), bounds=bounds,
        floorElevations=dict(ground=0, upper=2.56), presentation=dict(cameraDirection=[0, .01, 1], edgeOpacity=0),
        materials=MATERIALS, objects=objects, assumptions=[
            NOTE, "Proportions interpreted from one street image. Rear, depth, site grade and finishes assumed.",
            "SHA-256 identifies generated geometry and parameters. No source drawing, survey or structural analysis."],
        summary=dict(floors=2, wallRuns=sum(p["category"] == "wall" for p in objects),
                     openings=facade.windows+1, windows=facade.windows, doors=1,
                     roofFaces=1, objects=len(objects), visibleNamedRooms=0, method=KIND, status=NOTE))
    validate_scene(scene)
    return scene


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    for key, default in asdict(Study()).items():
        parser.add_argument("--"+key.replace("_", "-"), default=default,
                            type=int if key == "seed" else str if key == "backdrop" else float)
    args = vars(parser.parse_args())
    output = args.pop("out")
    scene = build_study(Study(**args))
    output.parent.mkdir(exist_ok=True, parents=True)
    with output.open("x", encoding="utf-8") as stream:
        json.dump(scene, stream, allow_nan=False, separators=(",", ":"))
    print(json.dumps(scene["summary"]))


if __name__ == "__main__":
    main()
