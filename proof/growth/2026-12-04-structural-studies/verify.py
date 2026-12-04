"""Verify the recorded structural Browser/Node gates and every captured frame on a checkout."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import struct
import subprocess

here = Path(__file__).resolve().parent
repo = here.parents[2]
report = json.loads((here / "browser.json").read_text(encoding="utf-8"))
gates = json.loads((here / "gates.json").read_text(encoding="utf-8"))
commit = gates["productCommit"]
assert len(commit) == 40 and len(report["head"]) == 40
subprocess.run(["git", "diff", "--exit-code", commit, "HEAD", "--", "src/studio/industries/structural"],
               cwd=repo, check=True, stdout=subprocess.DEVNULL)
assert not report.get("failure") and not report["errors"]
for gate in ("browser", "types", "source", "build"):
    record = gates["gates"][gate]
    assert record["exitCode"] == 0 and record["finalActiveJobProcesses"] == 0
    assert record["aggregateCpuCapPercent"] == 20 and record["capQueriedAndChildVerifiedBeforeResume"]
    assert len(record["logSha256"]) == 64
    raw = Path(record["rawDirectory"]) / (gate + ".log")
    if raw.is_file():
        assert sha256(raw.read_bytes()).hexdigest() == record["logSha256"]
        resource = raw.with_name(gate + ".resources.json")
        assert sha256(resource.read_bytes()).hexdigest() == record["resourceSha256"]
    subprocess.run(["git", "diff", "--exit-code", commit, record["sourceCommit"], "--", "src", "server",
                    "scripts/run-src-tests.mjs", "scripts/src-test-files.json", "package.json", "package-lock.json", "vite.config.ts"],
                   cwd=repo, check=True, stdout=subprocess.DEVNULL)
assert gates["gates"]["browser"]["sourceCommit"] == report["head"]
counts = gates["sourceTests"]
assert counts["tests"] == counts["pass"] + counts["skipped"] and counts["fail"] == 0
assert counts["pass"] > 6500

captures = {item["name"]: item for item in report["captures"]}
assert len(captures) == len(report["captures"])
for filename, expected in captures.items():
    path = here / "captures" / filename
    raw = path.read_bytes()
    assert raw.startswith(b"\x89PNG\r\n\x1a\n"), filename
    assert struct.unpack(">II", raw[16:24]) == (expected["width"], expected["height"]), filename
    assert sha256(raw).hexdigest() == expected["sha256"], filename

observations = report["observations"]
screens = ("modal", "steel", "concrete", "materials", "connections", "foundation", "retaining", "refusal")
for device in ("desktop", "phone", "tablet"):
    def results(mode):
        rows = [row for row in observations if row["mode"] == mode and row["device"] == device and "text" in row]
        assert len(rows) == len(screens)
        assert all(0 <= row["left"] <= row["right"] <= row["width"] + 1 for row in rows)
        return Counter((row["study"], row["text"]) for row in rows)
    assert results("normal Studio") == results("normal Studio after reload")
    for screen in screens:
        assert f"{device}-{screen}.png" in captures
    stable = [row for row in observations if row["device"] == device and row.get("storedBytesUnchangedAfterReload")]
    assert len(stable) == 2
for device in ("phone", "tablet"):
    assert any(row["device"] == device and row.get("secondWindowReadOnly") for row in observations)
    for screen in screens:
        assert f"desktop-with-{device}-{screen}.png" in captures
assert all(row["modalTable"]["lines"] == [1, 1, 1] for row in observations if "modalTable" in row)
assert "phone-retaining-second-stage.png" in captures
assert all(row["connectionLines"] == [1, 1] for row in observations if "connectionLines" in row)
print(f"{len(captures)} screenshot hashes and sizes matched; all 8 cases matched after reload on 3 viewports.")
print(f"{counts['pass']} source tests passed, {counts['skipped']} skipped; four cleanly closed local gates at {commit}.")
