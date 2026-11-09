# Where each printed line of the declared sign-off sits on the issue PDF's register page, from PyMuPDF (independent of pdfjs-dist): the page size and the position of every line that holds part of the sign-off.
# usage: python -I register-page-lines.py <issue pdf>
import json, sys
import pymupdf
doc = pymupdf.open(sys.argv[1])
rows = []
for number, page in enumerate(doc, 1):
    for block in page.get_text("dict", flags=pymupdf.TEXT_PRESERVE_WHITESPACE | pymupdf.TEXT_ACCURATE_BBOXES)["blocks"]:
        for line in block.get("lines", []):
            text = "".join(span["text"] for span in line["spans"])
            if any(k in text for k in ("CHECKED BY", "DECLARED", " R00", "xxx", "NO PROFESSIONAL")) or (rows and rows[-1]["page"] == number and line["bbox"][1] > rows[-1]["y0"] and line["bbox"][1] - rows[-1]["y0"] < 12):
                rows.append({"page": number, "y0": round(line["bbox"][1], 1), "y1": round(line["bbox"][3], 1), "insidePage": line["bbox"][3] <= page.rect.height + 0.01 and line["bbox"][1] >= -0.01, "chars": len(text), "starts": text[:50], "ends": text[-30:]})
pages = [{"page": n, "width": round(p.rect.width, 1), "height": round(p.rect.height, 1)} for n, p in enumerate(doc, 1)]
print(json.dumps({"file": sys.argv[1].replace("\\", "/").split("/")[-1], "pages": pages, "signOffLines": rows}, indent=1))
