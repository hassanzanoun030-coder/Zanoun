Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\embedded_node'
Write-Host "Target embedded node folder: $outDir"

if (Test-Path -Path $outDir) {
    Write-Host "Existing embedded_node found - remove it first if you want a fresh download." -ForegroundColor Yellow
    exit 0
}

Write-Host 'Fetching Node.js releases index...'
$indexJson = Invoke-WebRequest -UseBasicParsing -Uri 'https://nodejs.org/dist/index.json' -ErrorAction Stop | Select-Object -ExpandProperty Content
$releases = ConvertFrom-Json $indexJson

# Prefer latest LTS entry, fall back to first entry if none
$rel = $releases | Where-Object { $_.lts -and $_.lts -ne $null } | Select-Object -First 1
if (-not $rel) { $rel = $releases | Select-Object -First 1 }

$version = $rel.version
Write-Host "Selected Node version: $version" -ForegroundColor Green

$zipName = "node-$version-win-x64.zip"
$zipUrl = "https://nodejs.org/dist/$version/$zipName"

$tmp = [System.IO.Path]::GetTempPath()
$zipPath = Join-Path $tmp $zipName

Write-Host "Downloading $zipUrl ..."
Invoke-WebRequest -Uri $zipUrl -OutFile $zipPath -UseBasicParsing -ErrorAction Stop

Write-Host 'Extracting zip...'
Expand-Archive -LiteralPath $zipPath -DestinationPath $tmp -Force

# The zip usually extracts to a folder named node-vX.Y.Z-win-x64
$exDir = Join-Path $tmp ("node-$version-win-x64")
if (-not (Test-Path $exDir)) {
    $candidate = Get-ChildItem -Path $tmp -Directory | Where-Object { $_.Name -like "node-*win-x64" } | Select-Object -First 1
    if ($candidate) { $exDir = $candidate.FullName }
}

if (-not (Test-Path $exDir)) { throw "Extracted node folder not found." }

Write-Host "Moving runtime to project: $outDir"
Move-Item -Path $exDir -Destination $outDir

Write-Host 'Cleaning temporary files...'
Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue

Write-Host "Embedded Node installed to: $outDir" -ForegroundColor Green
