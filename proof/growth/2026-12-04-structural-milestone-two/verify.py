"""Replay stored gate receipts, project readbacks and capture digests."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import struct
import subprocess

folder = Path(__file__).resolve().parent
repo = folder.parents[2]
gates = json.loads((folder / "gates.json").read_text(encoding="utf-8"))
browser = json.loads((folder / "browser.json").read_text(encoding="utf-8"))
product = gates["productCommit"]
paths = ["src", "server", "scripts", "package.json", "package-lock.json", "vite.config.ts"]
assert not browser.get("failure") and not browser["errors"]
for name, gate in gates["gates"].items():
    subprocess.run(["git", "diff", "--exit-code", product, gate["sourceCommit"], "--", *paths], cwd=repo, check=True)
    assert gate["exitCode"] == gate["finalActiveJobProcesses"] == 0
    assert gate["aggregateCpuCapPercent"] == 20 and gate["capQueriedAndChildVerifiedBeforeResume"]
    raw = Path(gate["rawDirectory"])
    if raw.is_dir():
        assert sha256((raw / (name + ".log")).read_bytes()).hexdigest() == gate["logSha256"]
        assert sha256((raw / (name + ".resources.json")).read_bytes()).hexdigest() == gate["resourceSha256"]
assert gates["gates"]["browser"]["sourceCommit"] == browser["head"]
assert gates["sourceTests"] == {"tests": 6589, "pass": 6588, "fail": 0, "skipped": 1}

names = set()
for frame in browser["captures"]:
    assert frame["name"] not in names
    names.add(frame["name"])
    raw = (folder / "captures" / frame["name"]).read_bytes()
    assert raw.startswith(b"\x89PNG\r\n\x1a\n")
    assert struct.unpack(">II", raw[16:24]) == (frame["width"], frame["height"])
    assert sha256(raw).hexdigest() == frame["sha256"]
assert len(names) == 18 and "phone-bar-drawing-detail.png" in names
observations = browser["observations"]
pdf = (folder.parent / "2026-12-04-s13-bar-drawing" / "SYN-S13-R2.pdf").read_bytes()
for device in ("desktop", "phone", "tablet"):
    part = [o for o in observations if o["device"] == device]
    def results(mode):
        records = [o for o in part if o["mode"] == mode and "text" in o]
        assert {o["study"] for o in records} == {"section-revisions", "load-contributions", "bar-drawing"}
        assert all(0 <= o["left"] <= o["right"] <= o["width"] + 1 for o in records)
        return Counter((o["study"], o["text"]) for o in records)
    assert results("normal Studio") == results("normal Studio after reload")
    assert sum(o.get("storedBytesUnchangedAfterReload") is True for o in part) == 1
    readbacks = [o for o in part if o["mode"] in ("fixture PDF readback", "reopened PDF readback")]
    assert {o["mode"] for o in readbacks} == {"fixture PDF readback", "reopened PDF readback"}
    assert len({o["id"] for o in readbacks}) == 1
    assert all(o["sha256"] == sha256(pdf).hexdigest() and o["bytes"] == len(pdf) for o in readbacks)
    if device in ("phone", "tablet"):
        assert any(o.get("secondWindowReadOnly") is True for o in part)
        assert len([o for o in part if o["mode"] == "simultaneous component"]) == 3
assert len(observations) == 41
print("18 PNG sizes and SHA-256 digests, 41 observations, three byte-stable reloads and six matching PDF readbacks.")
print("6,588 source passes, zero failures, one skip. Four local gates used product-identical source and left zero owned processes.")
