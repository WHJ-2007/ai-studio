@echo off
cd /d "%~dp0"
title ai-studio server (port 3210)
node node_modules\next\dist\bin\next start -p 3210
