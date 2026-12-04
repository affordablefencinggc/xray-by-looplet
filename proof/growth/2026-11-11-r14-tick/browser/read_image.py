# Independent image reader for the R-14 export proof: Pillow (already installed on this machine; nothing was installed for this proof).
# Usage: python -I read_image.py <file> [<bg-tolerance>]   Prints one JSON line: format, size, mode, first and last pixel, and the box of pixels unlike the corners.
import json, sys
from PIL import Image
import PIL

path = sys.argv[1]
tol = int(sys.argv[2]) if len(sys.argv) > 2 else 120
im = Image.open(path)
im.load()
rgb = im.convert("RGB")
w, h = rgb.size
px = rgb.load()
corners = [px[2, 2], px[w - 3, 2], px[2, h - 3], px[w - 3, h - 3]]
bg = tuple(round(sum(c[i] for c in corners) / 4) for i in range(3))
x0, y0, x1, y1, n = w, h, -1, -1, 0
for y in range(h):
    for x in range(w):
        p = px[x, y]
        if abs(p[0] - bg[0]) + abs(p[1] - bg[1]) + abs(p[2] - bg[2]) > tol:
            n += 1
            x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y)
print(json.dumps({"pillow": PIL.__version__, "format": im.format, "size": list(im.size), "mode": im.mode, "pixel_0_0": list(px[0, 0]), "pixel_last": list(px[w - 1, h - 1]),
                  "bg": list(bg), "unlike_bg": n, "box": [x0, y0, x1, y1] if n else None, "dpi": [round(float(x), 2) for x in im.info.get("dpi", ())], "info_keys": sorted(str(k) for k in im.info.keys())}))
