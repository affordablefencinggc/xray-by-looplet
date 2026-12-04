"""Run only the local SQL/HTTP proof in the repository's verified Windows CPU Job."""
from pathlib import Path
import sys

if len(sys.argv) != 2:
    raise SystemExit("Usage: python run-capped.py <new external evidence directory>")
folder = Path(__file__).resolve().parent
runner = folder.parent / "2026-12-04-structural-studies" / "run-capped.py"
source = runner.read_text(encoding="utf-8")
marker = "gates = [(name, commands[name], 900)]"
if source.count(marker) != 1:
    raise SystemExit("Review the shared Job runner before launching this proof")
entry = folder.name + "/verify.mjs"
source = source.replace(marker, 'gates = [("p09-http-sql", [str(node), str(base.parent/' + repr(entry) + ')], 180)]')
sys.argv = [str(runner), "source", sys.argv[1], "--p09"]
exec(compile(source, str(runner), "exec"), {"__file__": str(runner), "__name__": "__main__"})
