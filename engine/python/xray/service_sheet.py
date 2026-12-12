"""Deterministic A3 SVG overview of validated, axis-aligned service runs."""
from __future__ import annotations

import xml.etree.ElementTree as ET

_TRADES = {
    "hvac": ("HVAC", "#2363c5"), "plumbing": ("Plumbing", "#007971"),
    "electrical": ("Electrical", "#af6200"), "fire": ("Fire", "#bc334c"),
    "obstacle": ("Obstacle", "#748493"),
}
_INK, _MUTED = "#122d42", "#455f72"


def _short(value: str) -> str:
    clean = "".join(c if c.isprintable() else "?" for c in value)
    return clean if len(clean) <= 27 else clean[:26] + "…"


def _boxes(item, bounds):
    """Clip in 3D before projection so off-sheet objects cannot leave shadows."""
    if item["trade"] == "obstacle":
        pairs = [item["box"]]
        half = [0, 0, 0]
    else:
        pairs = zip(item["points"], item["points"][1:])
        half = [v / 2 for v in item["size"]]
    for a, b in pairs:
        low = [max(bounds[0][i], min(a[i], b[i]) - half[i]) for i in range(3)]
        high = [min(bounds[1][i], max(a[i], b[i]) + half[i]) for i in range(3)]
        if all(x < y for x, y in zip(low, high)):
            yield low, high


def export_sheet(items: list[dict], bounds: list[list[int]], blocked: list[str]) -> bytes:
    """Return a self-contained overview. All input coordinates are millimetres."""
    root = ET.Element("svg", xmlns="http://www.w3.org/2000/svg", width="420mm", height="297mm",
                      viewBox="0 0 1680 1188", attrib={"font-family": "Arial, sans-serif"})
    ET.SubElement(root, "title").text = "Service coordination overview"

    def rect(x, y, w, h, fill, **attrs):
        ET.SubElement(root, "rect", x=str(x), y=str(y), width=str(w), height=str(h), fill=fill, **attrs)

    def text(x, y, value, size=18, colour=_INK, bold=False, anchor="start"):
        ET.SubElement(root, "text", x=str(x), y=str(y), fill=colour,
                      attrib={"font-size": str(size), "font-weight": "700" if bold else "400",
                              "text-anchor": anchor}).text = str(value)

    blocked_ids = set(blocked)
    obstacles = [item for item in items if item["trade"] == "obstacle"]
    routes = [item for item in items if item["trade"] != "obstacle" and item["id"] not in blocked_ids]
    shapes = [(item, list(_boxes(item, bounds))) for item in obstacles + routes]
    spans = [b - a for a, b in zip(*bounds)]
    if min(spans) <= 0:
        raise ValueError("The service room needs positive dimensions.")
    rect(0, 0, 1680, 1188, "#edf2f5")
    rect(0, 0, 1680, 105, _INK)
    text(44, 49, "Service coordination", 34, "white", True)
    text(45, 82, "Orthographic overview   /   Dimensions in mm   /   Views fitted independently", 19, "#c4dbe5")
    text(1635, 62, f"{len(routes)} routes    ·    {len(obstacles)} obstacles    ·    {len(blocked)} blocked",
         23, "white", True, "end")

    def view(u, v, top, height, name):
        key = "xyz"[u] + "xyz"[v]
        rect(36, top, 1092, height, "white", rx="9")
        text(60, top + 35, f"{name} {key.upper()}", 23, _INK, True)
        ranges = [f"{axis.upper()}  {bounds[0][i]} to {bounds[1][i]}" for axis, i in zip(key, [u, v])]
        text(1104, top + 34, "     /     ".join(ranges), 17, _MUTED, anchor="end")
        scale = min(1022 / spans[u], (height - 88) / spans[v])
        w, h = spans[u] * scale, spans[v] * scale
        x0, y0 = 582 - w / 2, top + 23 + (height - h) / 2
        rect(x0, y0, w, h, "#f7fafb", stroke="#90a5b3")
        group = ET.SubElement(root, "g", id=key)
        labels = []
        for index, (item, boxes) in enumerate(shapes):
            trade = item["trade"]
            colour = _TRADES[trade][1]
            candidates = []
            for lo, hi in boxes:
                x = x0 + (lo[u] - bounds[0][u]) * scale
                y = y0 + (bounds[1][v] - hi[v]) * scale
                width, depth = (hi[u] - lo[u]) * scale, (hi[v] - lo[v]) * scale
                ET.SubElement(group, "rect", x=f"{x:.4f}", y=f"{y:.4f}", width=f"{width:.4f}",
                              height=f"{depth:.4f}", fill=colour, stroke=colour,
                              attrib={"fill-opacity": ".22" if trade == "obstacle" else ".52"})
                candidates.append((width * depth, x + width / 2, y + depth / 2))
            number = index - len(obstacles) + 1
            if 1 <= number <= 8:
                for _, x, y in sorted(candidates, reverse=True):
                    if all((x - px) ** 2 + (y - py) ** 2 > 32 ** 2 for px, py in labels):
                        labels.append((x, y))
                        ET.SubElement(root, "circle", cx=str(x), cy=str(y), r="14", fill=colour, stroke="white")
                        text(x, y + 5, number, 16, "white", True, "middle")
                        break

    view(0, 1, 132, 552, "Plan")
    view(0 if spans[0] >= spans[1] else 1, 2, 706, 385, "Elevation")
    rect(1152, 132, 492, 959, "white", rx="9")
    text(1178, 167, "Service key", 23, _INK, True)
    for i, (name, colour) in enumerate(_TRADES.values()):
        x, y = 1179 + (i % 2) * 222, 202 + (i // 2) * 31
        rect(x, y - 14, 19, 15, colour, rx="3")
        text(x + 30, y, name)
    text(1178, 313, "Routes", 23, _INK, True)
    text(1178, 341, "Envelope X × Y × Z in mm", 17, _MUTED)
    for i, item in enumerate(routes[:8]):
        y = 376 + i * 54
        trade, colour = _TRADES[item["trade"]]
        rect(1178, y - 17, 29, 27, colour, rx="5")
        text(1192, y + 2, i + 1, 16, "white", True, "middle")
        text(1219, y, _short(item["id"]), 17, _INK, True)
        text(1219, y + 21, trade + "    " + " × ".join(map(str, item["size"])), 16, _MUTED)
    if len(routes) > 8:
        text(1178, 803, f"+ {len(routes) - 8} more routes in schedule.csv", 17, _MUTED)
    text(1178, 850, "Blocked routes excluded", 22, _INK, True)
    for i, name in enumerate(blocked[:6]):
        text(1178, 883 + i * 26, _short(name), 17, "#98233d")
    if len(blocked) > 6:
        text(1178, 1042, f"+ {len(blocked) - 6} more blocked routes", 17, _MUTED)
    if not blocked:
        text(1178, 883, "None", 18, _MUTED)
    text(45, 1131, "Envelopes clipped to the room. Overlap in a projection alone does not establish a clash.", 18, _MUTED)
    text(45, 1163, "Review drawing only. Do not scale or use for construction.", 18, _INK, True)
    text(1635, 1146, "Full route list   /   schedule.csv", 20, _INK, True, "end")
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)
