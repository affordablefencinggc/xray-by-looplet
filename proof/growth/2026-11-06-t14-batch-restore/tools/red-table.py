"""Prints the expected-red table (markdown) from browser/red-summary-B*.json. Usage: python -I tools/red-table.py"""
import glob, json, os

here = os.path.dirname(os.path.abspath(__file__))
rows = []
for path in sorted(glob.glob(os.path.join(here, "..", "browser", "red-summary-B*.json"))):
    s = json.load(open(path, encoding="utf8"))
    fails = []
    for scenario in sorted(s["observed"]):
        for size, result in sorted(s["observed"][scenario].items()):
            if result != "PASS":
                fails.append((scenario, size, result))
    by = {}
    for scenario, size, result in fails:
        by.setdefault((scenario, result), []).append(size[:3])
    red = "; ".join(f"{sc} at {'+'.join(sizes)}: {check}" for (sc, check), sizes in sorted(by.items())) or "none"
    greens = ", ".join(sorted(sc for sc in s["observed"] if all(r == "PASS" for r in s["observed"][sc].values())))
    r = s["restored"]
    rows.append(f"| {s['name']} | {s['layer']} (`{s['file']}`) | {red} | {greens} | {'yes' if s['matchesPrediction'] else 'NO'} | {'yes' if r['restoredByteForByte'] else 'NO'} / {'yes' if r['srcClean'] else 'NO'} |")
print("| Break | Layer and file | Red (scenario at size: first failing check) | Green | Observed = predicted | Restored byte for byte / src clean |")
print("|---|---|---|---|---|---|")
print("\n".join(rows))
