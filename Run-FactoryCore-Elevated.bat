@echo off
REM Run Quick-Start-Setup.ps1 — elevate if needed then execute
fsutil dirty query %systemdrive% >nul 2>&1
if %errorlevel% neq 0 (
	powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
	exit /b
)
REM We're running elevated; execute the setup PowerShell script from the same folder
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Quick-Start-Setup.ps1"