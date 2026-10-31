from PIL import Image, ImageOps, ImageDraw
from pathlib import Path

repo = Path.cwd()
folders = [
    '2026-10-30-codex1-i04-expiry-reproof-C-04',
    '2026-10-30-codex1-i04-expiry-reproof-C-05',
    '2026-10-30-codex1-i04-expiry-reproof-C-06',
    '2026-10-30-codex1-i04-expiry-reproof-C-09',
    '2026-10-30-codex1-i04-expiry-reproof-C-14',
    '2026-10-30-codex1-i04-expiry-reproof-T-07',
    '2026-10-30-codex1-i04-expiry-reproof-T-12',
]
files = []
for folder in folders:
    base = repo / 'proof/growth' / folder
    files.extend(sorted(p for p in base.rglob('*') if p.suffix.lower() in {'.png', '.jpg', '.jpeg'}))
out = repo / 'proof/growth/2026-10-30-exchange-i04-bcf/verify/reproof-sheets'
W, H, label_h, cols, rows = 1280, 840, 24, 3, 2
cell_w, cell_h = W // cols, H // rows
thumb_w, thumb_h = cell_w - 10, cell_h - label_h - 8
for page in range((len(files) + cols * rows - 1) // (cols * rows)):
    canvas = Image.new('RGB', (W, H), 'white')
    draw = ImageDraw.Draw(canvas)
    batch = files[page*cols*rows:(page+1)*cols*rows]
    for index, p in enumerate(batch):
        x, y = (index % cols) * cell_w, (index // cols) * cell_h
        label = str(p.relative_to(repo / 'proof/growth'))
        draw.text((x + 4, y + 3), label[:66], fill='black')
        im = Image.open(p).convert('RGB')
        im.thumbnail((thumb_w, thumb_h), Image.Resampling.LANCZOS)
        px, py = x + (cell_w - im.width)//2, y + label_h + (thumb_h - im.height)//2
        canvas.paste(im, (px, py))
        draw.rectangle((x, y + label_h, x + cell_w - 2, y + cell_h - 2), outline='#999999', width=1)
    path = out / f'reproof-contact-{page+1:02}.jpg'
    canvas.save(path, quality=92)
print(f'{len(files)} captures in {(len(files)+cols*rows-1)//(cols*rows)} contact sheets')
