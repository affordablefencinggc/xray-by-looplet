$ErrorActionPreference = 'Stop'
$repo = 'C:\repos\xray-engine-codex-b-n13'
$archiveRoot = 'C:\Users\danie\AppData\Local\Temp\codex-b-n02-diagnostics-2026-10-30\ascii-normalization-raw'
if (Test-Path -LiteralPath $archiveRoot) { throw 'ASCII raw-log archive already exists.' }
New-Item -ItemType Directory -Path $archiveRoot | Out-Null

$logs = @(
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h1/runs-expected-red-r6/desktop-1280x800/preview.stdout.log',
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h1/runs-expected-red-r6/tablet-834x1112/preview.stdout.log',
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h1/runs-green-r7/desktop-1280x800/preview.stdout.log',
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h1/runs-green-r7/tablet-834x1112/preview.stdout.log',
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h2/gates/source-tests.log',
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h2/gates/planning-governance.log',
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h2/gates/build.stdout.log'
)
foreach ($relative in $logs) {
  $sourcePath = Join-Path $repo ($relative.Replace('/', '\'))
  $source = (Resolve-Path -LiteralPath $sourcePath).Path
  if (-not $source.StartsWith($repo + '\', [StringComparison]::OrdinalIgnoreCase)) { throw "Source outside clone: $source" }
  $rawTarget = Join-Path $archiveRoot ($relative + '.raw')
  New-Item -ItemType Directory -Path (Split-Path $rawTarget -Parent) -Force | Out-Null
  if (Test-Path -LiteralPath $rawTarget) { throw "Raw archive target exists: $rawTarget" }
  Move-Item -LiteralPath $source -Destination $rawTarget
  $text = [IO.File]::ReadAllText($rawTarget)
  $text = $text.Replace([string][char]0x2714, 'PASS').Replace([string][char]0x2713, 'PASS')
  $text = $text.Replace([string][char]0x25B6, 'SUITE').Replace([string][char]0x2139, 'INFO')
  $text = $text.Replace([string][char]0x279C, '->').Replace([string][char]0x2502, '|')
  $unique = @([regex]::Matches($text, '[^\x00-\x7F]') | ForEach-Object { $_.Value } | Select-Object -Unique)
  foreach ($character in $unique) {
    $escaped = '\u' + ([int][char]$character).ToString('x4')
    $text = $text.Replace($character, $escaped)
  }
  [IO.File]::WriteAllText($source, $text, [Text.UTF8Encoding]::new($false))
}

$runDirectories = @(
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h1/runs-expected-red-r6/desktop-1280x800',
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h1/runs-expected-red-r6/tablet-834x1112',
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h1/runs-green-r7/desktop-1280x800',
  'proof/growth/2026-10-30-electrical-n02-diversity-reproof/h1/runs-green-r7/tablet-834x1112'
)
foreach ($relative in $runDirectories) {
  $folderPath = Join-Path $repo ($relative.Replace('/', '\'))
  $folder = (Resolve-Path -LiteralPath $folderPath).Path
  if (-not $folder.StartsWith($repo + '\', [StringComparison]::OrdinalIgnoreCase)) { throw "Run directory outside clone: $folder" }
  $manifestPath = Join-Path $folder 'sha256-manifest.json'
  $old = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
  $entries = @(Get-ChildItem -LiteralPath $folder -Recurse -File | Where-Object { $_.Name -ne 'sha256-manifest.json' } | ForEach-Object {
    [pscustomobject]@{
      path = $_.FullName.Substring($folder.Length + 1).Replace('\', '/')
      bytes = $_.Length
      sha256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    }
  } | Sort-Object path)
  $manifest = [ordered]@{ schemaVersion = 1; host = $old.host; generatedAt = [DateTime]::UtcNow.ToString('o'); entries = $entries }
  [IO.File]::WriteAllText($manifestPath, (ConvertTo-Json $manifest -Depth 8) + "`n", [Text.UTF8Encoding]::new($false))
}

Write-Output 'ASCII log normalization complete. Raw logs are preserved outside the checkout; four run manifests were recomputed.'
