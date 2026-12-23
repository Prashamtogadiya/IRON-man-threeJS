@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js from https://nodejs.org first. & pause & exit /b 1)
if not exist node_modules call npm install
call npm run build:webgpu
echo.
echo Riftward (WebGPU test version) is running. Close this window to stop it.
call npm run preview:webgpu
pause
