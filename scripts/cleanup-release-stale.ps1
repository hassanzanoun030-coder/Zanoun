$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$patterns = @('release-server-temp-*', 'release-server-prev-*')

Write-Host "[cleanup:release:stale] Scanning stale output folders..."

$targets = foreach ($pattern in $patterns) {
  Get-ChildItem -Path $repoRoot -Directory -Filter $pattern -ErrorAction SilentlyContinue
}

if (-not $targets -or $targets.Count -eq 0) {
  Write-Host "[cleanup:release:stale] Nothing to clean."
  exit 0
}

$removedCount = 0
$skippedCount = 0

foreach ($target in $targets | Sort-Object FullName -Unique) {
  try {
    Remove-Item -LiteralPath $target.FullName -Recurse -Force -ErrorAction Stop
    $removedCount++
    Write-Host "[cleanup:release:stale] Removed: $($target.Name)"
  } catch {
    $skippedCount++
    Write-Warning "[cleanup:release:stale] Locked/Skipped: $($target.Name)"
  }
}

Write-Host "[cleanup:release:stale] Done. removed=$removedCount skipped=$skippedCount"
exit 0
