param()

$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$expectedRoot = 'C:\repos\xray-engine-codex-b-n13'
if ([IO.Path]::GetFullPath($root).TrimEnd('\') -ne $expectedRoot) { throw 'Run this helper only from the assigned Codex clone.' }
if (-not (Test-Path -LiteralPath (Join-Path $root 'package.json') -PathType Leaf)) {
  throw 'Run this proof helper from the repository root.'
}
$hostName = $env:COMPUTERNAME
if ($hostName -eq 'DANS1') {
  throw 'Use the maintained DANS1 worker on DANS1.'
}
$logicalProcessors = [int](Get-CimInstance Win32_ComputerSystem).NumberOfLogicalProcessors
$cpuRate = 2000
if ($logicalProcessors -lt 1) { throw 'Logical processor count is unavailable.' }

$evidenceRoot = Join-Path $root 'proof/growth/2026-10-30-electrical-n08-containment-reproof/h2/gates'
$stdoutPath = Join-Path $evidenceRoot 'npm-build.stdout.log'
$stderrPath = Join-Path $evidenceRoot 'npm-build.stderr.log'
$evidencePath = Join-Path $evidenceRoot 'npm-build-cap.json'
$npmBin = Join-Path $root 'node_modules/.bin'
$env:PATH = $npmBin + [IO.Path]::PathSeparator + $env:PATH
$node = (Get-Command node.exe -CommandType Application).Source
$sourceCommit = (git rev-parse HEAD).Trim()

$csharp = @"
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public sealed class CappedBuildOutcome {
  public int ProcessId { get; set; }
  public uint ExitCode { get; set; }
  public uint ControlFlags { get; set; }
  public uint CpuRate { get; set; }
  public int ActiveProcessesAfterExit { get; set; }
  public bool CapReadBackBeforeResume { get; set; }
  public string ProcessCreationTimeUtc { get; set; }
}

public static class CappedBuildRunner {
  const uint GENERIC_READ = 0x80000000;
  const uint GENERIC_WRITE = 0x40000000;
  const uint FILE_SHARE_READ = 0x00000001;
  const uint FILE_SHARE_WRITE = 0x00000002;
  const uint CREATE_ALWAYS = 2;
  const uint OPEN_EXISTING = 3;
  const uint FILE_ATTRIBUTE_NORMAL = 0x00000080;
  const uint CREATE_SUSPENDED = 0x00000004;
  const uint CREATE_NO_WINDOW = 0x08000000;
  const uint STARTF_USESTDHANDLES = 0x00000100;
  const int JOB_OBJECT_CPU_RATE_CONTROL_INFORMATION = 15;
  const int JOB_OBJECT_BASIC_ACCOUNTING_INFORMATION = 1;
  const uint CPU_RATE_ENABLE = 0x00000001;
  const uint CPU_RATE_HARD_CAP = 0x00000004;
  const uint INFINITE = 0xffffffff;
  static readonly IntPtr INVALID_HANDLE_VALUE = new IntPtr(-1);

  [StructLayout(LayoutKind.Sequential)]
  struct SecurityAttributes {
    public int nLength;
    public IntPtr lpSecurityDescriptor;
    [MarshalAs(UnmanagedType.Bool)] public bool bInheritHandle;
  }

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct StartupInfo {
    public int cb;
    public string lpReserved;
    public string lpDesktop;
    public string lpTitle;
    public int dwX;
    public int dwY;
    public int dwXSize;
    public int dwYSize;
    public int dwXCountChars;
    public int dwYCountChars;
    public int dwFillAttribute;
    public int dwFlags;
    public short wShowWindow;
    public short cbReserved2;
    public IntPtr lpReserved2;
    public IntPtr hStdInput;
    public IntPtr hStdOutput;
    public IntPtr hStdError;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct ProcessInformation {
    public IntPtr hProcess;
    public IntPtr hThread;
    public int dwProcessId;
    public int dwThreadId;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct CpuRateControlInformation {
    public uint ControlFlags;
    public uint CpuRate;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct BasicAccountingInformation {
    public long TotalUserTime;
    public long TotalKernelTime;
    public long ThisPeriodTotalUserTime;
    public long ThisPeriodTotalKernelTime;
    public uint TotalPageFaultCount;
    public uint TotalProcesses;
    public uint ActiveProcesses;
    public uint TotalTerminatedProcesses;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct FileTime {
    public uint LowDateTime;
    public uint HighDateTime;
  }

  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, EntryPoint = "CreateJobObjectW")]
  static extern IntPtr CreateJobObject(IntPtr attributes, string name);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool SetInformationJobObject(IntPtr job, int infoClass, ref CpuRateControlInformation info, uint length);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool QueryInformationJobObject(IntPtr job, int infoClass, ref CpuRateControlInformation info, uint length, out uint returned);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool QueryInformationJobObject(IntPtr job, int infoClass, ref BasicAccountingInformation info, uint length, out uint returned);

  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, EntryPoint = "CreateFileW")]
  static extern IntPtr CreateFile(string path, uint access, uint share, ref SecurityAttributes security, uint creation, uint flags, IntPtr template);

  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, EntryPoint = "CreateProcessW")]
  static extern bool CreateProcess(string application, StringBuilder command, IntPtr processAttributes, IntPtr threadAttributes, bool inheritHandles, uint flags, IntPtr environment, string currentDirectory, ref StartupInfo startup, out ProcessInformation process);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern uint ResumeThread(IntPtr thread);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool GetExitCodeProcess(IntPtr process, out uint exitCode);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool GetProcessTimes(IntPtr process, out FileTime creation, out FileTime exit, out FileTime kernel, out FileTime user);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool TerminateProcess(IntPtr process, uint exitCode);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool TerminateJobObject(IntPtr job, uint exitCode);

  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool CloseHandle(IntPtr handle);

  static Exception Win32Failure(string action) {
    return new InvalidOperationException(action + " failed with Win32 error " + Marshal.GetLastWin32Error() + ".");
  }

  static IntPtr OpenInheritableFile(string path, uint access, uint share, uint creation) {
    var security = new SecurityAttributes {
      nLength = Marshal.SizeOf(typeof(SecurityAttributes)),
      bInheritHandle = true
    };
    var handle = CreateFile(path, access, share, ref security, creation, FILE_ATTRIBUTE_NORMAL, IntPtr.Zero);
    if (handle == INVALID_HANDLE_VALUE) throw Win32Failure("CreateFile " + path);
    return handle;
  }

  public static CappedBuildOutcome Run(string executable, string npmCli, string root, string stdoutPath, string stderrPath, uint cap) {
    const uint requiredFlags = CPU_RATE_ENABLE | CPU_RATE_HARD_CAP;
    IntPtr job = IntPtr.Zero;
    IntPtr stdin = IntPtr.Zero;
    IntPtr stdout = IntPtr.Zero;
    IntPtr stderr = IntPtr.Zero;
    ProcessInformation process = new ProcessInformation();
    bool created = false;
    bool completed = false;

    try {
      job = CreateJobObject(IntPtr.Zero, null);
      if (job == IntPtr.Zero) throw Win32Failure("CreateJobObject");

      var limit = new CpuRateControlInformation { ControlFlags = requiredFlags, CpuRate = cap };
      if (!SetInformationJobObject(job, JOB_OBJECT_CPU_RATE_CONTROL_INFORMATION, ref limit, (uint)Marshal.SizeOf(typeof(CpuRateControlInformation)))) {
        throw Win32Failure("SetInformationJobObject CPU hard cap");
      }

      var security = new SecurityAttributes {
        nLength = Marshal.SizeOf(typeof(SecurityAttributes)),
        bInheritHandle = true
      };
      stdin = OpenInheritableFile("NUL", GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, OPEN_EXISTING);
      stdout = OpenInheritableFile(stdoutPath, GENERIC_WRITE, FILE_SHARE_READ, CREATE_ALWAYS);
      stderr = OpenInheritableFile(stderrPath, GENERIC_WRITE, FILE_SHARE_READ, CREATE_ALWAYS);

      var startup = new StartupInfo {
        cb = Marshal.SizeOf(typeof(StartupInfo)),
        dwFlags = (int)STARTF_USESTDHANDLES,
        hStdInput = stdin,
        hStdOutput = stdout,
        hStdError = stderr
      };
      string commandLine = "\"" + executable + "\" \"" + npmCli + "\" run build";
      if (!CreateProcess(executable, new StringBuilder(commandLine), IntPtr.Zero, IntPtr.Zero, true,
          CREATE_SUSPENDED | CREATE_NO_WINDOW, IntPtr.Zero, root, ref startup, out process)) {
        throw Win32Failure("CreateProcess suspended build");
      }
      created = true;

      FileTime creationTime;
      FileTime exitTime;
      FileTime kernelTime;
      FileTime userTime;
      if (!GetProcessTimes(process.hProcess, out creationTime, out exitTime, out kernelTime, out userTime)) {
        throw Win32Failure("GetProcessTimes");
      }
      long creationFileTime = ((long)creationTime.HighDateTime << 32) | creationTime.LowDateTime;
      string processCreationTimeUtc = DateTime.FromFileTimeUtc(creationFileTime).ToString("o");

      if (!AssignProcessToJobObject(job, process.hProcess)) throw Win32Failure("AssignProcessToJobObject");
      var readback = new CpuRateControlInformation();
      uint returned;
      if (!QueryInformationJobObject(job, JOB_OBJECT_CPU_RATE_CONTROL_INFORMATION, ref readback,
          (uint)Marshal.SizeOf(typeof(CpuRateControlInformation)), out returned)) {
        throw Win32Failure("QueryInformationJobObject CPU hard cap");
      }
      if (readback.ControlFlags != requiredFlags || readback.CpuRate != cap) {
        throw new InvalidOperationException("CPU hard-cap readback did not match the requested 20 percent limit.");
      }

      uint resume = ResumeThread(process.hThread);
      if (resume == 0xffffffff) throw Win32Failure("ResumeThread");
      if (WaitForSingleObject(process.hProcess, INFINITE) != 0) throw Win32Failure("WaitForSingleObject");

      uint exitCode;
      if (!GetExitCodeProcess(process.hProcess, out exitCode)) throw Win32Failure("GetExitCodeProcess");

      var accounting = new BasicAccountingInformation();
      int attempts = 0;
      do {
        if (!QueryInformationJobObject(job, JOB_OBJECT_BASIC_ACCOUNTING_INFORMATION, ref accounting,
            (uint)Marshal.SizeOf(typeof(BasicAccountingInformation)), out returned)) {
          throw Win32Failure("QueryInformationJobObject process tree");
        }
        if (accounting.ActiveProcesses == 0) break;
        Thread.Sleep(250);
        attempts++;
      } while (attempts < 120);

      if (accounting.ActiveProcesses != 0) {
        TerminateJobObject(job, 0xE1);
        throw new InvalidOperationException("Build parent exited while child processes remained; the owned job was terminated.");
      }

      completed = true;
      return new CappedBuildOutcome {
        ProcessId = process.dwProcessId,
        ExitCode = exitCode,
        ControlFlags = readback.ControlFlags,
        CpuRate = readback.CpuRate,
        ActiveProcessesAfterExit = (int)accounting.ActiveProcesses,
        CapReadBackBeforeResume = true,
        ProcessCreationTimeUtc = processCreationTimeUtc
      };
    } finally {
      if (created && !completed && process.hProcess != IntPtr.Zero) {
        TerminateProcess(process.hProcess, 0xE2);
        WaitForSingleObject(process.hProcess, 5000);
      }
      if (process.hThread != IntPtr.Zero) CloseHandle(process.hThread);
      if (process.hProcess != IntPtr.Zero) CloseHandle(process.hProcess);
      if (stdin != IntPtr.Zero && stdin != INVALID_HANDLE_VALUE) CloseHandle(stdin);
      if (stdout != IntPtr.Zero && stdout != INVALID_HANDLE_VALUE) CloseHandle(stdout);
      if (stderr != IntPtr.Zero && stderr != INVALID_HANDLE_VALUE) CloseHandle(stderr);
      if (job != IntPtr.Zero) CloseHandle(job);
    }
  }
}
"@

