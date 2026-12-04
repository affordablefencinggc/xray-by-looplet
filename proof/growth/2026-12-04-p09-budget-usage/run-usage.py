"""Run only the P-09 usage contract under the existing checked Windows Job."""
import sys
from pathlib import Path

if len(sys.argv) not in (2, 3) or (len(sys.argv) == 3 and sys.argv[2] not in ('--before', '--types')):
    raise SystemExit('Usage: run-usage.py <new output directory> [--before|--types]')
folder = Path(__file__).resolve().parent
runner = folder.parent / '2026-12-04-structural-studies' / 'run-capped.py'
source = runner.read_text(encoding='utf-8')
marker = 'gates = [(name, commands[name], 900)]'
assert source.count(marker) == 1
args = ['--test', '--test-concurrency=1', '--test-reporter=tap', 'src/lib/pricingResearchBudget.test.ts']
if '--before' in sys.argv:
    args[:0] = ['--no-warnings', '--import', (folder/'before.mjs').as_uri()]
elif '--types' in sys.argv:
    args = ['node_modules/typescript/bin/tsc', '--noEmit', '--target', 'es2022', '--module', 'esnext', '--moduleResolution', 'bundler', '--allowImportingTsExtensions', '--strict', '--skipLibCheck', '--allowJs', '--checkJs', '--types', 'node,vite/client', 'src/lib/pricingResearchBudget.test.ts']
source = source.replace(marker, f'gates = [("p09-usage", [str(node), *{args!r}], 120)]')
sys.argv = [str(runner), 'source', sys.argv[1], '--p05']
exec(compile(source, str(runner), 'exec'), {'__file__': str(runner), '__name__': '__main__'})
