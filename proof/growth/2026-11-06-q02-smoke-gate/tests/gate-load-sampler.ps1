# Samples the machine load once a minute while the smoke gate runs, so the owner can weigh the cost of making it a standing step.
# powershell -File gate-load-sampler.ps1 <output file> [<minutes>]
param([string]$Out, [int]$Minutes = 60)
$cs = Get-CimInstance Win32_ComputerSystem
"# logical processors $($cs.NumberOfLogicalProcessors), physical memory $([math]::Round($cs.TotalPhysicalMemory / 1MB)) MB" | Out-File $Out -Encoding ascii
"# time(local), cpu load percent (average over processors), free memory MB, node.exe processes, chrome or headless-shell processes (all users of this machine, not only this worker)" | Out-File $Out -Append -Encoding ascii
for ($i = 0; $i -lt $Minutes; $i++) {
  $cpu = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
  $os = Get-CimInstance Win32_OperatingSystem
  $free = [math]::Round($os.FreePhysicalMemory / 1KB)
  $node = @(Get-Process node -ErrorAction SilentlyContinue).Count
  $chrome = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match 'chrome|headless_shell|chromium' }).Count
  "$((Get-Date).ToString('HH:mm:ss')),$cpu,$free,$node,$chrome" | Out-File $Out -Append -Encoding ascii
  Start-Sleep -Seconds 60
}
