"""Writes synthetic LandXML 1.2 files for the I-05 analysis, Python standard library only (fractions, math, json), and the GROUND TRUTH for each, computed here and never read back from the app.

For each of nine linear units (millimeter, centimeter, meter, kilometer, inch, foot, USSurveyFoot, yard, mile) the SAME ground-point numbers are written as a survey would write them: every coordinate is a value with THREE decimals in that unit
(a surveyor's foot value like 22803420.397, not a tidy metre value). The truth in metres is value x the unit's exact length in metres (the international foot is exactly 0.3048 m, the US survey foot exactly 1200/3937 m): exact rational arithmetic.
Each file holds one alignment of two straight lines (an oblique one, with `dir` in decimal degrees to 12 decimals and `length` in the file's unit), a station start of 1000 units, and one TIN of three points with non-sequential ids.
Variant files without ground truth: a curve in the alignment, LandXML 1.1, no namespace, a prefixed namespace, no Units, and a line without dir and length attributes.
    python -I make_landxml_units.py <out dir>      writes <out>/units-<unit>.landxml, <out>/variant-*.landxml and <out>/truth.json
"""
from __future__ import annotations

import json
import math
import sys
from fractions import Fraction
from pathlib import Path

# exact length of one unit in metres
METRES = {
    "millimeter": Fraction(1, 1000), "centimeter": Fraction(1, 100), "meter": Fraction(1), "kilometer": Fraction(1000),
    "inch": Fraction(254, 10000), "foot": Fraction(3048, 10000), "USSurveyFoot": Fraction(1200, 3937), "yard": Fraction(9144, 10000), "mile": Fraction(1609344, 1000),
}
IMPERIAL = {"inch", "foot", "USSurveyFoot", "yard", "mile"}
# nominal ground points in metres (E, N, Z): the file values are these divided by the unit, rounded to three decimals
NOMINAL = {"a0": (500123.456, 6951234.567), "a1": (500223.789, 6951334.012), "a2": (500310.25, 6951290.5),
           "t10": (500000.0, 6951000.0, 25.678), "t7": (500400.0, 6951000.0, 31.5), "t21": (500000.0, 6951400.0, 28.25)}


def val(metres: float, unit: str) -> Fraction:
    """the file value, three decimals, in `unit`"""
    return Fraction(round(Fraction(metres).limit_denominator(10**9) / METRES[unit] * 1000), 1000)


def dec(f: Fraction, places: int = 3) -> str:
    q = f * 10**places
    n = round(q)
    sign = "-" if n < 0 else ""
    n = abs(n)
    s = str(n).rjust(places + 1, "0")
    return f"{sign}{s[:-places]}.{s[-places:]}" if places else f"{sign}{s}"


def azimuth(dn: float, de: float) -> float:
    return (math.degrees(math.atan2(de, dn)) + 360) % 360


def build(unit: str) -> tuple[str, dict]:
    u = METRES[unit]
    pts = {k: tuple(val(m, unit) for m in v) for k, v in NOMINAL.items()}   # (E, N[, Z]) in unit values
    a0, a1, a2 = pts["a0"], pts["a1"], pts["a2"]
    def line(p, q):
        dn, de = float(q[1] - p[1]), float(q[0] - p[0])
        return f'<Line dir="{azimuth(dn, de):.12f}" length="{math.hypot(dn, de):.9f}"><Start>{dec(p[1])} {dec(p[0])}</Start><End>{dec(q[1])} {dec(q[0])}</End></Line>'
    total = math.hypot(float(a1[1] - a0[1]), float(a1[0] - a0[0])) + math.hypot(float(a2[1] - a1[1]), float(a2[0] - a1[0]))
    system = "Imperial" if unit in IMPERIAL else "Metric"
    area, volume = ("squareFoot", "cubicFeet") if unit in IMPERIAL else ("squareMeter", "cubicMeter")
    t10, t7, t21 = pts["t10"], pts["t7"], pts["t21"]
    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<LandXML xmlns="http://www.landxml.org/schema/LandXML-1.2" version="1.2">
  <Units><{system} linearUnit="{unit}" areaUnit="{area}" volumeUnit="{volume}" angularUnit="decimal degrees" /></Units>
  <Alignments>
    <Alignment name="Survey centreline {unit}" length="{total:.9f}" staStart="1000">
      <CoordGeom>
        {line(a0, a1)}
        {line(a1, a2)}
      </CoordGeom>
    </Alignment>
  </Alignments>
  <Surfaces>
    <Surface name="Ground {unit}">
      <Definition surfType="TIN">
        <Pnts>
          <P id="10">{dec(t10[1])} {dec(t10[0])} {dec(t10[2])}</P>
          <P id="7">{dec(t7[1])} {dec(t7[0])} {dec(t7[2])}</P>
          <P id="21">{dec(t21[1])} {dec(t21[0])} {dec(t21[2])}</P>
        </Pnts>
        <Faces><F>10 7 21</F></Faces>
      </Definition>
    </Surface>
  </Surfaces>
