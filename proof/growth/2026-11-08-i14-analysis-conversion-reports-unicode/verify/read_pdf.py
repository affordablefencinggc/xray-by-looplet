"""Independent PDF reader for the I-14 proof: PyMuPDF (MuPDF, not pdf-lib which wrote the file) extracts the text and fonts of each page."""
import json, sys
import pymupdf

doc = pymupdf.open(sys.argv[1])
pages = []
for page in doc:
    pages.append({"size": [round(page.rect.width, 2), round(page.rect.height, 2)], "text": page.get_text(), "fonts": sorted({f[3] for f in page.get_fonts()})})
print(json.dumps({"reader": "PyMuPDF " + pymupdf.VersionBind, "pageCount": doc.page_count, "pages": pages}))
