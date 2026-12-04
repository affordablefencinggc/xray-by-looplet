"""Run only the local SQL/HTTP proof in the repository's verified Windows CPU Job."""
from pathlib import Path
import sys

if len(sys.argv) not in (2,3) or (len(sys.argv)==3 and sys.argv[2]!="--postgres"):
    raise SystemExit("Usage: python run-capped.py <new external evidence directory> [--postgres]")
postgres = len(sys.argv) == 3
folder = Path(__file__).resolve().parent
runner = folder.parent / "2026-12-04-structural-studies" / "run-capped.py"
source = runner.read_text(encoding="utf-8")
marker = "gates = [(name, commands[name], 900)]"
if source.count(marker) != 1:
    raise SystemExit("Review the shared Job runner before launching this proof")
entry = folder.name + ("/postgres.mjs" if postgres else "/verify.mjs")
gate = "p09-postgres" if postgres else "p09-http-sql"
authorization = 'env["XRAY_P09_LOCAL_PG_PROOF"]="1"\n' if postgres else ""
source = source.replace(marker, authorization + 'gates = [(' + repr(gate) + ', [str(node), str(base.parent/' + repr(entry) + ')], 180)]')
sys.argv = [str(runner), "source", sys.argv[1], "--p09"]
exec(compile(source, str(runner), "exec"), {"__file__": str(runner), "__name__": "__main__"})
