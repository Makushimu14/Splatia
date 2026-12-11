<#
.SYNOPSIS
  Builds the Android APK of the phone app: mobile\dist\Splatia-<version>.apk

.DESCRIPTION
  Works around the two traps of a Windows machine:
  - paths over 260 characters in the native build: the repository's files tracked by git
    (with their current content) are copied to a short folder, -WorkDir, and built there;
    CMake is also told to shorten its object file names;
  - antivirus or proxy that re-signs HTTPS (Avast, ...): the Windows root certificates
    missing from Java's store are added to a private copy, used by Gradle only.

  Needs Android Studio (its Java and the Android SDK). The first run downloads Gradle,
  the SDK pieces and the NDK (several GB, about an hour); later runs take a few minutes.

.EXAMPLE
  .\tools\build-apk.ps1
.EXAMPLE
  .\tools\build-apk.ps1 -AllArchitectures
#>
param(
    # Short build folder, rebuilt at each run except its node_modules (kept to save time).
    [string]$WorkDir = ((Split-Path -Qualifier $PSScriptRoot) + '\sapk'),
    # Folder that receives the APK.
    [string]$OutputDir = (Join-Path (Split-Path $PSScriptRoot -Parent) 'mobile\dist'),
    # Also build for the x86 emulators (bigger APK, longer build).
    [switch]$AllArchitectures,
    [string]$JavaHome = $(if ($env:JAVA_HOME) { $env:JAVA_HOME } else { 'C:\Program Files\Android\Android Studio\jbr' }),
    [string]$AndroidHome = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' })
)

$ErrorActionPreference = 'Stop'

# --- Steps, kept as functions so tests\build-apk.Tests.ps1 can check them ---

function Get-AppVersion([string]$AppJsonPath) {
    $config = Get-Content -LiteralPath $AppJsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
    return $config.expo.version
}

# Phones: 64-bit ARM, and 32-bit ARM, which many Android 9 phones still run even on a 64-bit
# processor (the APK is then refused with a bare "App not installed"). x86: emulators only.
function Get-TargetArchitectures([bool]$IncludeEmulators) {
    $phones = @('armeabi-v7a', 'arm64-v8a')
    if ($IncludeEmulators) { return $phones + @('x86', 'x86_64') }
    return $phones
}

function Set-GradleArchitectures([string]$GradlePropertiesPath, [string[]]$Architectures) {
    $text = [System.IO.File]::ReadAllText($GradlePropertiesPath)
    $line = 'reactNativeArchitectures=' + ($Architectures -join ',')
    if ($text -match '(?m)^reactNativeArchitectures=.*$') {
        $text = [regex]::Replace($text, '(?m)^reactNativeArchitectures=.*$', $line)
    } else {
        $text = $text.TrimEnd() + "`n$line`n"
    }
    [System.IO.File]::WriteAllText($GradlePropertiesPath, $text)
}

# CMake gives up shortening object names when the limit is below the folder length, so 240.
function Add-CmakeObjectPathLimit([string]$BuildGradlePath, [int]$Limit = 240) {
    $text = [System.IO.File]::ReadAllText($BuildGradlePath)
    if ($text -match 'CMAKE_OBJECT_PATH_MAX') { return }
    $match = [regex]::Match($text, '(?m)^(\s*)defaultConfig \{\s*$')
    if (-not $match.Success) { throw "defaultConfig introuvable dans $BuildGradlePath" }
    $indent = $match.Groups[1].Value + '    '
    $insert = "`n${indent}externalNativeBuild { cmake { arguments `"-DCMAKE_OBJECT_PATH_MAX=$Limit`" } }"
    $text = $text.Insert($match.Index + $match.Length, $insert)
    [System.IO.File]::WriteAllText($BuildGradlePath, $text)
}

function Get-Sha256Fingerprint([byte[]]$RawData) {
    $hash = [System.Security.Cryptography.SHA256]::Create().ComputeHash($RawData)
    return ($hash | ForEach-Object { $_.ToString('X2') }) -join ':'
}

# Fingerprints listed by `keytool -list` ("SHA-256: AA:BB:..." in English or French).
function Get-KeytoolFingerprints([string[]]$KeytoolListing) {
    $fingerprints = @{}
    foreach ($line in $KeytoolListing) {
        if ($line -match '\(SHA-256\)\s*:\s*([0-9A-F:]{95})') { $fingerprints[$Matches[1]] = $true }
    }
    return $fingerprints
}

function New-GradleTrustStore([string]$Destination) {
    # keytool reports on stderr even when it succeeds: judge it by its exit code.
    $ErrorActionPreference = 'Continue'
    $keytool = Join-Path $JavaHome 'bin\keytool.exe'
    Copy-Item -LiteralPath (Join-Path $JavaHome 'lib\security\cacerts') -Destination $Destination -Force -ErrorAction Stop
    $known = Get-KeytoolFingerprints (& $keytool -list -keystore $Destination -storepass changeit 2>$null)
    $added = 0
    $roots = Get-ChildItem Cert:\LocalMachine\Root, Cert:\CurrentUser\Root
    foreach ($cert in $roots) {
        $fingerprint = Get-Sha256Fingerprint $cert.RawData
        if ($known.ContainsKey($fingerprint)) { continue }
        $known[$fingerprint] = $true
        $file = Join-Path (Split-Path $Destination) 'root.cer'
        [System.IO.File]::WriteAllBytes($file, $cert.Export('Cert'))
        & $keytool -importcert -noprompt -alias "windows-$($cert.Thumbprint)" -file $file `
            -keystore $Destination -storepass changeit 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) { $added++ }
        Remove-Item -LiteralPath $file
    }
    $global:LASTEXITCODE = 0 # a refused certificate is not a failure
    return $added
}

