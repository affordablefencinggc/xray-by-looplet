[CmdletBinding()]
param([ValidateSet('Main', 'Missing', 'CoreRefusal', 'SaveFirst', 'ReadFirst', 'SaveReplacement', 'ReadReplacement', 'Enabled', 'Disabled', 'Remove', 'Absent')]
      [string] $Step = 'Main')

$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$helper = Join-Path $repo 'scripts/windows-pricing-provider.ps1'
$engine = Join-Path ([Environment]::GetFolderPath('System')) 'WindowsPowerShell/v1.0/powershell.exe'

function Assert-Proof($condition, [string] $message) {
    if (-not $condition) { throw "P-09 proof: $message" }
}

function Assert-NoValue([string] $text, $fixture) {
    foreach ($value in @($fixture.first, $fixture.replacement, $fixture.parentKey)) {
        Assert-Proof (-not $text.Contains([string] $value)) 'a synthetic credential appeared in public output'
    }
}

function Read-OwnEntry($vault, [string] $resource) {
    try { return $vault.Retrieve($resource, 'Firecrawl') }
    catch {
        $reason = $_.Exception
        while ($null -ne $reason.InnerException) { $reason = $reason.InnerException }
        if ($reason.HResult -eq -2147023728) { return $null } # HRESULT_FROM_WIN32(ERROR_NOT_FOUND)
        throw 'P-09 proof: Windows could not read the synthetic credential profile'
    }
}

function Get-OwnedNodes([int] $parentId, [datetime] $since) {
    $nodePath = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
    foreach ($item in @(Get-CimInstance Win32_Process -Filter "ParentProcessId = $parentId AND Name = 'node.exe'")) {
        if ($item.ExecutablePath -ieq $nodePath -and $item.CreationDate.ToUniversalTime() -ge $since.AddSeconds(-1) -and
            $item.CommandLine -match '(?i)scripts[\\/]preview-built\.mjs(?=["\s]|$)') {
            $item
        }
    }
}

function Close-OwnedNodes([int] $parentId, [datetime] $since) {
    foreach ($item in @(Get-OwnedNodes $parentId $since)) {
        try { $node = [Diagnostics.Process]::GetProcessById([int] $item.ProcessId) }
        catch [ArgumentException] { continue }
        try {
            $null = $node.Handle
            Assert-Proof ([Math]::Abs(($node.StartTime.ToUniversalTime() - $item.CreationDate.ToUniversalTime()).TotalMilliseconds) -lt 100) 'child creation time changed before cleanup'
            if (-not $node.HasExited) { $node.Kill() }
            Assert-Proof ($node.WaitForExit(6000)) 'owned Node child did not exit'
        }
        finally { $node.Dispose() }
    }
    Assert-Proof (@(Get-OwnedNodes $parentId $since).Count -eq 0) 'owned preview child remains active'
}

function Get-FreePort {
    $lease = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    try { $lease.Start(); return $lease.LocalEndpoint.Port } finally { $lease.Stop() }
}

function Get-StatusResponse($client, $uri, $fixture, [string] $body) {
    if ($body) {
        $content = [Net.Http.StringContent]::new($body, [Text.Encoding]::UTF8, 'application/json')
        try { $reply = $client.PostAsync($uri, $content).GetAwaiter().GetResult() } finally { $content.Dispose() }
    } else {
        $reply = $client.GetAsync($uri).GetAwaiter().GetResult()
    }
    try {
        $raw = $reply.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        Assert-NoValue ($raw + $reply.Headers.ToString() + $reply.Content.Headers.ToString()) $fixture
        Assert-Proof ($reply.Headers.CacheControl.NoStore -eq $true) 'public response lost no-store'
        return @{ status = [int] $reply.StatusCode; data = ($raw | ConvertFrom-Json) }
    }
    finally { $reply.Dispose() }
}

function New-IsolatedPowerShell([string] $arguments) {
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = $engine
    $info.Arguments = '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass ' + $arguments
    $info.WorkingDirectory = $repo
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.EnvironmentVariables.Clear()
    foreach ($key in @('SystemRoot','WINDIR','ComSpec','PATH','PATHEXT','TEMP','TMP','LOCALAPPDATA','APPDATA','USERPROFILE','ProgramData','ProgramFiles','ProgramFiles(x86)','SystemDrive')) {
        $value = [Environment]::GetEnvironmentVariable($key, 'Process')
        if ($value) { $info.EnvironmentVariables[$key] = $value }
    }
    return $info
}

