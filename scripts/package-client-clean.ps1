$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$finalOutputName = 'release-client'
$finalOutputDir = Join-Path $repoRoot $finalOutputName
$stagingOutputName = 'release-client-staging'
$stagingOutputDir = Join-Path $repoRoot $stagingOutputName
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$fallbackOutputName = "release-client-temp-$stamp"
$fallbackOutputDir = Join-Path $repoRoot $fallbackOutputName
$activeOutputName = $stagingOutputName
$activeOutputDir = $stagingOutputDir

function Stop-RelatedProcesses {
  Write-Host "[package:client:clean] Stopping related processes..."

  $processNames = @('Zanoun', 'Zanoun Client', 'electron', 'electron-builder', 'app-builder', 'node')
  $ErrorActionPreference = 'SilentlyContinue'

  Get-Process | Where-Object { $processNames -contains $_.ProcessName } | ForEach-Object {
    Stop-Process -Id $_.Id -Force
  }

  $tcpProcesses = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique

  if ($tcpProcesses) {
    foreach ($processId in $tcpProcesses) {
      Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
    }
  }

  $ErrorActionPreference = 'Stop'
}

function Remove-PathBestEffort([string]$pathToRemove) {
  try {
    if (-not (Test-Path -LiteralPath $pathToRemove -ErrorAction Stop)) {
      return
    }
  } catch {
    Write-Warning "Could not access $pathToRemove"
    return
  }

  try {
    Remove-Item -LiteralPath $pathToRemove -Recurse -Force -ErrorAction Stop
  } catch {
    Write-Warning "Could not fully remove $pathToRemove"
  }
}

function Reset-Directory([string]$pathToReset, [string]$label) {
  $exists = $false
  try {
    $exists = Test-Path -LiteralPath $pathToReset -ErrorAction Stop
  } catch {
    throw "$label is not accessible: $pathToReset"
  }

  if ($exists) {
    Remove-PathBestEffort $pathToReset
  }

  try {
    $existsAfterCleanup = Test-Path -LiteralPath $pathToReset -ErrorAction Stop
  } catch {
    throw "$label is not accessible after cleanup attempt: $pathToReset"
  }

  if ($existsAfterCleanup) {
    throw "$label is locked and cannot be cleaned: $pathToReset"
  }

  New-Item -ItemType Directory -Path $pathToReset -Force | Out-Null
}

Stop-RelatedProcesses

Write-Host "[package:client:clean] Cleaning stale temp folders..."
Get-ChildItem -Path $repoRoot -Directory -Filter 'release-client-temp-*' -ErrorAction SilentlyContinue |
  ForEach-Object { Remove-PathBestEffort $_.FullName }

Write-Host "[package:client:clean] Preparing fixed staging output: $stagingOutputName"
try {
  Reset-Directory -pathToReset $stagingOutputDir -label 'Staging output directory'
} catch {
  Write-Warning "[package:client:clean] Fixed staging is locked. Falling back to: $fallbackOutputName"
  $activeOutputName = $fallbackOutputName
  $activeOutputDir = $fallbackOutputDir
  Reset-Directory -pathToReset $activeOutputDir -label 'Fallback staging output directory'
}

Write-Host "[package:client:clean] Building client package to staging output: $activeOutputName"

$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
$env:ELECTRON_MAIN_ENTRY = 'main-client.cjs'
$env:APP_TYPE = 'client'

Push-Location $repoRoot
try {
  & npx electron-builder --config electron-builder-client.json --config.directories.output=$activeOutputName
  if ($LASTEXITCODE -ne 0) {
    throw "electron-builder failed with exit code $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

if (-not (Test-Path $activeOutputDir)) {
  throw "Staging output was not created: $activeOutputDir"
}

Write-Host "[package:client:clean] Promoting temporary output to release-client..."

$backupOutputName = "release-client-prev-$stamp"
$backupOutputDir = Join-Path $repoRoot $backupOutputName

if (Test-Path $finalOutputDir) {
  try {
    Rename-Item -Path $finalOutputDir -NewName $backupOutputName -ErrorAction Stop
  } catch {
    Write-Warning "Could not rename existing release-client. Trying to remove it directly."
    Remove-PathBestEffort $finalOutputDir
  }
}

if (Test-Path $finalOutputDir) {
  Write-Warning "release-client is still locked and cannot be replaced right now."
  $pkg = Get-Content (Join-Path $repoRoot 'package.json') -Raw | ConvertFrom-Json
  $installerPath = Join-Path $activeOutputDir ("Zanoun-Setup-{0}.exe" -f $pkg.version)
  Write-Host "[package:client:clean] Build completed successfully in staging output: $activeOutputDir"
  Write-Host "[package:client:clean] Use installer from: $installerPath"
  exit 0
}

Rename-Item -Path $activeOutputDir -NewName $finalOutputName -ErrorAction Stop

Write-Host "[package:client:clean] Done. New output: $finalOutputDir"

if (Test-Path $backupOutputDir) {
  Write-Host "[package:client:clean] Previous output kept as backup: $backupOutputDir"
}
