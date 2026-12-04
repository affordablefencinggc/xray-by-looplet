"""Run one structural proof gate in a checked Windows Job. The child starts suspended."""
import ctypes as c
from ctypes import wintypes as w
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

base = Path(__file__).resolve().parent
root = base.parents[2]
mode = sys.argv[3] if len(sys.argv) == 4 else ""
if len(sys.argv) not in (3, 4) or mode not in ("", "--milestone-two", "--p02", "--p02-baseline", "--p02-legacy", "--p04", "--p05", "--p05-card", "--p09"):
    raise SystemExit("Usage: run-capped.py browser|source|types|build output-directory [--milestone-two|--p02|--p02-baseline|--p02-legacy|--p04|--p05|--p05-card|--p09]")
name, out = sys.argv[1], Path(sys.argv[2]).resolve()
out.mkdir(parents=True, exist_ok=True)
head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
assert not any((root/file).exists() for file in [".env", ".env.local", ".env.production", ".env.production.local", "env.local"])
allowed = {"SYSTEMROOT","WINDIR","PATH","PATHEXT","COMSPEC","TEMP","TMP","PROGRAMFILES","PROGRAMFILES(X86)",
           "LOCALAPPDATA","APPDATA","USERPROFILE","COMPUTERNAME","NUMBER_OF_PROCESSORS","USERDOMAIN","USERNAME","HOMEDRIVE","HOMEPATH"}
env = {k: v for k,v in os.environ.items() if k.upper() in allowed}
env.update(NPM_CONFIG_USERCONFIG=str(out/"empty.npmrc"), NPM_CONFIG_UPDATE_NOTIFIER="false", NPM_CONFIG_OFFLINE="true",
           NO_COLOR="1")
if name == "browser":
    env.update(VITE_DEV_HOST="127.0.0.1", VITE_AUTH_ENABLED="false", XRAY_STRUCTURAL_PROOF_CAPPED="1")
    if mode == "--milestone-two":
        env["XRAY_STRUCTURAL_MILESTONE2"] = "1"
    if mode.startswith("--p02"):
        env["XRAY_P02_PROOF"] = {"--p02-baseline": "baseline", "--p02-legacy": "legacy-service", "--p02": "proposed-hook"}[mode]
    if mode == "--p04":
        env["XRAY_P04_PROOF_CAPPED"] = "1"
    if mode.startswith("--p05"):
        env["XRAY_P05_PROOF_CAPPED"] = "1"
        if mode == "--p05-card":
            env["XRAY_P05_WORKSHEET_PREVIEW"] = "1"
    if mode == "--p09":
        env.update(XRAY_P09_PROOF_CAPPED="1", XRAY_PRICING_RESEARCH_WEB_ENABLED="true",
                   FIRECRAWL_API_KEY="synthetic-p09-status-only-no-provider")
(out/"empty.npmrc").touch(exist_ok=True)
node = Path(shutil.which("node.exe"))
browser_folder = base
browser_args = []
if mode.startswith("--p02"):
    browser_folder = base.parent/"2026-12-04-p02-supplier-region"
elif mode == "--p04":
    browser_folder = base.parent/"2026-12-04-p04-priced-line-browser"
    browser_args = ["--experimental-strip-types", "--import", str((base.parent/"2026-12-04-p04-accepted-match-pricing/register-worksheet.mjs").as_uri())]
elif mode.startswith("--p05"):
    browser_folder = base.parent/"2026-12-04-p05-typed-rate-verification"
elif mode == "--p09":
    browser_folder = base.parent/"2026-12-04-p09-budget-status-ui"
commands = {
    "browser": [str(node), *browser_args, str(browser_folder/"browser.mjs"), str(out)],
    "source": [str(node), str(base/"full-source.mjs")] + ([mode] if mode in ("--p02", "--p04", "--p05", "--p09") else []),
    "types": [str(node), "node_modules/typescript/bin/tsc", "--noEmit"],
    "build": [str(node), str(node.parent/"node_modules/npm/bin/npm-cli.js"), "run", "build"],
}
gates = [(name, commands[name], 900)]

