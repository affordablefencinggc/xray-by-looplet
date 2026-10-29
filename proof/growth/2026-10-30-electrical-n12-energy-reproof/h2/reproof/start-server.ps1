$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$logDir = Join-Path $root "proof/growth/2026-10-30-electrical-n12-energy-reproof/h2/reproof"
$startedAtUtc = [DateTimeOffset]::UtcNow.ToString("o")
$npmPath = (Get-Command npm.cmd).Source
$arguments = "run dev -- --host 127.0.0.1 --port 8132 --strictPort"
$stdout = Join-Path $logDir "dev-server.stdout.log"
$stderr = Join-Path $logDir "dev-server.stderr.log"
$process = Start-Process -FilePath $npmPath -ArgumentList $arguments -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
$appEnv = Get-Content (Join-Path $root ".grok/app-env.json") -Raw | ConvertFrom-Json
$manifest = [ordered]@{
  owner = "codex-b"
  pid = $process.Id
  startedAtUtc = $startedAtUtc
  command = "npm $arguments"
  purpose = "N-12 expected-red and green headless browser proof"
  host = $env:COMPUTERNAME
  appEnv = $appEnv
}
$manifestPath = Join-Path $logDir "dev-server-process.json"
[IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 4), (New-Object System.Text.UTF8Encoding($false)))
$ready = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
  try {
    $response = Invoke-WebRequest -Uri "http://127.0.0.1:8132/__app-env" -TimeoutSec 1
    if ($response.StatusCode -eq 200) {
      [IO.File]::WriteAllText((Join-Path $logDir "dev-server-app-env.json"), $response.Content, (New-Object System.Text.UTF8Encoding($false)))
      $ready = $true
      break
    }
  } catch {}
  Start-Sleep -Milliseconds 500
}
if (-not $ready) {
  Get-Content $stdout -Tail 40 -ErrorAction SilentlyContinue
  Get-Content $stderr -Tail 40 -ErrorAction SilentlyContinue
  throw "N-12 Vite server did not become ready on port 8132."
}
$listener = Get-NetTCPConnection -LocalPort 8132 -State Listen | Select-Object -First 1
$manifest.listenerPid = $listener.OwningProcess
[IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 4), (New-Object System.Text.UTF8Encoding($false)))
Write-Output "N-12 Vite ready at http://127.0.0.1:8132/; wrapper PID $($process.Id); listener PID $($listener.OwningProcess)."
