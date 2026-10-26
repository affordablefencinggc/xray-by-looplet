"""Window and door tags printed on a plan sheet, and which traced opening each one belongs to.

Many Australian plans tag every window "1200H -1510W ASW" (1200 mm high, 1510 wide, aluminium sliding window) and every door "870 @ 2040" (870 wide, 2040 high),
the second often written as two lines. The wall tracer finds the gaps; the tags say what stands in them and how big it is. A tag is evidence only when it sits
near a gap of about its stated width, so a tag with no such gap near it is counted and reported, never turned into geometry.
"""
from __future__ import annotations

import math
import re

# Plausible stated sizes (mm). A tag outside them is not an opening tag (a ceiling height, a room dimension, a part number).
WINDOW_WIDTH_MM = (300, 6000)
WINDOW_HEIGHT_MM = (300, 3000)
DOOR_WIDTH_MM = (500, 3600)
DOOR_HEIGHT_MM = (1800, 2700)
# A tag belongs to a gap when the stated width is within this fraction (or this many mm, whichever is more) of the measured gap, and the tag sits this close to it.
WIDTH_FRACTION = 0.12
WIDTH_SLACK_MM = 60.0
MAX_DISTANCE_MM = 1500.0
# The head of an opening nobody tagged follows the doors the sheet does tag, when it tags some.
MIN_SILL_MM = 50.0
MAX_TAGS = 400

_WINDOW = re.compile(r'(?<!\d)(\d{3,4})\s*H\s*-?\s*(\d{3,4})\s*W(?:\s*([A-Z]{2,4}))?(?![A-Za-z0-9])')
_DOOR = re.compile(r'(?<!\d)(\d{3,4})\s*@\s*(\d{4})(?!\d)')
_DOOR_WIDTH_LINE = re.compile(r'(\d{3,4})')
_DOOR_HEIGHT_LINE = re.compile(r'@\s*(\d{4})')


def _within(value, limits):
    return limits[0] <= value <= limits[1]


def _union(a, b):
    return (min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3]))


def _near(a, b):
    """Two text boxes close enough to be one tag written on two lines (or side by side), never two tags far apart on the sheet."""
    longest = max(a[2] - a[0], a[3] - a[1], b[2] - b[0], b[3] - b[1])
    centre = lambda box: ((box[0] + box[2]) / 2.0, (box[1] + box[3]) / 2.0)
    (ax, ay), (bx, by) = centre(a), centre(b)
    return math.hypot(ax - bx, ay - by) <= 2.5 * longest


def _tag(kind, width, height, code, text, box):
    return {'kind': kind, 'widthMm': float(width), 'heightMm': float(height), 'code': code, 'text': text,
            'x': round((box[0] + box[2]) / 2.0, 2), 'y': round((box[1] + box[3]) / 2.0, 2),
            'box': [round(value, 2) for value in box]}


def tags_from_lines(lines):
    """The opening tags in a page's text lines ({text, box: (x0, y0, x1, y1) in page points}, in reading order), as {kind, widthMm, heightMm, code, text, x, y, box}.

    A window tag is "<height>H -<width>W <code>"; a code ending in D (ASD, a sliding door) makes it a door, one ending in W a window, and with no usable code a tag
    as tall as a door is a door. A door tag is "<width> @ <height>", on one line or as a line of digits followed by a line starting with @ right beside it.
    """
    tags = []
    skip = set()
    for index, line in enumerate(lines):
        if index in skip:
            continue
        text = ' '.join(str(line['text']).split())
        box = tuple(line['box'])
        window = _WINDOW.search(text)
        if window:
            height, width, code = int(window.group(1)), int(window.group(2)), window.group(3)
            if not (_within(width, WINDOW_WIDTH_MM) and _within(height, WINDOW_HEIGHT_MM)):
                continue
            door = (code[-1] == 'D') if code and code[-1] in 'WD' else height >= DOOR_HEIGHT_MM[0] + 100
            tags.append(_tag('door' if door else 'window', width, height, code, window.group(0), box))
            continue
        door = _DOOR.search(text)
        if door:
            width, height = int(door.group(1)), int(door.group(2))
            if _within(width, DOOR_WIDTH_MM) and _within(height, DOOR_HEIGHT_MM):
                tags.append(_tag('door', width, height, None, door.group(0), box))
            continue
        if index + 1 < len(lines) and _DOOR_WIDTH_LINE.fullmatch(text):
            following = ' '.join(str(lines[index + 1]['text']).split())
            second = _DOOR_HEIGHT_LINE.fullmatch(following)
            if second and _near(box, tuple(lines[index + 1]['box'])):
                width, height = int(text), int(second.group(1))
                if _within(width, DOOR_WIDTH_MM) and _within(height, DOOR_HEIGHT_MM):
                    tags.append(_tag('door', width, height, None, f'{width} @ {height}', _union(box, tuple(lines[index + 1]['box']))))
                    skip.add(index + 1)
        if len(tags) >= MAX_TAGS:
            break
    return tags


