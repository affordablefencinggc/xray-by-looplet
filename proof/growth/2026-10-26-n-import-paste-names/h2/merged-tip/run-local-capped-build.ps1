$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if ($env:COMPUTERNAME -cne 'DANIELS') { throw "Local fallback host guard failed: $env:COMPUTERNAME" }

$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..\..\..'))
$node = (Get-Command node.exe -ErrorAction Stop).Source
$stdout = Join-Path $PSScriptRoot 'web-build.stdout.log'
$stderr = Join-Path $PSScriptRoot 'web-build.stderr.log'
$recordPath = Join-Path $PSScriptRoot 'build-process.json'
$sourceCommit = (& git -C $repo rev-parse HEAD).Trim()

$activeBuilds = @(Get-CimInstance Win32_Process | Where-Object {
  $_.Name -in @('node.exe', 'npm.exe') -and
  $_.CommandLine -match 'vite(\.js)?\s+build|with-app-env\.mjs\s+vite\s+build|tauri:build'
})
if ($activeBuilds.Count) { throw 'Another full build is already running on this host.' }
$env:PATH = (Join-Path $repo 'node_modules\.bin') + [IO.Path]::PathSeparator + $env:PATH

Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
public static class ElectricalPasteBuildCap {
  [StructLayout(LayoutKind.Sequential)] public struct Rate { public uint Flags; public uint CpuRate; }
  [StructLayout(LayoutKind.Sequential)] struct Basic {
    public long ProcessTime, JobTime; public uint Flags; public UIntPtr MinWs, MaxWs;
    public uint ProcessLimit; public UIntPtr Affinity; public uint Priority, Scheduling;
  }
  [StructLayout(LayoutKind.Sequential)] struct Io { public ulong R, W, O, Rb, Wb, Ob; }
  [StructLayout(LayoutKind.Sequential)] struct Extended {
    public Basic Basic; public Io Io; public UIntPtr ProcessMemory, JobMemory, PeakProcess, PeakJob;
  }
  [StructLayout(LayoutKind.Sequential)] struct Accounting {
    public long User, Kernel, PeriodUser, PeriodKernel;
    public uint PageFaults, Total, Active, Terminated;
  }
  [StructLayout(LayoutKind.Sequential)] struct SecurityAttributes {
    public int Length; public IntPtr SecurityDescriptor; public int InheritHandle;
  }
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct StartupInfo {
    public uint Size; public string Reserved; public string Desktop; public string Title;
    public uint X, Y, XSize, YSize, XCountChars, YCountChars, FillAttribute, Flags;
    public ushort ShowWindow, Reserved2Size; public IntPtr Reserved2;
    public IntPtr StdInput, StdOutput, StdError;
  }
  [StructLayout(LayoutKind.Sequential)] struct ProcessInformation {
    public IntPtr Process, Thread; public uint ProcessId, ThreadId;
  }
  [StructLayout(LayoutKind.Sequential)] struct FileTime { public uint Low, High; }
  public struct Child {
    public IntPtr Process; public IntPtr Thread; public uint ProcessId; public string CreatedAt; public string Command;
  }
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr attr, string name);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job, int info, ref Rate rate, uint length);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr job, int info, out Rate rate, uint length, out uint returned);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job, int info, ref Extended limits, uint length);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr job, int info, out Accounting value, uint length, out uint returned);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool IsProcessInJob(IntPtr process, IntPtr job, out bool result);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr CreateFile(string name, uint access, uint share, ref SecurityAttributes security, uint creation, uint flags, IntPtr template);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool CreateProcess(string app, StringBuilder command, IntPtr processAttr, IntPtr threadAttr, bool inherit, uint flags, IntPtr environment, string directory, ref StartupInfo startup, out ProcessInformation info);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetPriorityClass(IntPtr process, uint priority);
  [DllImport("kernel32.dll", SetLastError=true)] static extern uint ResumeThread(IntPtr thread);
  [DllImport("kernel32.dll", SetLastError=true)] static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr process, out uint code);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateProcess(IntPtr process, uint code);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetProcessTimes(IntPtr process, out FileTime created, out FileTime exited, out FileTime kernel, out FileTime user);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
  static IntPtr job;
  public static Rate ActualRate;
  public const uint WaitObject0=0, WaitTimeout=0x102, Infinite=0xffffffff;
  static void Check(bool ok) { if (!ok) throw new Win32Exception(); }
  public static void Apply() {
    job=CreateJobObject(IntPtr.Zero,null);
    if(job==IntPtr.Zero) throw new Win32Exception();
    var limits=new Extended(); limits.Basic.Flags=0x2000;
    Check(SetInformationJobObject(job,9,ref limits,(uint)Marshal.SizeOf(typeof(Extended))));
    var rate=new Rate { Flags=5, CpuRate=2000 };
    Check(SetInformationJobObject(job,15,ref rate,8));
    uint returned;
    Check(QueryInformationJobObject(job,15,out ActualRate,8,out returned));
    if(ActualRate.Flags!=5 || ActualRate.CpuRate!=2000) throw new Exception("CPU hard-cap query did not match 20 percent.");
  }
  public static bool IsInCappedJob(IntPtr process) {
    bool member;
    Check(IsProcessInJob(process,job,out member));
    return member;
  }
  public static uint Active() {
    Accounting value; uint returned;
    Check(QueryInformationJobObject(job,1,out value,(uint)Marshal.SizeOf(typeof(Accounting)),out returned));
    return value.Active;
  }
  public static Child LaunchSuspendedAndCapped(string node,string directory,string stdout,string stderr) {
    var security=new SecurityAttributes { Length=Marshal.SizeOf(typeof(SecurityAttributes)), SecurityDescriptor=IntPtr.Zero, InheritHandle=1 };
    const uint GENERIC_READ=0x80000000, GENERIC_WRITE=0x40000000, FILE_SHARE_READ=1, FILE_SHARE_WRITE=2;
    const uint OPEN_EXISTING=3, CREATE_ALWAYS=2, FILE_ATTRIBUTE_NORMAL=0x80;
    IntPtr input=CreateFile("NUL",GENERIC_READ,FILE_SHARE_READ|FILE_SHARE_WRITE,ref security,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,IntPtr.Zero);
    IntPtr output=CreateFile(stdout,GENERIC_WRITE,FILE_SHARE_READ,ref security,CREATE_ALWAYS,FILE_ATTRIBUTE_NORMAL,IntPtr.Zero);
    IntPtr error=CreateFile(stderr,GENERIC_WRITE,FILE_SHARE_READ,ref security,CREATE_ALWAYS,FILE_ATTRIBUTE_NORMAL,IntPtr.Zero);
    if(input==new IntPtr(-1) || output==new IntPtr(-1) || error==new IntPtr(-1)) {
      if(input!=IntPtr.Zero && input!=new IntPtr(-1)) CloseHandle(input);
      if(output!=IntPtr.Zero && output!=new IntPtr(-1)) CloseHandle(output);
      if(error!=IntPtr.Zero && error!=new IntPtr(-1)) CloseHandle(error);
      throw new Win32Exception();
    }
    ProcessInformation info;
    string commandText="";
    try {
      var startup=new StartupInfo(); startup.Size=(uint)Marshal.SizeOf(typeof(StartupInfo)); startup.Flags=0x100;
      startup.StdInput=input; startup.StdOutput=output; startup.StdError=error;
      commandText="\"" + node + "\" \"scripts/with-app-env.mjs\" \"vite\" \"build\"";
      var command=new StringBuilder(commandText);
      const uint CREATE_SUSPENDED=0x4, CREATE_NO_WINDOW=0x08000000;
      Check(CreateProcess(node,command,IntPtr.Zero,IntPtr.Zero,true,CREATE_SUSPENDED|CREATE_NO_WINDOW,IntPtr.Zero,directory,ref startup,out info));
    } finally {
      CloseHandle(input); CloseHandle(output); CloseHandle(error);
    }
    try {
      Check(AssignProcessToJobObject(job,info.Process));
      if(!IsInCappedJob(info.Process)) throw new Exception("Suspended Vite child was not assigned to the capped job.");
      Check(SetPriorityClass(info.Process,0x4000));
      FileTime created,exited,kernel,user;
      Check(GetProcessTimes(info.Process,out created,out exited,out kernel,out user));
      long ticks=((long)created.High<<32)|created.Low;
      uint resumed=ResumeThread(info.Thread);
      if(resumed==0xffffffff) throw new Win32Exception();
      return new Child { Process=info.Process, Thread=info.Thread, ProcessId=info.ProcessId, CreatedAt=DateTime.FromFileTimeUtc(ticks).ToString("o"), Command=commandText };
    } catch {
      TerminateProcess(info.Process,1);
      WaitForSingleObject(info.Process,10000);
      CloseHandle(info.Thread); CloseHandle(info.Process);
      throw;
    }
  }
  public static bool Wait(Child child,uint milliseconds) {
    uint result=WaitForSingleObject(child.Process,milliseconds);
    if(result==WaitObject0) return true;
    if(result==WaitTimeout) return false;
    throw new Win32Exception();
  }
  public static uint ExitCode(Child child) {
    uint code;
    Check(GetExitCodeProcess(child.Process,out code));
    return code;
  }
  public static void Stop(Child child) {
    TerminateProcess(child.Process,1);
    WaitForSingleObject(child.Process,10000);
  }
  public static bool Exited(Child child) { return WaitForSingleObject(child.Process,0)==WaitObject0; }
  public static void Close(Child child) {
    CloseHandle(child.Thread);
    CloseHandle(child.Process);
  }
}
'@