</LandXML>
"""
    to_m = lambda f: float(f * u)
    truth = {
        "unit": unit, "valuesInUnit": {k: [dec(x) for x in v] for k, v in pts.items()},
        "alignment": {"name": f"Survey centreline {unit}", "pointsEN_m": [[to_m(a0[0]), to_m(a0[1])], [to_m(a1[0]), to_m(a1[1])], [to_m(a2[0]), to_m(a2[1])]], "staStart_m": float(Fraction(1000) * u)},
        "tin": {"name": f"Ground {unit}", "pointsENZ_m": [[to_m(t10[0]), to_m(t10[1]), to_m(t10[2])], [to_m(t7[0]), to_m(t7[1]), to_m(t7[2])], [to_m(t21[0]), to_m(t21[1]), to_m(t21[2])]], "facesZeroBased": [[0, 1, 2]]},
    }
    return xml, truth


BASE = """<?xml version="1.0" encoding="UTF-8"?>
<LandXML {ns} version="{version}">
  {units}
  <Alignments>
    <Alignment name="Variant">
      <CoordGeom>{geom}</CoordGeom>
    </Alignment>
  </Alignments>
</LandXML>
"""
UNITS_M = '<Units><Metric linearUnit="meter" areaUnit="squareMeter" volumeUnit="cubicMeter" angularUnit="decimal degrees" /></Units>'
LINE = '<Line><Start>6951234.567 500123.456</Start><End>6951334.012 500223.789</End></Line>'
NS12 = 'xmlns="http://www.landxml.org/schema/LandXML-1.2"'


def variants() -> dict[str, str]:
    return {
        "variant-curve.landxml": BASE.format(ns=NS12, version="1.2", units=UNITS_M, geom=LINE + '<Curve rot="cw" chord="10" crvType="arc" radius="50"><Start>6951334.012 500223.789</Start><Center>6951384.012 500223.789</Center><End>6951344.012 500263.789</End></Curve>'),
        "variant-version-1.1.landxml": BASE.format(ns='xmlns="http://www.landxml.org/schema/LandXML-1.1"', version="1.1", units=UNITS_M, geom=LINE),
        "variant-no-namespace.landxml": BASE.format(ns="", version="1.2", units=UNITS_M, geom=LINE),
        "variant-prefixed-namespace.landxml": BASE.format(ns='xmlns:lx="http://www.landxml.org/schema/LandXML-1.2"', version="1.2", units=UNITS_M, geom=LINE).replace("<LandXML", "<lx:LandXML").replace("</LandXML>", "</lx:LandXML>").replace("<Units>", "<lx:Units>").replace("</Units>", "</lx:Units>").replace("<Metric", "<lx:Metric").replace("<Alignments>", "<lx:Alignments>").replace("</Alignments>", "</lx:Alignments>").replace("<Alignment ", "<lx:Alignment ").replace("</Alignment>", "</lx:Alignment>").replace("<CoordGeom>", "<lx:CoordGeom>").replace("</CoordGeom>", "</lx:CoordGeom>").replace("<Line>", "<lx:Line>").replace("</Line>", "</lx:Line>").replace("<Start>", "<lx:Start>").replace("</Start>", "</lx:Start>").replace("<End>", "<lx:End>").replace("</End>", "</lx:End>"),
        "variant-no-units.landxml": BASE.format(ns=NS12, version="1.2", units="", geom=LINE),
        "variant-no-dir-no-length.landxml": BASE.format(ns=NS12, version="1.2", units=UNITS_M, geom=LINE),
    }


def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    truth = {}
    for unit in METRES:
        xml, t = build(unit)
        (out / f"units-{unit}.landxml").write_text(xml, encoding="utf-8")
        truth[unit] = t
    for name, xml in variants().items():
        (out / name).write_text(xml, encoding="utf-8")
    (out / "truth.json").write_text(json.dumps({"schema": "xray.i05-landxml-truth/v1", "note": "ground truth computed with exact rational arithmetic in make_landxml_units.py, never read back from the app", "units": truth}, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"files": sorted(p.name for p in out.glob("*.landxml"))}))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
