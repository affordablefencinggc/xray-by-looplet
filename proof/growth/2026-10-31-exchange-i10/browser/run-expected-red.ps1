$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..\..")).Path
$sourcePath = Join-Path $repoRoot "src\studio\architect\externalReferences.ts"
$runnerPath = Join-Path $PSScriptRoot "i10-external-references.mjs"
$logPath = Join-Path $repoRoot "proof\growth\2026-10-31-exchange-i10\tests\browser-red.log"
$originalBytes = [System.IO.File]::ReadAllBytes($sourcePath)
$sha = [System.Security.Cryptography.SHA256]::Create()
try { $originalHash = [BitConverter]::ToString($sha.ComputeHash($originalBytes)).Replace("-", "").ToLowerInvariant() }
finally { $sha.Dispose() }
$sourceText = [System.Text.Encoding]::UTF8.GetString($originalBytes)
$newline = if ($sourceText.Contains("`r`n")) { "`r`n" } else { "`n" }
$healthy = "  } catch {$newline    return `"stale`";$newline  }$newline  return `"present`";"
$mutant = "  } catch {$newline    return `"present`";$newline  }$newline  return `"present`";"

if (-not $sourceText.Contains($healthy) -or $sourceText.IndexOf($healthy) -ne $sourceText.LastIndexOf($healthy)) {
  throw "Expected exactly one stale-validation catch before starting the regression proof."
}

$runExitCode = $null
try {
  [System.IO.File]::WriteAllText($sourcePath, $sourceText.Replace($healthy, $mutant), [System.Text.UTF8Encoding]::new($false))
  Start-Sleep -Seconds 2
  & node $runnerPath --expect-red "http://127.0.0.1:8133/" *> $logPath
  $runExitCode = $LASTEXITCODE
} finally {
  [System.IO.File]::WriteAllBytes($sourcePath, $originalBytes)
}

$restoredBytes = [System.IO.File]::ReadAllBytes($sourcePath)
$sha = [System.Security.Cryptography.SHA256]::Create()
try { $restoredHash = [BitConverter]::ToString($sha.ComputeHash($restoredBytes)).Replace("-", "").ToLowerInvariant() }
finally { $sha.Dispose() }
if ($restoredHash -ne $originalHash) { throw "The original source bytes were not restored exactly." }
if ($runExitCode -ne 0) { throw "Expected-red browser run failed with exit code $runExitCode; inspect tests/browser-red.log." }
Write-Output "Expected-red browser run passed; source restored byte-for-byte: $restoredHash"
