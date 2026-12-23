@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js from https://nodejs.org first. & pause & exit /b 1)
if not exist node_modules call npm install
call npm run build
echo.
echo Riftward is running. Close this window to stop it.
call npm run preview
pause
