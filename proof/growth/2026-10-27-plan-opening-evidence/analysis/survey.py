"""Topic 4: what is drawn at every opening of a plan sheet (counts and measures only, nothing from a drawing is kept).

For each page asked for, the sheet goes through the same call the app makes (one page), and for every opening the engine reports this prints
  width and wall thickness in mm, how many separate glazing lines run across the gap between its jambs (the new reader's evidence), how much of the gap is
  wall-coloured fill, and what the opening finally is (kind and where that came from).

Run from the repository root:
    PYTHONPATH=engine/python python -B proof/growth/2026-10-27-plan-opening-evidence/analysis/survey.py <pdf> <first page> <last page> [min tracks to list]

Public sample sets only (public/models/ruffles, public/models/crown-wharf, engine/fixtures). The owner's own plan is never passed to this script in a commit.
"""
import base64
import hashlib
import sys
from pathlib import Path

from xray import plan_trace as pt
from xray import plan_trace_protocol as proto


def main():
    path = Path(sys.argv[1])
    first, last = int(sys.argv[2]), int(sys.argv[3])
    data = path.read_bytes()
    b64, digest = base64.b64encode(data).decode(), hashlib.sha256(data).hexdigest()
    seen = {}
    original_arcs, original_classify = pt.door_arcs, pt.classify_openings

    def spy_arcs(page, mm_per_pt):
        seen['page'], seen['mm'] = page, mm_per_pt
        return original_arcs(page, mm_per_pt)

    def spy_classify(gaps, arcs, mm_per_pt):
        if len(gaps) >= len(seen.get('gaps', [])):
            seen['gaps'], seen['gap_page'] = [dict(gap) for gap in gaps], seen.get('page')
        return original_classify(gaps, arcs, mm_per_pt)

    pt.door_arcs, pt.classify_openings = spy_arcs, spy_classify
    print(f'{path.name}: pages {first} to {last}; columns: page, opening, axis, width mm, wall mm, glazing lines, wall-coloured share, kind/source')
    for number in range(first, last + 1):
        seen.clear()
        try:
            result = proto.trace_request({'pdfBase64': b64, 'sha256': digest, 'name': 'sheet.pdf', 'page': number})
        except Exception as error:      # a refusal is a result too
            print(f'page {number}: {type(error).__name__} {getattr(error, "code", "")}')
            continue
        scene, mm_per_pt, page = result['scene'], seen['mm'], seen['gap_page']
        summary = scene['summary']
        print(f'page {number}: {summary["readMode"]}, {summary["wallRuns"]} walls, {summary["openings"]} openings: {summary["doors"]} doors, {summary["windows"]} windows, '
              f'{summary["unclassifiedOpenings"]} not classified, glazing windows {summary.get("glazingWindows", 0)}')
        lines = pt._glazing_lines(page)
        records, _ = pt.rectangles_with_paint(page)
        fills = [rect for rect, evidence in records if evidence['filled'] is True and (pt._luminance(evidence['fillColor']) or 0.0) < pt.WALL_FILL_LUMINANCE]
        openings = [o for o in scene['objects'] if o['category'] == 'opening']
        for index, gap in enumerate(sorted(seen['gaps'], key=lambda g: (g['axis'], g['perp'], g['a'])), 1):
            cx, cy = ((gap['a'] + gap['b']) / 2, gap['perp']) if gap['axis'] == 'h' else (gap['perp'], (gap['a'] + gap['b']) / 2)
            final = next((o['opening'] for o in openings
                          if o['sourceRefs'][0]['region'][0] <= cx <= o['sourceRefs'][0]['region'][2] and o['sourceRefs'][0]['region'][1] <= cy <= o['sourceRefs'][0]['region'][3]), None)
            tracks = pt._glazing_track_count(lines, gap, mm_per_pt)
            cover = pt._wall_coloured_cover(gap, mm_per_pt, fills)
            kind = f'{final["kind"]}/{final["source"]}' if final else '?'
            print(f'  {number:>3} {index:>3} {gap["axis"]} {gap["widthMm"]:7.0f} {gap["thicknessMm"]:5.0f}  lines {tracks}  wall {cover:4.2f}  {kind}')


if __name__ == '__main__':
    main()
