$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$logDir = Join-Path $root "proof/growth/2026-10-30-electrical-n12-energy-reproof/h2/reproof"
$manifest = Get-Content (Join-Path $logDir "dev-server-process.json") -Raw | ConvertFrom-Json
$connections = @(Get-NetTCPConnection -LocalPort 8132 -State Listen -ErrorAction SilentlyContinue)
if ($connections.Count -ne 1 -or $connections[0].OwningProcess -ne $manifest.listenerPid) {
  throw "Port 8132 is not owned by the recorded N-12 Vite process; refusing to stop an unverified process."
}
$ids = @([int]$manifest.pid, [int]$manifest.listenerPid)
$processes = @(Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -in $ids })
$listener = $processes | Where-Object { $_.ProcessId -eq $manifest.listenerPid }
$wrapper = $processes | Where-Object { $_.ProcessId -eq $manifest.pid }
if (-not $listener -or $listener.CommandLine -notmatch "vite.*8132") { throw "Recorded listener command does not identify the N-12 Vite server." }
if (-not $wrapper -or $wrapper.CommandLine -notmatch "npm\.cmd.*8132") { throw "Recorded wrapper command does not identify the N-12 npm dev server." }
$stopRecord = [ordered]@{
  owner = "codex-b"
  stoppedAtUtc = [DateTimeOffset]::UtcNow.ToString("o")
  root = [ordered]@{ pid = $wrapper.ProcessId; parentPid = $wrapper.ParentProcessId; name = $wrapper.Name; commandLine = $wrapper.CommandLine }
  listener = [ordered]@{ pid = $listener.ProcessId; parentPid = $listener.ParentProcessId; name = $listener.Name; commandLine = $listener.CommandLine }
  portsBefore = $connections | ForEach-Object { [ordered]@{ localAddress = $_.LocalAddress; localPort = $_.LocalPort; ownerPid = $_.OwningProcess } }
  stopReason = "N-12 expected-red, green, and multi-view audit are complete."
}
Stop-Process -Id ([int]$manifest.listenerPid) -Force
Stop-Process -Id ([int]$manifest.pid) -Force
$closed = $false
for ($attempt = 0; $attempt -lt 20; $attempt++) {
  $remaining = @(Get-NetTCPConnection -LocalPort 8132 -State Listen -ErrorAction SilentlyContinue)
  if ($remaining.Count -eq 0) { $closed = $true; break }
  Start-Sleep -Milliseconds 500
}
$stopRecord.port8132Closed = $closed
[IO.File]::WriteAllText((Join-Path $logDir "dev-server-stop.json"), ($stopRecord | ConvertTo-Json -Depth 5), (New-Object System.Text.UTF8Encoding($false)))
if (-not $closed) { throw "Port 8132 remained open after stopping recorded PIDs." }
Write-Output "Stopped the recorded N-12 server PIDs $($manifest.listenerPid) and $($manifest.pid); port 8132 is closed."
