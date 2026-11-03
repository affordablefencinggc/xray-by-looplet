import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
const root=process.cwd();
const proof='proof/growth/2026-10-30-electrical-n05-lighting';
const code='2f6e58023edc0aaf96ef9d1e0f85fe0367d6847f';
const integration='7ffa125d3ef542b6fa724e1fe6419f0ed91a7561';
const merge='3fd33218997f5bdfd2db8cb0d1cca0243065990f';
const h0=['9ebee99a9307b54ab2e984348d5f3046cad2c303','ffa4959a6fb8b3481e472f81975f5bf86a7c32d0','2f6e58023edc0aaf96ef9d1e0f85fe0367d6847f'];
const h1='7a67d47ae2965f5b3b3165f3b3b6f9baa8f85b61';
const branch='feature/electrical-n05-lighting-reproof';
const out=[];
const pass=(name,detail='')=>out.push(`PASS ${name}${detail?': '+detail:''}`);
const git=(args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const head=git(['rev-parse','HEAD']);
assert.equal(git(['branch','--show-current']),branch);
assert.equal(head,h1,'H2 verifier must run from the committed H1 tip');
for(const c of [...h0,integration,merge,h1]) execFileSync('git',['merge-base','--is-ancestor',c,head],{cwd:root});
pass('branch and H0/H1/integration pins',`H1 ${h1}; code ${code}; merged integration ${integration}`);
const sourceFiles=[
 'src/studio/industries/electrical/ElectricalDraftPanel.tsx',
 'src/studio/industries/electrical/ElectricalDraftResult.tsx',
 'src/studio/industries/electrical/electricalForm.ts',
 'src/studio/industries/electrical/electricalForm.test.ts',
 'src/studio/industries/electrical/electricalIssueText.ts',
 'src/studio/industries/electrical/electricalIssueText.test.ts',
 'src/studio/industries/electrical/lightingCheck.ts',
 'src/studio/industries/electrical/lightingCheck.test.ts',
 'src/studio/industries/electrical/lightingFixtureImport.ts',
];
for(const p of sourceFiles){
 const actual=readFileSync(resolve(root,p));
 const expected=execFileSync('git',['show',`${code}:${p}`],{cwd:root,maxBuffer:16*1024*1024});
 assert.deepEqual(actual,expected,`working source differs from code pin: ${p}`);
}
const branchDiff=git(['diff','--name-only',integration,'HEAD']).split(/\r?\n/).filter(Boolean);
assert.deepEqual(branchDiff.filter(p=>p==='PROFESSIONAL-A-Z-CHECKLIST.md'||p==='planning/professional-coverage/validation.json'||p==='planning/professional-coverage/audit-crosswalk.test.mjs'||p.startsWith('public/industry-coverage/')||p==='scripts/src-test-files.json'||p==='package.json'||p==='walkthrough.md'||p.startsWith('showcase/electrician/')),[]);
pass('pinned source blobs and protected paths',`${sourceFiles.length} source/test files match code pin; no register, coverage, manifest, package, walkthrough, or electrician page edits`);
const read=(p)=>readFileSync(resolve(root,p),'utf8');
const parse=(p)=>JSON.parse(read(p));
const green=parse(`${proof}/h1/browser-green-r6.json`),red=parse(`${proof}/h1/browser-expected-red-r5.json`);
assert.equal(green.result,'PASS'); assert.equal(green.source.featureCommit,code); assert.equal(green.source.proofBranchHead,merge); assert.equal(green.source.integrationBaseline,integration); assert.deepEqual(green.browserErrors,[]); assert.equal(green.captures.length,14);
assert.deepEqual([...new Set(green.captures.map(c=>c.viewport))].sort(),['desktop-1280x800','phone-390x844','tablet-834x1112'].sort());
assert.equal(red.source.browserSource,integration); assert.equal(red.source.integrationBaseline,integration); assert.equal(red.captures.length,2); assert.deepEqual(red.browserErrors,[]); assert.deepEqual([...new Set(red.captures.map(c=>c.viewport))].sort(),['desktop-1280x800','tablet-834x1112'].sort());
const checkCaptures=(run)=>{for(const c of run.captures){const p=resolve(root,`${proof}/h1/runs-${run.mode==='green'?'green':'red'}-${run===green?'r6':'r5'}/${c.file}`);assert.ok(p.startsWith(resolve(root,proof)+sep));const bytes=readFileSync(p);assert.equal(bytes.length,c.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),c.sha256);}};
checkCaptures(green);checkCaptures(red);
const mva=green.mvaAudit[0];assert.equal(mva.phone.width,390);assert.equal(mva.phone.readOnly,true);assert.equal(mva.tablet.width,820);assert.equal(mva.tablet.readOnly,true);
const captureReview=read(`${proof}/h1/capture-review.md`);assert.match(captureReview,/All 16 were opened and read/);assert.ok(captureReview.includes('runs-red-r4/desktop-1280x800/01-baseline-without-import-or-reference.png'));
pass('browser proof and capture hashes','14 green at 1280x800/390x844/834x1112; 2 expected-red at 1280x800/834x1112; 16 counted images hash-match; read-only MVA frames disclosed');
const restore=parse(`${proof}/h0/source-restore.json`);assert.equal(restore.restoredByteForByte,true);assert.equal(read(`${proof}/h0/lighting-import-and-reference-red.exit`).trim(),'1');assert.equal(read(`${proof}/h0/electrical-form-reference-red.exit`).trim(),'1');
pass('test-first red source restoration','both targeted baseline runs exit 1; sources restored byte-for-byte');
const totals=(p)=>{const s=read(p),sum=k=>[...s.matchAll(new RegExp(`^INFO ${k} (\\d+)$`,'gm'))].map(m=>+m[1]).reduce((a,b)=>a+b,0);return{tests:sum('tests'),pass:sum('pass'),fail:sum('fail'),skipped:sum('skipped')}};
assert.deepEqual(totals(`${proof}/h2/merged-gates/focused-tests.log`),{tests:105,pass:105,fail:0,skipped:0});
assert.deepEqual(totals(`${proof}/h2/merged-gates/source-tests.log`),{tests:5602,pass:5601,fail:0,skipped:1});
assert.deepEqual(totals(`${proof}/h2/merged-gates/planning-tests.log`),{tests:34,pass:34,fail:0,skipped:0});
assert.match(read(`${proof}/h2/merged-gates/tsc-exact.log`),/^COMMAND=npx tsc --noEmit\nEXIT_CODE=0\n?$/);
pass('focused/source/planning tests and exact TypeScript','105/105; 5601 pass, 1 skip, 0 fail of 5602; 34/34; npx tsc --noEmit exit 0');
const cap=parse(`${proof}/h2/merged-gates/build-cpu-cap.json`);assert.equal(cap.sourceCommit,merge);assert.equal(cap.exitCode,0);assert.equal(cap.hardCapPercent,20);assert.equal(cap.cpuRateHundredthsOfPercent,2000);assert.equal(cap.capReadBackBeforeResume,true);assert.equal(cap.activeJobProcessesAfterExit,0);
assert.match(read(`${proof}/h2/merged-gates/build.stdout.log`),/DATABASE_URL not set/);
pass('capped web build','exit 0; 20 percent CPU hard cap read back; 0 active job processes; DB migration skipped without DATABASE_URL');
const expiry=read(`${proof}/h2/merged-gates/proof-expiry-default.log`),register=read(`${proof}/h2/merged-gates/proof-expiry-register.log`);
assert.match(expiry,/20 verified rows: 20 current, 0 expired/);assert.match(register,/53 ticked rows outside the pricing-rows package:[\s\S]*53 current, 0 expired/);
pass('proof expiry','20 verified current, 0 expired; 53 ticked current, 0 expired');
const norm=parse(`${proof}/h2/merged-gates/log-normalization.json`);assert.equal(norm.entries.length,12);for(const e of norm.entries){const bytes=readFileSync(resolve(root,e.normalized));assert.ok(!bytes.some(b=>b>=128));assert.equal(bytes.length,e.normalizedBytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),e.normalizedSha256);}
pass('ASCII logs and raw hashes',`${norm.entries.length} log copies normalized; raw SHA-256 receipts preserved outside the repository`);
assert.match(read(`${proof}/h1/steps/N-05.md`),/partial/i);assert.match(read(`${proof}/h1/steps/N-05.md`),/does not supply an independently checked reference case/i);assert.match(read(`${proof}/h2/README.md`),/No package installation was performed/);
pass('partial status and limits','synthetic-only inputs; no checked reference case; no package install');
const log=out.join('\n')+'\n';
writeFileSync(resolve(root,`${proof}/h2/verification.log`),log,'ascii');
console.log(log);
