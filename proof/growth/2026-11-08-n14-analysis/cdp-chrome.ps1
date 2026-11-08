# N-14 analysis, 2026-11-08: starts and stops the headless Chrome that the Walk 39 C raw-CDP journey (electrical-summary-proof.mjs) attaches to. It does by hand what scripts/run-fast-cdp.ps1 does around the same
# journey: a UNIQUE profile folder inside the clone (.temp, git-ignored), a loopback-only debugging port, the same Chrome flags (headless=new, no unsafe sandbox flag), a check that the listener on the port belongs to
# the process this script started, and the endpoint file the journey reads (.temp/w39-c-cdp-endpoint.txt: the port on the first line, the browser's websocket path on the second).
#
#   start:  powershell -File cdp-chrome.ps1 -Action start     prints the root process id and creation time; writes the endpoint file
#   stop:   powershell -File cdp-chrome.ps1 -Action stop -RootPid <pid> -Created '<MM/dd/yyyy HH:mm:ss>'     stops that exact process tree after checking its command line names this profile and port
param(
  [ValidateSet('start', 'stop')][string]$Action = 'start',
  [int]$Port = 9341,
  [int]$RootPid = 0,
  [string]$Created = '',
  [string]$Chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
)
$ErrorActionPreference = 'Stop'
$inv = [System.Globalization.CultureInfo]::InvariantCulture
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$profile = Join-Path $repo '.temp\n14-cdp-profile'
$endpoint = Join-Path $repo '.temp\w39-c-cdp-endpoint.txt'
if ($Action -eq 'start') {
  New-Item -ItemType Directory -Force -Path (Join-Path $repo '.temp') | Out-Null
  if (Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue) { throw "Port $Port is already in use; pick another." }
  $arguments = @('--headless=new', '--enable-automation', '--disable-background-networking', '--disable-component-update', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-address=127.0.0.1', "--remote-debugging-port=$Port", "--user-data-dir=$profile", '--remote-allow-origins=http://127.0.0.1', 'about:blank')
  $root = Start-Process -FilePath $Chrome -ArgumentList $arguments -WindowStyle Hidden -PassThru
  $deadline = [DateTime]::UtcNow.AddSeconds(40)
  $version = $null
  do { Start-Sleep -Milliseconds 400; try { $version = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/json/version" -TimeoutSec 3 } catch { } } while (-not $version -and [DateTime]::UtcNow -lt $deadline)
  if (-not $version) { throw 'Chrome did not answer on the debugging port.' }
  $listener = $null
  for ($i = 0; $i -lt 25 -and -not $listener; $i += 1) { $listener = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1; if (-not $listener) { Start-Sleep -Milliseconds 400 } }
  if (-not $listener) { throw 'No connection entry for the debugging port.' }
  if ($listener.LocalAddress -notin @('127.0.0.1', '::1')) { throw "The debugging port listens on $($listener.LocalAddress), not loopback only." }
  $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
  if ($owner.CommandLine -notlike "*$profile*" -or $owner.CommandLine -notlike "*--remote-debugging-port=$Port*") { throw 'The listener is not the Chrome this script started.' }
  if ($owner.CommandLine -match '--(no-sandbox|disable-setuid-sandbox|single-process|disable-seccomp-filter-sandbox|disable-gpu-sandbox)(=|\s|$)') { throw 'Unsafe sandbox flag.' }
  $websocket = [uri]$version.webSocketDebuggerUrl
  if ($websocket.AbsolutePath -notmatch '^/devtools/browser/[a-f0-9-]+$') { throw 'Unexpected browser endpoint path.' }
  @([string]$Port, $websocket.AbsolutePath) | Set-Content -LiteralPath $endpoint -Encoding ASCII
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($root.Id)"
  Write-Host ("started: root pid {0} created {1}; listener pid {2}; endpoint file {3}" -f $root.Id, $p.CreationDate.ToString('MM/dd/yyyy HH:mm:ss', $inv), $listener.OwningProcess, $endpoint)
} else {
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$RootPid" -ErrorAction SilentlyContinue
  if (-not $p) { Write-Host "pid $RootPid is not running (already gone)" } else {
    $when = $p.CreationDate.ToString('MM/dd/yyyy HH:mm:ss', $inv)
    if ($when -ne $Created -or $p.Name -ne 'chrome.exe' -or $p.CommandLine -notlike "*$profile*" -or $p.CommandLine -notlike "*--remote-debugging-port=$Port*") { throw "pid $RootPid is not the Chrome this script started (created $when): refusing to stop it." }
    & taskkill.exe /PID $RootPid /T /F | Out-Null
    Write-Host "stopped chrome tree rooted at $RootPid"
  }
  Start-Sleep -Milliseconds 800
  if (Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue) { Write-Host "PORT $Port STILL IN USE" } else { Write-Host "port $Port is free" }
  if (Test-Path $endpoint) { Remove-Item -LiteralPath $endpoint -Force }
}
