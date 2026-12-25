@echo off
setlocal
set "WIN_DIR=%~dp0"
for /f "usebackq delims=" %%I in (`wsl wslpath -a "%WIN_DIR%"`) do set "WSL_DIR=%%I"
wsl bash -c "cd '%WSL_DIR%' && ./run.sh %*"