[ElectricalPasteBuildCap]::Apply()
$ownerPid = $PID
$ownerCreated = (Get-Process -Id $ownerPid).StartTime.ToUniversalTime().ToString('o')
$utf8NoBom = [Text.UTF8Encoding]::new($false)
$record = [ordered]@{
  schema = 'xray.local-build-cap/v1'
  host = $env:COMPUTERNAME
  user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
  sourceCommit = $sourceCommit
  pathPrefix = 'node_modules/.bin'
  owner = @{ pid = $ownerPid; createdAt = $ownerCreated; command = 'pwsh.exe running run-local-capped-build.ps1' }
  purpose = 'Run the required Vite production build for the N-01 paste-name delivery while DANS1 is unavailable.'
  cpuCap = @{ mode = 'Windows Job Object hard cap'; flags = [ElectricalPasteBuildCap]::ActualRate.Flags; rate = [ElectricalPasteBuildCap]::ActualRate.CpuRate; aggregatePercent = 20; childAssignedWhileSuspended = $true; killOnJobClose = $true }
  child = $null
  result = $null
}
[IO.File]::WriteAllText($recordPath, ($record | ConvertTo-Json -Depth 6), $utf8NoBom)

$child = $null
try {
  $child = [ElectricalPasteBuildCap]::LaunchSuspendedAndCapped($node,$repo,$stdout,$stderr)
  $record.child = @{ pid = $child.ProcessId; createdAt = $child.CreatedAt; command = $child.Command; priority = 'BelowNormal'; inCappedJob = [ElectricalPasteBuildCap]::IsInCappedJob($child.Process) }
  if (-not $record.child.inCappedJob) { throw 'Resumed Vite build is not in the verified capped job.' }
  [IO.File]::WriteAllText($recordPath, ($record | ConvertTo-Json -Depth 6), $utf8NoBom)

  if (-not [ElectricalPasteBuildCap]::Wait($child,600000)) {
    [ElectricalPasteBuildCap]::Stop($child)
    throw 'Capped Vite build exceeded the ten-minute deadline.'
  }
  $exitCode = [ElectricalPasteBuildCap]::ExitCode($child)
  $activeDeadline = [Diagnostics.Stopwatch]::StartNew()
  while ([ElectricalPasteBuildCap]::Active() -ne 0 -and $activeDeadline.Elapsed.TotalSeconds -lt 10) { Start-Sleep -Milliseconds 100 }
  if ([ElectricalPasteBuildCap]::Active() -ne 0) { throw 'Build descendants remain in the capped job after Vite exited.' }

  foreach ($path in @($stdout, $stderr)) {
    if ((Get-Item -LiteralPath $path).Length -gt 4MB) { throw "Build log exceeds its size bound: $([IO.Path]::GetFileName($path))" }
    $raw = [IO.File]::ReadAllText($path)
    $ascii = [regex]::Replace($raw, '[^\x00-\x7F]', { param($match) '\u{' + ([int][char]$match.Value).ToString('X4') + '}' })
    [IO.File]::WriteAllText($path, $ascii, $utf8NoBom)
  }
  $record.result = @{ exitCode = $exitCode; finishedAt = [DateTime]::UtcNow.ToString('o'); descendantsDrained = $true; ownerRetainedInJob = $false }
  [IO.File]::WriteAllText($recordPath, ($record | ConvertTo-Json -Depth 6), $utf8NoBom)
  Write-Output "LOCAL_CAPPED_WEB_BUILD exit=$exitCode host=$($env:COMPUTERNAME) cap=20 percent descendantsDrained=True"
  if ($exitCode -ne 0) { throw "Vite production build failed with exit code $exitCode." }
} finally {
  if ($child) {
    if (-not [ElectricalPasteBuildCap]::Exited($child)) { [ElectricalPasteBuildCap]::Stop($child) }
    [ElectricalPasteBuildCap]::Close($child)
  }
}
