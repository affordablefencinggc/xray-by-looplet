"""Topic 4: every page of a public PDF through the same call the app makes (one page at a time), printed as counts, tags and openings. Nothing from a drawing is kept.

Run from the repository root (PYTHONPATH chooses which engine is measured):
    PYTHONPATH=engine/python python -B proof/growth/2026-10-28-plan-shorthand-fixes/analysis/pages.py <pdf> <first page> <last page>

Each page prints one summary line (wall runs, openings, doors, windows, not classified, objects, the tag summary), then one line per opening (kind, where that came from,
measured width, the tag that sized it). A refused page prints its refusal. Public sample sets only; the owner's own plan is never passed to this script in a commit.
"""
import base64
import hashlib
import json
import sys
from pathlib import Path

from xray import plan_trace_protocol as proto


def main():
    path = Path(sys.argv[1])
    first, last = int(sys.argv[2]), int(sys.argv[3])
    data = path.read_bytes()
    b64, digest = base64.b64encode(data).decode(), hashlib.sha256(data).hexdigest()
    print(f'{path.as_posix()}: pages {first} to {last}')
    for number in range(first, last + 1):
        try:
            result = proto.trace_request({'pdfBase64': b64, 'sha256': digest, 'name': 'sheet.pdf', 'page': number})
        except Exception as error:      # a refusal is a result too
            print(f'page {number}: {type(error).__name__} {getattr(error, "code", "")}')
            continue
        summary = result['scene']['summary']
        tags = summary.get('openingTags') or {}
        print(f'page {number}: walls {summary["wallRuns"]} openings {summary["openings"]} doors {summary.get("doors")} windows {summary.get("windows")} '
              f'unclassified {summary.get("unclassifiedOpenings")} objects {summary["objects"]} tags {json.dumps(tags, sort_keys=True)}')
        for obj in result['scene']['objects']:
            if obj['category'] == 'opening':
                info = obj['opening']
                print(f'   {obj["id"]:>11} {info["kind"]:<12} {info["source"]:<4} {info["widthMm"]:8.1f} mm  {info.get("tag", "")}')


if __name__ == '__main__':
    sys.exit(main())