function Copy-TrackedFiles([string]$Repository, [string]$Destination) {
    $files = & git -C $Repository ls-files
    if ($LASTEXITCODE -ne 0) { throw 'git ls-files a échoué.' }
    foreach ($file in $files) {
        $source = Join-Path $Repository $file
        if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { continue } # deleted, not committed
        $target = Join-Path $Destination $file
        $folder = Split-Path $target
        if (-not (Test-Path -LiteralPath $folder)) { New-Item -ItemType Directory -Path $folder -ErrorAction Stop | Out-Null }
        Copy-Item -LiteralPath $source -Destination $target -ErrorAction Stop
    }
    return $files.Count
}

function Invoke-Step([string]$Title, [scriptblock]$Action) {
    Write-Host "== $Title" -ForegroundColor Cyan
    # npm and Gradle write warnings on stderr, which Windows PowerShell would turn into
    # errors: programs are judged by their exit code, file operations use -ErrorAction Stop.
    $ErrorActionPreference = 'Continue'
    $global:LASTEXITCODE = 0
    & $Action
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw "Échec : $Title (code $LASTEXITCODE)" }
}

# --- Build ---

function Invoke-ApkBuild {
    $repository = Split-Path $PSScriptRoot -Parent
    foreach ($needed in @((Join-Path $JavaHome 'bin\java.exe'), $AndroidHome)) {
        if (-not (Test-Path -LiteralPath $needed)) {
            throw "Introuvable : $needed (installez Android Studio, ou passez -JavaHome / -AndroidHome)."
        }
    }
    if ($WorkDir.Length -gt 12) {
        Write-Warning "Dossier de travail long ($WorkDir) : la compilation native risque de dépasser 260 caractères."
    }

    $started = Get-Date
    Invoke-Step "Copie du dépôt dans $WorkDir" {
        if (Test-Path -LiteralPath $WorkDir) {
            # Everything goes except node_modules, reinstalled only when the lock file changes.
            Get-ChildItem -LiteralPath $WorkDir -Force | Where-Object { $_.Name -ne 'node_modules' } |
                Remove-Item -Recurse -Force -ErrorAction Stop
        } else {
            New-Item -ItemType Directory -Path $WorkDir -ErrorAction Stop | Out-Null
        }
        $count = Copy-TrackedFiles $repository $WorkDir
        Write-Host "   $count fichiers"
    }

    $lockHash = (Get-FileHash -LiteralPath (Join-Path $WorkDir 'package-lock.json')).Hash
    $lockStamp = Join-Path $WorkDir 'node_modules\.splatia-lock-hash'
    $installed = (Test-Path -LiteralPath $lockStamp) -and ((Get-Content -LiteralPath $lockStamp) -eq $lockHash)
    if (-not $installed) {
        Invoke-Step 'Installation des dépendances (npm ci)' {
            Push-Location $WorkDir
            try { & npm ci --no-audit --no-fund } finally { Pop-Location }
            if ($LASTEXITCODE -eq 0) { Set-Content -LiteralPath $lockStamp -Value $lockHash }
        }
    }

    $mobile = Join-Path $WorkDir 'mobile'
    Invoke-Step 'Génération du projet Android (expo prebuild)' {
        Push-Location $mobile
        try { & npx expo prebuild --platform android --no-install } finally { Pop-Location }
    }
    $android = Join-Path $mobile 'android'
    $architectures = Get-TargetArchitectures $AllArchitectures
    Set-GradleArchitectures (Join-Path $android 'gradle.properties') $architectures
    Add-CmakeObjectPathLimit (Join-Path $android 'app\build.gradle')

    $trustStore = Join-Path $WorkDir 'gradle-cacerts'
    Invoke-Step 'Certificats pour Gradle' {
        $added = New-GradleTrustStore $trustStore
        Write-Host "   $added certificat(s) Windows ajouté(s) à la copie du magasin Java"
    }

    $saved = @{ JAVA_HOME = $env:JAVA_HOME; ANDROID_HOME = $env:ANDROID_HOME; JAVA_TOOL_OPTIONS = $env:JAVA_TOOL_OPTIONS }
    try {
        $env:JAVA_HOME = $JavaHome
        $env:ANDROID_HOME = $AndroidHome
        $env:JAVA_TOOL_OPTIONS = "-Djavax.net.ssl.trustStore=$trustStore -Djavax.net.ssl.trustStorePassword=changeit"
        Invoke-Step "Compilation ($($architectures -join ', '))" {
            Push-Location $android
            try { & .\gradlew.bat assembleRelease --no-daemon } finally { Pop-Location }
        }
    } finally {
        foreach ($name in $saved.Keys) { [System.Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
    }

    $version = Get-AppVersion (Join-Path $repository 'mobile\app.json')
    if (-not (Test-Path -LiteralPath $OutputDir)) { New-Item -ItemType Directory -Path $OutputDir | Out-Null }
    $apk = Join-Path $OutputDir "Splatia-$version.apk"
    Copy-Item -LiteralPath (Join-Path $android 'app\build\outputs\apk\release\app-release.apk') -Destination $apk -Force
    $minutes = [math]::Round(((Get-Date) - $started).TotalMinutes, 1)
    $size = [math]::Round((Get-Item -LiteralPath $apk).Length / 1MB, 1)
    Write-Host ''
    Write-Host "APK prêt : $apk ($size Mo, $minutes min)" -ForegroundColor Green
    Write-Host "Le dossier $WorkDir peut être supprimé ; le garder accélère la prochaine fois."
}

# Dot-sourced by the tests: define the functions only.
if ($MyInvocation.InvocationName -ne '.') { Invoke-ApkBuild }
