@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

title SF6Replay Local Workbench

where node >nul 2>nul
if errorlevel 1 (
  echo [SF6Replay] Node.js not found. Please install Node.js 18+ from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [SF6Replay] First launch: installing dependencies...
  call npm.cmd install
  if errorlevel 1 (
    echo [SF6Replay] npm install failed.
    pause
    exit /b 1
  )
)

echo [SF6Replay] Starting local server at http://localhost:5173/ ...
echo [SF6Replay] Keep this window open while reviewing replays. Press Ctrl+C to stop.
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:5173/"
call npm.cmd run dev -- --port 5173
pause
