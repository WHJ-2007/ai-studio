@echo off
setlocal
set ELECTRON_RUN_AS_NODE=
cd /d "%~dp0"
if not exist logs mkdir logs
netstat -ano | findstr ":3210" | findstr "LISTENING" >nul
if errorlevel 1 (
  start "ai-studio-server" /min cmd /c "node node_modules\next\dist\bin\next start -p 3210 >> logs\server.log 2>&1"
  ping -n 9 127.0.0.1 >nul
)
start "" "node_modules\electron\dist\electron.exe" .
endlocal
