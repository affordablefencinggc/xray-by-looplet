import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const root = 'C:/repos/xray-engine-w-services/';
const files = JSON.parse(readFileSync(root + 'scripts/src-test-files.json', 'utf8'));
files.push('src/studio/architect/designQuantityBasis.test.ts'); // the chief registers it; same batching as scripts/run-src-tests.mjs
let failed = false, tests = 0, pass = 0, fail = 0;
for (let offset = 0; offset < files.length; offset += 40) {
  const batch = files.slice(offset, offset + 40);
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--test', ...batch], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  const out = (r.stdout ?? '') + (r.stderr ?? '');
  const g = (k) => Number((out.match(new RegExp('' + String.fromCharCode(0x2139) + ' ' + k + ' ([0-9]+)')) ?? [])[1] ?? 0);
  tests += g('tests'); pass += g('pass'); fail += g('fail');
  console.log(`batch ${Math.floor(offset / 40) + 1}: ${batch.length} files, tests ${g('tests')}, pass ${g('pass')}, fail ${g('fail')}, exit ${r.status}`);
  if (r.status !== 0) { failed = true; console.log((out.match(new RegExp('^' + String.fromCharCode(0x2716) + ' .*$', 'gm')) ?? []).slice(0, 20).join('\n')); }
}
console.log(`TOTAL tests ${tests}, pass ${pass}, fail ${fail}`);
process.exitCode = failed ? 1 : 0;
