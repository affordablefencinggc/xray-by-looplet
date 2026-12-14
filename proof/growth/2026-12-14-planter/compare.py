import json
from pathlib import Path
from hashlib import sha256

def parts(path):
    return {o["id"]:o for o in json.loads(Path(path).read_bytes())["objects"]}

old = parts("test-results/Street-Effects/Hillside-Garden.json")
new = parts("test-results/Hillside-Planter/Hillside-Planter.json")
print('Changed:',sorted(k for k in old.keys()|new.keys() if old.get(k)!=new.get(k)))
print('Unchanged:',sum(new.get(k)==v for k,v in old.items()))
print('Triangles:',sum(len(x['indices'])//3 for x in new.values()))
for k in ("site-street", "site-drive", "site-lawn", "site-kerb", "site-canopy", "site-bark", "site-gum", "roof-band"):
    assert old[k] == new[k], k
print('Matched street, driveway, lawn, kerb, canopy, tree trunks and roof band.')
print("SHA256",sha256(Path("test-results/Hillside-Planter/Hillside-Planter.json").read_bytes()).hexdigest())
