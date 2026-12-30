$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$finalOutputName = 'release-server'
$finalOutputDir = Join-Path $repoRoot $finalOutputName
$stagingOutputName = 'release-server-staging'
$stagingOutputDir = Join-Path $repoRoot $stagingOutputName
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$fallbackOutputName = "release-server-temp-$stamp"
$fallbackOutputDir = Join-Path $repoRoot $fallbackOutputName
$activeOutputName = $stagingOutputName
$activeOutputDir = $stagingOutputDir

function Stop-RelatedProcesses {
  Write-Host "[package:server:clean] Stopping related processes..."

  $processNames = @('Zanoun Server', 'Zanoun', 'electron', 'electron-builder', 'app-builder')
  $ErrorActionPreference = 'SilentlyContinue'

  Get-Process | Where-Object { $processNames -contains $_.ProcessName } | ForEach-Object {
    Stop-Process -Id $_.Id -Force
  }

  if (Test-Path $finalOutputDir) {
    $outputPattern = "$finalOutputDir*"
    Get-CimInstance Win32_Process | Where-Object {
      ($_.ExecutablePath -like $outputPattern) -or ($_.CommandLine -like "*$finalOutputDir*")
    } | ForEach-Object {
      Stop-Process -Id $_.ProcessId -Force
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

Write-Host "[package:server:clean] Cleaning stale temp folders..."
Get-ChildItem -Path $repoRoot -Directory -Filter 'release-server-temp-*' -ErrorAction SilentlyContinue |
  ForEach-Object { Remove-PathBestEffort $_.FullName }

Write-Host "[package:server:clean] Preparing fixed staging output: $stagingOutputName"
try {
  Reset-Directory -pathToReset $stagingOutputDir -label 'Staging output directory'
} catch {
  Write-Warning "[package:server:clean] Fixed staging is locked. Falling back to: $fallbackOutputName"
  $activeOutputName = $fallbackOutputName
  $activeOutputDir = $fallbackOutputDir
  Reset-Directory -pathToReset $activeOutputDir -label 'Fallback staging output directory'
}

Write-Host "[package:server:clean] Building server package to staging output: $activeOutputName"

$env:ELECTRON_MAIN_ENTRY = 'main-server.cjs'
$env:APP_TYPE = 'server'

Push-Location $repoRoot
try {
  & npx electron-builder --config electron-builder-server.json --config.directories.output=$activeOutputName
  if ($LASTEXITCODE -ne 0) {
    throw "electron-builder failed with exit code $LASTEXITCODE"
  }
} finally {
  Pop-Location
}

if (-not (Test-Path $activeOutputDir)) {
  throw "Staging output was not created: $activeOutputDir"
}

Write-Host "[package:server:clean] Promoting temporary output to release-server..."

$backupOutputName = "release-server-prev-$stamp"
$backupOutputDir = Join-Path $repoRoot $backupOutputName

if (Test-Path $finalOutputDir) {
  try {
    Rename-Item -Path $finalOutputDir -NewName $backupOutputName -ErrorAction Stop
  } catch {
    Write-Warning "Could not rename existing release-server. Trying to remove it directly."
    Remove-PathBestEffort $finalOutputDir
  }
}

if (Test-Path $finalOutputDir) {
  Write-Warning "release-server is still locked and cannot be replaced right now."
  $pkg = Get-Content (Join-Path $repoRoot 'package.json') -Raw | ConvertFrom-Json
  $installerPath = Join-Path $activeOutputDir ("Zanoun-Server-Setup-{0}.exe" -f $pkg.version)
  Write-Host "[package:server:clean] Build completed successfully in staging output: $activeOutputDir"
  Write-Host "[package:server:clean] Use installer from: $installerPath"
  exit 0
}

Rename-Item -Path $activeOutputDir -NewName $finalOutputName -ErrorAction Stop

Write-Host "[package:server:clean] Done. New output: $finalOutputDir"

if (Test-Path $backupOutputDir) {
  Write-Host "[package:server:clean] Previous output kept as backup: $backupOutputDir"
}