function Test-CompiledServer($fixture, [bool] $enabled) {
    Add-Type -AssemblyName System.Net.Http
    $port = Get-FreePort
    if (-not $enabled) { $env:FIRECRAWL_API_KEY = $fixture.parentKey }
    $original = [Environment]::GetEnvironmentVariable('FIRECRAWL_API_KEY', 'Process')
    Assert-Proof ((-not $enabled) -or $null -eq $original) 'enabled control inherited a key'
    $info = New-IsolatedPowerShell ('-File "' + $helper + '" -Action Start -Profile ' + $fixture.profile)
    $info.EnvironmentVariables['PREVIEW_HOST'] = '127.0.0.1'
    $info.EnvironmentVariables['PREVIEW_PORT'] = [string] $port
    $info.EnvironmentVariables['DATABASE_URL'] = 'postgresql://fixture@127.0.0.1:1/p09_vault_unused'
    $info.EnvironmentVariables['XRAY_PRICING_RESEARCH_CREDIT_LIMIT'] = '2'
    $info.EnvironmentVariables['XRAY_PRICING_RESEARCH_WEB_ENABLED'] = $enabled.ToString().ToLowerInvariant()
    if ($original) { $info.EnvironmentVariables['FIRECRAWL_API_KEY'] = $original }
    $transport = [Net.Http.HttpClientHandler]::new()
    $transport.UseProxy = $false
    $transport.AllowAutoRedirect = $false
    $client = [Net.Http.HttpClient]::new($transport)
    $client.Timeout = [TimeSpan]::FromSeconds(6)
    $launcher = [Diagnostics.Process]::Start($info)
    $created = $launcher.StartTime.ToUniversalTime()
    $node = $null
    try {
        $launcher.StandardInput.Close()
        $stdout = $launcher.StandardOutput.ReadToEndAsync()
        $stderr = $launcher.StandardError.ReadToEndAsync()
        $deadline = [DateTime]::UtcNow.AddSeconds(12)
        do {
            Assert-Proof (-not $launcher.HasExited) 'foreground launcher exited before its Node server'
            $owned = @(Get-OwnedNodes $launcher.Id $created)
            if ($owned.Count) { break }
            Start-Sleep -Milliseconds 120
        } while ([DateTime]::UtcNow -lt $deadline)
        Assert-Proof ($owned.Count -eq 1) 'expected one owned Node preview child'
        $nodeId = [int] $owned[0].ProcessId
        $node = [Diagnostics.Process]::GetProcessById($nodeId)
        $null = $node.Handle
        Assert-Proof ([Math]::Abs(($node.StartTime.ToUniversalTime() - $owned[0].CreationDate.ToUniversalTime()).TotalMilliseconds) -lt 100) 'foreground child identity changed'
        Assert-NoValue $owned[0].CommandLine $fixture
        Assert-Proof ($owned[0].CommandLine -match '(?i)\s--import\s+\.[\\/]scripts[\\/]preview-app-defaults\.mjs\s+scripts[\\/]preview-built\.mjs\s*$') 'compiled server started without the normal fixed preview defaults'
        $owner = Get-CimInstance Win32_Process -Filter "ProcessId = $($launcher.Id)"
        Assert-Proof ($owner.ParentProcessId -eq $PID -and $owner.ExecutablePath -ieq $engine) 'unexpected foreground launcher identity'
        Assert-NoValue $owner.CommandLine $fixture
        $deadline = [DateTime]::UtcNow.AddSeconds(15)
        do {
            $listener = @(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
            if ($listener.Count) { break }
            Start-Sleep -Milliseconds 120
        } while ([DateTime]::UtcNow -lt $deadline)
        Assert-Proof ($listener.Count -eq 1 -and $listener[0].OwningProcess -eq $nodeId -and $listener[0].LocalAddress -eq '127.0.0.1') 'owned Node child did not bind the expected loopback port'
        $uri = [Uri] "http://127.0.0.1:$port/api/pricing-research"
        $reply = Get-StatusResponse $client $uri $fixture ''
        Assert-Proof ($reply.status -eq 200 -and $reply.data.provider -eq 'Firecrawl' -and $reply.data.configured -eq $true -and $reply.data.available -eq $enabled) 'compiled availability response disagrees with the control'
        $result = [ordered]@{ statusGet = $reply.status; configured = $reply.data.configured; available = $reply.data.available; nodePid = $nodeId; loopbackPort = $port; keyAbsentFromNodeCommandLine = $true; callerKeyPreserved = $true }
        if (-not $enabled) {
            $requestId = 'p09-vault-' + [Guid]::NewGuid().ToString('N')
            $body = @{ requestId = $requestId; projectId = 'synthetic-vault'; query = 'fixture bracket'; country = 'AU'; limit = 1 } | ConvertTo-Json -Compress
            $refused = Get-StatusResponse $client $uri $fixture $body
            Assert-Proof ($refused.status -eq 503 -and $refused.data.failure.code -eq 'disabled' -and $refused.data.failure.requestId -eq $requestId) 'disabled control did not refuse the valid POST'
            $result.disabledPost = $refused.status
            $result.failureCode = $refused.data.failure.code
        }
        Assert-Proof (-not $node.HasExited -and -not $launcher.HasExited) 'foreground process did not stay attached during HTTP checks'
        $node.Kill()
        Assert-Proof ($node.WaitForExit(6000) -and $launcher.WaitForExit(6000)) 'foreground launcher did not close after the owned child exited'
        Assert-Proof ($launcher.ExitCode -eq $node.ExitCode -and $node.ExitCode -ne 0) 'foreground launcher did not propagate the forced child exit'
        Assert-Proof ($stdout.Wait(4000) -and $stderr.Wait(4000)) 'foreground output pipes did not reach EOF'
        Assert-NoValue ($stdout.Result + $stderr.Result) $fixture
        Assert-Proof ([string]::Equals($original, [Environment]::GetEnvironmentVariable('FIRECRAWL_API_KEY', 'Process'), [StringComparison]::Ordinal)) 'caller key changed'
        $result.launcherPid = $launcher.Id
        $result.nodeExitCode = $node.ExitCode
        $result.launcherExitCode = $launcher.ExitCode
        $result.foregroundWaitedForNode = $true
        $result.normalPreviewDefaultsPreloaded = $true
        $result.stdoutAndStderrClosed = $true
        $result.syntheticValuesAbsentFromCommandLinesAndStreams = $true
    }
    finally {
        $client.Dispose()
        try {
            Close-OwnedNodes $launcher.Id $created
            if (-not $launcher.HasExited -and -not $launcher.WaitForExit(3000)) {
                $launcher.Kill()
                $null = $launcher.WaitForExit(3000)
            }
            $remaining = @(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
            Assert-Proof ($remaining.Count -eq 0) 'preview port remained bound after cleanup'
        } finally {
            if ($null -ne $node) { $node.Dispose() }
            $launcher.Dispose()
        }
    }
    $result.ownedChildExited = $true
    $result.portReleased = $true
    $result.syntheticValuesAbsentFromResponses = $true
    return $result
}

function Invoke-Check($fixture) {
    $id = [Guid]::Empty
    Assert-Proof ([Guid]::TryParseExact([string] $fixture.profile, 'D', [ref] $id) -and $id -ne [Guid]::Empty) 'expected a new GUID-only profile'
    Assert-Proof ($null -eq [Environment]::GetEnvironmentVariable('FIRECRAWL_API_KEY', 'Process')) 'worker inherited a provider key'
    $ownProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $PID"
    Assert-NoValue $ownProcess.CommandLine $fixture
    if ($Step -eq 'CoreRefusal') {
        Assert-Proof ($PSVersionTable.PSEdition -ceq 'Core') 'edition control requires pwsh.exe'
        $secret = ConvertTo-SecureString $fixture.first -AsPlainText -Force
        $idOfFailure = $null
        try {
            try { $null = & $helper -Action Save -Profile $fixture.profile -Secret $secret }
            catch { Assert-NoValue $_.Exception.Message $fixture; $idOfFailure = $_.FullyQualifiedErrorId }
        } finally { $secret.Dispose() }
        Assert-Proof ($idOfFailure -ceq 'ScriptRequiresUnmatchedPSEdition') 'Core did not refuse execution at its engine edition check'
        return @{ requestedAction = 'Save'; engineErrorId = $idOfFailure; edition = $PSVersionTable.PSEdition }
    }
    Assert-Proof ($PSVersionTable.PSEdition -ceq 'Desktop' -and $PSVersionTable.PSVersion.Major -eq 5 -and $PSVersionTable.PSVersion.Minor -eq 1) 'worker requires Windows PowerShell 5.1'
    $resource = 'X-Ray by Looplet/Pricing Research/' + $id.ToString('D')
    $vault = [Windows.Security.Credentials.PasswordVault,Windows.Security.Credentials,ContentType=WindowsRuntime]::new()
    if ($Step -eq 'Enabled' -or $Step -eq 'Disabled') { return Test-CompiledServer $fixture ($Step -eq 'Enabled') }
    if ($Step -eq 'Missing') {
        Assert-Proof ($null -eq (Read-OwnEntry $vault $resource)) 'synthetic profile unexpectedly existed'
        $env:FIRECRAWL_API_KEY = $fixture.parentKey
        $env:PREVIEW_HOST = '127.0.0.1'
        $env:PREVIEW_PORT = [string] (Get-FreePort)
        $env:XRAY_PRICING_RESEARCH_WEB_ENABLED = 'false'
        $env:XRAY_PRICING_RESEARCH_CREDIT_LIMIT = '0'
        $env:DATABASE_URL = 'postgresql://fixture@127.0.0.1:1/p09_vault_unused'
        $start = [DateTime]::UtcNow
        $caught = $false
        try {
            try { $null = & $helper -Action Start -Profile $fixture.profile }
            catch {
                Assert-NoValue $_.Exception.Message $fixture
                $caught = $_.Exception.Message -match '(?i)no supplier credential is saved for this profile'
            }
            Assert-Proof ($caught -and @(Get-OwnedNodes $PID $start).Count -eq 0) 'missing profile admitted a launch'
        } finally { Close-OwnedNodes $PID $start }
        return @{ absent = $true; refusedEvenWithDummyCallerKey = $true }
    }
    if ($Step -eq 'SaveFirst' -or $Step -eq 'SaveReplacement') {
        $value = if ($Step -eq 'SaveFirst') { $fixture.first } else { $fixture.replacement }
        $secret = ConvertTo-SecureString $value -AsPlainText -Force
        try { $output = @(& $helper -Action Save -Profile $fixture.profile -Secret $secret *>&1); Assert-NoValue ($output | Out-String) $fixture } finally { $secret.Dispose() }
        return @{ saved = $true }
    }
    $entry = Read-OwnEntry $vault $resource
    if ($Step -eq 'Absent') {
        Assert-Proof ($null -eq $entry) 'credential persists after cleanup'
        return @{ absent = $true }
    }
    if ($Step -eq 'Remove') {
        if ($null -ne $entry) { $vault.Remove($entry) }
        return @{ removedIfPresent = $true }
    }
    Assert-Proof ($null -ne $entry -and $entry.UserName -ceq 'Firecrawl' -and $entry.Resource -ceq $resource) 'saved credential identity does not match'
    Assert-Proof (@($vault.FindAllByResource($resource)).Count -eq 1) 'profile contains duplicate credentials'
    $expected = if ($Step -eq 'ReadFirst') { $fixture.first } else { $fixture.replacement }
    $entry.RetrievePassword()
    Assert-Proof ([string]::Equals($entry.Password, $expected, [StringComparison]::Ordinal)) 'native credential bytes differ from expected synthetic value'
    return @{ exactNativeValue = $true; profileEntries = 1 }
}

if ($Step -ne 'Main') {
    try {
        $fixture = [Console]::In.ReadToEnd() | ConvertFrom-Json
        $result = Invoke-Check $fixture
        $packet = @{ ok = $true; worker = $PID; edition = $PSVersionTable.PSEdition; version = $PSVersionTable.PSVersion.ToString(); result = $result }
    } catch {
        $safe = 'unexpected fixture or helper failure'
        if ($_.Exception.Message.StartsWith('P-09 proof: ')) { $safe = $_.Exception.Message }
        $packet = @{ ok = $false; stage = $Step; failure = $safe }
    }
    [Console]::Out.WriteLine('P09_VAULT_PROOF ' + ($packet | ConvertTo-Json -Depth 5 -Compress))
    if (-not $packet.ok) { exit 1 }
    exit 0
}

function Invoke-FreshWorker([string] $name, $fixture, [string] $runtime = $engine) {
    $info = New-IsolatedPowerShell ('-File "' + $PSCommandPath + '" -Step ' + $name)
    $info.FileName = $runtime
    $worker = [Diagnostics.Process]::Start($info)
    $created = $worker.StartTime.ToUniversalTime()
    try {
        $stdout = $worker.StandardOutput.ReadToEndAsync()
        $stderr = $worker.StandardError.ReadToEndAsync()
        $worker.StandardInput.Write(($fixture | ConvertTo-Json -Compress))
        $worker.StandardInput.Close()
        Assert-Proof ($worker.WaitForExit(45000)) "worker timed out during $name"
        Assert-Proof ($stdout.Wait(4000) -and $stderr.Wait(4000)) "worker streams did not close during $name"
        Assert-NoValue ($stdout.Result + $stderr.Result) $fixture
        $record = @($stdout.Result -split '\r?\n' | Where-Object { $_.StartsWith('P09_VAULT_PROOF ') })
        Assert-Proof ($record.Count -eq 1) "worker returned no unique receipt during $name"
        $packet = $record[0].Substring('P09_VAULT_PROOF '.Length) | ConvertFrom-Json
        if (-not $packet.ok) { throw "P-09 proof: $name - $($packet.failure)" }
        Assert-Proof ($worker.ExitCode -eq 0 -and $packet.worker -eq $worker.Id) "worker identity or exit mismatch during $name"
        return $packet
    }
    finally {
        try {
            if ($name -in @('Enabled','Disabled')) {
                foreach ($process in @(Get-CimInstance Win32_Process -Filter "ParentProcessId = $($worker.Id) AND Name = 'powershell.exe'")) {
                    if ($process.ExecutablePath -ieq $engine -and $process.CreationDate.ToUniversalTime() -ge $created.AddSeconds(-1) -and
                        $process.CommandLine.Contains('"' + $helper + '" -Action Start -Profile ' + $fixture.profile)) {
                        Close-OwnedNodes $process.ProcessId $process.CreationDate.ToUniversalTime()
                    }
                }
            }
            if (-not $worker.HasExited) { $worker.Kill(); $null = $worker.WaitForExit(5000) }
            if ($name -eq 'Missing') { Close-OwnedNodes $worker.Id $created }
        } finally { $worker.Dispose() }
    }
}

$bundle = Join-Path $repo '.vercel/output/functions/__server.func/index.mjs'
$preload = Join-Path $repo 'scripts/preview-app-defaults.mjs'
Assert-Proof ((Test-Path -LiteralPath $helper -PathType Leaf) -and (Test-Path -LiteralPath $bundle -PathType Leaf) -and (Test-Path -LiteralPath $preload -PathType Leaf)) 'launcher, preload or compiled application is missing'
$startedUtc = [DateTime]::UtcNow
$helperHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $helper).Hash.ToLowerInvariant()
$bundleHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $bundle).Hash.ToLowerInvariant()
$preloadHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $preload).Hash.ToLowerInvariant()
$fixture = @{ profile = [Guid]::NewGuid().ToString('D'); first = 'synthetic-a-' + [Guid]::NewGuid().ToString('N'); replacement = 'synthetic-b-' + [Guid]::NewGuid().ToString('N'); parentKey = 'synthetic-c-' + [Guid]::NewGuid().ToString('N') }
$checks = [ordered]@{}
$core = (Get-Command pwsh.exe -CommandType Application | Select-Object -First 1).Source
$ownsProfile = $false
try {
    $checks.Missing = Invoke-FreshWorker 'Missing' $fixture
    $ownsProfile = $true
    $checks.CoreRefusal = Invoke-FreshWorker 'CoreRefusal' $fixture $core
    $checks.NativeAbsentAfterCore = Invoke-FreshWorker 'Absent' $fixture
    foreach ($name in @('SaveFirst','ReadFirst','SaveReplacement','ReadReplacement','Enabled','Disabled')) { $checks[$name] = Invoke-FreshWorker $name $fixture }
}
finally {
    if ($ownsProfile) {
        try { $checks.Remove = Invoke-FreshWorker 'Remove' $fixture }
        finally { $checks.Absent = Invoke-FreshWorker 'Absent' $fixture }
    }
}
Assert-Proof (@($checks.Values.worker | Sort-Object -Unique).Count -eq $checks.Count) 'verification steps did not run in independent processes'
Assert-Proof ($helperHash -ieq (Get-FileHash -Algorithm SHA256 -LiteralPath $helper).Hash -and $bundleHash -ieq (Get-FileHash -Algorithm SHA256 -LiteralPath $bundle).Hash -and $preloadHash -ieq (Get-FileHash -Algorithm SHA256 -LiteralPath $preload).Hash) 'launcher, preload or compiled application changed during the check'
[ordered]@{
    scope = 'Windows-hosted compiled X-Ray web server and current-user Windows Credential Locker'
    platformTested = 'Windows PowerShell 5.1'
    incompatibleRuntimeControl = 'PowerShell Core'
    startedUtc = $startedUtc.ToString('o')
    finishedUtc = [DateTime]::UtcNow.ToString('o')
    launcherSHA256 = $helperHash
    compiledServerSHA256 = $bundleHash
    previewDefaultsSHA256 = $preloadHash
    workerCount = $checks.Count
    workers = $checks
    traffic = @{ enabledGet = 1; enabledPost = 0; disabledGet = 1; disabledPost = 1; databaseTarget = 'unused loopback fixture' }
    installedTauriExercised = $false
} | ConvertTo-Json -Depth 7
