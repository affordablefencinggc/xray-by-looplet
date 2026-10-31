"""Independent text and font reader for the copied Q-10 issue register PDF."""
import json, re, sys
import pymupdf

doc = pymupdf.open(sys.argv[1])
text = "\n".join(page.get_text() for page in doc)
signoff = re.search(r"CHECKED BY:\s*A\. Synthetic Checker\s+\(name typed by the issuer; not an authenticated identity\)\.\s+DECLARED LIMITATIONS:\s*Geometry only; not structural, not code\s+compliance", text)
fonts = []
for page in doc:
    for font in page.get_fonts(full=True):
        name, ext, kind = font[3], font[1], font[2]
        try:
            embedded = bool(doc.extract_font(font[0])[3])
        except Exception:
            embedded = False
        fonts.append({"name": name, "extension": ext, "kind": kind, "embedded": embedded})
print(json.dumps({"reader": "PyMuPDF " + pymupdf.VersionBind, "pages": len(doc), "signoffPresent": bool(signoff),
                  "signoffExcerpt": text[signoff.start():signoff.end()] if signoff else "", "fonts": fonts, "text": text}, ensure_ascii=False))