k=c.WinDLL('kernel32',use_last_error=True)
k.CreateJobObjectW.argtypes=[w.LPVOID,w.LPCWSTR]; k.CreateJobObjectW.restype=w.HANDLE
k.SetInformationJobObject.argtypes=[w.HANDLE,c.c_int,w.LPVOID,w.DWORD]
k.QueryInformationJobObject.argtypes=[w.HANDLE,c.c_int,w.LPVOID,w.DWORD,w.LPVOID]
k.AssignProcessToJobObject.argtypes=[w.HANDLE,w.HANDLE]
k.IsProcessInJob.argtypes=[w.HANDLE,w.HANDLE,c.POINTER(w.BOOL)]
k.GetProcessAffinityMask.argtypes=[w.HANDLE,c.POINTER(c.c_size_t),c.POINTER(c.c_size_t)]
k.SetProcessAffinityMask.argtypes=[w.HANDLE,c.c_size_t]
k.TerminateJobObject.argtypes=[w.HANDLE,w.UINT]; k.CloseHandle.argtypes=[w.HANDLE]
nt=c.WinDLL("ntdll"); nt.NtResumeProcess.argtypes=[w.HANDLE]; nt.NtResumeProcess.restype=c.c_long
class Cpu(c.Structure): _fields_=[("flags",w.DWORD),("rate",w.DWORD)]
class Accounting(c.Structure):
    _fields_=[(name,c.c_int64) for name in ("u","k","utime","ktime")]+[(name,w.DWORD) for name in ("faults","total","active","terminated")]
def check(ok):
    if not ok: raise c.WinError(c.get_last_error())
def now(): return datetime.now(timezone.utc).isoformat()
def write(name, value): (out/name).write_text(json.dumps(value,indent=2)+"\n",encoding="utf-8")
def active(job):
    q=Accounting();check(k.QueryInformationJobObject(job,1,c.byref(q),c.sizeof(q),None));return q.active

exit_codes = []
for name,command,timeout in gates:
    record={"gate":name,"sourceCommit":head,"cwd":str(root),"startUtc":now(),"runnerPid":os.getpid(),"command":command,
            "purpose":"procurement isolated verification" if mode.startswith(("--p02", "--p04", "--p05", "--p09")) else "structural studies isolated verification","databaseUrlPresent":False}
    with (out/(name+".log")).open("x",encoding="utf-8") as log:
        job=k.CreateJobObjectW(None,None);check(job)
        cap,actual=Cpu(5,2000),Cpu()
        check(k.SetInformationJobObject(job,15,c.byref(cap),c.sizeof(cap)))
        check(k.QueryInformationJobObject(job,15,c.byref(actual),c.sizeof(actual),None))
        assert (actual.flags,actual.rate)==(5,2000)
        process=None
        try:
            process=subprocess.Popen(command,cwd=root,env=env,stdout=log,stderr=subprocess.STDOUT,
                                     creationflags=subprocess.CREATE_NO_WINDOW|0x00000004)
            h=w.HANDLE(int(process._handle))
            check(k.AssignProcessToJobObject(job,h))
            member=w.BOOL();check(k.IsProcessInJob(h,job,c.byref(member)));assert member.value
            allowed_mask,system_mask=c.c_size_t(),c.c_size_t()
            check(k.GetProcessAffinityMask(h,c.byref(allowed_mask),c.byref(system_mask)))
            slots=[1<<i for i in range(8*c.sizeof(c.c_size_t)) if allowed_mask.value & (1<<i)]
            mask=sum(slots[:5])
            check(k.SetProcessAffinityMask(h,mask))
            check(k.GetProcessAffinityMask(h,c.byref(allowed_mask),c.byref(system_mask)))
            assert allowed_mask.value==mask
            record.update(processAffinityMask=hex(mask),logicalProcessorsAllowed=mask.bit_count())
            record.update(childPid=process.pid,childCreatedUtc=now(),aggregateCpuCapPercent=20,cpuFlags=actual.flags,cpuRate=actual.rate,
                          capQueriedAndChildVerifiedBeforeResume=True)
            write(name+".resources.json",record);print("START",name,process.pid,flush=True)
            assert nt.NtResumeProcess(h)==0
            try: record["exitCode"]=process.wait(timeout=timeout)
            except subprocess.TimeoutExpired: record["timeoutSeconds"]=timeout;record["exitCode"]=124
        finally:
            for _ in range(30):
                if not active(job): break
                time.sleep(0.1)
            record["residualBeforeCleanup"]=active(job)
            if record["residualBeforeCleanup"]:
                check(k.TerminateJobObject(job,124))
                for _ in range(30):
                    if not active(job): break
                    time.sleep(0.1)
            if process is not None and process.poll() is None:
                process.kill();process.wait(timeout=5)
            record.update(finalActiveJobProcesses=active(job),lastActivityUtc=now())
            k.CloseHandle(job)
            write(name+".resources.json",record)
    print("END",name,record.get("exitCode"),flush=True)
    exit_codes.append(record.get("exitCode", 1))
raise SystemExit(int(any(exit_codes)))
