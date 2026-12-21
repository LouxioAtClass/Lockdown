@echo off
setlocal
cd /d "%~dp0"
where go >nul 2>&1 || (echo Install Go 1.23 or later first. & pause & exit /b 1)
set "GO111MODULE=on"
set "CGO_ENABLED=0"
set "GOOS=windows"
set "GOARCH=amd64"
go build -buildvcs=false -trimpath -ldflags="-s -w" -o "..\LOCKDOWN.exe" .
if errorlevel 1 (echo Build failed. & pause & exit /b 1)
echo Build complete.
pause
