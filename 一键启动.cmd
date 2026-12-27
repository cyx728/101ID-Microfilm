@echo off
setlocal
chcp 65001 >nul
title The Next Frame - Web
pushd "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  start "" "%~dp0index.html"
  popd
  exit /b 0
)
node tools/preview.mjs --open
if errorlevel 1 pause
popd
endlocal
