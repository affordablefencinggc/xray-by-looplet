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

# An opening schedule ("MARK TYPE HEIGHT WIDTH DESCRIPTION", a row per mark) says what the marks beside the openings on the plan ("D1") stand for. Sizes outside these are not an opening's
# (a roller door may be 4 m wide and 3.4 m high, so the limits are wider than a printed door tag's).
SCHEDULE_WIDTH_MM = (300, 6000)
SCHEDULE_HEIGHT_MM = (300, 4500)
MAX_SCHEDULE_ROWS = 200
MAX_MARK_RANGE = 9
_MARK_WORD = re.compile(r'\bMARK\b')
_HEIGHT_WORD = re.compile(r'\bHEIGHT\b')
_WIDTH_WORD = re.compile(r'\bWIDTH\b')
_SIZE_WORD = re.compile(r'\bSIZE\b')
_SCHEDULE_HEADING = re.compile(r'\b(DOOR|WINDOW|OPENING)\s+SCHEDULE\b')
_MARK = re.compile(r'([A-Z]{1,4})-?(\d{1,3})')
_BARE_OPENING_MARK = re.compile(r'^(D|SD|GD|W)-?(0?[1-9]|[1-9]\d)$')
_ROW = re.compile(r'([A-Z]{1,4})-?(\d{1,3})(?:\s*-\s*(\d{1,3}))?\s+(.*)')
_NUMBER = re.compile(r'(?<![\w.])(\d{2,4})(?:\s*MM)?(?![\w.])')
_DIM_PAIR = re.compile(r'(?<!\d)(\d{3,4})\s*[xX×]\s*(\d{3,4})(?!\d)')
_WALL_STUD_SPEC = re.compile(r'\b(90|70)\s*[xX×]\s*(45|35)(?:\s*(?:mm\b)?\s*(MGP\d+|F\d+|H2|T2|STUD|FRAME|FRAMING)?)?', re.IGNORECASE)
_WALL_MM_STUD = re.compile(r'\b(90|70)\s*mm\s+(?:timber\s+)?(?:stud|wall\s+frame|wall\s+framing|internal\s+wall|external\s+wall)\b', re.IGNORECASE)

