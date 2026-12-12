"""Generate two small synthetic coordination inputs. No customer plans or files."""
import argparse
import json
from pathlib import Path


def office(revision=1):
    if revision not in (1, 2):
        raise ValueError("Choose office benchmark revision 1 or 2.")

    def run(label, trade, start, end, size):
        return dict(id=label, trade=trade, start=start, end=end, size=size)

    def zone(label, bounds, services, obstacles, clearance=50):
        return dict(id=label, request=dict(schema="xray.services/v1", units="mm", bounds=bounds,
                                         clearance=clearance, bendCost=100,
                                         services=services, obstacles=obstacles))

    # This is a reservation through empty space. No floor penetrations are modelled.
    zones = [zone("Shaft", [[2700, 2500, 0], [3700, 3500, 28800]], [
        run("R1", "plumbing", [3200, 3000, 300], [3200, 3000, 28500], [260, 260, 260])
    ], [], 75)]
    for floor in range(1, 9):
        z = (floor - 1) * 3600 + 2900
        west = [
            run("D1", "hvac", [600, 3000, z], [7600, 3000, z], [400, 400, 240]),
            run("E1", "electrical", [500, 1400, z], [7500, 1400, z], [160, 160, 100]),
        ]
        east = [
            run("P1", "plumbing", [6500, 400, z], [6500, 7700, z], [90, 90, 90]),
            run("F1", "fire", [8800, 400, z], [8800, 7700, z], [80, 80, 80]),
        ]
        obstacles = []
        if revision == 2 and floor == 4:
            # This obstruction in the overlap also affects the earlier west zone.
            obstacles.append(dict(id="Beam", box=[[5600, 2250, z-500], [6000, 3750, z+500]]))
        if revision == 2 and floor == 7:
            obstacles.append(dict(id="TerminalBlock", box=[[8600, 200, z-150], [9000, 600, z+150]]))
        zones.append(zone(f"L{floor:02}-W", [[0, 0, z-500], [8000, 8000, z+500]], west, []))
        zones.append(zone(f"L{floor:02}-E", [[5500, 0, z-500], [12000, 8000, z+500]], east, obstacles))
    return dict(schema="xray.service-batch/v1", id="SyntheticOffice", revision=revision, units="mm", zones=zones)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    directory = parser.parse_args().out
    if directory.exists():
        parser.error("Choose a new directory. Existing files are preserved.")
    directory.mkdir()
    for revision, tag in enumerate(("A", "B"), 1):
        with (directory / f"office-{tag}.json").open("xb") as output:
            output.write((json.dumps(office(revision), indent=2) + "\n").encode())
