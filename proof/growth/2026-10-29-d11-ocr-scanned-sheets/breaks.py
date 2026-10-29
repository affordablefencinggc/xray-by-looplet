"""Break the D-11 OCR code on purpose, one change at a time, run sheetSuggestions.test.ts, and restore the file with git. Run from the repository root on a clean tree."""
import re
import subprocess

BREAKS = [
    ("unsure OCR text is offered", "src/studio/sheetSuggestions.ts", "line.confidence >= OCR_MIN_CONFIDENCE && usable(line.text)", "usable(line.text)"),
    ("OCR suggestion loses its OCR label", "src/studio/sheetSuggestions.ts", 'basis: "OCR", confidence: Math.round(pick.confidence) };', 'basis: "page text" } as SheetSuggestion;'),
    ("OCR is run on pages that have text", "src/studio/sheetSuggestionsPdf.ts", 'entry.state === "none" && entry.reason === "no text found on this page"', 'entry.state === "none" || true'),
    ("the register shows OCR text as page text", "src/studio/SheetManager.tsx", "Suggested name read by OCR from the page image (not confirmed, OCR confidence {entry.confidence}%): ", "Suggested name from the page text (not confirmed): "),
    ("the OCR files come from a CDN", "src/studio/sheetOcr.ts", 'langPath: new URL("/ocr", location.href).href,', 'langPath: "https://tessdata.projectnaptha.com/4.0.0",'),
    ("line heights are not measured", "src/studio/sheetSuggestions.ts", "height: line.bbox.y1 - line.bbox.y0", "height: 0"),
]
for name, rel, old, new in BREAKS:
    text = open(rel, newline="").read()
    if text.count(old) != 1:
        print(f"!! {name}: found {text.count(old)} times"); continue
    open(rel, "w", newline="").write(text.replace(old, new))
    try:
        r = subprocess.run(["node", "--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/sheetSuggestions.test.ts"], capture_output=True, text=True, encoding="utf-8", timeout=600)
        red = sorted(set(re.findall(r"^not ok \d+ - (.+)$", r.stdout, re.M)))
        print(("RED  " if red else "GREEN"), name, "->", red, flush=True)
    finally:
        subprocess.run(["git", "checkout", "--", rel])
