"""Independent raster reader for the sheet PNG written by Chromium."""
import json, sys
from PIL import Image, __version__ as pillow_version

image = Image.open(sys.argv[1]).convert("RGBA")
width, height = image.size
alpha = image.getchannel("A")
hist = alpha.histogram()
sample = image.copy()
sample.thumbnail((160, 160))
colors = sample.convert("RGB").getcolors(160 * 160) or []
pale_red = 0
for r, g, b, a in sample.get_flattened_data():
    if r > 220 and 120 <= g <= 240 and 120 <= b <= 240 and abs(g - b) < 22:
        pale_red += 1
raw = image.info.get("dpi")
ppm_x = ppm_y = 0
with open(sys.argv[1], "rb") as png:
    data = png.read()
offset = 8
while offset + 12 <= len(data):
    length = int.from_bytes(data[offset:offset+4], "big")
    kind = data[offset+4:offset+8]
    if kind == b"pHYs" and length == 9:
        ppm_x = int.from_bytes(data[offset+8:offset+12], "big")
        ppm_y = int.from_bytes(data[offset+12:offset+16], "big")
        break
    offset += length + 12
print(json.dumps({
    "reader": "Pillow " + pillow_version,
    "width": width, "height": height,
    "ppmX": ppm_x, "ppmY": ppm_y,
    "dpiFromPpm": round(ppm_x * 0.0254, 2),
    "alphaExtrema": alpha.getextrema(),
    "transparentPixels": hist[0],
    "opaquePixels": hist[255],
    "colorSamples": len(colors),
    "paleRedPixels": pale_red,
    "thumbnail": [sample.width, sample.height],
    "dpiInfo": raw,
}))
