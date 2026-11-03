$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$logDir = Join-Path $root 'proof/growth/2026-10-30-electrical-n05-lighting/h1/server-r5'
$port = 8135
if (@(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).Count -ne 0) { throw "Port $port is already occupied." }
$npmPath = (Get-Command npm.cmd -CommandType Application).Source
$arguments = "run dev -- --host 127.0.0.1 --port $port --strictPort"
$stdout = Join-Path $logDir 'dev-server.stdout.log'
$stderr = Join-Path $logDir 'dev-server.stderr.log'
$wrapper = Start-Process -FilePath $npmPath -ArgumentList $arguments -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
$wrapperStart = (Get-Process -Id $wrapper.Id).StartTime.ToUniversalTime().ToString('o')
$ready = $false
$appEnvEvidence = $null
for ($attempt = 0; $attempt -lt 30; $attempt++) {
  try {
    $response = Invoke-WebRequest -Uri "http://127.0.0.1:$port/__app-env" -TimeoutSec 1
    if ($response.StatusCode -eq 200) {
      $appEnvEvidence = $response.Content | ConvertFrom-Json
      $ready = $true
      break
    }
  } catch {}
  Start-Sleep -Milliseconds 500
}
if (-not $ready) {
  Get-Content $stdout -Tail 40 -ErrorAction SilentlyContinue
  Get-Content $stderr -Tail 40 -ErrorAction SilentlyContinue
  throw "N-05 Vite server did not become ready on port $port."
}
$listener = Get-NetTCPConnection -LocalPort $port -State Listen | Select-Object -First 1
$listenerProcess = Get-Process -Id $listener.OwningProcess
$listenerStart = $listenerProcess.StartTime.ToUniversalTime().ToString('o')
$wrapperInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $($wrapper.Id)"
$listenerInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)"
$manifest = [ordered]@{
  schema = 'xray.n05.dev-server/v1'
  owner = 'codex-b'
  host = $env:COMPUTERNAME
  purpose = 'N-05 expected-red and green headless browser proof'
  command = "npm $arguments"
  root = $root
  port = $port
  wrapper = [ordered]@{ pid = $wrapper.Id; startedAtUtc = $wrapperStart; commandLine = $wrapperInfo.CommandLine }
  listener = [ordered]@{ pid = $listener.OwningProcess; startedAtUtc = $listenerStart; commandLine = $listenerInfo.CommandLine }
  appEnv = $appEnvEvidence
  stdout = 'proof/growth/2026-10-30-electrical-n05-lighting/h1/server-r5/dev-server.stdout.log'
  stderr = 'proof/growth/2026-10-30-electrical-n05-lighting/h1/server-r5/dev-server.stderr.log'
  state = 'started'
}
[IO.File]::WriteAllText((Join-Path $logDir 'dev-server-process.json'), ($manifest | ConvertTo-Json -Depth 6), (New-Object System.Text.UTF8Encoding($false)))
Write-Output "N-05 Vite ready at http://127.0.0.1:$port/; wrapper PID $($wrapper.Id); listener PID $($listener.OwningProcess)."
