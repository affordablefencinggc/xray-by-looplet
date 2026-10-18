$ErrorActionPreference = 'Stop'
$proofDir = $PSScriptRoot
$projectRoot = (Resolve-Path (Join-Path $proofDir '..\..\..\..')).Path
$gatePath = Join-Path $env:TEMP ('xray-sc04a-build-' + [guid]::NewGuid().ToString('N') + '.ready')
$stdoutPath = Join-Path $proofDir 'build.stdout.log'
$stderrPath = Join-Path $proofDir 'build.stderr.log'
if (Test-Path -LiteralPath $gatePath) { throw 'Unique build gate unexpectedly exists.' }

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class XrayBuildCpuCap {
    [StructLayout(LayoutKind.Sequential)]
    private struct CpuControl { public UInt32 ControlFlags; public UInt32 CpuRate; }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetInformationJobObject(IntPtr job, int infoClass, IntPtr info, UInt32 length);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr handle);
    public static IntPtr Create(uint percent) {
        if (percent == 0 || percent > 20) throw new ArgumentOutOfRangeException("percent");
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        if (job == IntPtr.Zero) throw new InvalidOperationException("CreateJobObject failed: " + Marshal.GetLastWin32Error());
        CpuControl control = new CpuControl { ControlFlags = 0x1u | 0x4u, CpuRate = percent * 100u };
        IntPtr data = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(CpuControl)));
        try {
            Marshal.StructureToPtr(control, data, false);
            if (!SetInformationJobObject(job, 15, data, (UInt32)Marshal.SizeOf(typeof(CpuControl))))
                throw new InvalidOperationException("SetInformationJobObject failed: " + Marshal.GetLastWin32Error());
            return job;
        } catch { CloseHandle(job); throw; }
        finally { Marshal.FreeHGlobal(data); }
    }
    public static bool Assign(IntPtr job, IntPtr process) { return AssignProcessToJobObject(job, process); }
    public static void Close(IntPtr job) { if (job != IntPtr.Zero) CloseHandle(job); }
}
'@

$job = [XrayBuildCpuCap]::Create(20)
$child = "while (-not (Test-Path -LiteralPath '$gatePath')) { Start-Sleep -Milliseconds 100 }; Set-Location -LiteralPath '$projectRoot'; npm run build; exit `$LASTEXITCODE"
$encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($child))
$pwsh = (Get-Command pwsh).Source
$process = Start-Process -FilePath $pwsh -ArgumentList @('-NoLogo', '-NoProfile', '-EncodedCommand', $encoded) -PassThru -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath
$started = Get-Date
if (-not [XrayBuildCpuCap]::Assign($job, $process.Handle)) {
    $assignError = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    [XrayBuildCpuCap]::Close($job)
    throw "Build was not released because the 20% CPU cap could not be applied (Win32 $assignError)."
}
Set-Content -LiteralPath $gatePath -Value 'CPU cap applied before build release.'
try { $process.WaitForExit() }
finally {
    Remove-Item -LiteralPath $gatePath -Force -ErrorAction SilentlyContinue
    [XrayBuildCpuCap]::Close($job)
}
$exit = $process.ExitCode
$record = [ordered]@{
    cpuCapPercent = 20
    enforcement = 'Windows Job Object CPU hard cap applied before npm run build was released'
    processId = $process.Id
    startedAt = $started.ToString('o')
    finishedAt = (Get-Date).ToString('o')
    exitCode = $exit
}
$record | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $proofDir 'build.cpu-cap.json') -Encoding UTF8
Set-Content -LiteralPath (Join-Path $proofDir 'build.exit-code.txt') -Value $exit
if ($exit -ne 0) {
    Get-Content $stdoutPath -Tail 50
    Get-Content $stderrPath -Tail 50
    exit $exit
}
Write-Output "Production build completed with exit code $exit under the 20% CPU cap."
Get-Content $stdoutPath -Tail 18
Get-Content $stderrPath -Tail 18
