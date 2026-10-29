"""Independent PNG reader for the I-08 proof: PyMuPDF decodes the 3D-view PNG the app saved and reports its size, how varied the
   picture area is, and the colour of the footer strip (the composer paints it #f2ede3 under the canvas)."""
import json, sys
import pymupdf

pix = pymupdf.Pixmap(sys.argv[1])
w, h = pix.width, pix.height
step = max(1, min(w, h) // 120)
picture = {pix.pixel(x, y)[:3] for y in range(0, int(h * 0.7), step) for x in range(0, w, step)}
footer = [pix.pixel(x, h - 3)[:3] for x in range(0, w, step)]
paper = sum(1 for c in footer if abs(c[0] - 242) <= 2 and abs(c[1] - 237) <= 2 and abs(c[2] - 227) <= 2)
print(json.dumps({"reader": "PyMuPDF " + pymupdf.VersionBind, "width": w, "height": h, "pictureColours": len(picture), "footerPaperShare": round(paper / len(footer), 3)}))
