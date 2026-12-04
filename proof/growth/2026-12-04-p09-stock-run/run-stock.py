"""Run the stock Node suite in the specified local candidate using the repository's capped Windows Job."""
from pathlib import Path
import subprocess
import sys

if len(sys.argv) != 3:
    raise SystemExit("Usage: python run-stock.py <private-candidate-checkout> <fresh-evidence-directory>")
candidate, output = (Path(arg).resolve() for arg in sys.argv[1:])
runner = candidate / "proof/growth/2026-12-04-structural-studies/run-capped.py"
if output.exists() or not runner.is_file():
    raise SystemExit("Supply the candidate checkout and a fresh evidence directory.")
if subprocess.check_output(["git", "status", "--porcelain", "--untracked-files=normal"], cwd=candidate).strip():
    raise SystemExit("The candidate must have its exact tested changes committed.")
source = runner.read_text(encoding="utf-8")
marker = "gates = [(name, commands[name], 900)]"
if source.count(marker) != 1:
    raise SystemExit("The repository Job runner changed. Check its gate definition before replay.")
source = source.replace(marker, 'gates = [(name, [str(node), "scripts/run-src-tests.mjs"], 900)]')
sys.argv = [str(runner), "source", str(output), "--p09"]
exec(compile(source, str(runner), "exec"), {"__file__": str(runner), "__name__": "__main__"})
