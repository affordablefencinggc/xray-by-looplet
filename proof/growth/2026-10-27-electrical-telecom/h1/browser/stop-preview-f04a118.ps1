$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$ownerPath = Join-Path $root 'proof/growth/2026-10-27-electrical-telecom/h1/browser/preview-owner-f04a118.json'
$receiptPath = Join-Path $root 'proof/growth/2026-10-27-electrical-telecom/h1/browser/preview-stop-f04a118.json'
if (Test-Path -LiteralPath $receiptPath) { throw 'Pinned H1 preview stop receipt already exists.' }
$owner = Get-Content -Raw -LiteralPath $ownerPath | ConvertFrom-Json
$snapshot = @(Get-CimInstance Win32_Process)
$listeners = @(Get-NetTCPConnection -State Listen -LocalPort $owner.port -ErrorAction SilentlyContinue)
$ownedIds = @($owner.processTree | ForEach-Object { [int]$_.pid })
if (-not $listeners.Count -or @($listeners | Where-Object { $ownedIds -notcontains [int]$_.OwningProcess }).Count) {
  throw 'Expected H1 preview listener is absent or belongs to a process outside the owned tree; refusing cleanup.'
}
$stopped = [Collections.Generic.List[object]]::new()
$ordered = @($owner.processTree | Sort-Object -Property depth -Descending)
foreach ($expected in $ordered) {
  $current = Get-CimInstance Win32_Process -Filter "ProcessId=$($expected.pid)" -ErrorAction SilentlyContinue
  if ($null -eq $current) {
    $stopped.Add([pscustomobject]@{ pid = [int]$expected.pid; status = 'already-exited' })
    continue
  }
  $age = [math]::Abs((([datetime]$current.CreationDate).ToUniversalTime() - ([datetime]$expected.creationTime).ToUniversalTime()).TotalSeconds)
  if ($age -gt 1 -or [string]$current.ExecutablePath -ne [string]$expected.executable -or [string]$current.CommandLine -ne [string]$expected.commandLine) {
    throw "Owned H1 preview descendant PID $($expected.pid) changed identity; refusing to stop it."
  }
  Stop-Process -Id ([int]$expected.pid) -Force
  $stopped.Add([pscustomobject]@{ pid = [int]$expected.pid; status = 'stopped'; executable = [string]$expected.executable; commandLine = [string]$expected.commandLine; creationTime = [string]$expected.creationTime })
}
$deadline = [DateTime]::UtcNow.AddSeconds(10)
do {
  Start-Sleep -Milliseconds 100
  $remaining = @(Get-NetTCPConnection -State Listen -LocalPort $owner.port -ErrorAction SilentlyContinue)
} while ($remaining.Count -and [DateTime]::UtcNow -lt $deadline)
if ($remaining.Count) { throw 'Owned H1 preview listener did not stop.' }
$stillPresent = foreach ($expected in $owner.processTree) {
  $current = Get-CimInstance Win32_Process -Filter "ProcessId=$($expected.pid)" -ErrorAction SilentlyContinue
  if ($null -ne $current) {
    $age = [math]::Abs((([datetime]$current.CreationDate).ToUniversalTime() - ([datetime]$expected.creationTime).ToUniversalTime()).TotalSeconds)
    if ($age -le 1 -and [string]$current.ExecutablePath -eq [string]$expected.executable -and [string]$current.CommandLine -eq [string]$expected.commandLine) { [int]$expected.pid }
  }
}
if (@($stillPresent).Count) { throw ('Owned H1 preview processes remain: ' + (@($stillPresent) -join ', ')) }
[pscustomobject]@{
  schema = 'xray.task-process-stop/v1'
  owner = 'Codex T2'
  stoppedAt = [DateTime]::UtcNow.ToString('o')
  port = [int]$owner.port
  rootPid = [int]$owner.rootPid
  processTree = @($stopped)
  listenerStopped = $true
} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $receiptPath -Encoding ascii
Get-Content -Raw -LiteralPath $receiptPath