Add-Type -TypeDefinition $csharp -Language CSharp
$npmCli = (Get-Command npm.cmd -CommandType Application).Source -replace "\\npm\.cmd$", "\\node_modules\\npm\\bin\\npm-cli.js"
if (-not (Test-Path -LiteralPath $npmCli -PathType Leaf)) { throw "npm CLI not found: $npmCli" }
$outcome = [CappedBuildRunner]::Run($node, $npmCli, $root, $stdoutPath, $stderrPath, [uint32]$cpuRate)
$evidence = [ordered]@{
  schema = 'xray.local-build-cpu-cap/v1'
  host = $hostName
  owner = 'codex-b'
  sourceCommit = $sourceCommit
  command = 'npm run build'
  purpose = 'N-08 H2 full npm build gate'
  npmBinDirectory = $npmBin
  npmBinDirectoryOnPath = (($env:PATH -split [regex]::Escape([IO.Path]::PathSeparator))[0] -eq $npmBin)
  logicalProcessors = $logicalProcessors
  cpuRateControl = 'Windows Job Object hard cap'
  hardCapPercent = 20
  cpuRateHundredthsOfPercent = $outcome.CpuRate
  controlFlags = $outcome.ControlFlags
  capReadBackBeforeResume = $outcome.CapReadBackBeforeResume
  processId = $outcome.ProcessId
  processCreationTimeUtc = $outcome.ProcessCreationTimeUtc
  activeJobProcessesAfterExit = $outcome.ActiveProcessesAfterExit
  stdout = 'proof/growth/2026-10-30-electrical-n08-containment-reproof/h2/gates/npm-build.stdout.log'
  stderr = 'proof/growth/2026-10-30-electrical-n08-containment-reproof/h2/gates/npm-build.stderr.log'
  exitCode = $outcome.ExitCode
}
$evidence | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $evidencePath -Encoding utf8
$evidence | ConvertTo-Json -Depth 4
if ($outcome.ExitCode -ne 0) { exit [int]$outcome.ExitCode }
