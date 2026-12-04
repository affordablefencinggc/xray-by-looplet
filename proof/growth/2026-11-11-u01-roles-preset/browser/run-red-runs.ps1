$ErrorActionPreference = "Continue"
$pkg = "proof\growth\2026-11-11-u01-roles-preset"
$wrapper = "file:///$((Resolve-Path "$pkg\browser\red-route.mjs").Path -replace '\\','/')"
foreach ($b in @("no-preset-branch","no-clear-last-panes","second-project-record")) {
  $env:U01_RED = $b
  $env:U01_RUN_TAG = "red-$b"
  $env:U01_RESULT_FILE = "u01-red-$b.json"
  Write-Output "=== $b ==="
  node --import $wrapper "$pkg\browser\u01-role-presets.mjs" http://127.0.0.1:8142/ 2>&1 | Select-Object -Last 2
}
Remove-Item Env:U01_RED, Env:U01_RUN_TAG, Env:U01_RESULT_FILE -ErrorAction SilentlyContinue
Write-Output "RED RUNS DONE"
