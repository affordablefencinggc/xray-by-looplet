"""Prints the per-scenario, per-size check counts and every check text from the journey JSONs (browser/t14-batch-desktop.json and -tablet.json).
Usage: python -I tools/journey-table.py [--checks]
"""
import json, os, sys

here = os.path.dirname(os.path.abspath(__file__))
browser = os.path.join(here, "..", "browser")
rows = {}
details = []
for size in ("desktop", "tablet"):
    path = os.path.join(browser, f"t14-batch-{size}.json")
    if not os.path.exists(path):
        continue
    doc = json.load(open(path, encoding="utf8"))
    for r in doc["scenarioResults"]:
        rows.setdefault(r["scenario"], {})[size] = (r["result"], r["checks"], r.get("failedCheck"))
    for walk in doc["walks"]:
        for step in walk["steps"]:
            details.append((walk["name"], size, step["id"], step["pass"], step["text"]))
    print(size, doc["result"], "source", doc["source"]["commit"][:9], "uncommitted:", repr(doc["source"]["changes"]), "captures", len(doc["screenshots"]))
for scenario in sorted(rows):
    print(scenario, rows[scenario])
if "--checks" in sys.argv:
    for scenario, size, check, ok, text in details:
        print(f"{scenario} {size[:3]} {'PASS' if ok else 'FAIL'} {check} | {text[:180]}")
