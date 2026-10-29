"""Writes synthetic-scanned-3-page.pdf: a synthetic, A3-landscape, three-page drawing set for the D-11 OCR walk. No customer drawing.

Page 1 prints its title as PDF text (a vector sheet): "GROUND FLOOR PLAN" and a small note.
Page 2 is a scan: one greyscale JPEG image and no text layer. The image shows "SCANNED SITE PLAN" in large letters, a small note and some linework.
Page 3 is a scan with linework only and no lettering at all.
Run from the repository root:  python -I proof/growth/2026-10-29-d11-ocr-scanned-sheets/fixtures/make-scanned-fixture.py
"""
import io
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 1191, 842          # A3 landscape in points
DPI_SCALE = 150 / 72      # the scans are 150 dpi
HERE = Path(__file__).resolve().parent


def scan(lettering):
    image = Image.new("L", (round(W * DPI_SCALE), round(H * DPI_SCALE)), 255)
    draw = ImageDraw.Draw(image)
    draw.rectangle([60, 60, image.width - 60, image.height - 60], outline=0, width=4)
    for x in range(400, 1600, 300):
        draw.line([x, 500, x + 200, 1100], fill=0, width=3)
    draw.rectangle([300, 450, 1700, 1300], outline=0, width=8)
    if lettering:
        draw.text((1250, 1420), "SCANNED SITE PLAN", font=ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 96), fill=0)
        draw.text((1250, 1560), "Synthetic test sheet - scale 1:200", font=ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 36), fill=0)
    out = io.BytesIO()
    image.save(out, "JPEG", quality=85)
    return image.width, image.height, out.getvalue()


def main():
    objects = {1: b"<< /Type /Catalog /Pages 2 0 R >>", 3: b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"}
    kids, number = [], 4
    pages = [("vector", None), ("scan", scan(True)), ("scan", scan(False))]
    for kind, image in pages:
        page_id, content_id = number, number + 1
        number += 2
        if kind == "vector":
            content = b"0 G 2 w 60 60 1071 722 re S BT /F1 40 Tf 640 120 Td (GROUND FLOOR PLAN) Tj ET BT /F1 12 Tf 640 90 Td (Synthetic test sheet - scale 1:100) Tj ET"
            resources = b"<< /Font << /F1 3 0 R >> >>"
        else:
            image_id = number
            number += 1
            iw, ih, jpeg = image
            objects[image_id] = b"<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /DCTDecode /Length %d >>\nstream\n" % (iw, ih, len(jpeg)) + jpeg + b"\nendstream"
            content = b"q %d 0 0 %d 0 0 cm /Im0 Do Q" % (W, H)
            resources = b"<< /XObject << /Im0 %d 0 R >> >>" % image_id
        objects[page_id] = b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Contents %d 0 R /Resources %s >>" % (W, H, content_id, resources)
        objects[content_id] = b"<< /Length %d >>\nstream\n" % len(content) + content + b"\nendstream"
        kids.append(page_id)
    objects[2] = b"<< /Type /Pages /Kids [%s] /Count %d >>" % (b" ".join(b"%d 0 R" % k for k in kids), len(kids))
    body, offsets = b"%PDF-1.4\n", {}
    for key in sorted(objects):
        offsets[key] = len(body)
        body += b"%d 0 obj\n" % key + objects[key] + b"\nendobj\n"
    xref = len(body)
    body += b"xref\n0 %d\n0000000000 65535 f \n" % (max(objects) + 1) + b"".join(b"%010d 00000 n \n" % offsets[k] for k in range(1, max(objects) + 1))
    body += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (max(objects) + 1, xref)
    (HERE / "synthetic-scanned-3-page.pdf").write_bytes(body)
    print("wrote synthetic-scanned-3-page.pdf", len(body), "bytes")


if __name__ == "__main__":
    main()
