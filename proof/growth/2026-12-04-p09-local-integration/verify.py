"""Apply both reviewed P-09 changes to disposable copies of their pinned Git blobs."""

import argparse
import hashlib
import json
from pathlib import Path, PureWindowsPath
import subprocess
import tempfile


folder = Path(__file__).resolve().parent
repo = folder.parents[2]
base = "28c479fa6d890f7102291761cba7b24600d5d76d"
provider = folder.parent / "2026-12-04-p09-provider-budget"
census_proof = folder.parent / "2026-12-04-p09-cancel-census"
manifest = "scripts/src-test-files.json"
census = "src/studio/persistence/adversarialCancelFiles.test.ts"
patches = [folder / "chief-suite-manifest.patch", folder / "chief-cancel-census.patch"]


def git(*args, cwd=repo):
    return subprocess.check_output(["git", *map(str, args)], cwd=cwd)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_json(path):
    return json.loads(path.read_bytes())


def validate(recorded_logs):
    groups = read_json(provider / "suite-registration.json")
    structural, procurement, budget = (groups[key] for key in ["earlierStructural", "earlierProcurement", "p09"])
    additions = structural + procurement + budget
    assert [len(structural), len(procurement), len(budget)] == [11, 4, 3]
    assert structural == sorted(structural)
    assert len(set(additions)) == 18
    manifest_patch, census_patch = patches
    assert census_patch.read_bytes() == (census_proof / census_patch.name).read_bytes()
    census_receipt = read_json(census_proof / "receipt.json")
    assert digest(census_patch.read_bytes()) == census_receipt["patchSHA256"]

    logs = {}
    if recorded_logs is not None:
        jobs = [job for job in read_json(provider / "gates.json")["jobs"] if job["gate"] == "source"]
        assert len(jobs) == 2
        for job in jobs:
            name = PureWindowsPath(job["directory"]).name
            raw = (recorded_logs / name / "source.log").read_bytes()
            assert digest(raw) == job["logSha256"]
            first = raw.splitlines()[0].decode()
            assert first.startswith("Local manifest additions ")
            assert json.loads(first.removeprefix("Local manifest additions ")) == additions
            logs[name] = {"sha256": digest(raw), "orderedAdditions": len(additions)}

    original = {name: git("show", base + ":" + name) for name in (manifest, census)}
    before = json.loads(original[manifest])
    all_suites = {p for p in git("ls-tree", "-r", "--name-only", base, "--", "src").decode().splitlines() if p.endswith(".test.ts")}
    assert len(before) == 627 and len(set(before)) == len(before)
    assert all_suites - set(before) == set(additions) and not set(before) - all_suites
    protected_before = {name: (repo / name).read_bytes() for name in original}
    with tempfile.TemporaryDirectory(prefix="p09-patch-check-") as tmp:
        scratch = Path(tmp)
        git("init", "--quiet", cwd=scratch)
        git("config", "--local", "core.autocrlf", "false", cwd=scratch)
        for name, blob in original.items():
            target = scratch / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(blob)
        git("apply", "--check", *patches, cwd=scratch)
        git("apply", *patches, cwd=scratch)
        applied = {name: (scratch / name).read_bytes() for name in original}
        expected = (json.dumps(before + additions, indent=2) + "\n").encode()
        assert applied[manifest] == expected and set(json.loads(expected)) == all_suites
        assert digest(applied[census]) == census_receipt["projectedSHA256"]
        git("apply", "--reverse", "--check", *patches, cwd=scratch)
        git("apply", "--reverse", *patches, cwd=scratch)
        assert all((scratch / name).read_bytes() == blob for name, blob in original.items())
    assert all((repo / name).read_bytes() == protected_before[name] for name in original)
    return {
        "base": base, "originalSuites": len(before), "registeredSuites": len(before + additions), "uniqueTrackedSuites": len(all_suites),
        "sourceLogsComparedInOrder": logs, "manifestPatchSHA256": digest(manifest_patch.read_bytes()),
        "censusPatchSHA256": digest(census_patch.read_bytes()), "projectedManifestSHA256": digest(applied[manifest]),
        "projectedCensusSHA256": digest(applied[census]), "bothAppliedAndReversedInScratch": True, "checkoutTargetsUnchanged": True,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--recorded-logs", type=Path, help="Directory containing both original audited P-09 source runs")
    print(json.dumps(validate(parser.parse_args().recorded_logs), indent=2))
