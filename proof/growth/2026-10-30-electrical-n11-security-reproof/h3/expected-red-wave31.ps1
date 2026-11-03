$ErrorActionPreference = 'Stop'
$proof = Join-Path (Get-Location).Path 'proof/growth/2026-10-30-electrical-n11-security-reproof/h3'
$switchScript = Join-Path $proof 'switch-source-wave31.mjs'
$runnerScript = Join-Path $proof 'run-n11-wave31.mjs'
$switchLog = Join-Path $proof 'source-switch-baseline-wave31-r2.log'
$switchExitPath = Join-Path $proof 'source-switch-baseline-wave31-r2.exit'
$runLog = Join-Path $proof 'browser-red-wave31-r2.log'
$runExitPath = Join-Path $proof 'browser-red-wave31-r2.exit'
$restoreLog = Join-Path $proof 'source-restore-wave31-r2.log'
$restoreExitPath = Join-Path $proof 'source-restore-wave31-r2.exit'
$switchExit = 125
$runExit = 125
$restoreExit = 125
$failure = $null

try {
  & node $switchScript baseline wave31-r2 *> $switchLog
  $switchExit = $LASTEXITCODE
  Set-Content -LiteralPath $switchExitPath -Value ([string]$switchExit) -Encoding ASCII
  if ($switchExit -eq 0) {
    & node $runnerScript --expect-red --suffix wave31-r2 --scenario-suffix r2 *> $runLog
    $runExit = $LASTEXITCODE
    Set-Content -LiteralPath $runExitPath -Value ([string]$runExit) -Encoding ASCII
  }
} catch {
  $failure = $_
} finally {
  try {
    & node $switchScript current wave31-r2 *> $restoreLog
    $restoreExit = $LASTEXITCODE
    Set-Content -LiteralPath $restoreExitPath -Value ([string]$restoreExit) -Encoding ASCII
  } catch {
    $failure = $_
  }
}

if ($failure) { throw $failure }
if ($switchExit -ne 0) { exit $switchExit }
if ($runExit -ne 0) { exit $runExit }
if ($restoreExit -ne 0) { exit $restoreExit }
exit 0
