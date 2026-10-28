from pathlib import Path
import json
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "inspection"
OUT.mkdir(exist_ok=True)
FONT = ImageFont.load_default()
SPECS = [
    ("green-desktop", ["browser/r02-fly-walk.json"], 1280),
    ("green-tablet", ["browser/r02-fly-walk.json"], 834),
    ("red-collision-disabled", ["browser/r02-fly-walk-red-collision-disabled-baseline.json", "browser/r02-fly-walk-red-collision-disabled-baseline-tablet.json"], None),
    ("red-blocked-flag-disabled", ["browser/r02-fly-walk-red-blocked-flag-disabled-baseline.json", "browser/r02-fly-walk-red-blocked-flag-disabled-baseline-tablet.json"], None),
]

def entries(json_paths, width):
    result = []
    for rel in json_paths:
        data = json.loads((ROOT / rel).read_text(encoding="utf-8"))
        for shot in data["screenshots"]:
            if width is None or shot["viewport"]["width"] == width:
                result.append((rel, shot))
    return result

mappings = []
for group, paths, width in SPECS:
    selected = entries(paths, width)
    for page, start in enumerate(range(0, len(selected), 6), 1):
        batch = selected[start:start + 6]
        sheet = Image.new("RGB", (1280, 1320), "#f2f2f2")
        draw = ImageDraw.Draw(sheet)
        for i, (json_path, shot) in enumerate(batch):
            x, y = (i % 2) * 640, (i // 2) * 440
            image = Image.open(ROOT / shot["file"]).convert("RGB")
            image = ImageOps.contain(image, (630, 400))
            sheet.paste(image, (x + (640 - image.width) // 2, y))
            draw.text((x + 4, y + 403), f"{json_path} | {shot['file']}", fill="#111111", font=FONT)
        target = OUT / f"{group}-{page:02}.png"
        sheet.save(target, optimize=True)
        mappings.append({"sheet": target.relative_to(ROOT).as_posix(), "captures": [{"manifest": rel, "file": shot["file"], "sha256": shot["sha256"]} for rel, shot in batch]})
        print(target.relative_to(ROOT), len(batch))
(OUT / "inspection-index.json").write_text(json.dumps({"sheets": mappings}, indent=2) + "\n", encoding="utf-8")