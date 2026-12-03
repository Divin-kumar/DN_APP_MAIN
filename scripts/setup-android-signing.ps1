# Run locally as the repository owner. Requires JDK keytool and authenticated GitHub CLI.
# Keeps the private signing key on your computer, outside the repository.
param([string]$Repository = 'Divin-kumar/DN_APP_MAIN')
$ErrorActionPreference = 'Stop'
if ($Repository -ne 'Divin-kumar/DN_APP_MAIN') { throw 'Unexpected repository.' }
Get-Command keytool -ErrorAction Stop | Out-Null
Get-Command gh -ErrorAction Stop | Out-Null
gh auth status
if ($LASTEXITCODE -ne 0) { throw 'Run gh auth login first.' }

$directory = Join-Path $HOME '.dn-android-signing'
$keystore = Join-Path $directory 'dn-release.p12'
$alias = 'dn-release'
$existing = & gh secret list --repo $Repository --json name --jq '.[].name'
if ($LASTEXITCODE -ne 0) { throw 'Could not verify existing repository secrets.' }
if (($existing | Where-Object { $_ -like 'DN_ANDROID_*' }) -and -not (Test-Path -LiteralPath $keystore)) {
    throw 'DN signing secrets already exist. Recover the original signing key; do not generate a replacement.'
}
New-Item -ItemType Directory -Force -Path $directory | Out-Null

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
    foreach ($name in $secrets.Keys) {
        $secrets[$name] | & gh secret set $name --repo $Repository
        if ($LASTEXITCODE -ne 0) { throw "Could not set $name. Correct access and rerun with the SAME keystore." }
    }
    Write-Host 'Signing secrets configured. No application has been published. Keep the original key for all future updates.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    Remove-Item Env:DN_LOCAL_KEY_PASSWORD -ErrorAction SilentlyContinue
    Remove-Variable base64,secrets -ErrorAction SilentlyContinue
}
