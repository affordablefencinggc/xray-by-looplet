"""Run the synthetic reload on Windows, with the whole child tree limited to 20% CPU."""
import ctypes as c
from ctypes import wintypes as w
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time

base = Path(__file__).resolve().parent
root = base.parents[2]
run_name = sys.argv[1] if len(sys.argv) == 2 else ""
if not re.fullmatch(r"run-[0-9]+", run_name):
    raise SystemExit("Usage: python run-capped.py run-N (a new directory)")
out = base / run_name
out.mkdir()
kernel = c.WinDLL("kernel32", use_last_error=True)
kernel.CreateJobObjectW.argtypes = [w.LPVOID, w.LPCWSTR]
kernel.CreateJobObjectW.restype = w.HANDLE
kernel.SetInformationJobObject.argtypes = [w.HANDLE, c.c_int, w.LPVOID, w.DWORD]
kernel.QueryInformationJobObject.argtypes = [w.HANDLE, c.c_int, w.LPVOID, w.DWORD, w.LPVOID]
kernel.AssignProcessToJobObject.argtypes = [w.HANDLE, w.HANDLE]
kernel.IsProcessInJob.argtypes = [w.HANDLE, w.HANDLE, c.POINTER(w.BOOL)]
kernel.TerminateJobObject.argtypes = [w.HANDLE, w.UINT]
kernel.CloseHandle.argtypes = [w.HANDLE]
nt = c.WinDLL("ntdll")
nt.NtResumeProcess.argtypes = [w.HANDLE]
nt.NtResumeProcess.restype = c.c_long


class Cpu(c.Structure):
    _fields_ = [("flags", w.DWORD), ("rate", w.DWORD)]


class Accounting(c.Structure):
    _fields_ = [(key, c.c_int64) for key in ("totalUser", "totalKernel", "periodUser", "periodKernel")] + [
        (key, w.DWORD) for key in ("pageFaults", "total", "active", "terminated")
    ]


def check(ok):
    if not ok:
        raise c.WinError(c.get_last_error())


def activity():
    counts = Accounting()
    check(kernel.QueryInformationJobObject(job, 1, c.byref(counts), c.sizeof(counts), None))
    return counts.active


def now():
    return datetime.now(timezone.utc).isoformat()


# Use an allowlist. The diagnostic requires no cloud identity, keys or user profile data.
allowed = {"SYSTEMROOT", "WINDIR", "PATH", "PATHEXT", "COMSPEC", "TEMP", "TMP", "PROGRAMFILES",
           "PROGRAMFILES(X86)", "LOCALAPPDATA", "APPDATA", "USERPROFILE", "COMPUTERNAME", "NUMBER_OF_PROCESSORS"}
env = {name: value for name, value in os.environ.items() if name.upper() in allowed}
env.update(VITE_DEV_HOST="127.0.0.1", VITE_AUTH_ENABLED="false", RAYON_NUM_THREADS="2",
           UV_THREADPOOL_SIZE="2", XRAY_SYNTHETIC_RELOAD_CAPPED="1")
command = [shutil.which("node.exe"), str(base / "run.mjs"), str(out)]
job = kernel.CreateJobObjectW(None, None)
check(job)
cap, actual = Cpu(5, 2000), Cpu()
check(kernel.SetInformationJobObject(job, 15, c.byref(cap), c.sizeof(cap)))
check(kernel.QueryInformationJobObject(job, 15, c.byref(actual), c.sizeof(actual), None))
if (actual.flags, actual.rate) != (5, 2000):
    raise RuntimeError("The queried job policy differs from the requested CPU hard cap")
report = {"host": env["COMPUTERNAME"], "startUtc": now(), "ownerPid": os.getpid(),
          "purpose": "loopback synthetic hydration and multi-view observation", "command": command,
          "workingDirectory": str(root), "cpuPercent": 20, "jobFlags": actual.flags, "jobCpuRate": actual.rate}
child = None
try:
    with (out / "console.log").open("x", encoding="utf-8") as log:
        # CREATE_SUSPENDED keeps Vite and Chromium from starting before job membership is checked.
        child = subprocess.Popen(command, env=env, cwd=root, stdout=log, stderr=subprocess.STDOUT,
                                 creationflags=subprocess.CREATE_NO_WINDOW | 0x00000004)
        handle = w.HANDLE(int(child._handle))
        check(kernel.AssignProcessToJobObject(job, handle))
        member = w.BOOL()
        check(kernel.IsProcessInJob(handle, job, c.byref(member)))
        if not member.value:
            raise RuntimeError("Suspended diagnostic child did not inherit the cap")
        report.update(childPid=child.pid, childCreatedUtc=now(), childVerifiedBeforeResume=True)
        (out / "resources.json").write_text(json.dumps(report, indent=2))
        if nt.NtResumeProcess(handle) != 0:
            raise RuntimeError("Could not resume the assigned diagnostic child")
        report["exitCode"] = child.wait(timeout=380)
finally:
    # Chrome and Vite receive graceful close requests from run.mjs first.
    deadline = time.monotonic() + 5
    while activity() and time.monotonic() < deadline:
        time.sleep(0.1)
    report["residualJobProcesses"] = activity()
    if report["residualJobProcesses"]:
        check(kernel.TerminateJobObject(job, 124))
        deadline = time.monotonic() + 5
        while activity() and time.monotonic() < deadline:
            time.sleep(0.1)
    if child is not None and child.poll() is None:
        child.kill()  # Only this directly owned suspended handle can remain after an assignment failure.
        child.wait(timeout=5)
    report.update(finalActiveJobProcesses=activity(), lastActivityUtc=now())
    kernel.CloseHandle(job)
    (out / "resources.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report))
raise SystemExit(report.get("exitCode", 1))
