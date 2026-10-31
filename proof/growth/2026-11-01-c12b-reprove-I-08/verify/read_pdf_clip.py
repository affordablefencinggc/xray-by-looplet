"""Independent PDF reader for the I-08 proof: PyMuPDF (MuPDF, not pdf-lib which wrote the file) renders the page and reports
   whether any ink lies in the bands between the page border and the viewport frame (where an unclipped drawing would run),
   the fonts and whether they are embedded, and whether any transparency (soft masks, constant alpha below 1) is used.
   argv: pdf path, then the viewport frame in millimetres from the top-left: x y width height."""
import json, sys
import numpy as np
import pymupdf
import pikepdf

path, vx, vy, vw, vh = sys.argv[1], *map(float, sys.argv[2:6])
doc = pymupdf.open(path)
page = doc[0]
mm = 72 / 25.4
zoom = 4
pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
pixels = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)[:, :, :3]
def dark_in(x0, y0, x1, y1):
    """Pixels darker than light grey in a rectangle given in millimetres from the top-left."""
    x0, y0 = max(0, int(x0 * mm * zoom)), max(0, int(y0 * mm * zoom))
    x1, y1 = min(pix.width, int(x1 * mm * zoom)), min(pix.height, int(y1 * mm * zoom))
    region = pixels[y0:y1, x0:x1]
    return int(np.count_nonzero(region.sum(axis=2) < 3 * 200))
page_w, page_h = page.rect.width / mm, page.rect.height / mm
# Bands just outside the viewport frame, inside the page border (drawn at 8 mm): left, right and between the frame and the title block.
left = dark_in(8.6, vy + 2, vx - 0.6, vy + vh - 10)
right = dark_in(vx + vw + 0.6, vy + 2, page_w - 8.6, vy + vh - 10)
inside = dark_in(vx + 1, vy + 1, vx + vw - 1, vy + vh - 9)
fonts = [{"name": f[3], "ext": f[1], "embedded": f[1] not in ("n/a", "")} for f in page.get_fonts(full=True)]
transparency = []
with pikepdf.open(path) as pdf:
    seen = set()
    def inspect(obj):
        if isinstance(obj, pikepdf.Dictionary):
            identity = tuple(obj.objgen)
            if identity != (0, 0) and identity in seen:
                return
            if identity != (0, 0):
                seen.add(identity)
            if "/SMask" in obj and obj["/SMask"] != pikepdf.Name("/None"):
                transparency.append("SMask")
            for key in ("/ca", "/CA"):
                if key in obj and float(obj[key]) < 1:
                    transparency.append(key + "=" + str(float(obj[key])))
            for value in obj.values():
                inspect(value)
        elif isinstance(obj, pikepdf.Array):
            for value in obj:
                inspect(value)
    for pdf_page in pdf.pages:
        inspect(pdf_page.obj.get("/Resources", pikepdf.Dictionary()))
print(json.dumps({"reader": "PyMuPDF " + pymupdf.VersionBind + ", pikepdf " + pikepdf.__version__, "pageMm": [round(page_w, 1), round(page_h, 1)],
                  "darkLeftBand": left, "darkRightBand": right, "darkInsideFrame": inside, "fonts": fonts, "transparency": transparency,
                  "text": page.get_text()}))
