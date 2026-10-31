import hashlib,json,os,pathlib,subprocess,urllib.request,time,shutil
root=pathlib.Path('C:/repos/xray-engine-codex-1').resolve()
pack=root/'proof/growth/2026-10-31-exchange-i10-combined'
source=root/'src/studio/architect/externalReferences.ts'
original=source.read_bytes();nl=b'\r\n' if b'\r\n' in original else b'\n'
healthy=b'  } catch {'+nl+b'    return "stale";'+nl+b'  }'+nl+b'  return "present";'
broken=healthy.replace(b'return "stale"',b'return "present"')
assert original.count(healthy)==1
record={'testedTip':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'beforeSha256':hashlib.sha256(original).hexdigest(),'mutation':'The hash-validation catch incorrectly returns present for tampered source bytes.'}
temp=(root/'node_modules/.cache/i10-red-browser').resolve();temp.mkdir(parents=True,exist_ok=True)
assert temp.is_relative_to(root/'node_modules/.cache')
env={**os.environ,'TEMP':str(temp),'TMP':str(temp)}
# Finish app startup before mutating or launching the browser.
with urllib.request.urlopen('http://127.0.0.1:8136/',timeout=180) as response:
    assert response.status==200
if (pack/'browser/expected-red.log').exists():
    archive=pack/'initial-server-not-ready'
    assert not archive.exists()
    archive.mkdir()
    for relative in ['browser/expected-red.log','browser/i10-external-references.red.json','browser/expected-red-restoration.json','runs-red-stale-check-broken']:
        item=(pack/relative).resolve()
        assert item.is_relative_to(pack.resolve())
        if item.exists():
            dst=archive/relative;dst.parent.mkdir(parents=True,exist_ok=True)
            shutil.move(str(item),str(dst))
try:
    source.write_bytes(original.replace(healthy,broken))
    with (pack/'browser/expected-red.log').open('w',encoding='utf-8') as log:
        p=subprocess.run(['node',str(pack/'browser/i10-external-references.mjs'),'http://127.0.0.1:8136/','--expect-red'],cwd=root,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=600)
    record['exitCode']=p.returncode
finally:
    source.write_bytes(original)
    record['restoredSha256']=hashlib.sha256(source.read_bytes()).hexdigest()
    assert record['restoredSha256']==record['beforeSha256']
    (pack/'browser/expected-red-restoration.json').write_text(json.dumps(record,indent=2),encoding='ascii')
print(json.dumps(record))
raise SystemExit(record['exitCode'])
