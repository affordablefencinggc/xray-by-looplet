import concurrent.futures,datetime,json,pathlib,subprocess
root=pathlib.Path('C:/repos/xray-engine-codex-1')
out=root/'proof/growth/2026-10-31-exchange-i10-combined/browser'
tip='d2e463d607242f4c9e797b65862ba396ebc6703a'
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()==tip
assert not subprocess.check_output(['git','status','--porcelain','--','src'],cwd=root,text=True).strip()
old=root/'proof/growth/2026-10-31-wave43-reprove-C-03/browser/capped-build.py'
build=out/'capped-build.py'
assert not build.exists()
build.write_text(old.read_text().replace('2026-10-31-wave43-reprove-C-03','2026-10-31-exchange-i10-combined'),encoding='ascii')
jobs={
 'source-tests':['node','scripts/run-src-tests.mjs'],
 'tsc':['cmd.exe','/d','/s','/c','npx tsc --noEmit'],
 'planning':['node','--test','--test-reporter=tap','planning/professional-coverage/assessment.test.mjs','planning/professional-coverage/audit-crosswalk.test.mjs','planning/professional-coverage/audit-reference-lock.test.mjs','planning/professional-coverage/evidence-paths.test.mjs','planning/industry-work/coordination.test.mjs'],
 'expiry':['node','scripts/proof-expiry.mjs'],
 'expiry-register':['node','scripts/proof-expiry.mjs','--register'],
 'build':['python',str(build)]}
def run(item):
 name,command=item
 log=out/f'gate-{name}.log'
 if name=='build':log=out/'gate-build-wrapper.log'
 assert not log.exists(),str(log)
 started=datetime.datetime.now().isoformat()
 with log.open('w',encoding='utf-8') as f:
  result=subprocess.run(command,cwd=root,stdout=f,stderr=subprocess.STDOUT,timeout=1200)
 receipt={'testedTip':tip,'command':command,'exitCode':result.returncode,'started':started,'finished':datetime.datetime.now().isoformat()}
 (out/f'gate-{name}-exit.json').write_text(json.dumps(receipt,indent=2),encoding='ascii')
 print(name,result.returncode,flush=True)
 return name,receipt
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
 result=dict(pool.map(run,jobs.items()))
(out/'gates-commands.json').write_text(json.dumps(result,indent=2),encoding='ascii')
raise SystemExit(any(x['exitCode'] for x in result.values()))
