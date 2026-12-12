"""Create a portable synthetic before/after review from the actual batch engine."""
import argparse
from pathlib import Path
import sys

from .service_batch import _json, build_batch
from .service_batch_office import office


def review_bytes():
    before, _ = build_batch(office(1))
    after, _ = build_batch(office(2), previous=before)
    # This one-file review contains no linked downloads or incomplete file manifest.
    for report in (before, after):
        del report["sha256"]
        for zone in report["zones"]:
            zone.pop("report", None)
            zone.pop("obstacleReferences", None)
    return _json({"before": before, "after": after})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="New JSON file, or omit for stdout")
    path = parser.parse_args().out
    if path:
        try:
            data = review_bytes()
            with path.open("xb") as f:
                f.write(data)
        except OSError as error:
            parser.error(str(error))
    else:
        sys.stdout.buffer.write(review_bytes())
