"""Verify saved browser receipts and known differences between original, mixed and hooked versions."""
from hashlib import sha256
import json
from pathlib import Path
import struct
import subprocess

package = Path(__file__).resolve().parent
repo = package.parents[2]
modes = ("baseline", "legacy-service", "proposed-hook")
foreign = "https://supplier-b.example/pine"
selected = "https://shop.supplier-a.example/pine"

def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

def digest(path):
    return sha256(path.read_bytes()).hexdigest()

counts = {}
for mode in modes:
    report = read(package / "receipts" / (mode + ".json"))
    assert report["mode"] == mode and not report.get("failure") and not report["errors"]
    assert set(row["path"] for row in report["transforms"]) == {
        "src/lib/pricingResearch.server.ts", "src/studio/pricing/PricingResearchPanel.tsx", "src/studio/pricing/pricingResearch.ts"
    }
    for frame in report["captures"]:
        image = package / "captures" / mode / frame["name"]
        with image.open("rb") as f:
            header = f.read(24)
        assert header[:8] == b"\x89PNG\r\n\x1a\n" and struct.unpack(">II", header[16:24]) == (frame["width"], frame["height"])
        assert digest(image) == frame["sha256"]
    rows = {row["detail"]: row for row in report["observations"]}
    assert len(rows) == len(report["observations"])
    for row in rows.values():
        if "receipt" not in row:
            continue
        assert row["receipt"]["requestId"] == row["sent"]["requestId"]
        assert row["receipt"]["finishedAt"] >= row["receipt"]["startedAt"]
        dims = row["dimensions"]
        assert 0 <= dims["left"] <= dims["right"] <= dims["width"] + 1
        assert dims["resultScrollWidth"] <= dims["resultWidth"] + 1
    if mode == "baseline":
        assert rows["desktop normal Estimate"]["links"] == [foreign]
        assert rows["desktop normal Estimate"]["sent"]["includeDomains"] == ["supplier-a.example"]
        assert "location" not in rows["desktop normal Estimate"]["sent"]
    elif mode == "legacy-service":
        for detail, seen, wire in [
            ("older service returned an unrelated link first", [], [foreign]),
            ("older service returned both catalogues", [selected], [foreign, selected]),
        ]:
            assert rows[detail]["links"] == seen
            assert [x["url"] for x in rows[detail]["receipt"]["candidates"]] == wire
    else:
        for device, width in [("desktop", 1280), ("phone", 390), ("tablet", 834)]:
            row = rows[device + " normal Estimate"]
            assert row["links"] == [selected] and row["dimensions"]["width"] == width
            assert row["receipt"]["providerJobId"] == "AU-Brisbane" and row["receipt"]["location"] == "Brisbane"
        for device, width in [("phone", 390), ("tablet", 820)]:
            assert rows["paired component " + device]["dimensions"]["width"] == width
            assert rows["paired component " + device]["links"] == [selected]
        assert rows["empty submitted region after form edit"]["links"] == []
        assert rows["explicit retry"]["freshRequestId"]
        assert rows["retry with current country and blank location/supplier"]["links"] == [foreign, selected]
    counts[mode] = {"captures": len(report["captures"]), "observations": len(rows)}

gates = read(package / "gates.json")
for gate in gates["resourceGates"]:
    assert gate["exitCode"] == gate["finalActiveJobProcesses"] == 0
    assert gate["aggregateCpuCapPercent"] == 20 and gate["capQueriedAndChildVerifiedBeforeResume"]
    if gate["mode"] != "baseline":
        subprocess.run(["git", "diff", "--exit-code", gates["productCommit"], gate["sourceCommit"], "--", "src", "server", "scripts", "package.json", "package-lock.json", "vite.config.ts"], cwd=repo, check=True)
    folder = Path(gate["rawDirectory"])
    if folder.exists():
        assert digest(folder / (gate["gate"] + ".log")) == gate["logSha256"]
assert gates["sourceTests"]["tests"] == gates["sourceTests"]["pass"] + gates["sourceTests"]["skipped"] and gates["sourceTests"]["fail"] == 0
assert gates["additionalChecks"]["serviceOriginal"] == {"passed": 5, "failed": 5}
assert gates["additionalChecks"]["serviceWithHook"] == {"passed": 10, "failed": 0}
print(json.dumps({"browser": counts, "source": gates["sourceTests"], "heavyGates": len(gates["resourceGates"])}, indent=2))
