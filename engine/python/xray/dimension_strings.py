"""The dimension strings a plan sheet prints ("22580", "15,520") and the check of a traced model's overall size against them.

A scale the engine verified is a printed note ("1:100") and a paper size. A sheet printed shrunk to fit its paper still says 1:100, and then every length in the model is wrong by the same
factor. The sheet's own overall dimensions are the one thing on it that can confirm the scale: if the model's width and depth agree with strings printed beside the building, the scale is
right. Only agreement is reported. A sheet with no overall dimension, or one the model does not match, says nothing, because that is not evidence of a wrong scale.
"""
import math
import re

DIMENSION_MIN_MM = 1000
DIMENSION_MAX_MM = 100000
MAX_STRINGS = 200
# A sheet read as more wall runs than this is not read as a plan (the sheet choice treats it the same way: PLAUSIBLE_WALLS): roof sheeting or hatching read as walls. Two numbers that happen to match the
# extent of such a reading are a coincidence, and a plan is never confirmed by one, so the check is not made.
DIMENSION_CHECK_MAX_WALLS = 150
# A string agrees with an overall size when it is within this fraction of it (at least DIMENSION_TOLERANCE_MIN_MM): overall dimensions are rounded, and run to the wall's face or its centre.
DIMENSION_TOLERANCE = 0.02
DIMENSION_TOLERANCE_MIN_MM = 100.0
# A dimension string sits outside the walls it measures, along the side it belongs to: this far in from the wall line still counts as outside, and the string's centre may be this
# fraction of the span past either end of the walls.
OUTSIDE_MARGIN_MM = 600.0
SPAN_SLACK = 0.10

_WHOLE_LINE = re.compile(r'(\d{1,3}(?:[ ,.]\d{3})+|\d{4,6})(?:\s*mm)?', re.IGNORECASE)


def parse_dimension(text):
    """The millimetres a line of text states, or None: the whole line must be a number of 1,000 to 100,000 ("22580", "22 580", "22,580", "22.580", "22580 mm")."""
    match = _WHOLE_LINE.fullmatch(' '.join(str(text).split()))
    if not match:
        return None
    value = int(re.sub(r'[ ,.]', '', match.group(1)))
    return value if DIMENSION_MIN_MM <= value <= DIMENSION_MAX_MM else None


def dimension_strings_from_lines(lines, limit=MAX_STRINGS):
    """The dimension strings among text lines ({'text', 'box': (left, top, right, bottom)} in page points from the top left), each at the centre of its text."""
    strings = []
    for line in lines:
        value = parse_dimension(line['text'])
        if value is None:
            continue
        box = [float(number) for number in line['box']]
        strings.append({'text': ' '.join(str(line['text']).split()), 'valueMm': value, 'x': (box[0] + box[2]) / 2.0, 'y': (box[1] + box[3]) / 2.0, 'box': box})
        if len(strings) >= limit:
            break
    return strings


def read_page_dimension_strings(textpage, view, transform):
    """The dimension strings of one pdfium text page. `view` is the page's display matrix and `transform` the function that applies it (source_wireframe's).

    Only lines that are a whole number get their character boxes read, so a sheet with thousands of characters costs a few hundred calls at most.
    """
    lines = []
    for piece in re.finditer(r'[^\r\n]+', textpage.get_text_range()):
        if parse_dimension(piece.group(0)) is None:
            continue
        corners = []
        for offset, char in enumerate(piece.group(0)):
            if not char.isspace():
                left, bottom, right, top = textpage.get_charbox(piece.start() + offset, loose=False)
                corners.extend([transform(view, left, bottom), transform(view, right, top)])
        if corners:
            lines.append({'text': piece.group(0), 'box': (min(p[0] for p in corners), min(p[1] for p in corners), max(p[0] for p in corners), max(p[1] for p in corners))})
        if len(lines) >= MAX_STRINGS:
            break
    return dimension_strings_from_lines(lines)


def clean_dimension_strings(raw):
    """The well-formed strings in whatever a page's `dimensionStrings` holds (an extraction that did not read text has none; a hand-edited one may be wrong), at most MAX_STRINGS."""
    strings = []
    for item in raw if isinstance(raw, list) else []:
        try:
            box = [float(value) for value in item['box']]
            numbers = [float(item[key]) for key in ('valueMm', 'x', 'y')]
            if (isinstance(item['text'], str) and len(box) == 4 and all(math.isfinite(value) for value in box + numbers)
                    and DIMENSION_MIN_MM <= numbers[0] <= DIMENSION_MAX_MM):
                strings.append({'text': item['text'][:40], 'valueMm': numbers[0], 'x': numbers[1], 'y': numbers[2], 'box': box})
        except (KeyError, TypeError, ValueError, IndexError):
            continue
        if len(strings) >= MAX_STRINGS:
            break
    return strings


def _agrees(value_mm, model_mm):
    return abs(value_mm - model_mm) <= max(DIMENSION_TOLERANCE_MIN_MM, DIMENSION_TOLERANCE * model_mm)


def check_dimensions(strings, rect, mm_per_pt):
    """Whether the sheet's dimension strings agree with the model's overall size, or None when the sheet has no dimension strings.

    `rect` is the walls' bounding box in page points (left, top, right, bottom). The width is the walls' extent across the sheet and the depth their extent down it. A string agrees with
    the width when it is within tolerance of it and sits above or below the walls with its centre along their span; it agrees with the depth the same way from the left or the right. The
    closest string wins each axis. Returns {'checked': strings read, 'agree': [{'axis', 'modelMm', 'sheetMm', 'text'}]}, the agreeing list empty when none does.
    """
    if not strings:
        return None
    x0, z0, x1, z1 = rect
    margin = OUTSIDE_MARGIN_MM / mm_per_pt
    spans = {'width': (x0, x1, (x1 - x0) * mm_per_pt), 'depth': (z0, z1, (z1 - z0) * mm_per_pt)}
    agree = []
    for axis, (low, high, model_mm) in spans.items():
        slack = SPAN_SLACK * (high - low)
        best = None
        for item in strings:
            along, across = (item['x'], item['y']) if axis == 'width' else (item['y'], item['x'])
            low_across, high_across = (z0, z1) if axis == 'width' else (x0, x1)
            outside = across <= low_across + margin or across >= high_across - margin
            if not (_agrees(item['valueMm'], model_mm) and low - slack <= along <= high + slack and outside):
                continue
            if best is None or abs(item['valueMm'] - model_mm) < abs(best['valueMm'] - model_mm):
                best = item
        if best is not None:
            agree.append({'axis': axis, 'modelMm': int(round(model_mm)), 'sheetMm': int(round(best['valueMm'])), 'text': best['text']})
    return {'checked': len(strings), 'agree': agree}
