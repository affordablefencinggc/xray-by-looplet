# Independent reader for the Q-10 length sweep: PyMuPDF (not pdfjs-dist) measures, in the PDFs the sweep downloaded, how much of each typed sign-off lies INSIDE the page.
# The register page's lines are judged by their geometry (a line whose bottom is below the page's bottom edge is not visible); the recreated issued sheet carries the sign-off on one line.
# The typed strings are rebuilt here with the same rule the sweep used (fit()). usage: python -I sweep-visible-pymupdf.py <downloads dir> ...   (writes sweep-visible-pymupdf.json next to this file)
import json, os, re, sys
import pymupdf

def fit(start, token, n):
    t = start
    k = 1
    while True:
        piece = " %s%04d" % (token, k)
        if len(t) + len(piece) > n: break
        t += piece; k += 1
    r = n - len(t)
    return (t + " " + "x" * (r - 1)) if r >= 2 else (t + "." * r)

NAMES = {39: "Dr Renée Ö'Brien, MEng CEng (synthetic)", 120: fit("Dr Renée Ö'Brien-Synthétique, MEng CEng MIStructE (synthetic checker)", "S", 120)}
START = "Geometry and quantities only; not structural, not code compliance;"
flat = lambda t: re.sub(r"\s+", " ", t).strip()

def prefix(text, want):
    lo, hi = 0, len(want)
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if want[:mid] in text: lo = mid
        else: hi = mid - 1
    return lo

def register_visible(path):
    doc = pymupdf.open(path)
    page = doc[0]
    inside, outside = [], []
    for block in page.get_text("dict", flags=pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_ACCURATE_BBOXES)["blocks"]:
        for line in block.get("lines", []):
            text = "".join(span["text"] for span in line["spans"])
            (inside if line["bbox"][3] <= page.rect.height + 0.01 else outside).append((line["bbox"][1], text))
    inside.sort(); outside.sort()
    return flat(" ".join(t for _, t in inside)), flat(" ".join(t for _, t in outside)), page.rect

rows = []
for root in sys.argv[1:]:
    for file in sorted(os.listdir(root)):
        m = re.match(r"n(\d+)-l(\d+)-(register|sheet)\.pdf$", file)
        if not m: continue
        n, l, kind = int(m.group(1)), int(m.group(2)), m.group(3)
        name, limits = NAMES[n], fit(START, "R", l)
        path = os.path.join(root, file)
        if kind == "register":
            vis, out, rect = register_visible(path)
            rows.append({"folder": os.path.basename(root), "kind": kind, "nameChars": n, "limitationsChars": l, "namePrintedInsidePage": prefix(vis, name), "limitationsPrintedInsidePage": prefix(vis, limits), "charsOutsideThePage": len(out), "page": [round(rect.width, 1), round(rect.height, 1)]})
        else:
            doc = pymupdf.open(path)
            text = flat(" ".join(p.get_text() for p in doc))
            rows.append({"folder": os.path.basename(root), "kind": kind, "nameChars": n, "limitationsChars": l, "namePrintedInsidePage": prefix(text, name), "limitationsPrintedInsidePage": prefix(text, limits), "ellipsisAfterLimits": bool(re.search(r"Limits: .*\.\.\.", text)), "page": [round(doc[0].rect.width, 1), round(doc[0].rect.height, 1)]})
for r in rows:
    print(("%-22s %-8s name %3d limits %3d: name printed %3d, limitations printed %3d%s" % (r["folder"], r["kind"], r["nameChars"], r["limitationsChars"], r["namePrintedInsidePage"], r["limitationsPrintedInsidePage"], ("  (%d characters outside the page)" % r["charsOutsideThePage"]) if r.get("charsOutsideThePage") else ("  ellipsis" if r.get("ellipsisAfterLimits") else ""))))
json.dump({"schema": "xray.q10-sweep-visible/v1", "reader": "PyMuPDF " + pymupdf.VersionBind[0], "rows": rows}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sweep-visible-pymupdf.json"), "w", encoding="ascii"), indent=1)
