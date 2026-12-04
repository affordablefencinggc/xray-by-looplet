# The gates for this delivery, run once on the committed tree of feature/oc-u01-q05.
# The source did not change between the U-01 package and the Q-05 package, so one run covers both.
$pkg = "proof\growth\2026-11-11-q05-iq-checking\gates"
New-Item -ItemType Directory -Force -Path $pkg | Out-Null
Write-Output "=== typecheck ==="
npx tsc --noEmit 2>&1 | Tee-Object -FilePath "$pkg\typecheck.log" | Select-Object -Last 5
Write-Output "exit=$LASTEXITCODE"
Write-Output "=== source tests ==="
node scripts/run-src-tests.mjs 2>&1 | Tee-Object -FilePath "$pkg\src-tests.log" | Select-Object -Last 8
Write-Output "exit=$LASTEXITCODE"
Write-Output "=== build ==="
node scripts/with-app-env.mjs vite build 2>&1 | Tee-Object -FilePath "$pkg\build.log" | Select-Object -Last 8
Write-Output "exit=$LASTEXITCODE"
Write-Output "=== proof expiry ==="
node scripts/proof-expiry.mjs 2>&1 | Tee-Object -FilePath "$pkg\proof-expiry.log" | Select-Object -Last 2
node scripts/proof-expiry.mjs --register 2>&1 | Tee-Object -FilePath "$pkg\proof-expiry-register.log" | Select-Object -Last 2
Write-Output "GATES DONE"
