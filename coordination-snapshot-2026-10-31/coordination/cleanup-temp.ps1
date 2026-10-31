# X-Ray temp housekeeping (written by the chief, 2026-10-30). SAFE BY DEFAULT: it only LISTS what it would remove.
#   powershell -File C:\repos\xray-coordination\cleanup-temp.ps1            (dry run: sizes and counts only)
#   powershell -File C:\repos\xray-coordination\cleanup-temp.ps1 -Delete    (removes them)
# Scope: only folders in your Temp folder whose names start with "xray-" (leftover headless browser profiles and
# scratch folders from X-Ray proof runs), and only if nothing in them changed in the last $MinAgeHours hours,
# so a run that is still going is left alone. Nothing outside Temp is touched. Folders that are locked are skipped.
param([switch]$Delete, [int]$MinAgeHours = 3)
$temp = [System.IO.Path]::GetTempPath().TrimEnd('\')
$cutoff = (Get-Date).AddHours(-$MinAgeHours)
$dirs = Get-ChildItem -LiteralPath $temp -Directory -Filter 'xray-*' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt $cutoff }
$total = 0L; $n = 0
foreach ($d in $dirs) {
  $size = (Get-ChildItem -LiteralPath $d.FullName -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
  if (-not $size) { $size = 0 }
  $total += $size; $n++
  if ($Delete) {
    try { Remove-Item -LiteralPath $d.FullName -Recurse -Force -ErrorAction Stop; Write-Host ("removed  {0,8:N0} MB  {1}" -f ($size / 1MB), $d.Name) }
    catch { Write-Host ("skipped  (in use)  {0}" -f $d.Name) }
  }
}
$verb = if ($Delete) { 'removed' } else { 'would remove' }
Write-Host ("{0} {1} folders, {2:N1} GB, from {3}" -f $verb, $n, ($total / 1GB), $temp)
