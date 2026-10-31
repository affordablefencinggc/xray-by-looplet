import datetime,json,os,pathlib,subprocess,shutil
root=pathlib.Path('C:/repos/xray-engine-codex-1').resolve()
tip='d2e463d607242f4c9e797b65862ba396ebc6703a'
pack=root/'proof/growth/2026-10-31-exchange-i10-combined'
red=json.loads((pack/'browser/expected-red-restoration.json').read_text())
assert red['exitCode']==0 and red['beforeSha256']==red['restoredSha256']
jobs=[('I-10',pack,'i10-external-references.mjs')]
for row,filename in [('C-03','c03-object-snaps.mjs'),('C-04','c04-chrome-audit-r4.mjs'),('C-05','coordinates.mjs'),('C-06','layers.mjs'),('C-06','isolate.mjs'),('C-09','c09-chrome-retest.mjs'),('C-10','c10.mjs'),('C-14','undo-history.mjs'),('T-07','t07-chrome-audit.mjs'),('T-12','t12-model-origin.mjs'),('D-03','d03-add-duplicate.mjs'),('D-07','d07-title-blocks.mjs'),('D-08','d08-viewport-scales.mjs'),('D-13','d13-issue-sets.mjs'),('D-15','d15-chrome-audit.mjs')]:
    jobs.append((row,root/'proof/growth'/f'2026-10-31-i10-reprove-{row}',filename))
for row,folder,filename in jobs:
    assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()==tip
    assert not subprocess.check_output(['git','status','--porcelain','--','src'],cwd=root,text=True).strip()
    log=folder/'browser'/(filename+'.run.log');assert not log.exists()
    temp=(root/'node_modules/.cache'/f'i10-final-{row}-{filename}').resolve()
    assert temp.is_relative_to(root/'node_modules/.cache');temp.mkdir(parents=True,exist_ok=False)
    env={**os.environ,'TEMP':str(temp),'TMP':str(temp)}
    print(datetime.datetime.now().isoformat(),'START',row,filename,flush=True)
    try:
        with log.open('w',encoding='utf-8') as out:
            p=subprocess.run(['node',str(folder/'browser'/filename),'http://127.0.0.1:8136/'],cwd=root,env=env,stdout=out,stderr=subprocess.STDOUT,timeout=900)
        code=p.returncode
    except subprocess.TimeoutExpired:code=124
    record={'testedTip':tip,'row':row,'harness':filename,'exitCode':code,'finished':datetime.datetime.now().isoformat()}
    (folder/'browser'/(filename+'.exit.json')).write_text(json.dumps(record,indent=2),encoding='ascii')
    assert temp.resolve().is_relative_to((root/'node_modules/.cache').resolve())
    try:shutil.rmtree(temp)
    except OSError as e:print('PROFILE_CLEANUP_PENDING',temp,type(e).__name__,flush=True)
    print(datetime.datetime.now().isoformat(),'END',row,'exit',code,flush=True)
    if code:
        print(log.read_text(encoding='utf-8')[-5000:],flush=True)
        raise SystemExit(code)
