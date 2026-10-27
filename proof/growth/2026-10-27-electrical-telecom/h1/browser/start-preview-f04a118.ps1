$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$ownerPath = Join-Path $root 'proof/growth/2026-10-27-electrical-telecom/h1/browser/preview-owner-f04a118.json'
if (Test-Path -LiteralPath $ownerPath) { throw 'Pinned H1 preview owner receipt already exists.' }
if (@(Get-NetTCPConnection -State Listen -LocalPort 8102 -ErrorAction SilentlyContinue).Count) { throw 'Port 8102 is already in use.' }

$node = (Get-Command node.exe).Source
$stdout = Join-Path $root 'proof/growth/2026-10-27-electrical-telecom/h1/browser/preview-f04a118.stdout.log'
$stderr = Join-Path $root 'proof/growth/2026-10-27-electrical-telecom/h1/browser/preview-f04a118.stderr.log'
$env:PATH = (Join-Path $root 'node_modules/.bin') + ';' + $env:PATH
$process = Start-Process -FilePath $node -ArgumentList @('scripts/with-app-env.mjs', 'vite', 'dev', '--host', '127.0.0.1', '--port', '8102') -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
$deadline = [DateTime]::UtcNow.AddSeconds(60)
$ready = $false
do {
  Start-Sleep -Milliseconds 250
  $record = Get-CimInstance Win32_Process -Filter "ProcessId=$($process.Id)" -ErrorAction SilentlyContinue
  if ($null -eq $record) { throw 'Owned H1 preview root exited before becoming ready.' }
  try {
    $response = Invoke-WebRequest -Uri 'http://127.0.0.1:8102/' -UseBasicParsing -TimeoutSec 2
    if ([int]$response.StatusCode -ge 200 -and [int]$response.StatusCode -lt 400) { $ready = $true }
  } catch { }
} while (-not $ready -and [DateTime]::UtcNow -lt $deadline)
if (-not $ready) { throw 'Owned H1 preview did not become ready.' }

$snapshot = @(Get-CimInstance Win32_Process)
$rootRecord = $snapshot | Where-Object { [int]$_.ProcessId -eq [int]$process.Id } | Select-Object -First 1
if ($null -eq $rootRecord) { throw 'Owned H1 preview root disappeared before process receipt.' }
$ownedIds = [Collections.Generic.List[int]]::new()
$ownedIds.Add([int]$process.Id)
$changed = $true
while ($changed) {
  $changed = $false
  foreach ($candidate in $snapshot) {
    if ($ownedIds.Contains([int]$candidate.ProcessId) -or -not $ownedIds.Contains([int]$candidate.ParentProcessId)) { continue }
    $parent = $snapshot | Where-Object { [int]$_.ProcessId -eq [int]$candidate.ParentProcessId } | Select-Object -First 1
    if ($null -eq $parent -or -not $candidate.CreationDate -or -not $parent.CreationDate) { continue }
    if (([datetime]$candidate.CreationDate).ToUniversalTime() -lt ([datetime]$parent.CreationDate).ToUniversalTime()) { continue }
    $ownedIds.Add([int]$candidate.ProcessId)
    $changed = $true
  }
}
$tree = @($ownedIds | ForEach-Object { $id = $_; $snapshot | Where-Object { [int]$_.ProcessId -eq $id } | Select-Object -First 1 })
$listeners = @(Get-NetTCPConnection -State Listen -LocalPort 8102)
if (-not $listeners.Count -or @($listeners | Where-Object { -not $ownedIds.Contains([int]$_.OwningProcess) }).Count) {
  throw 'Port 8102 has a listener outside the owned H1 preview process tree.'
}
$treeReceipt = foreach ($record in $tree) {
  $depth = 0
  $parentId = [int]$record.ParentProcessId
  while ($ownedIds.Contains($parentId) -and $parentId -ne [int]$record.ProcessId) {
    $depth++
    $parentRecord = $tree | Where-Object { [int]$_.ProcessId -eq $parentId } | Select-Object -First 1
    if ($null -eq $parentRecord) { break }
    $parentId = [int]$parentRecord.ParentProcessId
  }
  [pscustomobject]@{
    pid = [int]$record.ProcessId
    parentPid = [int]$record.ParentProcessId
    depth = $depth
    creationTime = ([datetime]$record.CreationDate).ToUniversalTime().ToString('o')
    executable = [string]$record.ExecutablePath
    commandLine = [string]$record.CommandLine
  }
}
[pscustomobject]@{
  schema = 'xray.task-process-owner/v1'
  owner = 'Codex T2'
  rootPid = [int]$process.Id
  creationTime = ([datetime]$rootRecord.CreationDate).ToUniversalTime().ToString('o')
  executable = [string]$rootRecord.ExecutablePath
  commandLine = [string]$rootRecord.CommandLine
  purpose = 'Loopback Fast CDP preview for pinned N-10 H1 red and green browser evidence with app environment wrapper.'
  port = 8102
  startedAt = [DateTime]::UtcNow.ToString('o')
  stdout = $stdout
  stderr = $stderr
  processTree = @($treeReceipt)
  listeners = @($listeners | ForEach-Object { [pscustomobject]@{ address = $_.LocalAddress; port = [int]$_.LocalPort; pid = [int]$_.OwningProcess } })
} | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $ownerPath -Encoding ascii
Get-Content -Raw -LiteralPath $ownerPath