def read_page_tags(textpage, view, transform):
    """The opening tags of one pdfium text page. `view` is the page's display matrix and `transform` the function that applies it (source_wireframe's).

    The text is split at line ends; only lines that can be part of a tag get their character boxes read, so a sheet with thousands of characters costs a few hundred calls.
    """
    lines = []
    # pdfium's text keeps the line ends as characters, so a match's offset in the text is the index of its first character box.
    for piece in re.finditer(r'[^\r\n]+', textpage.get_text_range()):
        flat = ' '.join(piece.group(0).split())
        if not (_WINDOW.search(flat) or _DOOR.search(flat) or _DOOR_WIDTH_LINE.fullmatch(flat) or _DOOR_HEIGHT_LINE.fullmatch(flat)):
            continue
        corners = []
        for offset, char in enumerate(piece.group(0)):
            if not char.isspace():
                left, bottom, right, top = textpage.get_charbox(piece.start() + offset, loose=False)
                corners.extend([transform(view, left, bottom), transform(view, right, top)])
        if corners:
            lines.append({'text': piece.group(0), 'box': (min(p[0] for p in corners), min(p[1] for p in corners),
                                                          max(p[0] for p in corners), max(p[1] for p in corners))})
    return tags_from_lines(lines)


def clean_tags(raw):
    """The well-formed tags in whatever a page's `openingTags` holds (an extraction that did not read text has none; a hand-edited one may be wrong), at most MAX_TAGS."""
    tags = []
    for tag in raw if isinstance(raw, list) else []:
        try:
            box = [float(value) for value in tag['box']]
            numbers = [float(tag[key]) for key in ('widthMm', 'heightMm', 'x', 'y')]
            if (tag['kind'] in ('door', 'window') and isinstance(tag['text'], str) and len(box) == 4 and all(math.isfinite(value) for value in box + numbers)
                    and numbers[0] > 0 and numbers[1] > 0):
                tags.append({'kind': tag['kind'], 'widthMm': numbers[0], 'heightMm': numbers[1], 'code': tag.get('code'), 'text': tag['text'][:60],
                             'x': numbers[2], 'y': numbers[3], 'box': box})
        except (KeyError, TypeError, ValueError):
            continue
    return tags[:MAX_TAGS]


def _distance_to_gap_mm(tag, gap, mm_per_pt):
    """Distance in mm from the tag's text (the nearest point of its box, so a long label is not far for being long) to the stretch of wall line the gap covers."""
    x0, y0, x1, y1 = tag['box']
    (along_low, along_high), (across_low, across_high) = ((x0, x1), (y0, y1)) if gap['axis'] == 'h' else ((y0, y1), (x0, x1))
    outside = max(gap['a'] - along_high, 0.0, along_low - gap['b'])
    off_line = max(across_low - gap['perp'], 0.0, gap['perp'] - across_high)
    return math.hypot(outside, off_line) * mm_per_pt


def width_fits(tag, gap):
    return abs(gap['widthMm'] - tag['widthMm']) <= max(WIDTH_FRACTION * tag['widthMm'], WIDTH_SLACK_MM)


def match_tags(tags, gaps, mm_per_pt, max_distance_mm=MAX_DISTANCE_MM):
    """Give each opening the tag that sits nearest it among those of about its width, one tag per opening and one opening per tag.

    Returns ({opening index: tag}, [tags with no opening]). The nearest pair is settled first, so a tag never takes an opening that another tag of the
    same width sits closer to.
    """
    pairs = []
    for gap_index, gap in enumerate(gaps):
        for tag_index, tag in enumerate(tags):
            distance = _distance_to_gap_mm(tag, gap, mm_per_pt)
            if distance <= max_distance_mm and width_fits(tag, gap):
                pairs.append((distance, gap_index, tag_index))
    assigned, used = {}, set()
    for _, gap_index, tag_index in sorted(pairs):
        if gap_index in assigned or tag_index in used:
            continue
        assigned[gap_index] = tags[tag_index]
        used.add(tag_index)
    return assigned, [tag for index, tag in enumerate(tags) if index not in used]


def door_head_mm(tags):
    """The head height the sheet's door tags give (the median of their stated heights), or None when it tags no door."""
    heights = sorted(tag['heightMm'] for tag in tags if tag['kind'] == 'door')
    return heights[len(heights) // 2] if heights else None


def opening_levels(tag, door_head, default_head_mm):
    """(head mm, sill mm) of an opening above the floor.

    A tagged door's head is its stated height. A window's head is level with the sheet's door heads (or the default head when no door is tagged), and its sill is
    that head less its stated height; a window as tall as the doors starts at the floor. An opening nobody tagged takes the door head the sheet gives, if any, and no sill.
    """
    head = door_head if door_head is not None else default_head_mm
    if tag is None:
        return head, 0.0
    if tag['kind'] == 'door':
        return tag['heightMm'], 0.0
    sill = head - tag['heightMm']
    return head, (sill if sill >= MIN_SILL_MM else 0.0)
