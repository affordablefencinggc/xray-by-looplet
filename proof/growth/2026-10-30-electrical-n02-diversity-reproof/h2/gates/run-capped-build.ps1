$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$repo = 'C:\repos\xray-engine-codex-b-n13'
$gate = Join-Path $repo 'proof\growth\2026-10-30-electrical-n02-diversity-reproof\h2\gates'
$stdout = Join-Path $gate 'build.stdout.log'
$stderr = Join-Path $gate 'build.stderr.log'
$processRecord = Join-Path $gate 'build-process.json'
Set-Location -LiteralPath $repo
if ((Get-NetTCPConnection -State Listen -LocalPort 8130 -ErrorAction SilentlyContinue).Count) { throw 'N-02 preview port 8130 must be closed before build.' }
foreach ($path in @($stdout, $stderr, $processRecord)) { if (Test-Path -LiteralPath $path) { throw "Refusing to overwrite $path" } }
[IO.File]::WriteAllText($stdout, '', [Text.UTF8Encoding]::new($false))
[IO.File]::WriteAllText($stderr, '', [Text.UTF8Encoding]::new($false))

Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class N02BuildCpuCap {
  [StructLayout(LayoutKind.Sequential)] public struct Rate { public uint Flags; public uint CpuRate; }
  [StructLayout(LayoutKind.Sequential)] struct Basic { public long ProcessTime, JobTime; public uint Flags; public UIntPtr MinWs, MaxWs; public uint ProcessLimit; public UIntPtr Affinity; public uint Priority, Scheduling; }
  [StructLayout(LayoutKind.Sequential)] struct Io { public ulong R, W, O, Rb, Wb, Ob; }
  [StructLayout(LayoutKind.Sequential)] struct Extended { public Basic Basic; public Io Io; public UIntPtr ProcessMemory, JobMemory, PeakProcess, PeakJob; }
  [StructLayout(LayoutKind.Sequential)] struct Accounting { public long User, Kernel, PeriodUser, PeriodKernel; public uint PageFaults, Total, Active, Terminated; }
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr attr, string name);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job, int info, ref Rate rate, uint length);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr job, int info, out Rate rate, uint length, out uint returned);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job, int info, ref Extended limits, uint length);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool IsProcessInJob(IntPtr process, IntPtr job, out bool member);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr job, int info, out Accounting accounting, uint length, out uint returned);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateJobObject(IntPtr job, uint code);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  static IntPtr handle;
  public static void Apply() {
    handle = CreateJobObject(IntPtr.Zero, null);
    if (handle == IntPtr.Zero) throw new Win32Exception();
    var limits = new Extended(); limits.Basic.Flags = 0x2000;
    if (!SetInformationJobObject(handle, 9, ref limits, (uint)Marshal.SizeOf(typeof(Extended)))) throw new Win32Exception();
    var rate = new Rate { Flags = 5, CpuRate = 2000 };
    if (!SetInformationJobObject(handle, 15, ref rate, 8) || !AssignProcessToJobObject(handle, GetCurrentProcess())) throw new Win32Exception();
    Rate actual; uint returned;
    if (!QueryInformationJobObject(handle, 15, out actual, 8, out returned) || actual.Flags != 5 || actual.CpuRate != 2000) throw new Exception("Aggregate CPU hard-cap verification failed.");
    if (!Contains(GetCurrentProcess())) throw new Exception("Build owner is outside the capped job.");
  }
  public static bool Contains(IntPtr process) { bool member; if (!IsProcessInJob(process, handle, out member)) throw new Win32Exception(); return member; }
  public static uint Active() { Accounting accounting; uint returned; if (!QueryInformationJobObject(handle, 1, out accounting, (uint)Marshal.SizeOf(typeof(Accounting)), out returned)) throw new Win32Exception(); return accounting.Active; }
  public static void StopOwnedJob(uint code) { if (!TerminateJobObject(handle, code)) throw new Win32Exception(); }
}
'@

[N02BuildCpuCap]::Apply()
[Diagnostics.Process]::GetCurrentProcess().PriorityClass = 'BelowNormal'
Get-ChildItem Env: | Where-Object { $_.Name -match 'SECRET|TOKEN|PASSWORD|API_KEY|DATABASE_URL|PGPASSWORD|SUPABASE|CLOUDFLARE|^AWS_' } | ForEach-Object { Remove-Item ('Env:' + $_.Name) }
if (Test-Path Env:DATABASE_URL) { throw 'DATABASE_URL must be absent so the build cannot run a database migration.' }
$npmCmd = (Get-Command npm.cmd -ErrorAction Stop).Source
$startedAt = [DateTime]::Now
$owner = Get-CimInstance Win32_Process -Filter "ProcessId=$PID"
if ($null -eq $owner -or -not [N02BuildCpuCap]::Contains([Diagnostics.Process]::GetCurrentProcess().Handle)) { throw 'Capped build owner identity check failed.' }
$ownerCreation = ([Diagnostics.Process]::GetCurrentProcess().StartTime).ToString('o')
$stopwatch = [Diagnostics.Stopwatch]::StartNew()
& $npmCmd run build 1> $stdout 2> $stderr
$exitCode = $LASTEXITCODE
$stopwatch.Stop()
$activeAfter = [N02BuildCpuCap]::Active()
$record = [ordered]@{
  command = 'npm run build'
  launchMode = 'foreground child command of the capped PowerShell owner'
  owner = 'Codex B'
  computer = $env:COMPUTERNAME
  aggregateCpuCapPercent = 20
  jobCpuRateFlags = 5
  jobCpuRate = 2000
  belowNormalPriority = $true
  ownerPid = $PID
  ownerCreatedAt = $ownerCreation
  ownerExecutable = $owner.ExecutablePath
  ownerCommandLine = $owner.CommandLine
  childProcessesInheritJob = $true
  startedAt = $startedAt.ToString('o')
  elapsedSeconds = [math]::Round($stopwatch.Elapsed.TotalSeconds, 3)
  databaseUrlPresent = $false
  exitCode = $exitCode
  activeJobProcessesAfterBuild = $activeAfter
  stdout = 'build.stdout.log'
  stderr = 'build.stderr.log'
}
$record | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $processRecord -Encoding utf8
Write-Output ("BUILD command=npm run build exit={0} seconds={1} cpuCapPercent=20 jobFlags=5 rate=2000 databaseUrlPresent=False activeJobProcessesAfterBuild={2}" -f $exitCode, $record.elapsedSeconds, $activeAfter)
if ($activeAfter -ne 1) { [N02BuildCpuCap]::StopOwnedJob(1); throw 'Build left task-owned descendants; the capped job was stopped.' }
if ($exitCode -ne 0) { exit $exitCode }
