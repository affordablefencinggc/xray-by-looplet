$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$logDir = Join-Path $root 'proof/growth/2026-10-30-electrical-n05-lighting/h1/server-r5'
$manifest = Get-Content (Join-Path $logDir 'dev-server-process.json') -Raw | ConvertFrom-Json
$connections = @(Get-NetTCPConnection -LocalPort ([int]$manifest.port) -State Listen -ErrorAction SilentlyContinue)
if ($connections.Count -ne 1 -or $connections[0].OwningProcess -ne [int]$manifest.listener.pid) { throw 'Recorded listener does not own the expected port; refusing to stop a process.' }
$ids = @([int]$manifest.wrapper.pid, [int]$manifest.listener.pid)
$processes = @(Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -in $ids })
$wrapperInfo = $processes | Where-Object { $_.ProcessId -eq [int]$manifest.wrapper.pid }
$listenerInfo = $processes | Where-Object { $_.ProcessId -eq [int]$manifest.listener.pid }
if (-not $wrapperInfo -or $wrapperInfo.CommandLine -ne $manifest.wrapper.commandLine) { throw 'Wrapper command mismatch; refusing to stop it.' }
if (-not $listenerInfo -or $listenerInfo.CommandLine -ne $manifest.listener.commandLine -or $listenerInfo.CommandLine -notmatch 'vite.*8135') { throw 'Listener command mismatch; refusing to stop it.' }
$wrapperStart = (Get-Process -Id ([int]$manifest.wrapper.pid)).StartTime.ToUniversalTime()
$listenerStart = (Get-Process -Id ([int]$manifest.listener.pid)).StartTime.ToUniversalTime()
if ([Math]::Abs(($wrapperStart - ([DateTimeOffset]$manifest.wrapper.startedAtUtc).UtcDateTime).TotalSeconds) -gt 2) { throw 'Wrapper creation time mismatch; refusing to stop it.' }
if ([Math]::Abs(($listenerStart - ([DateTimeOffset]$manifest.listener.startedAtUtc).UtcDateTime).TotalSeconds) -gt 2) { throw 'Listener creation time mismatch; refusing to stop it.' }
$record = [ordered]@{
  owner = 'codex-b'
  stoppedAtUtc = [DateTimeOffset]::UtcNow.ToString('o')
  port = [int]$manifest.port
  wrapper = [ordered]@{ pid = $wrapperInfo.ProcessId; startedAtUtc = $manifest.wrapper.startedAtUtc; commandLine = $wrapperInfo.CommandLine }
  listener = [ordered]@{ pid = $listenerInfo.ProcessId; startedAtUtc = $manifest.listener.startedAtUtc; commandLine = $listenerInfo.CommandLine }
  stopReason = 'N-05 expected-red and green browser runs are complete.'
}
Stop-Process -Id ([int]$manifest.listener.pid) -Force
Stop-Process -Id ([int]$manifest.wrapper.pid) -Force
$closed = $false
for ($attempt = 0; $attempt -lt 20; $attempt++) {
  if (@(Get-NetTCPConnection -LocalPort ([int]$manifest.port) -State Listen -ErrorAction SilentlyContinue).Count -eq 0) { $closed = $true; break }
  Start-Sleep -Milliseconds 500
}
$record.portClosed = $closed
[IO.File]::WriteAllText((Join-Path $logDir 'dev-server-stop.json'), ($record | ConvertTo-Json -Depth 6), (New-Object System.Text.UTF8Encoding($false)))
if (-not $closed) { throw "Port $($manifest.port) remained open after stopping the recorded PIDs." }
Write-Output "Stopped the recorded N-05 server PIDs $($manifest.listener.pid) and $($manifest.wrapper.pid); port $($manifest.port) is closed."
