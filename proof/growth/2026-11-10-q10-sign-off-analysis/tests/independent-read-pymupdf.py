# Independent reader: PyMuPDF (MuPDF 1.28.2), not pdfjs-dist. Reads the issue PDFs the Q-10 journey downloaded and reports how much of a typed sign-off each prints.
# usage: python -I independent-read-pymupdf.py <name text file> <limitations text file> <pdf>...   (the texts are the exact strings typed; see the journey's fit())
import re, sys, json
import pymupdf
name = open(sys.argv[1], encoding="utf8").read().strip()
limits = open(sys.argv[2], encoding="utf8").read().strip()
flat = lambda t: re.sub(r"\s+", " ", t).strip()
def prefix(text, want):
    lo, hi = 0, len(want)
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if want[:mid] in text: lo = mid
        else: hi = mid - 1
    return lo
out = []
for path in sys.argv[3:]:
    doc = pymupdf.open(path)
    text = flat(" ".join(page.get_text() for page in doc))
    out.append({"file": path.replace("\\", "/").split("/")[-1], "pages": len(doc), "typedNameChars": len(name), "namePrintedChars": prefix(text, name), "typedLimitationsChars": len(limits), "limitationsPrintedChars": prefix(text, limits), "limitationsEndWithEllipsis": bool(re.search(r"Limits: .*\.\.\.", text)) or text.rstrip().endswith("..."), "fonts": sorted({f[3] for page in doc for f in page.get_fonts()})})
print(json.dumps(out, indent=1))
