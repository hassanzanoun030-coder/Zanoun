param(
    [switch]$SkipBuild,
    [switch]$CloseExplorer,
    [switch]$PushToFinal,
    [switch]$WhatIf
)

$ErrorActionPreference = 'Stop'

function Write-Info($Message) {
    Write-Host "[rebuild-client-safe] $Message" -ForegroundColor Cyan
}

function Stop-ProcessSafe($ProcessName) {
    $items = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -match $ProcessName }

    foreach ($item in $items) {
        try {
            Stop-Process -Id $item.ProcessId -Force -ErrorAction Stop
            Write-Info "Stopped $ProcessName (PID $($item.ProcessId))"
        } catch {
            Write-Warning "Could not stop $ProcessName (PID $($item.ProcessId))"
        }
    }
}

function Remove-DirectoryBestEffort([string]$PathToClear) {
    if (-not $PathToClear) { return }

    try {
        if (Test-Path -LiteralPath $PathToClear -ErrorAction Stop) {
            Remove-Item -LiteralPath $PathToClear -Recurse -Force -ErrorAction Stop
            Write-Info "Removed: $PathToClear"
        }
    } catch {
        Write-Warning "Could not remove: $PathToClear"
    }
}

function Wait-UntilUnlocked([string]$TargetPath, [int]$TimeoutSeconds = 60) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $test = Get-Item -LiteralPath $TargetPath -ErrorAction Stop | Out-Null
            try {
                [System.IO.File]::OpenWrite((Join-Path $TargetPath '.__lock_test__')).Close()
                Remove-Item -LiteralPath (Join-Path $TargetPath '.__lock_test__') -Force -ErrorAction SilentlyContinue
                return $true
            } catch {
                Start-Sleep -Milliseconds 1500
            }
        } catch {
            return $true
        }
    }

    return $false
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$buildOutput = "release-client-$stamp"
$buildOutputPath = Join-Path $repoRoot $buildOutput
$finalOutputPath = Join-Path $repoRoot 'release-client'

Write-Info "Repository root: $repoRoot"
Write-Info "Build output directory: $buildOutputPath"

# Stop local dev and packaging processes
Write-Info 'Stopping Node/Electron-related processes...'
foreach ($name in @('node', 'electron', 'code', 'vite')) {
    Stop-ProcessSafe $name
}

# Kill processes holding port 3000 as a common dev-server lock source
try {
    $ports = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($pid in $ports) {
        try {
            Stop-Process -Id $pid -Force -ErrorAction Stop
            Write-Info "Stopped process holding port 3000 (PID $pid)"
        } catch {
            Write-Warning "Could not stop PID $pid"
        }
    }
} catch {
    Write-Warning 'Unable to inspect port 3000; continuing.'
}

# Optionally close Windows Explorer, which can hold directory handles on the output folder.
if ($CloseExplorer) {
    try {
        Stop-Process -Name explorer -Force -ErrorAction Stop
        Write-Info 'Explorer was closed to release file locks.'
        Start-Sleep -Seconds 2
        Start-Process explorer.exe
    } catch {
        Write-Warning 'Could not restart Explorer automatically.'
    }
}

# Remove stale build outputs
foreach ($item in @(
    $finalOutputPath,
    $buildOutputPath,
    (Join-Path $repoRoot 'release-client-staging'),
    (Join-Path $repoRoot 'release-client-temp-*')
)) {
    if ($item -like '*\*') {
        Get-ChildItem -Path $repoRoot -Directory -Filter ($item.Split('\')[-1]) -ErrorAction SilentlyContinue |
            ForEach-Object { Remove-DirectoryBestEffort $_.FullName }
    } else {
        Remove-DirectoryBestEffort $item
    }
}

# Optionally remove stale release dirs matching the old timestamped pattern.
Get-ChildItem -Path $repoRoot -Directory -Filter 'release-client-*' -ErrorAction SilentlyContinue |
    ForEach-Object {
        if ($_.FullName -ne $buildOutputPath) {
            Remove-DirectoryBestEffort $_.FullName
        }
    }

if ($WhatIf) {
    Write-Info 'Dry run enabled. No build executed.'
    Write-Info "Would build into: $buildOutputPath"
    exit 0
}

# Build the app before packaging
Write-Info 'Running frontend build...'
Push-Location $repoRoot
try {
    & npm run build:client-app
    if ($LASTEXITCODE -ne 0) {
        throw "build:client-app failed with exit code $LASTEXITCODE"
    }

    Write-Info "Packaging to unique output folder: $buildOutputPath"
    $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
    $env:ELECTRON_MAIN_ENTRY = 'main-client.cjs'
    $env:APP_TYPE = 'client'

    & npx electron-builder --config electron-builder-client.json --config.directories.output="$buildOutput"
    if ($LASTEXITCODE -ne 0) {
        throw "electron-builder failed with exit code $LASTEXITCODE"
    }
} finally {
    Pop-Location
}

# If requested, try a final promotion to a stable release-client name.
if ($PushToFinal) {
    if (Test-Path -LiteralPath $finalOutputPath) {
        $backupName = "release-client-prev-$stamp"
        $backupPath = Join-Path $repoRoot $backupName
        try {
            Rename-Item -LiteralPath $finalOutputPath -NewName $backupName -ErrorAction Stop
            Write-Info "Moved previous release to: $backupPath"
        } catch {
            Write-Warning "Could not rename current final output. Removing it instead."
            Remove-DirectoryBestEffort $finalOutputPath
        }
    }

    if (Test-Path -LiteralPath $buildOutputPath) {
        try {
            Rename-Item -LiteralPath $buildOutputPath -NewName 'release-client' -ErrorAction Stop
            Write-Info "Promoted build to final output: $finalOutputPath"
        } catch {
            Write-Warning "Promotion to release-client failed because the folder is still locked. The packaged app is still available at: $buildOutputPath"
        }
    }
}

Write-Info 'Client rebuild completed successfully.'
Write-Info "Output folder: $buildOutputPath"
