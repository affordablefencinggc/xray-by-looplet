"""Topic 4: the opening-tag vocabulary printed on the public sample sheets, from their text layer only (counts and strings, nothing else is kept).

Four families are counted for every page of every third-party PDF tracked in this repository (the public sets and the engine fixtures; the owner's own plan is never passed to this script):
  1. shorthand   "<NN>-<NN><text>": two numbers joined by a hyphen and what follows them (the family "12-30asw" belongs to; most other strings of this shape are not openings)
  2. width+code  a line of 3 or 4 digits followed at once by a line of 2 to 4 capital letters ("870" then "CSD")
  3. printed     "<height>H -<width>W <code>" and "<width> @ <height>" size tags (the families the reader had before)
  4. schedule    a line that names MARK, HEIGHT and WIDTH (an opening schedule header)
Text that a PDF export breaks into one line per character is rejoined first (runs of one-character lines).

Run from the repository root:
    python -I proof/growth/2026-10-27-plan-tag-shorthand/analysis/vocabulary.py > proof/growth/2026-10-27-plan-tag-shorthand/analysis/vocabulary.txt
"""
import collections
import re
import subprocess
import sys

import pypdfium2 as pdfium

SHORTHAND = re.compile(r"(?<![\d.\-/])(\d{2})-(\d{2})(?![\d-])\s?([A-Za-z]{1,16}(?:\s[A-Za-z]{2,12})?)?")
PRINTED_WINDOW = re.compile(r"(?<!\d)(\d{3,4})\s*H\s*-?\s*(\d{3,4})\s*W(?:\s*([A-Z]{2,4}))?(?![A-Za-z0-9])")
PRINTED_DOOR = re.compile(r"(?<!\d)(\d{3,4})\s*@\s*(\d{4})(?!\d)")


def tracked_pdfs():
    names = subprocess.run(["git", "ls-files", "*.pdf"], capture_output=True, text=True, check=True).stdout.split()
    keep = [n for n in names if n.startswith(("public/", "engine/fixtures/"))]
    seen, out = {}, []
    for name in keep:
        key = open(name, "rb").read()
        digest = hash(key)
        if digest in seen:        # engine/fixtures/residential-ruffles-seeka.pdf is public/models/ruffles/source.pdf, and the Caroline pair likewise
            continue
        seen[digest] = name
        out.append(name)
    return out


def candidates(text):
    lines = re.split(r"[\r\n]+", text)
    out, run = [], []
    for line in lines:
        if len(line) == 1:
            run.append(line)
            continue
        if run:
            out.append("".join(run))
            run = []
        out.append(line)
    if run:
        out.append("".join(run))
    return out, lines


def main():
    for path in tracked_pdfs():
        try:
            pdf = pdfium.PdfDocument(path)
        except Exception as error:
            print(f"== {path}: unreadable ({type(error).__name__})")
            continue
        tables = {name: collections.defaultdict(lambda: [0, set()]) for name in ("shorthand", "width+code", "printed", "schedule")}
        for number in range(1, len(pdf) + 1):
            try:
                text = pdf[number - 1].get_textpage().get_text_range()
            except Exception:
                continue
            lines, raw = candidates(text)
            for line in lines:
                for match in SHORTHAND.finditer(line):
                    key = f"{match.group(1)}-{match.group(2)} {match.group(3) or ''}".strip()
                    tables["shorthand"][key][0] += 1
                    tables["shorthand"][key][1].add(number)
                for pattern in (PRINTED_WINDOW, PRINTED_DOOR):
                    for match in pattern.finditer(line):
                        tables["printed"][match.group(0)][0] += 1
                        tables["printed"][match.group(0)][1].add(number)
                upper = " ".join(line.upper().split())
                if re.search(r"\bMARK\b", upper) and re.search(r"\bHEIGHT\b", upper) and re.search(r"\bWIDTH\b", upper):
                    tables["schedule"][upper[:60]][0] += 1
                    tables["schedule"][upper[:60]][1].add(number)
            flat = [" ".join(line.split()) for line in raw]
            for index in range(len(flat) - 1):
                if re.fullmatch(r"\d{3,4}", flat[index]) and re.fullmatch(r"[A-Z]{2,4}", flat[index + 1]):
                    key = f"{flat[index]} {flat[index + 1]}"
                    tables["width+code"][key][0] += 1
                    tables["width+code"][key][1].add(number)
        print(f"== {path} ({len(pdf)} pages)")
        for name, table in tables.items():
            if not table:
                continue
            ordered = sorted(table.items(), key=lambda item: (-item[1][0], item[0]))
            print(f"   {name}: {len(table)} distinct, {sum(v[0] for v in table.values())} in all")
            for key, (count, pages) in ordered[:40]:
                shown = sorted(pages)
                print(f"      {count:4d}  {key.encode('ascii', 'replace').decode('ascii')!r}  pages {shown[:12]}{' ...' if len(shown) > 12 else ''}")


if __name__ == "__main__":
    sys.exit(main())
