# Run locally as the repository owner. Requires JDK keytool and authenticated GitHub CLI.
# Keeps the private signing key on your computer, outside the repository.
param([string]$Repository = 'Divin-kumar/DN_APP_MAIN')
$ErrorActionPreference = 'Stop'
if ($Repository -ne 'Divin-kumar/DN_APP_MAIN') { throw 'Unexpected repository.' }
Get-Command keytool -ErrorAction Stop | Out-Null
Get-Command gh -ErrorAction Stop | Out-Null
& gh api user --jq .login | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Sign in to GitHub CLI with access to this repository.' }

$directory = Join-Path $HOME '.dn-android-signing'
$keystore = Join-Path $directory 'dn-release.p12'
$alias = 'dn-release'
$existing = & gh secret list --repo $Repository --json name --jq '.[].name'
if ($LASTEXITCODE -ne 0) { throw 'Could not verify existing repository secrets.' }
$names = @('DN_ANDROID_KEYSTORE_B64','DN_ANDROID_KEYSTORE_PASSWORD','DN_ANDROID_KEY_ALIAS','DN_ANDROID_KEY_PASSWORD','DN_ANDROID_CERT_SHA256')
$missing = @($names | Where-Object { $existing -notcontains $_ })
if ($missing.Count -eq 0) { Write-Host 'All five signing settings are present. The release workflow will verify the certificate.'; return }
$tags = @(& gh api --paginate "repos/$Repository/releases?per_page=100" --jq '.[].tag_name')
if ($LASTEXITCODE -ne 0) { throw 'Cannot verify the existing release history.' }
$versions = @($tags | Where-Object { $_ -match '^dn-android-[0-9]+$' } | Sort-Object { [long]($_ -replace '^dn-android-', '') } -Descending)
$hasHistory = $versions.Count -gt 0 -or $tags -contains 'dn-android-latest'
$partial = $missing.Count -lt $names.Count
if (($hasHistory -or $partial) -and -not (Test-Path -LiteralPath $keystore)) {
    throw 'Recover the original signing keystore before continuing. No replacement key was created.'
}
$pinFile = Join-Path $directory 'dn-release.sha256'
if ($partial -and -not $hasHistory -and -not (Test-Path -LiteralPath $pinFile)) {
    throw 'Partial signing settings exist without a trusted fingerprint. Recover the original fingerprint before retrying.'
}
New-Item -ItemType Directory -Force -Path $directory | Out-Null
if ([IO.Path]::DirectorySeparatorChar -eq '/') {
    & chmod 700 -- $directory
    if ($LASTEXITCODE -ne 0) { throw 'Could not restrict the signing backup directory to its owner.' }
}

$secure = Read-Host 'Enter a strong keystore password (keep it safely backed up)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $env:DN_LOCAL_KEY_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    if ($env:DN_LOCAL_KEY_PASSWORD.Length -lt 16) { throw 'Use at least 16 characters.' }
    if (-not (Test-Path -LiteralPath $keystore)) {
        & keytool -genkeypair -keystore $keystore -storetype PKCS12 -alias $alias -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=DN Android Release' -storepass:env DN_LOCAL_KEY_PASSWORD -keypass:env DN_LOCAL_KEY_PASSWORD
        if ($LASTEXITCODE -ne 0) { throw 'Keystore creation failed.' }
    }
    $details = & keytool '-J-Duser.language=en' '-J-Duser.country=US' -list -v -keystore $keystore -alias $alias -storepass:env DN_LOCAL_KEY_PASSWORD
    if ($LASTEXITCODE -ne 0) { throw 'Keystore or password could not be verified.' }
    $cert = (($details | Select-String 'SHA256:\s*([0-9A-Fa-f:]+)' | Select-Object -First 1).Matches.Groups[1].Value -replace ':','').ToLowerInvariant()
    if ($cert -notmatch '^[a-f0-9]{64}$') { throw 'Cannot determine certificate fingerprint.' }
    if (Test-Path -LiteralPath $pinFile) {
        if ((Get-Content -LiteralPath $pinFile -Raw).Trim() -cne $cert) { throw 'Keystore fingerprint differs from the original setup.' }
    }
    if ($hasHistory) {
        $tag = if ($versions.Count -gt 0) { $versions[0] } else { 'dn-android-latest' }
        $published = & gh release download $tag --repo $Repository --pattern update.json --output -
        if ($LASTEXITCODE -ne 0 -or ($published | Out-String | ConvertFrom-Json).certSha256 -cne $cert) { throw 'Published certificate differs from this keystore, or could not be verified.' }
    }
    Write-Host "Certificate SHA-256: $cert"
    Write-Host "Keystore location: $keystore"
    Write-Host 'Keep an encrypted backup of this keystore and password. Never commit either.'
    $confirm = Read-Host 'Type CONFIGURE to set the five repository secrets. Only proceed if this is your intended permanent DN key'
    if ($confirm -cne 'CONFIGURE') { throw 'Secret setup cancelled.' }
    $base64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($keystore))
    $secrets = @{
        DN_ANDROID_KEYSTORE_B64 = $base64
        DN_ANDROID_KEYSTORE_PASSWORD = $env:DN_LOCAL_KEY_PASSWORD
        DN_ANDROID_KEY_ALIAS = $alias
        DN_ANDROID_KEY_PASSWORD = $env:DN_LOCAL_KEY_PASSWORD
        DN_ANDROID_CERT_SHA256 = $cert
    }
    [IO.File]::WriteAllText($pinFile, $cert)
    foreach ($name in $missing) {
        # Write the exact UTF-8 bytes without shell arguments, a BOM or an extra newline.
        $start = New-Object System.Diagnostics.ProcessStartInfo
        $start.FileName = (Get-Command gh -CommandType Application | Select-Object -First 1).Source
        $start.Arguments = "secret set $name --repo $Repository"
        $start.UseShellExecute = $false
        $start.RedirectStandardInput = $true
        $proc = [Diagnostics.Process]::Start($start)
        $bytes = [Text.Encoding]::UTF8.GetBytes($secrets[$name])
        try {
            $proc.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
            $proc.StandardInput.BaseStream.Close()
            $proc.WaitForExit()
            if ($proc.ExitCode -ne 0) { throw "Could not set $name. Retry with the same backed-up keystore." }
        } finally {
            [Array]::Clear($bytes, 0, $bytes.Length)
            $proc.Dispose()
        }
    }
    Write-Host 'Signing secrets configured. No application has been published. Keep the original key for all future updates.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    Remove-Item Env:DN_LOCAL_KEY_PASSWORD -ErrorAction SilentlyContinue
    Remove-Variable base64,secrets -ErrorAction SilentlyContinue
}
