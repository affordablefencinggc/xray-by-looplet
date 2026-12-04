"""Run just the P-09 store test under the existing pre-verified Windows Job cap."""
import sys
from pathlib import Path

if len(sys.argv) not in (2, 3) or (len(sys.argv) == 3 and sys.argv[2] not in ("--mutant", "--types")):
    raise SystemExit("Usage: python run-store.py <new external log directory> [--mutant|--types]")

parent = Path(__file__).resolve().parent.parent
runner = parent / "2026-12-04-structural-studies" / "run-capped.py"
source = runner.read_text(encoding="utf-8")
gate = "gates = [(name, commands[name], 900)]"
if source.count(gate) != 1:
    raise SystemExit("Review the shared capped runner before using it")
args = ["--test", "--test-concurrency=1", "--test-reporter=tap", "src/lib/pricingResearchBudgetStore.test.ts"]
if "--mutant" in sys.argv:
    args[:0] = ["--import", (parent / "2026-12-04-p09-budget-store" / "mutant.mjs").as_uri()]
elif "--types" in sys.argv:
    args = ["node_modules/typescript/bin/tsc", "--noEmit", "--target", "es2022", "--module", "esnext",
            "--moduleResolution", "bundler", "--allowImportingTsExtensions", "--strict", "--skipLibCheck",
            "--allowJs", "--checkJs", "--types", "node,vite/client", "src/lib/pricingResearchBudgetStore.test.ts"]
command = f"[str(node), *{args!r}]"
source = source.replace(gate, f'gates = [("p09-store", {command}, 120)]')
sys.argv = [str(runner), "source", sys.argv[1], "--p05"]
exec(compile(source, str(runner), "exec"), {"__file__": str(runner), "__name__": "__main__"})
