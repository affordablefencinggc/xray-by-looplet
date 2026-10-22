"""Independent PDF reader for the I-08 proof. Reads a file with PyMuPDF (MuPDF), a reference renderer that is not the library that wrote it (pdf-lib)."""
import json, re, sys
import pymupdf

doc = pymupdf.open(sys.argv[1])
page = doc[0]
rect = page.rect
fonts = [{"name": f[3], "type": f[2], "ext": f[1], "encoding": f[5]} for f in page.get_fonts()]
drawings = page.get_drawings()
outside = 0
horizontals = []
for d in drawings:
    for item in d["items"]:
        pts = []
        if item[0] == "l": pts = [item[1], item[2]]
        elif item[0] == "re": pts = [item[1].tl, item[1].br]
        elif item[0] == "c": pts = [item[1], item[2], item[3], item[4]]
        for p in pts:
            if p.x < rect.x0 - 0.5 or p.x > rect.x1 + 0.5 or p.y < rect.y0 - 0.5 or p.y > rect.y1 + 0.5:
                outside += 1
        if item[0] == "l" and abs(item[1].y - item[2].y) < 0.01:
            horizontals.append(round(abs(item[2].x - item[1].x), 2))
text = page.get_text()
# transparency: any soft mask or constant alpha in the page's graphics states
alphas, smasks = set(), 0
for xref in range(1, doc.xref_length()):
    try:
        obj = doc.xref_object(xref, compressed=False)
    except Exception:
        continue
    if "/ExtGState" in obj or "/CA" in obj or "/ca" in obj or "/SMask" in obj:
        for m in re.finditer(r"/(?:CA|ca)\s+([0-9.]+)", obj): alphas.add(float(m.group(1)))
        if re.search(r"/SMask\s+(?!/None)", obj): smasks += 1
if len(sys.argv) > 2:
    page.get_pixmap(dpi=110).save(sys.argv[2])
pix = page.get_pixmap(dpi=72)
samples = pix.samples
nonwhite = sum(1 for i in range(0, len(samples), pix.n) if samples[i] < 250 or samples[i + 1] < 250 or samples[i + 2] < 250)
print(json.dumps({
    "reader": "PyMuPDF " + pymupdf.__version__ + " (MuPDF " + pymupdf.mupdf_version + ")",
    "pages": len(doc),
    "width": round(rect.width, 2), "height": round(rect.height, 2),
    "fonts": fonts,
    "drawingCount": len(drawings),
    "pointsOutsidePage": outside,
    "horizontalLengths": sorted(set(horizontals), reverse=True)[:40],
    "text": text,
    "alphas": sorted(alphas), "softMasks": smasks,
    "renderedInkFraction": round(nonwhite / (pix.width * pix.height), 4),
}))
