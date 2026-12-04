# Synthetic stand-ins for what an AI image provider might return (R-14). Nothing here is a real render, a customer plan or a real site:
# a drawn "house" on a gradient with the words SYNTHETIC FIXTURE. The PNG fixture is written by png-tools.mjs; this makes the JPEG and WebP ones.
import sys
from PIL import Image, ImageDraw, ImageFont

def scene(w, h, label):
    im = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(im)
    for y in range(h):
        d.line([(0, y), (w, y)], fill=(120 + y * 90 // h, 170 + y * 60 // h, 230 - y * 40 // h))
    d.rectangle([w * 0.25, h * 0.45, w * 0.75, h * 0.85], fill=(200, 190, 170), outline=(40, 40, 40), width=3)
    d.polygon([(w * 0.22, h * 0.45), (w * 0.5, h * 0.22), (w * 0.78, h * 0.45)], fill=(150, 60, 50), outline=(40, 40, 40))
    d.rectangle([w * 0.45, h * 0.62, w * 0.55, h * 0.85], fill=(90, 60, 40))
    font = ImageFont.load_default(size=max(18, h // 14))
    d.text((w * 0.04, h * 0.04), label, fill=(20, 20, 20), font=font)
    return im

out = sys.argv[1]
scene(640, 480, "SYNTHETIC FIXTURE JPEG").save(out + "/render-fixture.jpg", "JPEG", quality=90)
scene(640, 480, "SYNTHETIC FIXTURE WEBP").save(out + "/render-fixture.webp", "WEBP", quality=90)
print("ok")
