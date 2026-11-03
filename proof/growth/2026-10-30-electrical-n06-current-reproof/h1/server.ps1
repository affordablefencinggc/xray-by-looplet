param(
  [ValidateSet('start', 'stop')][string]$Action,
  [ValidateSet('red', 'green')][string]$RunName,
  [string]$RunId = ''
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path -LiteralPath '.').Path
$proofRoot = Join-Path $repoRoot 'proof/growth/2026-10-30-electrical-n06-current-reproof/h1'
$runFolder = if ($RunId) { "server-$RunName-$RunId" } else { "server-$RunName" }
$runRoot = Join-Path $proofRoot $runFolder
$ownerPath = Join-Path $runRoot 'owner.json'
$stopPath = Join-Path $runRoot 'stop.json'
$stdoutPath = Join-Path $runRoot 'stdout.log'
$stderrPath = Join-Path $runRoot 'stderr.log'
$port = 8145

if ($Action -eq 'start') {
  if (Test-Path -LiteralPath $ownerPath) { throw "Existing server record: $ownerPath" }
  [System.IO.Directory]::CreateDirectory($runRoot) | Out-Null
  $commandProcessor = Join-Path $env:WINDIR 'System32/cmd.exe'
  $serverCommand = "npm run dev -- --host 127.0.0.1 --port $port --strictPort"
  $started = Start-Process -FilePath $commandProcessor -ArgumentList @('/d', '/s', '/c', $serverCommand) -WorkingDirectory $repoRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath
  $liveProcess = Get-Process -Id $started.Id -ErrorAction Stop
  $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($started.Id)"
  $owner = [ordered]@{
    schema = 'xray.local-dev-server-owner/v1'
    run = $RunName
    host = [Environment]::MachineName
    port = $port
    url = "http://127.0.0.1:$port/"
    processId = $started.Id
    processStartTime = $liveProcess.StartTime.ToUniversalTime().ToString('o')
    executable = $commandProcessor
    commandLine = $process.CommandLine
    serverCommand = $serverCommand
    workingDirectory = $repoRoot
    stdout = $stdoutPath
    stderr = $stderrPath
  }
  [IO.File]::WriteAllText($ownerPath, (($owner | ConvertTo-Json -Depth 4) + [Environment]::NewLine), [Text.Encoding]::ASCII)
  $ready = $false
  for ($attempt = 0; $attempt -lt 90; $attempt++) {
    try {
      $response = Invoke-WebRequest -Uri $owner.url -UseBasicParsing -TimeoutSec 2
      if ($response.StatusCode -eq 200) { $ready = $true; break }
    } catch { }
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) {
    Get-Content -LiteralPath $stdoutPath -Tail 50 -ErrorAction SilentlyContinue
    Get-Content -LiteralPath $stderrPath -Tail 50 -ErrorAction SilentlyContinue
    throw "Local dev server did not become ready on port $port."
  }
  [pscustomobject]$owner | ConvertTo-Json -Depth 4
  exit 0
}

if (-not (Test-Path -LiteralPath $ownerPath)) { throw "Missing server owner record: $ownerPath" }
$owner = Get-Content -Raw -LiteralPath $ownerPath | ConvertFrom-Json
$process = Get-CimInstance Win32_Process -Filter "ProcessId = $($owner.processId)" -ErrorAction SilentlyContinue
if ($process) {
  $actualStart = (Get-Process -Id $owner.processId).StartTime.ToUniversalTime().ToString('o')
  if ($actualStart -ne $owner.processStartTime) { throw 'Server PID start time changed; refusing to stop an unrelated process.' }
  if ($process.CommandLine -notlike "*npm run dev*--port $port*--strictPort*") { throw 'Server PID command does not match the recorded dev server.' }
  & taskkill.exe /PID $owner.processId /T /F | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "taskkill exited $LASTEXITCODE" }
}
for ($attempt = 0; $attempt -lt 40; $attempt++) {
  $listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
  if ($listeners.Count -eq 0) { break }
  Start-Sleep -Milliseconds 250
}
$listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
if ($listeners.Count -ne 0) { throw "A process still listens on port $port; inspect before continuing." }
$stop = [ordered]@{ schema='xray.local-dev-server-stop/v1'; run=$RunName; ownerProcessId=$owner.processId; stoppedAtUtc=[DateTime]::UtcNow.ToString('o'); listenerCountAfterStop=$listeners.Count }
[IO.File]::WriteAllText($stopPath, (($stop | ConvertTo-Json -Depth 3) + [Environment]::NewLine), [Text.Encoding]::ASCII)
[pscustomobject]$stop | ConvertTo-Json -Depth 3
