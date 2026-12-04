param(
  [Parameter(Mandatory)][ValidateSet('browser','source','types','build')][string]$Gate,
  [Parameter(Mandatory)][string]$OutputDirectory
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$outputPath = [IO.Path]::GetFullPath($OutputDirectory)
[IO.Directory]::CreateDirectory($outputPath) | Out-Null
$log = Join-Path $outputPath "$Gate.log"
if (Test-Path -LiteralPath $log) { throw "Evidence exists at $log" }
Set-Location -LiteralPath $repo
foreach ($localConfig in '.env','.env.local','.env.production','.env.production.local','env.local') {
  if (Test-Path -LiteralPath $localConfig) { throw 'Use a private checkout without runtime configuration.' }
}
# Reuse the project's checked Windows Job helper. Read only the literal C# type definition.
$source = Get-Content -Raw -LiteralPath scripts/run-recovery-ledger-check.ps1
$match = [regex]::Match($source, "(?ms)^Add-Type -TypeDefinition @'\r?\n(?<type>.*?)\r?\n'@\r?$")
if (!$match.Success) { throw 'The repository CPU cap implementation could not be found.' }
Add-Type -TypeDefinition $match.Groups['type'].Value
[LedgerCpuCap]::Apply()
$owner = [Diagnostics.Process]::GetCurrentProcess()
$mask = $owner.ProcessorAffinity.ToInt64()
$chosen = 0L
$count = 0
for ($bit = 0; $bit -lt 62 -and $count -lt 5; $bit++) {
  $core = 1L -shl $bit
  if ($mask -band $core) { $chosen = $chosen -bor $core; $count++ }
}
$owner.ProcessorAffinity = [IntPtr]$chosen
$node = (Get-Command node.exe).Source
$npm = Join-Path (Split-Path $node) 'node_modules/npm/bin/npm-cli.js'
$commands = @{
  browser = @((Join-Path $PSScriptRoot 'browser.mjs'), $outputPath)
  types = @('node_modules/typescript/bin/tsc', '--noEmit')
  source = @('scripts/run-src-tests.mjs')
  build = @($npm, 'run', 'build')
}
$argsForNode = $commands[$Gate]
$head = (git rev-parse HEAD).Trim()
$start = [DateTime]::UtcNow.ToString('o')
$info = [Diagnostics.ProcessStartInfo]::new($node)
$info.WorkingDirectory = $repo
$info.UseShellExecute = $false
$info.CreateNoWindow = $true
$info.RedirectStandardOutput = $true
$info.RedirectStandardError = $true
foreach ($argument in $argsForNode) { $info.ArgumentList.Add($argument) }
$info.Environment.Clear()
foreach ($key in 'SystemRoot','WinDir','PATH','PATHEXT','COMSPEC','TEMP','TMP','ProgramFiles','ProgramFiles(x86)','LOCALAPPDATA','APPDATA','USERPROFILE','COMPUTERNAME','NUMBER_OF_PROCESSORS','USERDOMAIN','USERNAME','HOMEDRIVE','HOMEPATH') {
  $value = [Environment]::GetEnvironmentVariable($key)
  if ($value) { $info.Environment[$key] = $value }
}
$info.Environment['NPM_CONFIG_USERCONFIG'] = Join-Path $outputPath 'empty.npmrc'
$info.Environment['NPM_CONFIG_OFFLINE'] = 'true'
$info.Environment['NO_COLOR'] = '1'
$info.Environment['VITE_DEV_HOST'] = '127.0.0.1'
$info.Environment['VITE_AUTH_ENABLED'] = 'false'
$info.Environment['XRAY_STRUCTURAL_PROOF_CAPPED'] = '1'
$process = [Diagnostics.Process]::Start($info)
if (![LedgerCpuCap]::Contains($process.Handle)) { throw 'Child did not inherit the CPU cap.' }
$receipt = [ordered]@{ gate=$Gate; head=$head; startUtc=$start; purpose="Structural studies $Gate"; executable=$node; arguments=$argsForNode;
  ownerPid=$PID; childPid=$process.Id; childCreatedUtc=$process.StartTime.ToUniversalTime().ToString('o');
  cpuCapPercent=20; inheritedJob=$true; logicalProcessors=$count }
$record = Join-Path $outputPath "$Gate.resources.json"
$receipt | ConvertTo-Json | Set-Content -LiteralPath $record
$stdout = $process.StandardOutput.ReadToEndAsync()
$stderr = $process.StandardError.ReadToEndAsync()
if (!$process.WaitForExit(900000)) { $process.Kill($true); throw 'Gate exceeded 15 minutes.' }
[IO.File]::WriteAllText($log, $stdout.GetAwaiter().GetResult() + $stderr.GetAwaiter().GetResult())
$drain = [Diagnostics.Stopwatch]::StartNew()
while ([LedgerCpuCap]::Active() -gt 1 -and $drain.Elapsed.TotalSeconds -lt 8) { Start-Sleep -Milliseconds 100 }
$receipt.exitCode=$process.ExitCode
$receipt.remainingChildren=[LedgerCpuCap]::Active()-1
$receipt.endUtc=[DateTime]::UtcNow.ToString('o')
$receipt.logSha256=(Get-FileHash -LiteralPath $log).Hash.ToLowerInvariant()
$receipt | ConvertTo-Json | Set-Content -LiteralPath $record
$receipt | ConvertTo-Json -Compress
if ($receipt.remainingChildren) { throw 'The capped job retained a descendant.' }
exit $process.ExitCode
