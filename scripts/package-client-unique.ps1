$ErrorActionPreference = 'Stop'

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$repoRoot = Split-Path -Parent $PSScriptRoot
$outputName = "C:\ZanounClientBuild-$stamp"

$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
$env:ELECTRON_MAIN_ENTRY = 'main-client.cjs'
$env:APP_TYPE = 'client'

Push-Location $repoRoot
try {
  Write-Host "[package-client-unique] Packaging client to $outputName"
  $maxAttempts = 3
  $attempt = 1
  $completed = $false

  while (-not $completed -and $attempt -le $maxAttempts) {
    Write-Host "[package-client-unique] electron-builder attempt $attempt/$maxAttempts"
    & npx electron-builder --config electron-builder-client.json --config.directories.output=$outputName
    $exitCode = $LASTEXITCODE

    if ($exitCode -eq 0) {
      $completed = $true
      break
    }

    if ($attempt -lt $maxAttempts) {
      Write-Warning "[package-client-unique] electron-builder failed with exit code $exitCode. Retrying..."
      Start-Sleep -Seconds 5
    } else {
      throw "electron-builder failed after $maxAttempts attempts. Last exit code: $exitCode"
    }

    $attempt++
  }
} finally {
  Pop-Location
}

Write-Host "[package-client-unique] Client package created at: $outputName"
