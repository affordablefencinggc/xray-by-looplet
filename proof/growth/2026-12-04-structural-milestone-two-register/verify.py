from collections import Counter
from csv import DictReader
from io import StringIO
from pathlib import Path
import re
import subprocess


here = Path(__file__).resolve().parent
root = here.parents[2]
product = "fd717fb507fea7c480a4ab88ce6b0cfd23072ec9"
collection = "01f15c1ba936fa234dd22be0a2e9c72791065be7"
rows = {
    "S-02": ("2026-12-04-s02-material-revisions", "6adbb5e752ada522338ae6e947c93dffb3ec35ad"),
    "S-03": ("2026-12-04-s03-load-contributions", "4fe3c4e94b9514fd24bf09d78ba3e79416da088e"),
    "S-13": ("2026-12-04-s13-bar-drawing", "307d74b8e3091600ebd8bddbc7b61c8cd18b5619"),
}


def git(*args):
    return subprocess.check_output(["git", *args], cwd=root, encoding="utf-8").rstrip()


assert not git("diff", "--name-only", product, collection, "--", "src", "scripts/src-test-files.json")
md = git("show", product + ":PROFESSIONAL-A-Z-CHECKLIST.md")
published = list(DictReader(StringIO(git("show", product + ":public/industry-coverage/requirements.csv").lstrip("\ufeff"))))
reviewed = {key: (box, state) for box, key, state in re.findall(r"^- \[([ x])\] \*\*([A-Z]+-\d+) [^*]+\*\*.*? State: ([a-z-]+)", md, re.M)}
assert len(reviewed) == len(published) == len({row["ID"] for row in published}) == 375
assert all(reviewed[row["ID"]] == ("x" if row["Checked"] == "yes" else " ", row["State"]) for row in published)
assert Counter(state for _, state in reviewed.values()) == {"verified": 102, "partial": 107, "gap": 146, "dependency-blocked": 19, "failed": 1}
document = (here / "REGISTER-TEXT.md").read_text(encoding="ascii")
proposals = dict(re.findall(r"^## (S-\d+)\n\n([^\n]+)$", document, re.M))
assert list(proposals) == list(rows)
tracked = set(git("ls-files", "--", "proof/growth/2026-12-04-*").splitlines())
citations = links = 0
for row, (folder, row_code) in rows.items():
    assert reviewed[row] == (" ", "partial")
    path = root / "proof/growth" / folder
    local = (path / "REGISTER-TEXT.md").read_text(encoding="ascii").strip().splitlines()[-1]
    assert proposals[row] == local
    assert local.startswith(f"Update 2026-12-04 (codex-a, CX-A; this row stays partial; Jev review pending; {row}). ")
    suffix = re.search(r"Code commit `([a-f0-9]{40})`\. Code: (.+?)\. Proof: `(.+?)`\.$", local)
    assert suffix and suffix[1] == product
    readme = (path / "README.md").read_text(encoding="ascii")
    prefix, end = f"Pin: Code commit {product}. Code: ", f". Re-proof: proof/growth/{folder}/README.md"
    pin = readme.strip().splitlines()[-1]
    assert pin.startswith(prefix) and pin.endswith(end)
    dependencies = pin[len(prefix):-len(end)].split("; ")
    assert all(git("cat-file", "-t", product + ":" + dep) == "blob" for dep in dependencies)
    for name in re.findall(r"`([^`]+)`", suffix[2]):
        assert name in dependencies
        blob = git("rev-parse", "--verify", product + ":" + name)
        assert git("rev-parse", "--verify", collection + ":" + name) == blob
        if not name.endswith("/StructuralBarDrawingHost.tsx"):
            assert git("rev-parse", "--verify", row_code + ":" + name) == blob
        citations += 1
    assert suffix[3] == f"proof/growth/{folder}/steps/{row}.md"
    assert git("cat-file", "-t", collection + ":" + suffix[3]) == "blob"
    for file in (path / "README.md", path / "REGISTER-TEXT.md", root / suffix[3]):
        assert file.relative_to(root).as_posix() in tracked
        for href in re.findall(r"\[[^\]]*\]\(([^)]+)\)", file.read_text(encoding="ascii")):
            if href.startswith("#") or "://" in href:
                continue
            dest = (file.parent / href.split("#")[0]).resolve().relative_to(root).as_posix()
            assert dest in tracked or any(name.startswith(dest + "/") for name in tracked), (file, href)
            links += 1

print(f"Three unchecked partial rows, three identical local proposals, {citations} matching code citations, {links} tracked relative link occurrences.")
print(f"Product {product}; identical src and source-suite manifest at {collection}.")
print("Unchanged register: 375 rows; 102 verified, 107 partial, 146 gap, 19 dependency-blocked, 1 failed.")
