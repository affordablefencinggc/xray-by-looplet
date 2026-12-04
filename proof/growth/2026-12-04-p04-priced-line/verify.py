"""Recheck the integrated P-04/P-05 gate receipts and each cited browser image."""
from hashlib import sha256
import json
from pathlib import Path
import struct
import subprocess

here = Path(__file__).resolve().parent
repo = here.parents[2]
gates = json.loads((here / "gates.json").read_text(encoding="utf-8"))

def digest(file):
    return sha256(file.read_bytes()).hexdigest()

for entry in gates["heavy"]:
    assert entry["exitCode"] == entry["finalActiveJobProcesses"] == 0
    assert entry["aggregateCpuCapPercent"] == 20 and entry["capQueriedAndChildVerifiedBeforeResume"]
    raw = Path(entry["rawDirectory"])
    if raw.exists():
        assert digest(raw / (entry["gate"] + ".log")) == entry["logSha256"]
    if entry["stage"] == "combined-stock":
        subprocess.run(["git", "diff", "--exit-code", gates["productCommit"], entry["sourceCommit"], "--", "src", "server", "scripts", "package.json", "package-lock.json", "vite.config.ts"], cwd=repo, check=True)

for audit in gates["browserEvidence"]:
    for frame in audit["captures"]:
        file = repo / frame["path"]
        assert digest(file) == frame["sha256"]
        with file.open("rb") as stream:
            header = stream.read(24)
        assert header[:8] == b"\x89PNG\r\n\x1a\n" and struct.unpack(">II", header[16:24]) == (frame["width"], frame["height"])
    assert not audit["errors"]
    assert audit["observations"] > 0

for suite in gates["suites"].values():
    assert suite["tests"] == suite["pass"] + suite.get("skipped", 0) and suite["fail"] == 0
assert gates["serviceCases"]["matchedStorageOnDisk"] == {"passed": 1, "failed": 6}
assert gates["serviceCases"]["matchedStorageWithHook"] == {"passed": 7, "failed": 0}
assert gates["serviceCases"]["typedRateBefore"] == {"passed": 2, "failed": 3}
assert gates["serviceCases"]["typedRateAfter"] == {"passed": 5, "failed": 0}
for entry in gates["protectedFiles"]:
    subprocess.run(["git", "diff", "--exit-code", gates["startingCommit"], gates["productCommit"], "--", entry], cwd=repo, check=True)
print(json.dumps({"suites":gates["suites"], "heavyGates":len(gates["heavy"]),
                  "audits":[(a["mode"],a["observations"],len(a["captures"])) for a in gates["browserEvidence"]]}, indent=2))
