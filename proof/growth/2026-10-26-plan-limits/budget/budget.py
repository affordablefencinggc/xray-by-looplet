"""Topic 4, wave 7: how long the plan trace takes on busy sheets, and what a drawing set of busy sheets costs. Synthetic sheets only: the matrix house plus drawing shapes that are not walls.

Run from the repository root:   PYTHONPATH=engine/python python -B proof/growth/2026-10-26-plan-limits/budget/budget.py
It writes budget.json and BUDGET.md next to this file. The times are those of the machine it ran on (they are recorded in the file), not a promise for another one.

Part 1 times build_scene on one sheet of N shapes, once with the stroke pairing as it is now (indexed) and once with every stroke compared with every other, as it was written before.
Part 2 sends sets of sheets through trace_request (the extraction is replaced by the sheets already in memory) to see how many sheets are read before the time budget stops it.
"""
import base64
import hashlib
import json
import os
import platform
import sys
import time
from pathlib import Path
from unittest.mock import patch

from xray import plan_trace
from xray import plan_trace_protocol as protocol
from xray.test_plan_trace import MM_PER_PT, extracted_for, filled_house, reference_open_wall_bands

HERE = Path(__file__).resolve().parent


def busy_page(shapes, number=1):
    """The house (90 mm walls) plus `shapes` drawing shapes that are not walls: short parallel hatch strokes and tiny hollow squares, in the margins."""
    house = filled_house(90)
    strokes = shapes // 12
    hatch = [dict(commands=[['M', 20 + (i % 250) * 3.2, 20], ['L', 21 + (i % 250) * 3.2, 90 + (i % 7)]], fill=False, stroke=True) for i in range(strokes)]
    squares = [dict(commands=[['M', 20 + (i % 250) * 3.2, 700 + (i // 250) * 0.5], ['L', 22 + (i % 250) * 3.2, 700 + (i // 250) * 0.5], ['L', 22 + (i % 250) * 3.2, 702 + (i // 250) * 0.5],
                              ['L', 20 + (i % 250) * 3.2, 702 + (i // 250) * 0.5], ['Z']], fill=True, fillColor=[255, 255, 255, 255]) for i in range(shapes - strokes)]
    return dict(house, page=number, paths=house['paths'] + hatch + squares)


def hatched_page(strokes):
    """The house plus `strokes` long parallel strokes, 40 pt (1.4 m at 1:100) long and 3.4 pt (120 mm) apart in blocks of 60, the way hatching and line-weight patterns are drawn: every stroke is
    long enough to be a wall's face and has partners a wall's thickness away, which is the worst case for pairing strokes into walls."""
    house = filled_house(90)
    lines = []
    for i in range(strokes):
        block, within = divmod(i, 60)
        x = 8 + (block % 20) * 215 + within * 3.4
        y = 8 + (block // 20) * 45 + (0 if block // 20 < 3 else 600)
        lines.append(dict(commands=[['M', x, y], ['L', x, y + 40]], fill=False, stroke=True))
    return dict(house, paths=house['paths'] + lines)


def seconds_to_read(page):
    started = time.time()
    try:
        scene = plan_trace.build_scene(extracted_for(page), 1, MM_PER_PT)
        outcome = f"read, {scene['summary']['wallRuns']} walls"
    except plan_trace.PlanTraceError as error:
        outcome = str(error).rstrip('.')
    return round(time.time() - started, 2), outcome


def part_one(sizes, plain_limit):
    rows = []
    for shapes in sizes:
        page = busy_page(shapes)
        indexed, outcome = seconds_to_read(page)
        plain = None
        if shapes <= plain_limit:
            with patch.object(plan_trace, 'open_wall_bands', reference_open_wall_bands):
                plain, _ = seconds_to_read(page)
        rows.append({'shapes': len(page['paths']), 'indexedSeconds': indexed, 'plainSeconds': plain, 'outcome': outcome})
        print(rows[-1], flush=True)
    return rows


def part_one_hatched(sizes, plain_limit):
    rows = []
    for strokes in sizes:
        page = hatched_page(strokes)
        indexed, outcome = seconds_to_read(page)
        plain = None
        if strokes <= plain_limit:
            with patch.object(plan_trace, 'open_wall_bands', reference_open_wall_bands):
                plain, _ = seconds_to_read(page)
        rows.append({'strokes': strokes, 'indexedSeconds': indexed, 'plainSeconds': plain, 'outcome': outcome})
        print(rows[-1], flush=True)
    return rows


def part_two(sets):
    rows = []
    for sheets, shapes in sets:
        pages = {n: busy_page(shapes, n) for n in range(1, sheets + 1)}
        pdf = b'%PDF-budget-set'
        digest = hashlib.sha256(pdf).hexdigest()
        engine = {'document': {'sha256': digest, 'pages': [{'n': n, 'scale': {'verified': True, 'mmPerPt': MM_PER_PT, 'value': '1:100'}} for n in pages]}}
        request = {'pdfBase64': base64.b64encode(pdf).decode(), 'sha256': digest, 'name': 'set.pdf'}
        extract = lambda path, wanted: {'source': {'name': 'set.pdf', 'sha256': 'a' * 64, 'pageCount': sheets}, 'pages': [pages[n] for n in wanted]}
        started = time.time()
        with patch.object(protocol, 'extract_pdf', side_effect=extract), patch.object(protocol, '_page_text', return_value={n: 'ground floor plan' for n in pages}):
            result = protocol.trace_request(request, engine_runner=lambda path: engine)
        rows.append({'sheets': sheets, 'shapesPerSheet': len(pages[1]['paths']), 'seconds': round(time.time() - started, 1),
                     'checked': result['selection']['checkedPages'], 'notChecked': result['selection'].get('notChecked', 0)})
        print(rows[-1], flush=True)
    return rows


def main():
    one = part_one([5_000, 10_000, 20_000, 40_000, 58_000], plain_limit=20_000)
    hatched = part_one_hatched([2_500, 5_000, 8_000], plain_limit=8_000)
    two = part_two([(20, 2_000), (20, 10_000), (20, 30_000), (20, 58_000)])
    machine = {'python': sys.version.split()[0], 'platform': platform.platform(), 'cpus': os.cpu_count()}
    data = {'schema': 'xray.plan-limits-budget/v1', 'machine': machine, 'budgetSeconds': protocol.TRACE_BUDGET_SECONDS, 'oneSheet': one, 'oneSheetHatched': hatched, 'sets': two}
    (HERE / 'budget.json').write_text(json.dumps(data, indent=2) + '\n', encoding='ascii')
    lines = ['# Plan trace time on busy sheets (Topic 4, wave 7)', '',
             f"Synthetic sheets: the matrix house plus drawing shapes that are not walls. Measured on {machine['platform']}, Python {machine['python']}, {machine['cpus']} logical CPUs; another machine will differ.", '',
             '## One sheet', '', '| Shapes on the sheet | Stroke pairing indexed (now) | Every stroke against every other (before) | What the trace said |', '|---|---|---|---|']
    for row in one:
        lines.append(f"| {row['shapes']:,} | {row['indexedSeconds']} s | {str(row['plainSeconds']) + ' s' if row['plainSeconds'] is not None else 'not run'} | {row['outcome']} |")
    lines += ['', '## One sheet of long parallel strokes (hatching 120 mm apart, the worst case for pairing strokes into walls)', '', '| Strokes on the sheet | Stroke pairing indexed (now) | Every stroke against every other (before) | What the trace said |', '|---|---|---|---|']
    for row in hatched:
        lines.append(f"| {row['strokes']:,} | {row['indexedSeconds']} s | {str(row['plainSeconds']) + ' s' if row['plainSeconds'] is not None else 'not run'} | {row['outcome']} |")
    lines += ['', f'## A drawing set of 20 plan sheets (the tracer stops starting new sheets after {protocol.TRACE_BUDGET_SECONDS:g} seconds and counts the rest)', '',
              '| Sheets | Shapes on each | Seconds | Sheets checked | Sheets not checked |', '|---|---|---|---|---|']
    for row in two:
        lines.append(f"| {row['sheets']} | {row['shapesPerSheet']:,} | {row['seconds']} | {row['checked']} | {row['notChecked']} |")
    (HERE / 'BUDGET.md').write_text('\n'.join(lines) + '\n', encoding='ascii')


if __name__ == '__main__':
    main()