# Shorthand tags: some drawing offices tag an opening "<height>-<width><code>" in decimetres, "12-30asw" being a window 1200 high and 3000 wide ("21-24SD" a door 2100 high and
# 2400 wide), or a door's width alone with its code on the next line ("870" then "CSD"). Read on the public Ruffles drawing set (pages 5 to 8, 11 to 14, 20 and 21) and nowhere else:
# every other "NN-NN word" in the text of the public sets is a slab range, a specification number or an imperial size, so only a code known to mean a door or a window counts.
# code with no spaces, upper case -> (kind, type, the code as shown, overhead). An overhead door (roller, sectional, panelift) is a garage or shed door: its height says nothing about
# where the heads of the sheet's other openings are, so it never sets the sheet's door head.
SHORTHAND_CODES = {
    'ASW': ('window', 'sliding window', 'ASW', False),
    'ASD': ('door', 'sliding door', 'ASD', False),
    'SD': ('door', 'sectional door', 'SD', True),
    'ROLLERDOOR': ('door', 'roller door', 'ROLLER DOOR', True),
    'PANELIFTDOOR': ('door', 'panelift door', 'PANELIFT DOOR', True),
}
# A code that gives a width only, on the line after it ("870" then "CSD", a cavity sliding door): the door's height is not stated.
SHORTHAND_WIDTH_ONLY_CODES = {'CSD': ('door', 'cavity sliding door', 'CSD')}
# Plausible shorthand sizes (mm). A garage or shed door is wider and taller than a house door, a sliding window wider than a printed window tag.
SHORTHAND_WINDOW_WIDTH_MM = (300, 6000)
SHORTHAND_WINDOW_HEIGHT_MM = (300, 3000)
SHORTHAND_DOOR_WIDTH_MM = (500, 6000)
SHORTHAND_DOOR_HEIGHT_MM = (1800, 4500)
_SHORTHAND = re.compile(r'(?<![\w.\-/])(\d{2})-(\d{2})\s?(ASW|ASD|SD|ROLLER\s?DOOR|PANELIFT\s?DOOR)(?![A-Za-z0-9])', re.IGNORECASE)
# The shortest shorthand text ("12-30SD") and how far apart, in character sizes, neighbouring characters of turned text may be (it is broken into one line per character by some exports).
SHORTHAND_MIN_RUN = 7
RUN_GAP_UNITS = 2.2
RUN_OFF_LINE_UNITS = 0.6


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
    return {'kind': kind, 'widthMm': float(width), 'heightMm': None if height is None else float(height), 'code': code, 'text': text,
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


def shorthand_tags_from_lines(lines):
    """The shorthand tags in candidate text lines ({text, box}, one tag's text each, in reading order): "<height>-<width><code>" in decimetres, or a door's width and, on the line
    after it and close beside it, the code CSD.

    Only a code in SHORTHAND_CODES (or SHORTHAND_WIDTH_ONLY_CODES) is a tag, and only with a size an opening can have; anything else stays unmapped. A tag gets its `type`, `shorthand`
    (always true) and, for a roller, sectional or panelift door, `overhead` (true). A door with no stated height has `heightMm` None.
    """
    tags = []
    skip = set()
    for index, line in enumerate(lines):
        if index in skip:
            continue
        text = ' '.join(str(line['text']).split())
        box = tuple(line['box'])
        match = _SHORTHAND.fullmatch(text)
        if match:
            height, width = int(match.group(1)) * 100, int(match.group(2)) * 100
            kind, type_name, code, overhead = SHORTHAND_CODES[re.sub(r'\s+', '', match.group(3)).upper()]
            sizes = (SHORTHAND_WINDOW_WIDTH_MM, SHORTHAND_WINDOW_HEIGHT_MM) if kind == 'window' else (SHORTHAND_DOOR_WIDTH_MM, SHORTHAND_DOOR_HEIGHT_MM)
            if _within(width, sizes[0]) and _within(height, sizes[1]):
                tag = _tag(kind, width, height, code, text, box)
                tag.update(type=type_name, shorthand=True, **({'overhead': True} if overhead else {}))
                tags.append(tag)
        elif index + 1 < len(lines) and _DOOR_WIDTH_LINE.fullmatch(text):
            following = ' '.join(str(lines[index + 1]['text']).split()).upper()
            if following in SHORTHAND_WIDTH_ONLY_CODES and _near(box, tuple(lines[index + 1]['box'])) and _within(int(text), DOOR_WIDTH_MM):
                kind, type_name, code = SHORTHAND_WIDTH_ONLY_CODES[following]
                tag = _tag(kind, int(text), None, code, f'{int(text)} {code}', _union(box, tuple(lines[index + 1]['box'])))
                tag.update(type=type_name, shorthand=True)
                tags.append(tag)
                skip.add(index + 1)
        if len(tags) >= MAX_TAGS:
            break
    return tags


def _schedule_row(text):
    """(mark keys, type words, the first two numbers) of an opening schedule row such as "D0-1 ROLLER DOOR 3400 2850 COLORBOND", or None when the line is not a row.

    A row starts with a mark (a letter or two and a number, "D-04" or "W01"; "D0-1" is D0 and D1) and has at least two numbers after it. The type is the words before the first number.
    """
    row = _ROW.match(text)
    if row is None:
        return None
    numbers = list(_NUMBER.finditer(row.group(4)))
    if len(numbers) < 2:
        return None
    prefix, first, last = row.group(1), row.group(2), row.group(3)
    keys = [prefix + first]
    if last is not None:
        if not 0 < int(last) - int(first) <= MAX_MARK_RANGE:
            return None
        keys = [prefix + str(number).zfill(len(first)) for number in range(int(first), int(last) + 1)]
    return keys, row.group(4)[:numbers[0].start()].strip(), (int(numbers[0].group(1)), int(numbers[1].group(1)))


def _schedule_kind(type_text, key):
    words = set(re.findall(r'[A-Z]+', type_text))
    door, window = bool(words & {'DOOR', 'DOORS'}), bool(words & {'WINDOW', 'WINDOWS', 'WIN'})
    if door and window:
        return None
    if door or window:
        return 'door' if door else 'window'
    return {'D': 'door', 'SD': 'door', 'GD': 'door', 'W': 'window'}.get(re.match(r'[A-Z]+', key).group(0))


def _dimension_pair_row(text, section_kind=None):
    """Parse an Australian schedule row such as 'D01 ENTRY DOOR 920 x 2040' or 'W01 SLIDING 1800 x 1200'."""
    row = _ROW.match(text)
    if row is None:
        return None
    pair = _DIM_PAIR.search(row.group(4))
    if pair is None:
        return None
    prefix, first, last = row.group(1), row.group(2), row.group(3)
    keys = [prefix + first]
    if last is not None:
        if not 0 < int(last) - int(first) <= MAX_MARK_RANGE:
            return None
        keys = [prefix + str(number).zfill(len(first)) for number in range(int(first), int(last) + 1)]
    type_text = row.group(4)[:pair.start()].strip()
    a, b = int(pair.group(1)), int(pair.group(2))
    # Infer W x H vs H x W when explicit H/W markers exist, else standard AU W x H (except doors where height >= 1800)
    tail = row.group(4)[pair.start():pair.end() + 4]
    kind = _schedule_kind(type_text, keys[0]) or section_kind
    if kind is None:
        return None
    if re.search(r'\d+\s*H\s*[xX×]\s*\d+\s*W', tail):
        height, width = a, b
    elif re.search(r'\d+\s*W\s*[xX×]\s*\d+\s*H', tail):
        width, height = a, b
    elif kind == 'door' and 1800 <= a <= 2700 and b < 1800:
        height, width = a, b
    else:
        width, height = a, b
    return keys, kind, type_text, width, height


_LEGEND_NOISE = re.compile(r'\b(?:DOOR\s+NUMBER|WINDOW\s+NUMBER|REFER\s+TO\s+(?:DOOR\s+)?SCHEDULES?)\b', re.IGNORECASE)
_CODE_HEADER = re.compile(r'\b(?:CODE|MARK)\b')
_CODE_ROW_START = re.compile(r'(?<!\w)(?:(D|SD|GD|W)-?(0?[1-9]|[1-9]\d))\b')


def _parse_schedule_blob(blob, section_kind, height_first):
    """Parse one or more schedule rows from a pypdfium2 text line where columns or rows were joined on one line."""
    # Truncate at Grand total / NOTES so trailing notes never pollute the last row
    cut = re.split(r'\b(?:GRAND\s+TOTAL|DOOR\s+NOTES|WINDOW\s+NOTES|NOTES\s*:)\b', blob, maxsplit=1)[0]
    matches = list(_CODE_ROW_START.finditer(cut))
    if not matches:
        return []
    rows = []
    for i, m in enumerate(matches):
        start = m.start()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(cut)
        seg = cut[start:end].strip()
        key = m.group(1) + m.group(2)
        rest = seg[m.end() - start:].strip()
        if not rest:
            continue
        # Extract integer dimensions >= 300 mm (skip small embedded numbers like '120mm reveal' or 'BAL 29' or qty '1'/'3')
        rest_clean = re.sub(r'\b\d{2,3}\s*MM\s+REVEAL\b', ' ', rest)
        rest_clean = re.sub(r'\bBAL\s*\d+\b', ' ', rest_clean)
        nums = [int(n.group(1)) for n in _NUMBER.finditer(rest_clean) if int(n.group(1)) >= 300]
        if len(nums) < 2:
            continue
        first, second = nums[0], nums[1]
        height, width = (first, second) if height_first else (second, first)
        type_text = _NUMBER.split(rest)[0].strip(' -–—:,./')
        kind = _schedule_kind(type_text, key) or section_kind
        if kind is None:
            continue
        if _within(width, SCHEDULE_WIDTH_MM) and _within(height, SCHEDULE_HEIGHT_MM):
            rows.append((key, kind, type_text[:40], float(width), float(height)))
    return rows


def schedule_marks(texts):
    """The marks an opening schedule defines, as ({mark: {kind, widthMm, heightMm, type}}, the indices of the lines that are the schedule).

    A schedule is a header line that names MARK, HEIGHT and WIDTH (in either order; the order says which number is which), OR a DOOR/WINDOW/OPENING SCHEDULE
    section with WxH or HEIGHT/WIDTH column rows (including pypdfium2 lines that concatenate multiple rows), followed by one row per mark. A row whose type says
    door or window (or whose mark starts with D/SD/GD/W) gives its mark that kind; a size that is not an opening's, or a mark the schedule defines twice with
    different sizes, is left out.
    """
    marks, conflicts, table = {}, set(), set()
    index = 0
    while index < len(texts):
        header = ' '.join(texts[index].upper().split())
        height_word, width_word = _HEIGHT_WORD.search(header), _WIDTH_WORD.search(header)
        if 'MARK' in header and _MARK_WORD.search(header) and height_word and width_word:
            height_first = height_word.start() < width_word.start()
            table.add(index)
            cursor = index + 1
            while cursor < len(texts) and cursor - index <= MAX_SCHEDULE_ROWS:
                row = _schedule_row(' '.join(texts[cursor].upper().split()))
                if row is None:
                    break
                table.add(cursor)
                keys, type_text, (first, second) = row
                height, width = (first, second) if height_first else (second, first)
                for key in keys:
                    kind = _schedule_kind(type_text, key)
                    if kind is None or not (_within(width, SCHEDULE_WIDTH_MM) and _within(height, SCHEDULE_HEIGHT_MM)):
                        continue
                    entry = {'kind': kind, 'widthMm': float(width), 'heightMm': float(height), 'type': type_text[:40]}
                    if key in marks and (marks[key]['kind'], marks[key]['widthMm'], marks[key]['heightMm']) != (kind, entry['widthMm'], entry['heightMm']):
                        conflicts.add(key)
                    marks.setdefault(key, entry)
                cursor += 1
            index = cursor
            continue
        sched_match = _SCHEDULE_HEADING.search(header)
        has_size_hdr = 'MARK' in header and _MARK_WORD.search(header) and _SIZE_WORD.search(header)
        next_has_hw = any(
            'MARK' in ' '.join(texts[k].upper().split())
            and _MARK_WORD.search(' '.join(texts[k].upper().split()))
            and _HEIGHT_WORD.search(' '.join(texts[k].upper().split()))
            and _WIDTH_WORD.search(' '.join(texts[k].upper().split()))
            for k in range(index + 1, min(len(texts), index + 3))
        )
        if (sched_match and not next_has_hw) or has_size_hdr:
            section_kind = 'door' if (sched_match and sched_match.group(1) == 'DOOR') else ('window' if (sched_match and sched_match.group(1) == 'WINDOW') else None)
            height_first = False
            table.add(index)
            cursor = index + 1
            blank_skip = 0
            while cursor < len(texts) and cursor - index <= MAX_SCHEDULE_ROWS:
                line_text = ' '.join(texts[cursor].upper().split())
                if not line_text:
                    cursor += 1
                    continue
                # Split if a second schedule header (e.g. WINDOW SCHEDULE) appears mid-line (common in pypdfium2)
                sub_parts = re.split(r'(?=\b(?:DOOR|WINDOW|OPENING)\s+SCHEDULE\b)', line_text)
                matched_any = False
                for part in sub_parts:
                    part = part.strip()
                    if not part:
                        continue
                    sub_sched = _SCHEDULE_HEADING.search(part)
                    if sub_sched:
                        section_kind = 'door' if sub_sched.group(1) == 'DOOR' else ('window' if sub_sched.group(1) == 'WINDOW' else section_kind)
                        matched_any = True
                    hw = _HEIGHT_WORD.search(part)
                    ww = _WIDTH_WORD.search(part)
                    if hw and ww:
                        height_first = hw.start() < ww.start()
                        matched_any = True
                    if _MARK_WORD.search(part) and (_SIZE_WORD.search(part) or ww):
                        matched_any = True
                    # Try standard WxH single-row format first
                    parsed = _dimension_pair_row(part, section_kind)
                    if parsed is not None:
                        matched_any = True
                        keys, kind, type_text, width, height = parsed
                        for key in keys:
                            if not (_within(width, SCHEDULE_WIDTH_MM) and _within(height, SCHEDULE_HEIGHT_MM)):
                                continue
                            entry = {'kind': kind, 'widthMm': float(width), 'heightMm': float(height), 'type': type_text[:40]}
                            if key in marks and (marks[key]['kind'], marks[key]['widthMm'], marks[key]['heightMm']) != (kind, entry['widthMm'], entry['heightMm']):
                                conflicts.add(key)
                            marks.setdefault(key, entry)
                        continue
                    # Try column-ordered CODE / DESCRIPTION / HEIGHT / WIDTH rows (single or concatenated)
                    blob_rows = _parse_schedule_blob(part, section_kind, height_first)
                    if blob_rows:
                        matched_any = True
                        for key, kind, type_text, width, height in blob_rows:
                            entry = {'kind': kind, 'widthMm': width, 'heightMm': height, 'type': type_text}
                            if key in marks and (marks[key]['kind'], marks[key]['widthMm'], marks[key]['heightMm']) != (kind, entry['widthMm'], entry['heightMm']):
                                conflicts.add(key)
                            marks.setdefault(key, entry)
                if not matched_any:
                    blank_skip += 1
                    if blank_skip > 2:
                        break
                    cursor += 1
                    continue
                blank_skip = 0
                table.add(cursor)
                cursor += 1
            index = cursor
            continue
        index += 1
    for key in conflicts:
        marks.pop(key, None)
    return (marks, table) if marks else ({}, set())


def extract_schedule_totals_from_pages(texts_by_page):
    """Extract total scheduled wall openings (doors + windows) across the PDF set for #163 reconciliation.

    Reads Door Schedule and Window Schedule tables, honouring explicit per-row quantities or 'Grand total'
    rows when present, and falls back to counting distinct scheduled opening marks. Returns None when no
    opening schedule is detected.
    """
    door_total = 0
    window_total = 0
    schedule_page = None
    row_qty_re = re.compile(r'\b(\d{1,2})\s*$')
    grand_total_re = re.compile(r'\bGRAND\s+TOTAL\b[:\s]*(\d{1,3})\b', re.IGNORECASE)

    for page_num in sorted(texts_by_page):
        raw_text = str(texts_by_page[page_num] or '')
        lines = [' '.join(line.split()) for line in raw_text.splitlines() if line.strip()]
        marks, table_idx = schedule_marks(lines)
        if not marks:
            continue
        if schedule_page is None:
            schedule_page = int(page_num)
        # Check for explicit per-section Grand total lines first
        section_kind = None
        explicit_doors = None
        explicit_windows = None
        for idx in sorted(table_idx):
            up = lines[idx].upper()
            for part in re.split(r'(?=\b(?:DOOR|WINDOW|OPENING)\s+SCHEDULE\b)', up):
                m_hdr = _SCHEDULE_HEADING.search(part)
                if m_hdr:
                    section_kind = 'door' if m_hdr.group(1) == 'DOOR' else ('window' if m_hdr.group(1) == 'WINDOW' else section_kind)
                m_gt = grand_total_re.search(part)
                if m_gt:
                    qty = int(m_gt.group(1))
                    if 0 < qty <= 200:
                        if section_kind == 'door':
                            explicit_doors = (explicit_doors or 0) + qty
                        elif section_kind == 'window':
                            explicit_windows = (explicit_windows or 0) + qty
        # Also inspect trailing small integer quantities on schedule row segments when no Grand total exists
        row_doors = 0
        row_windows = 0
        seen_keys = set()
        for idx in sorted(table_idx):
            up = lines[idx].upper()
            for part in re.split(r'(?=\b(?:DOOR|WINDOW|OPENING)\s+SCHEDULE\b)', up):
                cut = re.split(r'\b(?:GRAND\s+TOTAL|DOOR\s+NOTES|WINDOW\s+NOTES|NOTES\s*:)\b', part, maxsplit=1)[0]
                matches = list(_CODE_ROW_START.finditer(cut))
                for i, m in enumerate(matches):
                    key = m.group(1) + m.group(2)
                    if key not in marks or key in seen_keys:
                        continue
                    seen_keys.add(key)
                    seg_end = matches[i + 1].start() if i + 1 < len(matches) else len(cut)
                    seg = cut[m.end():seg_end].strip()
                    m_qty = row_qty_re.search(seg)
                    qty = int(m_qty.group(1)) if m_qty and 1 <= int(m_qty.group(1)) <= 30 else 1
                    if marks[key]['kind'] == 'door':
                        row_doors += qty
                    else:
                        row_windows += qty
        # Fall back to mark count for any marks not matched by _CODE_ROW_START
        for key, info in marks.items():
            if key in seen_keys:
                continue
            if info['kind'] == 'door':
                row_doors += 1
            else:
                row_windows += 1
        door_total += explicit_doors if explicit_doors is not None else row_doors
        window_total += explicit_windows if explicit_windows is not None else row_windows

    total = door_total + window_total
    if total <= 0:
        return None
    return {
        'total': int(total),
        'doors': int(door_total),
        'windows': int(window_total),
        **({'page': int(schedule_page)} if schedule_page is not None else {}),
    }


def extract_schedule_marks_from_pages(texts_by_page):
    """Combine opening schedule rows across all pages of a PDF set (e.g. a dedicated Schedule sheet alongside a Floor Plan)."""
    combined, conflicts = {}, set()
    for page_num in sorted(texts_by_page):
        raw_text = str(texts_by_page[page_num] or '')
        lines = [' '.join(line.split()) for line in raw_text.splitlines() if line.strip()]
        marks, _ = schedule_marks(lines)
        for key, entry in marks.items():
            if key in combined and (combined[key]['kind'], combined[key]['widthMm'], combined[key]['heightMm']) != (entry['kind'], entry['widthMm'], entry['heightMm']):
                conflicts.add(key)
            else:
                combined.setdefault(key, dict(entry, schedulePage=int(page_num)))
    for key in conflicts:
        combined.pop(key, None)
    return combined


def read_wall_schedule(text, page=None):
    """Read an explicit timber stud framing specification printed on the sheet (e.g. '90 x 45 MGP10', '70 x 35', '90mm stud')."""
    if not text:
        return None
    flat = ' '.join(str(text).split())
    match = _WALL_STUD_SPEC.search(flat)
    if match:
        depth, thick = int(match.group(1)), int(match.group(2))
        if (depth, thick) in ((90, 45), (70, 35)):
            grade = (match.group(3) or '').strip().upper()
            label = f"{depth} x {thick}" + (f" {grade}" if grade else "")
            out = {'studSize': f'{depth}x{thick}', 'thicknessMm': depth, 'text': label}
            if page is not None:
                out['page'] = int(page)
            return out
    mm_match = _WALL_MM_STUD.search(flat)
    if mm_match:
        depth = int(mm_match.group(1))
        thick = 45 if depth == 90 else 35
        out = {'studSize': f'{depth}x{thick}', 'thicknessMm': depth, 'text': mm_match.group(0).strip()}
        if page is not None:
            out['page'] = int(page)
        return out
    return None


def _mark_key(token):
    match = _MARK.fullmatch(token.strip().upper())
    return match.group(1) + match.group(2) if match else None


def tags_from_marks(lines, marks):
    """The marks on a plan that an opening schedule defines, as tags (`scheduled` is true): {text, box} per mark, the size and kind the schedule row gives."""
    tags = []
    for line in lines:
        key = _mark_key(str(line['text']))
        entry = marks.get(key) if key else None
        if entry is None:
            continue
        tag = _tag(entry['kind'], entry['widthMm'], entry['heightMm'], key, f"{key} ({entry['type'] or entry['kind']}, {entry['widthMm']:g} x {entry['heightMm']:g})", tuple(line['box']))
        tag['scheduled'] = True
        tags.append(tag)
        if len(tags) >= MAX_TAGS:
            break
    return tags


def _text_box(textpage, start, text, view, transform):
    """The box in page points of the characters of `text` that start at `start` in the page's text, or None when it has no visible character."""
    corners = []
    for offset, char in enumerate(text):
        if not char.isspace():
            left, bottom, right, top = textpage.get_charbox(start + offset, loose=False)
            corners.extend([transform(view, left, bottom), transform(view, right, top)])
    if not corners:
        return None
    return (min(p[0] for p in corners), min(p[1] for p in corners), max(p[0] for p in corners), max(p[1] for p in corners))


def _run_candidates(textpage, texts, starts, view, transform):
    """Shorthand texts in a run of one-character lines (the characters of a label that an export broke into one line each), as {text, box} candidates.

    The run is cut where the characters stop lying along one line (two labels one after the other in the text are far apart on the sheet), and a piece is kept only when its characters
    run in order along a straight line no wider than a character: scattered characters that happen to spell a code are not a tag.
    """
    joined = ''.join(texts)
    if not re.search(r'\d{2}-\d{2}', joined):
        return []
    boxes = [_text_box(textpage, start, text, view, transform) for text, start in zip(texts, starts)]
    if any(box is None for box in boxes):
        return []
    unit = max(max(box[2] - box[0], box[3] - box[1]) for box in boxes)
    centres = [((box[0] + box[2]) / 2.0, (box[1] + box[3]) / 2.0) for box in boxes]
    pieces, current = [], [0]
    for index in range(1, len(texts)):
        if math.dist(centres[index], centres[index - 1]) > RUN_GAP_UNITS * unit:
            pieces.append(current)
            current = []
        current.append(index)
    pieces.append(current)
    found = []
    for piece in pieces:
        if len(piece) < SHORTHAND_MIN_RUN:
            continue
        (x0, y0), (x1, y1) = centres[piece[0]], centres[piece[-1]]
        length = math.hypot(x1 - x0, y1 - y0)
        if length <= 0:
            continue
        along = lambda point: ((point[0] - x0) * (x1 - x0) + (point[1] - y0) * (y1 - y0)) / length
        off = lambda point: abs((point[0] - x0) * (y1 - y0) - (point[1] - y0) * (x1 - x0)) / length
        positions = [along(centres[index]) for index in piece]
        if any(off(centres[index]) > RUN_OFF_LINE_UNITS * unit for index in piece) or any(b <= a for a, b in zip(positions, positions[1:])):
            continue
        text = ''.join(texts[index] for index in piece)
        for match in _SHORTHAND.finditer(text):
            members = piece[match.start():match.end()]
            found.append({'text': match.group(0), 'box': _union_all([boxes[index] for index in members])})
    return found


def _union_all(boxes):
    out = boxes[0]
    for box in boxes[1:]:
        out = _union(out, box)
    return out


def _read_shorthand(textpage, pieces, flats, box_of, view, transform):
    """The shorthand tags on a page (see `shorthand_tags_from_lines`): matches inside lines, matches in runs of one-character lines, and a width with CSD on the line after it.

    Only text that can be part of a tag has its characters measured; the boxes of the width lines the ordinary reader already measured are reused."""
    candidates = []
    run = []

    def flush():
        # The run is joined from each line's one visible character, and each character is measured where it stands in its line: a space before or after it
        # must not shift the tag onto other characters.
        if len(run) >= SHORTHAND_MIN_RUN:
            candidates.extend(_run_candidates(textpage, [flats[i] for i in run], [pieces[i].start() + pieces[i].group(0).index(flats[i]) for i in run], view, transform))
        run.clear()

    for index, (piece, flat) in enumerate(zip(pieces, flats)):
        raw = piece.group(0)
        if len(flat) == 1:
            run.append(index)
            continue
        flush()
        for match in _SHORTHAND.finditer(raw):
            box = _text_box(textpage, piece.start() + match.start(), match.group(0), view, transform)
            if box:
                candidates.append({'text': match.group(0), 'box': box})
        if flat.upper() in SHORTHAND_WIDTH_ONLY_CODES and index > 0 and _DOOR_WIDTH_LINE.fullmatch(flats[index - 1]):
            before, here = box_of(index - 1), box_of(index)
            if before and here:
                candidates.extend([{'text': flats[index - 1], 'box': before}, {'text': flat, 'box': here}])
    flush()
    return shorthand_tags_from_lines(candidates)


def read_page_tags(textpage, view, transform, extra_marks=None):
    """The opening tags of one pdfium text page. `view` is the page's display matrix and `transform` the function that applies it (source_wireframe's).

    The text is split at line ends; only lines that can be part of a tag get their character boxes read, so a sheet with thousands of characters costs a few hundred calls.
    A sheet that prints no size tag may list its openings in a schedule (on this sheet or another sheet of the same PDF) and mark each on the plan ("D01"): then the marks
    the schedule defines are the tags. If no size tag, schedule, or shorthand is found, bare architectural opening marks ("D01", "W01") are returned as kind-only tags
    so traced wall gaps beside them can still be classified as doors or windows without inventing widths or heights.
    """
    lines = []
    # pdfium's text keeps the line ends as characters, so a match's offset in the text is the index of its first character box.
    pieces = list(re.finditer(r'[^\r\n]+', textpage.get_text_range()))
    flats = [' '.join(piece.group(0).split()) for piece in pieces]
    boxes = {}

    def box_of(index):
        if index not in boxes:
            boxes[index] = _text_box(textpage, pieces[index].start(), pieces[index].group(0), view, transform)
        return boxes[index]

    for index, (piece, flat) in enumerate(zip(pieces, flats)):
        if not (_WINDOW.search(flat) or _DOOR.search(flat) or _DOOR_WIDTH_LINE.fullmatch(flat) or _DOOR_HEIGHT_LINE.fullmatch(flat)):
            continue
        box = box_of(index)
        if box:
            lines.append({'text': piece.group(0), 'box': box})
    tags = tags_from_lines(lines)
    if tags:
        return tags
    # No size tag is printed: an opening schedule's marks come next (same sheet or cross-sheet schedule), then shorthand.
    marked = _read_marks(textpage, pieces, flats, view, transform, extra_marks=extra_marks)
    if marked:
        return marked
    return _read_shorthand(textpage, pieces, flats, box_of, view, transform)


def read_page_bare_marks(textpage, view, transform):
    """Bare architectural marks printed beside openings on a floor plan (D01..D99, W01..W99, SD1, GD1).
    Kept separate from `read_page_tags` so sheets without a size schedule never report fabricated sizes;
    `plan_trace.build_scene` uses them ONLY to classify already-traced unclassified gaps as door or window."""
    pieces = list(re.finditer(r'[^\r\n]+', textpage.get_text_range()))
    flats = [' '.join(piece.group(0).split()) for piece in pieces]
    return _read_bare_marks(textpage, pieces, flats, view, transform)


def _read_marks(textpage, pieces, flats, view, transform, extra_marks=None):
    """The marks on the plan that the page's (or PDF set's) opening schedule defines, as tags (`scheduled` is true)."""
    marks, table = schedule_marks(flats)
    if extra_marks:
        merged = dict(extra_marks)
        merged.update(marks)
        marks = merged
    if not marks:
        return []
    mark_lines = []
    for index, (piece, flat) in enumerate(zip(pieces, flats)):
        if index in table or _LEGEND_NOISE.search(flat):
            continue
        if not any(_mark_key(token.strip('()[],.:;')) in marks for token in flat.split()):
            continue
        for token in re.finditer(r'\S+', piece.group(0)):
            clean_tok = token.group(0).strip('()[],.:;')
            if _mark_key(clean_tok) in marks:
                box = _text_box(textpage, piece.start() + token.start(), token.group(0), view, transform)
                if box:
                    mark_lines.append({'text': clean_tok, 'box': box})
    return tags_from_marks(mark_lines, marks)


def _read_bare_marks(textpage, pieces, flats, view, transform):
    """Bare architectural marks printed beside openings on a floor plan (D01..D99, W01..W99, SD1, GD1) when no size schedule was read.
    Used ONLY to classify already-traced gaps as door or window; widthMm and heightMm stay None so nothing is guessed."""
    tags = []
    for piece, flat in zip(pieces, flats):
        if _LEGEND_NOISE.search(flat):
            continue
        for token in re.finditer(r'\S+', piece.group(0)):
            raw_tok = token.group(0).strip('()[],.:;')
            match = _BARE_OPENING_MARK.fullmatch(raw_tok.upper())
            if not match:
                continue
            prefix, num = match.group(1), match.group(2)
            kind = 'window' if prefix == 'W' else 'door'
            box = _text_box(textpage, piece.start() + token.start(), token.group(0), view, transform)
            if not box:
                continue
            code = f'{prefix}{num}'
            tags.append({
                'kind': kind,
                'widthMm': None,
                'heightMm': None,
                'code': code,
                'text': code,
                'bareMark': True,
                'x': round((box[0] + box[2]) / 2.0, 2),
                'y': round((box[1] + box[3]) / 2.0, 2),
                'box': [round(value, 2) for value in box],
            })
            if len(tags) >= MAX_TAGS:
                return tags
    return tags


def clean_tags(raw):
    """The well-formed tags in whatever a page's `openingTags` holds (an extraction that did not read text has none; a hand-edited one may be wrong), at most MAX_TAGS."""
    tags = []
    for tag in raw if isinstance(raw, list) else []:
        try:
            box = [float(value) for value in tag['box']]
            bare = tag.get('bareMark') is True and tag.get('widthMm') is None and tag.get('heightMm') is None
            # A shorthand door may state no height ("870" then "CSD"); a bare mark states neither width nor height; every other tag needs both.
            unheighted = tag.get('heightMm') is None and tag.get('shorthand') is True and tag['kind'] == 'door'
            if bare:
                xy = [float(tag['x']), float(tag['y'])]
                if tag['kind'] in ('door', 'window') and isinstance(tag['text'], str) and len(box) == 4 and all(math.isfinite(value) for value in box + xy):
                    tags.append({'kind': tag['kind'], 'widthMm': None, 'heightMm': None, 'code': tag.get('code'), 'text': tag['text'][:60],
                                 'x': xy[0], 'y': xy[1], 'box': box, 'bareMark': True})
                continue
            numbers = [float(tag[key]) for key in ('widthMm', 'x', 'y')] + ([] if unheighted else [float(tag['heightMm'])])
            if (tag['kind'] in ('door', 'window') and isinstance(tag['text'], str) and len(box) == 4 and all(math.isfinite(value) for value in box + numbers)
                    and numbers[0] > 0 and (unheighted or numbers[3] > 0)):
                tags.append({'kind': tag['kind'], 'widthMm': numbers[0], 'heightMm': None if unheighted else numbers[3], 'code': tag.get('code'), 'text': tag['text'][:60],
                             'x': numbers[1], 'y': numbers[2], 'box': box, **({'scheduled': True} if tag.get('scheduled') is True else {}),
                             **({'shorthand': True} if tag.get('shorthand') is True else {}), **({'overhead': True} if tag.get('overhead') is True else {}),
                             **({'type': tag['type'][:40]} if isinstance(tag.get('type'), str) else {})})
        except (KeyError, TypeError, ValueError):
            continue
    return tags[:MAX_TAGS]


def distance_to_gap_mm(tag, gap, mm_per_pt):
    """Distance in mm from the tag's text (the nearest point of its box, so a long label is not far for being long) to the stretch of wall line the gap covers."""
    x0, y0, x1, y1 = tag['box']
    (along_low, along_high), (across_low, across_high) = ((x0, x1), (y0, y1)) if gap['axis'] == 'h' else ((y0, y1), (x0, x1))
    outside = max(gap['a'] - along_high, 0.0, along_low - gap['b'])
    off_line = max(across_low - gap['perp'], 0.0, gap['perp'] - across_high)
    return math.hypot(outside, off_line) * mm_per_pt


def width_fits(tag, gap):
    if tag.get('bareMark') and tag.get('widthMm') is None:
        return True
    return abs(gap['widthMm'] - tag['widthMm']) <= max(WIDTH_FRACTION * tag['widthMm'], WIDTH_SLACK_MM)


def match_tags(tags, gaps, mm_per_pt, max_distance_mm=MAX_DISTANCE_MM):
    """Give each opening the tag that sits nearest it among those of about its width, one tag per opening and one opening per tag.

    Returns ({opening index: tag}, [tags with no opening]). The nearest pair is settled first, so a tag never takes an opening that another tag of the
    same width sits closer to.
    """
    pairs = []
    for gap_index, gap in enumerate(gaps):
        for tag_index, tag in enumerate(tags):
            distance = distance_to_gap_mm(tag, gap, mm_per_pt)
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
    """The head height the sheet's door tags give (the median of their stated heights), or None when it tags no door.

    Only a door of ordinary height counts: a roller door the schedule lists at 3.4 m says nothing about where the head of the sheet's other openings is, and neither does a roller,
    sectional or panelift door a shorthand tag names (`overhead`, whatever its height) or a door whose height is not stated."""
    heights = sorted(tag['heightMm'] for tag in tags if tag['kind'] == 'door' and not tag.get('overhead') and tag['heightMm'] is not None and _within(tag['heightMm'], DOOR_HEIGHT_MM))
    return heights[len(heights) // 2] if heights else None


def opening_levels(tag, door_head, default_head_mm):
    """(head mm, sill mm) of an opening above the floor.

    A tagged door's head is its stated height. A window's head is level with the sheet's door heads (or the default head when no door is tagged), and its sill is
    that head less its stated height; a window as tall as the doors starts at the floor. An opening nobody tagged (or with a bare mark only) takes the door head
    the sheet gives, if any, and no sill.
    """
    head = door_head if door_head is not None else default_head_mm
    if tag is None or tag.get('heightMm') is None:
        return head, 0.0
    if tag['kind'] == 'door':
        return tag['heightMm'], 0.0
    sill = head - tag['heightMm']
    return head, (sill if sill >= MIN_SILL_MM else 0.0)
