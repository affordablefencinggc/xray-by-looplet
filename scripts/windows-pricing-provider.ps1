#Requires -Version 5.1
#Requires -PSEdition Desktop
<#
.SYNOPSIS
Saves the Firecrawl credential in the current Windows user's vault, or starts the compiled X-Ray preview with that credential.
.DESCRIPTION
Run this script with Windows PowerShell 5.1 (powershell.exe). Save prompts securely.
Start runs the preview in the foreground and returns its exit code.
It inherits the operator's web-access switch, credit limit and database configuration.
.EXAMPLE
powershell.exe -NoProfile -File .\scripts\windows-pricing-provider.ps1 -Action Save -Profile default
.EXAMPLE
powershell.exe -NoProfile -File .\scripts\windows-pricing-provider.ps1 -Action Start -Profile default
#>
[CmdletBinding()]
param(
    [ValidateSet('Save', 'Start')]
    [string] $Action = 'Start',

    [Alias('Profile')]
    [ValidateScript({ [regex]::IsMatch($_, '\A[A-Za-z0-9][A-Za-z0-9_-]{0,63}\z') })]
    [string] $CredentialProfile = 'default',

    [ValidateNotNull()]
    [Security.SecureString] $Secret
)

$ErrorActionPreference = 'Stop'
$resource = 'X-Ray by Looplet/Pricing Research/' + $CredentialProfile
$account = 'Firecrawl'
$invalidSecret = 'The supplier credential must contain 1 to 512 characters without whitespace or control characters.'

function Assert-SupplierSecret([string] $Value) {
    if ([string]::IsNullOrEmpty($Value) -or $Value.Length -gt 512 -or $Value -match '[\s\p{Cc}\p{Cf}]') {
        throw $invalidSecret
    }
}

if ($Action -eq 'Start' -and $PSBoundParameters.ContainsKey('Secret')) { throw 'Secret applies only to Save.' }

if ($Action -eq 'Start') {
    $root = [IO.Path]::GetDirectoryName($PSScriptRoot)
    $entry = [IO.Path]::Combine($root, 'scripts', 'preview-built.mjs')
    $bundle = [IO.Path]::Combine($root, '.vercel\output\functions\__server.func\index.mjs')
    if (!(Test-Path -LiteralPath $entry -PathType Leaf) -or !(Test-Path -LiteralPath $bundle -PathType Leaf)) {
        throw 'The compiled X-Ray preview is missing. Build the web app before starting it.'
    }
    $node = Get-Command -Name node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (!$node) { throw 'The X-Ray preview requires node.exe on PATH.' }
}

try {
    $vault = [Windows.Security.Credentials.PasswordVault, Windows.Security.Credentials, ContentType=WindowsRuntime]::new()
} catch {
    throw 'Windows Credential Locker is unavailable for the current Windows user.'
}

if ($Action -eq 'Save') {
    $prompted = !$PSBoundParameters.ContainsKey('Secret')
    if ($prompted) { $Secret = Read-Host 'Firecrawl supplier credential' -AsSecureString }
    $pointer = [IntPtr]::Zero
    try {
        if ($null -eq $Secret -or $Secret.Length -lt 1 -or $Secret.Length -gt 512) { throw $invalidSecret }
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secret)
        $value = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        Assert-SupplierSecret $value
        try {
            $credential = [Windows.Security.Credentials.PasswordCredential, Windows.Security.Credentials, ContentType=WindowsRuntime]::new($resource, $account, $value)
            $vault.Add($credential)
        } catch {
            throw 'The supplier credential could not be saved to Windows Credential Locker.'
        }
    } finally {
        if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
        if ($prompted -and $null -ne $Secret) { $Secret.Dispose() }
        $value = $null
        $credential = $null
    }
    Write-Output 'Supplier credential saved.'
    return
}

try {
    $credential = $vault.Retrieve($resource, $account)
    $credential.RetrievePassword()
} catch {
    if ($_.Exception.GetBaseException().HResult -eq -2147023728) {
        throw 'No supplier credential is saved for this profile. Run with -Action Save first.'
    }
    throw 'The supplier credential could not be retrieved from Windows Credential Locker.'
}

$info = [Diagnostics.ProcessStartInfo]::new()
$info.UseShellExecute = $false
$info.FileName = $node.Path
$info.WorkingDirectory = $root
$info.Arguments = '--import ./scripts/preview-app-defaults.mjs scripts/preview-built.mjs'
try {
    $value = $credential.Password
    Assert-SupplierSecret $value
    $info.EnvironmentVariables['FIRECRAWL_API_KEY'] = $value
    try { $child = [Diagnostics.Process]::Start($info) }
    catch { throw 'The compiled X-Ray preview could not be started.' }
} finally {
    $info.EnvironmentVariables.Remove('FIRECRAWL_API_KEY')
    $value = $null
    $credential = $null
}

try {
    # Yield regularly so a stopped PowerShell pipeline reaches the cleanup block.
    while (!$child.WaitForExit(250)) { }
    $previewExitCode = $child.ExitCode
} finally {
    try {
        if (!$child.HasExited) {
            try { $child.Kill() } catch [InvalidOperationException] { }
            [void] $child.WaitForExit(5000)
        }
    } finally { $child.Dispose() }
}
exit $previewExitCode
