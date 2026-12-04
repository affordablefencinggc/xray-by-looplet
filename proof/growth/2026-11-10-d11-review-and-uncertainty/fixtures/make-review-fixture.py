"""Writes synthetic-review-5-page.pdf: a synthetic, A3-landscape, five-page drawing set for the D-11 review-and-uncertainty journey.

Derived from proof/growth/2026-10-29-d11-ocr-scanned-sheets/fixtures/make-scanned-fixture.py (same page size, same 150 dpi scans, same
hand-written PDF objects) and extended with a linework-only vector page, a degraded scan and a second vector page. No
customer drawing, name, address or imagery: every sheet number and title below is invented for this fixture.

Page 1  vector sheet: the title "A-101 GROUND FLOOR PLAN" and a small note are PDF text (a text layer).
        Expected: a suggestion from the page text, "A-101 GROUND FLOOR PLAN", no confidence number.
Page 2  clean scan: one greyscale JPEG image and no text layer. The image shows "A-102 SITE PLAN" in large letters, a small note and linework.
        Expected: a suggestion read by OCR, "A-102 SITE PLAN", with OCR's confidence (at or above the 60 percent floor).
Page 3  linework only: vector lines and rectangles, no text and no image.
        Expected: no suggestion; OCR is asked (the page has no text layer) and finds no text on the page image.
Page 4  degraded scan: one JPEG, no text layer. "A-104 ROOF PLAN" was drawn, then the title area (and only it) was faded, blurred and
        covered in grain, as if that corner was smudged. A person can still read it; OCR reads lines but is under 60 percent sure of all
        of them. Expected: no suggestion, "OCR found no text it is sure of".
Page 5  vector sheet: the title "A-105 SECTIONS" and a small note are PDF text. Expected: a suggestion from the page text, "A-105 SECTIONS".
        It is there so that the journey has three suggestions to review: Accept (page 1), Edit first (page 2, OCR) and Ignore (page 5).

The tuning of page 4 was done with tesseract.js in Node on an image of the same size as the one the app renders; tesseract's score cannot
be set, so what the app actually shows for page 4 is what the browser journey reads and records, not this expectation.

The noise comes from Python's own Mersenne Twister with a fixed seed, so the same Python and Pillow write the same bytes again.
Run from the repository root:  python -I proof/growth/2026-11-10-d11-review-and-uncertainty/fixtures/make-review-fixture.py
"""
import io
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1191, 842          # A3 landscape in points
DPI_SCALE = 150 / 72      # the scans are 150 dpi
HERE = Path(__file__).resolve().parent
BOLD = "C:/Windows/Fonts/arialbd.ttf"
REGULAR = "C:/Windows/Fonts/arial.ttf"
NAME = "synthetic-review-5-page.pdf"

# What is drawn on each page. The degraded pages name how they were spoiled: fade (0 to 1, how far every pixel is pulled toward
# paper grey 205), blur (Gaussian radius in pixels), noise (0 to 1, how much uniform random grey is mixed in) and the noise seed.
PAGES = [
    {"kind": "vector", "title": "A-101 GROUND FLOOR PLAN", "note": "Synthetic test sheet - scale 1:100"},
    {"kind": "scan", "title": "A-102 SITE PLAN", "note": "Synthetic test sheet - scale 1:200"},
    {"kind": "linework"},
    {"kind": "scan", "title": "A-104 ROOF PLAN", "note": None, "degrade": {"fade": 0.5, "blur": 1.5, "noise": 0.45, "seed": 1105, "box": [1200, 1380, 2420, 1560]}},
    {"kind": "vector", "title": "A-105 SECTIONS", "note": "Synthetic test sheet - scale 1:50"},
]


def degrade(image, fade=0.0, blur=0.0, noise=0.0, seed=0, box=None):
    """Spoils a clean scan the way a poor photocopy is spoiled: less contrast, soft edges, grain. With a box (x0, y0, x1, y1 in image
    pixels) only that part of the image is spoiled, as when one corner of a sheet was smudged or wet."""
    whole = image
    if box:
        image = whole.crop(tuple(box))
    if fade:
        image = Image.blend(image, Image.new("L", image.size, 205), fade)
    if blur:
        image = image.filter(ImageFilter.GaussianBlur(blur))
    if noise:
        grain = Image.frombytes("L", image.size, random.Random(seed).randbytes(image.width * image.height))
        image = Image.blend(image, grain, noise)
    if box:
        whole = whole.copy()
        whole.paste(image, tuple(box[:2]))
        return whole
    return image


def scan(title, note, spoil=None):
    image = Image.new("L", (round(W * DPI_SCALE), round(H * DPI_SCALE)), 255)
    draw = ImageDraw.Draw(image)
    draw.rectangle([60, 60, image.width - 60, image.height - 60], outline=0, width=4)
    for x in range(400, 1600, 300):
        draw.line([x, 500, x + 200, 1100], fill=0, width=3)
    draw.rectangle([300, 450, 1700, 1300], outline=0, width=8)
    if title:
        draw.text((1250, 1420), title, font=ImageFont.truetype(BOLD, 96), fill=0)
    if note:
        draw.text((1250, 1560), note, font=ImageFont.truetype(REGULAR, 36), fill=0)
    if spoil:
        image = degrade(image, **spoil)
    out = io.BytesIO()
    image.save(out, "JPEG", quality=85)
    return image.width, image.height, out.getvalue()


def build(pages, path):
    objects = {1: b"<< /Type /Catalog /Pages 2 0 R >>", 3: b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"}
    kids, number = [], 4
    for page in pages:
        page_id, content_id = number, number + 1
        number += 2
        if page["kind"] == "vector":
            content = b"0 G 2 w 60 60 1071 722 re S BT /F1 40 Tf 540 120 Td (%s) Tj ET BT /F1 12 Tf 540 90 Td (%s) Tj ET" % (page["title"].encode("ascii"), page["note"].encode("ascii"))
            resources = b"<< /Font << /F1 3 0 R >> >>"
        elif page["kind"] == "linework":
            content = b"0 G 2 w 60 60 1071 722 re S 4 w 150 220 660 400 re S 1.5 w 200 620 m 290 330 l S 340 620 m 430 330 l S 480 620 m 570 330 l S 620 620 m 710 330 l S 2 w 860 220 250 400 re S 860 420 m 1110 420 l S"
            resources = b"<< >>"
        else:
            image_id = number
            number += 1
            iw, ih, jpeg = scan(page.get("title"), page.get("note"), page.get("degrade"))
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
    Path(path).write_bytes(body)
    return len(body)


if __name__ == "__main__":
    print("wrote", NAME, build(PAGES, HERE / NAME), "bytes,", len(PAGES), "pages")
