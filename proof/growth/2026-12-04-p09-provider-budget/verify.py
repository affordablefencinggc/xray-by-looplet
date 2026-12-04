"""Check the committed P-09 product, portable results, and any available local gate transcripts."""
from pathlib import Path
import hashlib
import json
import re
import subprocess

folder = Path(__file__).resolve().parent
repo = folder.parents[2]
gates = json.loads((folder / "gates.json").read_text(encoding="utf-8"))

def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def git(*args):
    return subprocess.check_output(["git", *args], cwd=repo, text=True).strip()

def source_counts(text):
    return {key: sum(int(n) for n in re.findall(r"^ℹ " + key + r" (\d+)$", text, re.M))
            for key in ("tests", "pass", "fail", "skipped")}

pin = gates["product"]
proof_commit = "1c210ec26120f3feb44ddd12578c7b4d6a376703"
subprocess.run(["git", "merge-base", "--is-ancestor", pin, "HEAD"], cwd=repo, check=True)
subprocess.run(["git", "merge-base", "--is-ancestor", proof_commit, "HEAD"], cwd=repo, check=True)
source_runs = [j["sourceCounts"] for j in gates["jobs"] if "sourceCounts" in j]
suites = json.loads((folder / "suite-registration.json").read_text(encoding="utf-8"))
assert [len(suites[k]) for k in ("earlierStructural", "earlierProcurement", "p09")] == [11, 4, 3]
added_suites = [p for group in suites.values() for p in group]
assert len(set(added_suites)) == 18 and all((repo / p).is_file() for p in added_suites)
assert source_runs[:2] == [
    {"tests": 6650, "pass": 6648, "fail": 1, "skipped": 1},
    {"tests": 6650, "pass": 6649, "fail": 0, "skipped": 1},
]
for name, blob in gates["productBlobs"].items():
    assert git("rev-parse", pin + ":" + name) == blob, name
    assert git("rev-parse", "HEAD:" + name) == blob, name
assert git("rev-parse", "HEAD:scripts/preview-built.mjs") == git("rev-parse", gates["base"] + ":scripts/preview-built.mjs")

for entry in gates["receipts"]:
    assert digest(repo / entry["path"]) == entry["sha256"], entry["path"]

for job in gates["jobs"]:
    assert job["exitCode"] == job["expectedExit"]
    assert job["aggregateCpuCapPercent"] == 20 and job["capQueriedAndChildVerifiedBeforeResume"]
    assert job["residualBeforeCleanup"] == job["finalActiveJobProcesses"] == 0
    original = Path(job["directory"])
    if original.is_dir():
        transcript = original / (job["gate"] + ".log")
        assert digest(transcript) == job["logSha256"]
        assert digest(original / (job["gate"] + ".resources.json")) == job["resourceSha256"]
        if "sourceCounts" in job:
            log = transcript.read_text(encoding="utf-8")
            assert source_counts(log) == job["sourceCounts"]
            assert set(json.loads(log.splitlines()[0].removeprefix("Local manifest additions "))) == set(added_suites)

postgres = json.loads((folder / "postgres-final.json").read_text(encoding="utf-8"))
assert postgres["serverVersionNum"] == 170011 and len(set(postgres["pools"])) == 2
assert postgres["reopenedIdenticalLedger"] and postgres["postgresRestarted"] and postgres["requestWorkersRestarted"]
assert [(postgres[k]["status"], postgres[k]["dispatches"]) for k in ("refused", "retry", "exhausted", "capped")] == [(429, 0), (409, 0), (429, 0), (429, 0)]
assert postgres["over"]["actual"] == 3.5 and all(postgres["cleanup"].values())
preview = json.loads((folder / "preview-final.json").read_text(encoding="utf-8"))
assert preview["passed"] and [x["status"] for x in preview["checks"]] == [200, 400, 200]
assert preview["process"]["closed"] and preview["process"]["portReleased"]
usage = json.loads((folder.parent / "2026-12-04-p09-budget-usage/comparison.json").read_text(encoding="utf-8"))
comparison = next(v for v in usage.values() if isinstance(v, list) and v and "afterRejectedResult" in v[0])
assert [(r["afterRejectedResult"], r["nextProviderCalls"]) for r in comparison] == [(2, 1), (7, 0)]
assert gates["registerCounts"] == {"verified": 102, "partial": 107, "gap": 146, "dependency-blocked": 19, "failed": 1}
assert sum(gates["registerCounts"].values()) == 375
print(json.dumps({"product": pin, "proof": proof_commit, "source": source_runs, "temporarilyRegisteredSuites": len(added_suites),
                  "portableReceipts": len(gates["receipts"]), "gateJobs": len(gates["jobs"]),
                  "postgres": postgres["serverVersionNum"], "rejectedCharge": 7, "builtPreviewHTTP": [200, 400, 200]}, indent=2))
