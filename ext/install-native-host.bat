@echo off
setlocal
set "WIN_DIR=%~dp0"
if "%WIN_DIR:~-1%"=="\" set "WIN_DIR=%WIN_DIR:~0,-1%"
for /f "usebackq delims=" %%I in (`wsl.exe wslpath -a "%WIN_DIR%"`) do set "WSL_DIR=%%I"
if "%WSL_DIR%"=="" (
  echo ERROR: Failed to convert path via wsl.exe wslpath.
  exit /b 1
)
wsl.exe sh "%WSL_DIR%/install-native-host.sh" %*
exit /b %ERRORLEVEL%
