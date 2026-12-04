"""Run the stock source suite with the proposed cancellation inventory entry loaded in memory."""
from pathlib import Path
import sys

if len(sys.argv) != 2:
    raise SystemExit("Usage: python run-census-source.py <fresh-local-evidence-directory>")
folder = Path(__file__).resolve().parent
runner = folder.parent / "2026-12-04-structural-studies" / "run-capped.py"
loader = folder.parent / "2026-12-04-p09-cancel-census" / "register-census.mjs"
source = runner.read_text(encoding="utf-8")
marker = "gates = [(name, commands[name], 900)]"
if source.count(marker) != 1 or not loader.is_file():
    raise SystemExit("Check the shared Windows Job runner and the proposed census patch before replay.")
source = source.replace(marker, "env['NODE_OPTIONS'] = " + repr("--import=" + loader.as_uri()) + "\n" + marker)
sys.argv = [str(runner), "source", sys.argv[1], "--p09"]
exec(compile(source, str(runner), "exec"), {"__file__": str(runner), "__name__": "__main__"})
