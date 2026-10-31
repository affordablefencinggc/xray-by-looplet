import hashlib,json,pathlib,subprocess
root=pathlib.Path('C:/repos/xray-engine-codex-1')
file=root/'src/studio/architect/ArchitectSheets.tsx'
out=root/'proof/growth/2026-10-31-exchange-i10-combined/h0'
original=file.read_bytes()
needle=b'            await assertArchitectExternalReferencesReady(projectSnapshot);'
assert needle in original
record={'codeTip':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'beforeSha256':hashlib.sha256(original).hexdigest(),'break':'Remove only the single-sheet PDF reference-readiness await; retain issue-set guard.'}
try:
    file.write_bytes(original.replace(needle,b'            // Deliberate break: reference readiness await removed.',1))
    with (out/'pdf-guard-deliberate-break-red.log').open('w',encoding='utf-8') as log:
        result=subprocess.run(['node','--experimental-strip-types','--test','src/studio/architect/ArchitectSheets.scope.test.ts'],cwd=root,stdout=log,stderr=subprocess.STDOUT)
    record['brokenExit']=result.returncode
    assert result.returncode!=0
finally:
    file.write_bytes(original)
    record['restoredSha256']=hashlib.sha256(file.read_bytes()).hexdigest()
    assert record['restoredSha256']==record['beforeSha256']
with (out/'pdf-guard-restored-green.log').open('w',encoding='utf-8') as log:
    result=subprocess.run(['node','--experimental-strip-types','--test','src/studio/architect/ArchitectSheets.scope.test.ts'],cwd=root,stdout=log,stderr=subprocess.STDOUT)
record['restoredExit']=result.returncode
(out/'pdf-guard-break-restore.json').write_text(json.dumps(record,indent=2),encoding='ascii')
print(json.dumps(record))
assert result.returncode==0
