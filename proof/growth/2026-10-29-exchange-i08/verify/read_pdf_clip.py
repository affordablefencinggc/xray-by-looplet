"""Independent PDF reader for the I-08 proof: PyMuPDF (MuPDF, not pdf-lib which wrote the file) renders the page and reports
   whether any ink lies in the bands between the page border and the viewport frame (where an unclipped drawing would run),
   the fonts and whether they are embedded, and whether any transparency (soft masks, constant alpha below 1) is used.
   argv: pdf path, then the viewport frame in millimetres from the top-left: x y width height."""
import json, sys
import pymupdf
import pikepdf

path, vx, vy, vw, vh = sys.argv[1], *map(float, sys.argv[2:6])
doc = pymupdf.open(path)
page = doc[0]
mm = 72 / 25.4
zoom = 4
pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
def dark_in(x0, y0, x1, y1):
    """Pixels darker than light grey in a rectangle given in millimetres from the top-left."""
    n = 0
    for py in range(int(y0 * mm * zoom), int(y1 * mm * zoom)):
        for px in range(int(x0 * mm * zoom), int(x1 * mm * zoom)):
            r, g, b = pix.pixel(px, py)[:3]
            if r + g + b < 3 * 200:
                n += 1
    return n
page_w, page_h = page.rect.width / mm, page.rect.height / mm
# Bands just outside the viewport frame, inside the page border (drawn at 8 mm): left, right and between the frame and the title block.
left = dark_in(8.6, vy + 2, vx - 0.6, vy + vh - 10)
right = dark_in(vx + vw + 0.6, vy + 2, page_w - 8.6, vy + vh - 10)
inside = dark_in(vx + 1, vy + 1, vx + vw - 1, vy + vh - 9)
fonts = [{"name": f[3], "ext": f[1], "embedded": f[1] not in ("n/a", "")} for f in page.get_fonts(full=True)]
transparency = []
with pikepdf.open(path) as pdf:
    for obj in pdf.objects:
        if isinstance(obj, pikepdf.Dictionary):
            if "/SMask" in obj and obj["/SMask"] != pikepdf.Name("/None"):
                transparency.append("SMask")
            for key in ("/ca", "/CA"):
                if key in obj and float(obj[key]) < 1:
                    transparency.append(key + "=" + str(float(obj[key])))
print(json.dumps({"reader": "PyMuPDF " + pymupdf.VersionBind + ", pikepdf " + pikepdf.__version__, "pageMm": [round(page_w, 1), round(page_h, 1)],
                  "darkLeftBand": left, "darkRightBand": right, "darkInsideFrame": inside, "fonts": fonts, "transparency": transparency,
                  "text": page.get_text()}))
