"""Run the local build under a Windows Job Object 20 percent CPU hard cap."""
import ctypes as c
from ctypes import wintypes as w
import datetime,json,pathlib,subprocess,os
root=pathlib.Path('C:/repos/xray-engine-codex-1').resolve()
out=root/'proof/growth/2026-11-01-i05-wave51/tests'
k=c.WinDLL('kernel32',use_last_error=True)
k.CreateJobObjectW.argtypes=[c.c_void_p,w.LPCWSTR];k.CreateJobObjectW.restype=w.HANDLE
k.SetInformationJobObject.argtypes=[w.HANDLE,c.c_int,c.c_void_p,w.DWORD];k.SetInformationJobObject.restype=w.BOOL
k.QueryInformationJobObject.argtypes=[w.HANDLE,c.c_int,c.c_void_p,w.DWORD,c.c_void_p];k.QueryInformationJobObject.restype=w.BOOL
k.AssignProcessToJobObject.argtypes=[w.HANDLE,w.HANDLE];k.AssignProcessToJobObject.restype=w.BOOL
k.TerminateJobObject.argtypes=[w.HANDLE,w.UINT];k.TerminateJobObject.restype=w.BOOL
k.CloseHandle.argtypes=[w.HANDLE];k.CloseHandle.restype=w.BOOL
class Cpu(c.Structure): _fields_=[('flags',w.DWORD),('rate',w.DWORD)]
def check(ok):
    if not ok: raise c.WinError(c.get_last_error())
job=k.CreateJobObjectW(None,None);check(job)
quota=Cpu(5,2000) # ENABLE | HARD_CAP; units are 1/100 of a percent.
check(k.SetInformationJobObject(job,15,c.byref(quota),c.sizeof(quota)))
actual=Cpu();check(k.QueryInformationJobObject(job,15,c.byref(actual),c.sizeof(actual),None))
assert (actual.flags,actual.rate)==(5,2000)
record={'started':datetime.datetime.now().isoformat(),'command':'node scripts/with-app-env.mjs vite build','cwd':str(root),'jobCpuFlags':actual.flags,'cpuRate':actual.rate,'cpuPercentHardCap':20,'suspendedBeforeAssignment':True}
process=None
try:
    with (out/'gate-build-retry.log').open('w',encoding='utf-8') as log:
        process=subprocess.Popen(['node','scripts/with-app-env.mjs','vite','build'],env={**os.environ,"PATH":str(root/"node_modules/.bin")+os.pathsep+os.environ["PATH"]},cwd=root,stdout=log,stderr=subprocess.STDOUT,creationflags=0x08000004)
        record['pid']=process.pid
        check(k.AssignProcessToJobObject(job,w.HANDLE(int(process._handle))))
        nt=c.WinDLL('ntdll');nt.NtResumeProcess.argtypes=[w.HANDLE];nt.NtResumeProcess.restype=c.c_long
        assert nt.NtResumeProcess(w.HANDLE(int(process._handle)))==0
        try: record['exitCode']=process.wait(timeout=900)
        except subprocess.TimeoutExpired:
            k.TerminateJobObject(job,124);process.wait(timeout=10);record['exitCode']=124
finally:
    if process and process.poll() is None: k.TerminateJobObject(job,125);process.wait(timeout=10)
    k.CloseHandle(job)
    record['finished']=datetime.datetime.now().isoformat()
    (out/'gate-build-retry-result.json').write_text(json.dumps(record,indent=2),encoding='ascii')
print(json.dumps(record))
raise SystemExit(record.get('exitCode',125))
