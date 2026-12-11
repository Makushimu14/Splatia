<#
.SYNOPSIS
  Lance le serveur Splatia (installe ce qu'il faut au premier lancement).

.DESCRIPTION
  1. Lit les réglages dans cloud\.env (créé depuis .env.example au premier lancement,
     avec un jeton d'accès généré).
  2. Crée l'environnement Python (.venv) et installe le serveur s'il n'existe pas.
  3. Affiche les adresses à saisir dans le téléphone et le studio, puis démarre.

.EXAMPLE
  .\start-server.ps1
.EXAMPLE
  .\start-server.ps1 -EnvFile D:\autre\splatia.env
#>
param(
    # Fichier de réglages (NOM=valeur par ligne).
    [string]$EnvFile = (Join-Path $PSScriptRoot '.env')
)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Read-Settings([string]$Path) {
    $settings = [ordered]@{}
    foreach ($line in Get-Content -LiteralPath $Path -Encoding UTF8) {
        $line = $line.Trim()
        if ($line -eq '' -or $line.StartsWith('#')) { continue }
        $name, $value = $line -split '=', 2
        if ($null -ne $value) { $settings[$name.Trim()] = $value.Trim() }
    }
    return $settings
}

function New-Token {
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return ([System.BitConverter]::ToString($bytes) -replace '-', '').ToLower()
}

# 1. Réglages
if (-not (Test-Path -LiteralPath $EnvFile)) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot '.env.example') -Destination $EnvFile
    Write-Host "Réglages créés : $EnvFile" -ForegroundColor Cyan
}
$settings = Read-Settings $EnvFile
if (-not $settings['SPLATIA_API_TOKEN']) {
    $token = New-Token
    $text = [System.IO.File]::ReadAllText($EnvFile)
    if ($text -match '(?m)^\s*SPLATIA_API_TOKEN\s*=.*$') {
        $text = [regex]::Replace($text, '(?m)^\s*SPLATIA_API_TOKEN\s*=.*$', "SPLATIA_API_TOKEN=$token")
    } else {
        $text = $text.TrimEnd() + "`r`nSPLATIA_API_TOKEN=$token`r`n"
    }
    [System.IO.File]::WriteAllText($EnvFile, $text, (New-Object System.Text.UTF8Encoding $false))
    $settings['SPLATIA_API_TOKEN'] = $token
    Write-Host "Jeton d'accès généré et enregistré dans $EnvFile" -ForegroundColor Cyan
}
foreach ($name in $settings.Keys) {
    [System.Environment]::SetEnvironmentVariable($name, $settings[$name], 'Process')
}
$port = if ($settings['SPLATIA_PORT']) { $settings['SPLATIA_PORT'] } else { '8000' }

# 2. Environnement Python
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $python)) {
    Write-Host 'Première installation du serveur (quelques minutes)...' -ForegroundColor Cyan
    if (Get-Command py -ErrorAction SilentlyContinue) {
        & py -3.12 -m venv .venv
    } else {
        & python -m venv .venv
    }
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $python)) {
        throw 'Python 3.12 est nécessaire : installez-le depuis https://www.python.org puis relancez.'
    }
    & $python -m pip install --quiet --upgrade pip
    & $python -m pip install --quiet -e .
    if ($LASTEXITCODE -ne 0) { throw "L'installation du serveur a échoué (voir les messages ci-dessus)." }
}

# 3. Adresses et démarrage
$addresses = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
    Select-Object -ExpandProperty IPAddress)
Write-Host ''
Write-Host 'Serveur Splatia' -ForegroundColor Magenta
Write-Host "  Adresse à saisir dans le téléphone et le studio :"
foreach ($address in $addresses) { Write-Host "    http://${address}:$port" -ForegroundColor Green }
Write-Host "    http://localhost:$port (sur ce PC)"
Write-Host "  Jeton d'accès : dans $EnvFile (SPLATIA_API_TOKEN)"
Write-Host "  Génération : $($settings['SPLATIA_PIPELINE'])"
Write-Host '  Ctrl+C pour arrêter.'
Write-Host ''
& $python -m uvicorn splatia_cloud.main:app --app-dir src --host 0.0.0.0 --port $port
