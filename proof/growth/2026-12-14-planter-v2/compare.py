import json
from hashlib import sha256
from pathlib import Path


def parts(path):
    return {o["id"]: o for o in json.loads(Path(path).read_bytes())["objects"]}


old = parts("test-results/Hillside-Planter/Hillside-Planter.json")
new = parts("test-results/Hillside-Planter-v2/Hillside-Planter-v2.json")
print("Changed:", sorted(k for k in old.keys() | new.keys() if old.get(k) != new.get(k)))
print("Unchanged:", sum(new.get(k) == v for k, v in old.items()), "of", len(old))
print("Triangles:", sum(len(x["indices"]) // 3 for x in new.values()))
preserved = (
    "site-street", "site-drive", "site-lawn", "site-kerb", "site-path",
    "site-mulch", "site-canopy", "site-bark", "site-gum",
    "planter", "garage", "garage-battens", "garage-pier", "roof-band",
)
for k in preserved:
    assert old[k] == new[k], k
breeze = [k for k in old if k.startswith("breeze-course-")]
assert len(breeze) > 0
for k in breeze:
    assert old[k] == new[k], k
print(f"Matched {len(breeze)} curved breeze courses plus street, driveway, lawn, kerb, canopy, tree trunks, planter rim and roof band.")
print("SHA256", sha256(Path("test-results/Hillside-Planter-v2/Hillside-Planter-v2.json").read_bytes()).hexdigest())
